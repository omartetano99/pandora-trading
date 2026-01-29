
from backtesting import Strategy
import pandas as pd
import numpy as np
from datetime import datetime

class ICTSequentialStrategy(Strategy):
    """
    ICT Multi-Step Sequential Strategy (Ported from Pine Script)
    
    Steps:
    1. 1H Swing High (Bullish Bias) -> State 1
    2. 15m Displacement (Body > 1.5x Ref Body) -> State 2
    3. 1m CSD Setup (Anchor -> Sweep -> Break) -> Entry
    
    Timeframes:
    - Base: 1 Minute (Strategy MUST be run on 1m data)
    - Resamples to 15m and 1H internally
    - Data range will be automatically adjusted based on the timeframe available in the CSV data.
    
    IMPORTANT: In Pine Script, this runs on 15m chart with 1m intrabar data.
    In Python backtesting.py, we run on 1m data and resample to 15m/1H.
    """
    
    # ===== SETTINGS =====
    preferred_timeframe = "1m"  # Lock platform to 1m. Data range auto-adjusts to CSV availability.
    risk_reward = 1.5
    atr_length = 14
    atr_multiplier = 2.0
    
    # Step 2 Params
    min_gap_candles = 2
    body_multiplier = 1.5
    
    def init(self):
        # State Machine
        self.current_step = 0  # 0=waiting for Step1, 1=waiting for Step2, 2=waiting for Step3
        
        # Resampled History
        self.h1_candles = []  # {'open', 'high', 'low', 'close', 'start_time', 'high_idx'}
        self.m15_candles = []
        
        # Current building candles
        self.cur_h1 = None
        self.cur_m15 = None
        
        # 1H Swing Detection State (matches Pine's var declarations)
        self.h1_high_right = 0.0
        self.h1_idx_right = 0
        self.h1_high_mid = 0.0
        self.h1_idx_mid = 0
        self.h1_high_left = 0.0
        self.h1_cur_high = 0.0
        self.h1_cur_high_idx = 0
        
        # Step Variables
        self.step1_swing_high = None
        self.step1_bar_index = None
        
        self.step2_ref_high = None
        
        # 15m Period Tracking (for exact Pine bar_index > step2BarIndex match)
        self.m15_period_count = 0  # Counts completed 15m periods
        self.step2_m15_period = None  # Which 15m period displacement occurred
        
        # Step 3 (CSD) State - EXACT from Pine Script (var declarations persist across bars)
        # These run CONTINUOUSLY, not just in Step 2!
        self.csd_potential_ref = None  # Anchor Open
        self.csd_active_ref = None
        self.csd_sweep_event = False
        self.csd_prev_close = None
        self.csd_prev_open = None
        self.csd_prev_low = None
        
        # Trade Visualization Data
        self.trade_setups = []
        self.setup_candles = []
        self.setup_start_index = None
        self.current_setup_info = {}
        
        # Bar counter for tracking
        self.bar_count = 0
        
        # ATR RMA state (for Wilder's smoothed average)
        self.atr_rma = None
        
    def next(self):
        self.bar_count += 1
        
        # Current 1m bar data
        price_open = self.data.Open[-1]
        price_high = self.data.High[-1]
        price_low = self.data.Low[-1]
        price_close = self.data.Close[-1]
        raw_time = self.data.index[-1]
        
        # Handle Timestamp
        if hasattr(raw_time, 'to_pydatetime'):
            current_time = raw_time.to_pydatetime()
        else:
            current_time = pd.to_datetime(raw_time)
            
        # === RESAMPLING LOGIC ===
        
        # Initialize if first bar
        if self.cur_m15 is None:
            self.cur_m15 = self._new_candle(price_open, price_high, price_low, price_close, current_time)
            self.cur_m15['high_idx'] = self.bar_count
        if self.cur_h1 is None:
            self.cur_h1 = self._new_candle(price_open, price_high, price_low, price_close, current_time)
            self.cur_h1['high_idx'] = self.bar_count
            self.h1_cur_high = price_high
            self.h1_cur_high_idx = self.bar_count
            
        # Update current candles
        self._update_candle(self.cur_m15, price_high, price_low, price_close, self.bar_count)
        self._update_candle(self.cur_h1, price_high, price_low, price_close, self.bar_count)
        
        # Track high index for 1H (Pine does this in the else block)
        if price_high >= self.h1_cur_high:
            self.h1_cur_high = price_high
            self.h1_cur_high_idx = self.bar_count
        
        # Detect NEW 15m period
        is_new_15m = self._is_new_period(current_time, self.cur_m15['start_time'], 15)
             
        if is_new_15m:
            # PUSH closed 15m candle
            self.m15_candles.append(self.cur_m15.copy())
            self.m15_period_count += 1  # Increment 15m period count
            
            # Update RMA-based ATR
            self._update_atr_rma()
            
            # Start new
            self.cur_m15 = self._new_candle(price_open, price_high, price_low, price_close, current_time)
            self.cur_m15['high_idx'] = self.bar_count
            
            # TRIGGER STEP 2 LOGIC (On 15m Close)
            self._check_step2_displacement()

        # Detect NEW 1H period
        is_new_h1 = (current_time.hour != self.cur_h1['start_time'].hour)
        
        if is_new_h1:
            # === EXACT Pine Script 1H Swing Detection Logic ===
            # SHIFT HISTORY before pushing new candle
            self.h1_high_left = self.h1_high_mid
            self.h1_high_mid = self.h1_high_right
            self.h1_idx_mid = self.h1_idx_right
            self.h1_high_right = self.h1_cur_high
            self.h1_idx_right = self.h1_cur_high_idx
            
            # CHECK SWING PATTERN (before resetting)
            # Pine: if (high_left > 0) and (high_mid > high_left) and (high_mid > high_right)
            if (self.h1_high_left > 0) and (self.h1_high_mid > self.h1_high_left) and (self.h1_high_mid > self.h1_high_right):
                # Swing High Detected!
                if self.current_step == 0:
                    self.current_step = 1
                    self.step1_swing_high = self.h1_high_mid
                    self.step1_bar_index = self.h1_idx_mid
                    self._start_setup_tracking("Step 1: Bullish Bias Established")
            
            # PUSH closed 1H candle
            self.h1_candles.append(self.cur_h1.copy())
            
            # RESET FOR NEW BLOCK
            self.cur_h1 = self._new_candle(price_open, price_high, price_low, price_close, current_time)
            self.cur_h1['high_idx'] = self.bar_count
            self.h1_cur_high = price_high
            self.h1_cur_high_idx = self.bar_count

        # === STEP 3 CSD LOGIC (Runs EVERY 1m Bar - EXACT from Pine) ===
        # Pine: The CSD detection runs for ALL bars, but entry only triggers when currentStep == 2
        self._process_csd_bar(price_open, price_high, price_low, price_close)
            
        # Track Setup Candles (for visualization)
        if self.current_step > 0:
            self._record_setup_candle(price_open, price_high, price_low, price_close)


    # ==========================
    # LOGIC HELPERS
    # ==========================
    
    def _new_candle(self, o, h, l, c, t):
        return {'open': o, 'high': h, 'low': l, 'close': c, 'start_time': t, 'high_idx': 0}
    
    def _update_candle(self, candle, h, l, c, bar_idx):
        if h > candle['high']:
            candle['high'] = h
            candle['high_idx'] = bar_idx
        candle['low'] = min(candle['low'], l)
        candle['close'] = c
        
    def _is_new_period(self, current_time, start_time, period_minutes):
        """Check if we've crossed into a new period boundary."""
        if current_time.hour != start_time.hour:
            return True
        cur_period = current_time.minute // period_minutes
        start_period = start_time.minute // period_minutes
        return cur_period != start_period

    def _check_step2_displacement(self):
        """
        Step 2: Displacement (15m)
        EXACT LOGIC FROM PINE SCRIPT:
        
        isRefHigh() =>
            int refIdx = minGapCandles + 1  // e.g., 3
            high[refIdx] > high[refIdx - 1] and high[refIdx] > high[refIdx - 2]
        
        checkDisplacement() =>
            refHighPrice = high[refIdx]
            refBodySize = getBody(refIdx)
            dispBodySize = getBody(0)  // current candle
            isBullish = close > open
            closesAboveRef = close > refHighPrice
            bodyIsLargeEnough = dispBodySize >= refBodySize * bodyMultiplier
        """
        if self.current_step != 1:
            return
            
        # Need at least minGapCandles + 2 candles
        # refIdx = minGapCandles + 1 = 3 (e.g., when minGapCandles=2)
        # We need indices: 0 (current), 1, 2, 3 (refIdx)
        ref_idx = self.min_gap_candles + 1  # e.g., 3
        
        if len(self.m15_candles) < ref_idx + 1:
            return
            
        # Pine indexing: [0] = current, [1] = 1 bar ago, etc.
        # Python list: [-1] = last/current, [-2] = 1 bar ago, etc.
        # Mapping: Pine [n] -> Python [-(n+1)]
        
        candidate = self.m15_candles[-1]  # Current/displacement candidate (Pine [0])
        
        ref_candle = self.m15_candles[-(ref_idx + 1)]   # Pine's [refIdx]
        check1 = self.m15_candles[-(ref_idx)]          # Pine's [refIdx - 1]
        check2 = self.m15_candles[-(ref_idx - 1)]      # Pine's [refIdx - 2]
        
        # isRefHigh: high[refIdx] > high[refIdx-1] and high[refIdx] > high[refIdx-2]
        is_ref_high = (ref_candle['high'] > check1['high']) and (ref_candle['high'] > check2['high'])
        
        if not is_ref_high:
            return
            
        # Check Displacement Conditions
        ref_high_price = ref_candle['high']
        ref_body = abs(ref_candle['close'] - ref_candle['open'])
        
        disp_body = abs(candidate['close'] - candidate['open'])
        is_bullish = candidate['close'] > candidate['open']
        closes_above = candidate['close'] > ref_high_price
        body_large = disp_body >= (ref_body * self.body_multiplier)
        
        if is_bullish and closes_above and body_large:
            self.current_step = 2
            self.step2_ref_high = ref_high_price
            self.step2_m15_period = self.m15_period_count  # Track 15m period for entry guard
            self._add_setup_step(2, "Displacement", f"Close: {candidate['close']:.2f} > Ref: {ref_high_price:.2f}")


    def _process_csd_bar(self, open_p, high_p, low_p, close_p):
        """
        Step 3: CSD (1m) - EXACT LOGIC FROM PINE SCRIPT
        
        This runs EVERY 1m bar (like Pine's intrabar loop).
        The CSD state machine runs continuously, but entry only triggers when currentStep == 2.
        
        STEP 1: FIND ANCHOR (Green -> Red transition)
            is_red = bar_close < bar_open
            prev_is_green = prev_close > prev_open
            anchor_found = is_red and prev_is_green
            if anchor_found:
                potential_ref_level := bar_open
        
        STEP 2: CHECK FOR SWEEP
            is_sweeping = bar_low < prev_low
            if is_sweeping and not na(potential_ref_level):
                liquidity_sweep_event := true
                active_ref_level := potential_ref_level
        
        STEP 3: CSD TRIGGER
            if liquidity_sweep_event and not na(active_ref_level):
                if bar_close > active_ref_level:
                    if currentStep == 2:
                        step3Signal := true  # ONLY trigger entry in Step 2!
                    # Reset regardless
                    liquidity_sweep_event := false
                    active_ref_level := na
        """
        
        # Need previous bar data
        if self.csd_prev_close is None:
            self.csd_prev_close = close_p
            self.csd_prev_open = open_p
            self.csd_prev_low = low_p
            return
            
        # STEP 1: FIND ANCHOR (Green -> Red transition)
        is_red = close_p < open_p
        prev_is_green = self.csd_prev_close > self.csd_prev_open
        
        if is_red and prev_is_green:
            self.csd_potential_ref = open_p  # Open of the Red bar
            
        # STEP 2: CHECK FOR SWEEP
        is_sweeping = low_p < self.csd_prev_low
        
        if is_sweeping and self.csd_potential_ref is not None:
            self.csd_sweep_event = True
            self.csd_active_ref = self.csd_potential_ref
            
        # STEP 3: CSD TRIGGER
        if self.csd_sweep_event and self.csd_active_ref is not None:
            if close_p > self.csd_active_ref:
                # Pine: Only register entry if currentStep == 2 AND bar_index > step2BarIndex
                # Using 15m period count for exact Pine match: m15_period_count > step2_m15_period
                if (self.current_step == 2 and 
                    self.step2_m15_period is not None and 
                    self.m15_period_count > self.step2_m15_period):
                    self._execute_entry(close_p, low_p)
                
                # Reset CSD detection state REGARDLESS (Pine does this too)
                self.csd_sweep_event = False
                self.csd_active_ref = None
                
        # Store previous bar data for next iteration
        self.csd_prev_close = close_p
        self.csd_prev_open = open_p
        self.csd_prev_low = low_p
        
    def _execute_entry(self, price, low_ref):
        """Execute trade entry with ATR-based SL/TP."""
        # Pine: if strategy.position_size == 0
        if self.position.size != 0:
            return  # Already in a position
        
        # Use RMA-based ATR (matches Pine's ta.atr)
        atr = self.atr_rma
        
        if atr is None or atr <= 0:
            return  # Not enough data
            
        # Pine: atrSL = atrValue * atrMultiplier
        atr_sl = atr * self.atr_multiplier
        stop_loss = price - atr_sl
        risk = atr_sl
        take_profit = price + (risk * self.risk_reward)
        
        # Place Trade
        self.buy(sl=stop_loss, tp=take_profit)
        
        # Visualization
        self._add_setup_step(3, "CSD Entry", f"Entry: {price:.2f}, SL: {stop_loss:.2f}, TP: {take_profit:.2f}")
        self._save_setup_to_history(price, stop_loss, take_profit, 'long')
        
        # Reset State - Pine: currentStep := 0
        self.current_step = 0
        self.step1_swing_high = None
        self.step2_m15_period = None
        
        # Note: CSD state is reset in the trigger block (sweep_event and active_ref)
        # Reset potential_ref too for clean state
        self.csd_potential_ref = None

    def _update_atr_rma(self):
        """
        Update ATR using RMA (Wilder's smoothed moving average) - EXACT Pine ta.atr match.
        
        Pine's ta.atr uses RMA, which is defined as:
        RMA = (prev_RMA * (length - 1) + value) / length
        
        Or equivalently:
        RMA = prev_RMA + (value - prev_RMA) / length
        """
        if len(self.m15_candles) < 2:
            return
            
        # Calculate current True Range
        c = self.m15_candles[-1]
        prev = self.m15_candles[-2]
        
        hl = c['high'] - c['low']
        hc = abs(c['high'] - prev['close'])
        lc = abs(c['low'] - prev['close'])
        tr = max(hl, hc, lc)
        
        if self.atr_rma is None:
            # Initialize with SMA of first atr_length TRs
            if len(self.m15_candles) >= self.atr_length + 1:
                trs = []
                for i in range(1, self.atr_length + 1):
                    c_i = self.m15_candles[-i]
                    prev_i = self.m15_candles[-(i+1)]
                    hl_i = c_i['high'] - c_i['low']
                    hc_i = abs(c_i['high'] - prev_i['close'])
                    lc_i = abs(c_i['low'] - prev_i['close'])
                    trs.append(max(hl_i, hc_i, lc_i))
                self.atr_rma = sum(trs) / len(trs)
        else:
            # RMA update: RMA = prev_RMA + (TR - prev_RMA) / length
            self.atr_rma = self.atr_rma + (tr - self.atr_rma) / self.atr_length

    # ==========================
    # VISUALIZATION HELPERS
    # ==========================
    def _start_setup_tracking(self, info):
        self.setup_start_index = self.bar_count
        self.setup_candles = []
        self.current_setup_info = {'step1_bias': info}
        
    def _add_setup_step(self, step_num, name, info):
        key = f"step{step_num}_{name.lower()}"
        self.current_setup_info[key] = info
        
    def _record_setup_candle(self, o, h, l, c):
        self.setup_candles.append({
            'open': float(o), 'high': float(h), 'low': float(l), 'close': float(c),
            'bar_index': len(self.setup_candles)
        })
        
    def _save_setup_to_history(self, entry, sl, tp, direction):
        steps = []
        
        if 'step1_bias' in self.current_setup_info:
            steps.append({
                'step': 1, 
                'name': 'Bias', 
                'bar_index': 0, 
                'info': self.current_setup_info['step1_bias'],
                'type': 'bias'
            })
            
        if 'step2_displacement' in self.current_setup_info:
            steps.append({
                'step': 2, 
                'name': 'Displacement', 
                'bar_index': max(0, len(self.setup_candles)-5), 
                'info': self.current_setup_info['step2_displacement'],
                'type': 'displacement'
            })
            
        steps.append({
            'step': 3, 
            'name': 'Entry', 
            'bar_index': len(self.setup_candles)-1, 
            'info': f"Entry {entry:.2f}",
            'type': 'entry',
            'entry_price': float(entry),
            'sl': float(sl),
            'tp': float(tp)
        })
        
        trade_setup = {
            'direction': direction,
            'entry_price': float(entry),
            'sl': float(sl),
            'tp': float(tp),
            'candles': self.setup_candles[-50:] if len(self.setup_candles) > 50 else self.setup_candles,
            'steps': steps,
            'trade_number': len(self.trade_setups) + 1
        }
        self.trade_setups.append(trade_setup)

# Alias for backtesting framework
UserStrategy = ICTSequentialStrategy
