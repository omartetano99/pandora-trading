"""
ICT 7-Step Multi-Timeframe Strategy (with Trade Setup Data Export)
===================================================================

This strategy implements the COMPLETE ICT approach with ALL 7 steps
and exports trade setup data for visualization in the frontend.

Trade setups are stored in `self.trade_setups` and can be accessed
after the backtest completes to visualize each trade's formation.
"""

from backtesting import Strategy
from backtesting.lib import crossover
import pandas as pd
import numpy as np


# =============================================================================
# HELPER FUNCTIONS
# =============================================================================

def calculate_atr(high, low, close, period=14):
    """Calculate Average True Range"""
    high_s = pd.Series(high)
    low_s = pd.Series(low)
    close_s = pd.Series(close)
    
    tr1 = high_s - low_s
    tr2 = abs(high_s - close_s.shift(1))
    tr3 = abs(low_s - close_s.shift(1))
    
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    atr = tr.rolling(window=period).mean()
    
    return atr


def find_swing_high(high, left_bars=5, right_bars=5):
    """Find swing highs - returns value at swing points, NaN elsewhere."""
    high_s = pd.Series(high)
    n = len(high_s)
    result = pd.Series(index=range(n), dtype=float)
    result[:] = np.nan
    
    for i in range(left_bars, n - right_bars):
        is_swing = True
        current_high = high_s.iloc[i]
        
        for j in range(1, left_bars + 1):
            if high_s.iloc[i - j] > current_high:
                is_swing = False
                break
        
        if is_swing:
            for j in range(1, right_bars + 1):
                if high_s.iloc[i + j] >= current_high:
                    is_swing = False
                    break
        
        if is_swing:
            result.iloc[i] = current_high
    
    return result


def find_swing_low(low, left_bars=5, right_bars=5):
    """Find swing lows - returns value at swing points, NaN elsewhere."""
    low_s = pd.Series(low)
    n = len(low_s)
    result = pd.Series(index=range(n), dtype=float)
    result[:] = np.nan
    
    for i in range(left_bars, n - right_bars):
        is_swing = True
        current_low = low_s.iloc[i]
        
        for j in range(1, left_bars + 1):
            if low_s.iloc[i - j] < current_low:
                is_swing = False
                break
        
        if is_swing:
            for j in range(1, right_bars + 1):
                if low_s.iloc[i + j] <= current_low:
                    is_swing = False
                    break
        
        if is_swing:
            result.iloc[i] = current_low
    
    return result


def get_1h_high(high_15m):
    """Aggregate 15M highs to 1H highs"""
    high_s = pd.Series(high_15m)
    n = len(high_s)
    result = pd.Series(index=range(n), dtype=float)
    
    for i in range(n):
        period_start = (i // 4) * 4
        period_end = min(period_start + 4, n)
        result.iloc[i] = high_s.iloc[period_start:period_end].max()
    
    return result


def get_1h_low(low_15m):
    """Aggregate 15M lows to 1H lows"""
    low_s = pd.Series(low_15m)
    n = len(low_s)
    result = pd.Series(index=range(n), dtype=float)
    
    for i in range(n):
        period_start = (i // 4) * 4
        period_end = min(period_start + 4, n)
        result.iloc[i] = low_s.iloc[period_start:period_end].min()
    
    return result


def get_1h_close(close_15m):
    """Get 1H close"""
    close_s = pd.Series(close_15m)
    n = len(close_s)
    result = pd.Series(index=range(n), dtype=float)
    
    for i in range(n):
        period_start = (i // 4) * 4
        period_end = min(period_start + 4, n)
        result.iloc[i] = close_s.iloc[period_end - 1]
    
    return result


class ICTStrategy(Strategy):
    """
    ICT 7-Step Multi-Timeframe Strategy
    
    MUST BE RUN ON 15M TIMEFRAME.
    Internally aggregates to 1H for bias calculation.
    
    Trade setup data is stored in self.trade_setups for frontend visualization.
    """
    
    # ===== STRATEGY SETTINGS =====
    preferred_timeframe = "15m"
    initial_capital = 10000
    
    # ===== DEBUG MODE =====
    debug_mode = True
    
    # ===== PARAMETERS =====
    swing_length_1h = 3
    swing_length_15m = 3
    atr_period = 14
    atr_multiplier = 2.0
    reward_ratio = 1.5
    displacement_multiplier = 2.0
    max_bars_after_displacement = 30
    
    def init(self):
        """Initialize all indicators"""
        
        # ===============================
        # TRADE SETUPS - for frontend visualization
        # ===============================
        self.trade_setups = []  # List of trade setup data for visualization
        self.setup_candles = []  # Current setup candles
        self.setup_start_bar = None
        self.current_setup = {}  # Current setup step info
        self.step_bars = {}  # Bar index for each step
        
        # ===============================
        # 15M INDICATORS
        # ===============================
        self.atr = self.I(
            calculate_atr,
            self.data.High,
            self.data.Low,
            self.data.Close,
            self.atr_period
        )
        
        self.swing_high_15m = self.I(
            find_swing_high,
            self.data.High,
            self.swing_length_15m,
            self.swing_length_15m
        )
        
        self.swing_low_15m = self.I(
            find_swing_low,
            self.data.Low,
            self.swing_length_15m,
            self.swing_length_15m
        )
        
        # ===============================
        # 1H AGGREGATED INDICATORS
        # ===============================
        self.h1_high = self.I(get_1h_high, self.data.High)
        self.h1_low = self.I(get_1h_low, self.data.Low)
        self.h1_close = self.I(get_1h_close, self.data.Close)
        
        bars_for_1h_swing = self.swing_length_1h * 4
        self.swing_high_1h = self.I(
            find_swing_high,
            self.h1_high,
            bars_for_1h_swing,
            bars_for_1h_swing
        )
        
        self.swing_low_1h = self.I(
            find_swing_low,
            self.h1_low,
            bars_for_1h_swing,
            bars_for_1h_swing
        )
        
        # ===============================
        # STATE VARIABLES
        # ===============================
        self.current_bias = None
        self.shorty_high = None
        self.shorty_low = None
        self.displacement_occurred = False
        self.displacement_bar = None
        self.displacement_direction = None
        self.retracement_occurred = False
        self.bos_occurred = False
        self.consec_bullish = 0
        self.consec_bearish = 0
        self.last_swing_high_1h = None
        self.last_swing_low_1h = None
        self.bar_index = 0
    
    def reset_setup(self):
        """Reset setup state"""
        self.displacement_occurred = False
        self.displacement_bar = None
        self.displacement_direction = None
        self.retracement_occurred = False
        self.bos_occurred = False
        self.current_setup = {}
        self.setup_candles = []
        self.setup_start_bar = None
        self.step_bars = {}
    
    def record_candle(self):
        """Record current candle"""
        if self.setup_start_bar is not None:
            self.setup_candles.append({
                'open': float(self.data.Open[-1]),
                'high': float(self.data.High[-1]),
                'low': float(self.data.Low[-1]),
                'close': float(self.data.Close[-1]),
                'bar_index': len(self.setup_candles),  # 0-indexed within setup
            })
    
    def start_setup_tracking(self):
        """Start tracking candles for setup"""
        self.setup_start_bar = self.bar_index
        self.setup_candles = []
        # Add first candle
        self.setup_candles.append({
            'open': float(self.data.Open[-1]),
            'high': float(self.data.High[-1]),
            'low': float(self.data.Low[-1]),
            'close': float(self.data.Close[-1]),
            'bar_index': 0,
        })
    
    def save_trade_setup(self, entry_price, sl, tp, direction):
        """Save trade setup data for frontend visualization"""
        # Calculate step positions (relative to start of candles array)
        steps = []
        
        # Step 1: Bias (recorded when displacement happens)
        if 'step1_bias' in self.current_setup:
            steps.append({
                'step': 1,
                'name': '1H Bias',
                'bar_index': 0,  # First bar of setup
                'info': self.current_setup['step1_bias'],
                'type': 'bias',
            })
        
        # Step 2: Displacement (first bar)
        if 'step2_displacement' in self.current_setup:
            steps.append({
                'step': 2,
                'name': 'Displacement',
                'bar_index': self.step_bars.get('displacement', 0),
                'info': self.current_setup['step2_displacement'],
                'type': 'displacement',
                'shorty': self.shorty_low if direction == 'long' else self.shorty_high,
            })
        
        # Step 3a: Retracement
        if 'step3_retracement' in self.current_setup:
            steps.append({
                'step': 3,
                'name': 'Retracement',
                'bar_index': self.step_bars.get('retracement', 0),
                'info': self.current_setup['step3_retracement'],
                'type': 'retracement',
            })
        
        # Step 3b: BOS
        if 'step3_bos' in self.current_setup:
            steps.append({
                'step': 3,
                'name': 'BOS',
                'bar_index': self.step_bars.get('bos', 0),
                'info': self.current_setup['step3_bos'],
                'type': 'bos',
            })
        
        # Step 4: CSID
        if 'step4_csid' in self.current_setup:
            steps.append({
                'step': 4,
                'name': 'CSID',
                'bar_index': len(self.setup_candles) - 1,  # Last bar
                'info': self.current_setup['step4_csid'],
                'type': 'csid',
            })
        
        # Step 5: Entry (last bar)
        steps.append({
            'step': 5,
            'name': 'Entry',
            'bar_index': len(self.setup_candles) - 1,
            'info': f"{direction.upper()} @ {entry_price:.2f}",
            'type': 'entry',
            'entry_price': float(entry_price),
            'sl': float(sl),
            'tp': float(tp),
        })
        
        trade_setup = {
            'direction': direction,
            'entry_price': float(entry_price),
            'sl': float(sl),
            'tp': float(tp),
            'risk': float(abs(entry_price - sl)),
            'candles': self.setup_candles.copy(),
            'steps': steps,
            'trade_number': len(self.trade_setups) + 1,
        }
        
        self.trade_setups.append(trade_setup)
        
        # Debug print
        if self.debug_mode:
            print("\n" + "="*80)
            print(f"🎯 TRADE #{trade_setup['trade_number']} ENTERED: {direction.upper()}")
            print("="*80)
            print(f"  Entry: {entry_price:.2f}  |  SL: {sl:.2f}  |  TP: {tp:.2f}")
            print(f"  Candles in setup: {len(self.setup_candles)}")
            print("-"*80)
            for step in steps:
                print(f"  Step {step['step']} ({step['name']}): Bar #{step['bar_index']} - {step['info']}")
            print("="*80 + "\n")
    
    def next(self):
        """Main trading logic"""
        self.bar_index += 1
        
        min_bars = max(self.swing_length_1h * 4 * 2, self.atr_period) + 10
        if self.bar_index < min_bars:
            return
        
        # Record candle if in active setup
        if self.setup_start_bar is not None:
            self.record_candle()
        
        # =============================================
        # CURRENT BAR DATA
        # =============================================
        price_open = self.data.Open[-1]
        price_high = self.data.High[-1]
        price_low = self.data.Low[-1]
        price_close = self.data.Close[-1]
        
        candle_range = price_high - price_low
        prev_range = self.data.High[-2] - self.data.Low[-2] if len(self.data.High) > 1 else 0
        
        is_bullish = price_close > price_open
        is_bearish = price_close < price_open
        
        atr = self.atr[-1]
        if np.isnan(atr) or atr <= 0:
            return
        
        # =============================================
        # UPDATE SHORTY LEVELS
        # =============================================
        
        if not np.isnan(self.swing_high_15m[-1]):
            self.shorty_high = self.swing_high_15m[-1]
            if not self.displacement_occurred:
                self.current_setup['step2_shorty'] = f"Swing High = {self.shorty_high:.2f}"
        
        if not np.isnan(self.swing_low_15m[-1]):
            self.shorty_low = self.swing_low_15m[-1]
            if not self.displacement_occurred:
                self.current_setup['step2_shorty'] = f"Swing Low = {self.shorty_low:.2f}"
        
        # =============================================
        # STEP 1: DETERMINE 1H BIAS
        # =============================================
        
        if not np.isnan(self.swing_high_1h[-1]):
            self.last_swing_high_1h = self.swing_high_1h[-1]
        
        if not np.isnan(self.swing_low_1h[-1]):
            self.last_swing_low_1h = self.swing_low_1h[-1]
        
        h1_close = self.h1_close[-1]
        
        if self.last_swing_high_1h is not None and not np.isnan(h1_close):
            if h1_close > self.last_swing_high_1h:
                if self.current_bias != 'long':
                    self.current_bias = 'long'
                    self.reset_setup()
                    self.current_setup['step1_bias'] = f"LONG bias (1H close > swing high)"
        
        if self.last_swing_low_1h is not None and not np.isnan(h1_close):
            if h1_close < self.last_swing_low_1h:
                if self.current_bias != 'short':
                    self.current_bias = 'short'
                    self.reset_setup()
                    self.current_setup['step1_bias'] = f"SHORT bias (1H close < swing low)"
        
        # =============================================
        # STEP 2: DISPLACEMENT
        # =============================================
        
        if not self.displacement_occurred and self.current_bias is not None:
            is_displacement_size = candle_range >= prev_range * self.displacement_multiplier
            
            if is_displacement_size:
                if self.current_bias == 'long' and is_bullish and self.shorty_low is not None:
                    candle_mid = (price_high + price_low) / 2
                    tolerance = candle_range * 0.3
                    
                    shorty_in_body = (self.shorty_low >= price_low and self.shorty_low <= price_high)
                    shorty_near_mid = (self.shorty_low >= candle_mid - tolerance and
                                       self.shorty_low <= candle_mid + tolerance)
                    
                    if shorty_in_body or shorty_near_mid:
                        self.displacement_occurred = True
                        self.displacement_bar = self.bar_index
                        self.displacement_direction = 'bullish'
                        self.start_setup_tracking()
                        self.step_bars['displacement'] = 0
                        self.current_setup['step2_displacement'] = f"Bullish displacement @ {price_close:.2f}"
                
                elif self.current_bias == 'short' and is_bearish and self.shorty_high is not None:
                    candle_mid = (price_high + price_low) / 2
                    tolerance = candle_range * 0.3
                    
                    shorty_in_body = (self.shorty_high >= price_low and self.shorty_high <= price_high)
                    shorty_near_mid = (self.shorty_high >= candle_mid - tolerance and
                                       self.shorty_high <= candle_mid + tolerance)
                    
                    if shorty_in_body or shorty_near_mid:
                        self.displacement_occurred = True
                        self.displacement_bar = self.bar_index
                        self.displacement_direction = 'bearish'
                        self.start_setup_tracking()
                        self.step_bars['displacement'] = 0
                        self.current_setup['step2_displacement'] = f"Bearish displacement @ {price_close:.2f}"
        
        # =============================================
        # STEP 3: RETRACEMENT + BOS
        # =============================================
        
        if self.displacement_occurred and not self.retracement_occurred:
            if self.displacement_direction == 'bullish' and self.shorty_low is not None:
                if price_low <= self.shorty_low:
                    self.retracement_occurred = True
                    self.step_bars['retracement'] = len(self.setup_candles) - 1
                    self.current_setup['step3_retracement'] = f"Retraced to shorty"
            
            elif self.displacement_direction == 'bearish' and self.shorty_high is not None:
                if price_high >= self.shorty_high:
                    self.retracement_occurred = True
                    self.step_bars['retracement'] = len(self.setup_candles) - 1
                    self.current_setup['step3_retracement'] = f"Retraced to shorty"
        
        if self.retracement_occurred and not self.bos_occurred:
            lookback = min(5, self.bar_index)
            
            if self.displacement_direction == 'bullish':
                recent_high = max(self.data.High[-lookback:-1]) if lookback > 1 else self.data.High[-2]
                if price_close > recent_high:
                    self.bos_occurred = True
                    self.step_bars['bos'] = len(self.setup_candles) - 1
                    self.current_setup['step3_bos'] = f"BOS confirmed"
            
            elif self.displacement_direction == 'bearish':
                recent_low = min(self.data.Low[-lookback:-1]) if lookback > 1 else self.data.Low[-2]
                if price_close < recent_low:
                    self.bos_occurred = True
                    self.step_bars['bos'] = len(self.setup_candles) - 1
                    self.current_setup['step3_bos'] = f"BOS confirmed"
        
        # =============================================
        # STEP 4: CSID
        # =============================================
        
        prev_consec_bull = self.consec_bullish
        prev_consec_bear = self.consec_bearish
        
        if is_bullish:
            self.consec_bullish += 1
            self.consec_bearish = 0
        elif is_bearish:
            self.consec_bearish += 1
            self.consec_bullish = 0
        
        csid_occurred = False
        if self.bos_occurred:
            if self.displacement_direction == 'bullish':
                if prev_consec_bear >= 2 and is_bullish:
                    csid_occurred = True
                    self.current_setup['step4_csid'] = f"{prev_consec_bear} bear → bull"
            
            elif self.displacement_direction == 'bearish':
                if prev_consec_bull >= 2 and is_bearish:
                    csid_occurred = True
                    self.current_setup['step4_csid'] = f"{prev_consec_bull} bull → bear"
        
        # =============================================
        # STEPS 5, 6, 7: ENTRY
        # =============================================
        
        if csid_occurred and not self.position:
            stop_distance = atr * self.atr_multiplier
            
            if self.displacement_direction == 'bullish':
                sl = price_close - stop_distance
                tp = price_close + (stop_distance * self.reward_ratio)
                self.save_trade_setup(price_close, sl, tp, 'long')
                self.buy(sl=sl, tp=tp)
            
            elif self.displacement_direction == 'bearish':
                sl = price_close + stop_distance
                tp = price_close - (stop_distance * self.reward_ratio)
                self.save_trade_setup(price_close, sl, tp, 'short')
                self.sell(sl=sl, tp=tp)
            
            self.reset_setup()
        
        # =============================================
        # TIMEOUT
        # =============================================
        
        if self.displacement_occurred and self.displacement_bar is not None:
            if self.bar_index - self.displacement_bar > self.max_bars_after_displacement:
                self.reset_setup()


# Alias for strategy discovery
UserStrategy = ICTStrategy
