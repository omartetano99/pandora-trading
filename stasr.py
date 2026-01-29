import pandas as pd
from datetime import time

# ---------- Candle Utilities ----------
def is_bullish(candle):
    return candle['close'] > candle['open']

def is_bearish(candle):
    return candle['close'] < candle['open']

def bullish_engulfing(prev, curr):
    return (
        is_bearish(prev) and
        is_bullish(curr) and
        curr['close'] > prev['open'] and
        curr['open'] < prev['close']
    )

def bearish_engulfing(prev, curr):
    return (
        is_bullish(prev) and
        is_bearish(curr) and
        curr['close'] < prev['open'] and
        curr['open'] > prev['close']
    )

# ---------- Time Filters ----------
LONDON_OPEN = time(10, 0)
NY_OPEN = time(15, 0)

def valid_trading_time(t):
    return (
        time(9,0) <= t <= time(11,0) or
        time(14,0) <= t <= time(16,0)
    )

# ---------- Entry Logic ----------
def detect_engulfing(df):
    signals = []
    for i in range(1, len(df)):
        prev = df.iloc[i-1]
        curr = df.iloc[i]

        if bullish_engulfing(prev, curr):
            signals.append({
                "index": i,
                "type": "BUY",
                "ref_open": prev['open'],
                "ref_close": prev['close']
            })

        if bearish_engulfing(prev, curr):
            signals.append({
                "index": i,
                "type": "SELL",
                "ref_open": prev['open'],
                "ref_close": prev['close']
            })
    return signals

# ---------- Entry + SL + TP ----------
def build_trade(signal, price_touch):
    size = abs(signal['ref_close'] - signal['ref_open'])

    if signal['type'] == "SELL":
        entry = price_touch
        sl = max(signal['ref_open'], signal['ref_close'])
        tp = entry - (size * 3)

    else:
        entry = price_touch
        sl = min(signal['ref_open'], signal['ref_close'])
        tp = entry + (size * 3)

    return {
        "type": signal['type'],
        "entry": entry,
        "sl": sl,
        "tp": tp,
        "rr": 3
    }

# ---------- Example M5 Scanner ----------
def scan_m5(df_m5):
    trades = []

    signals = detect_engulfing(df_m5)

    for s in signals:
        candle_time = df_m5.iloc[s['index']]['time'].time()
        if not valid_trading_time(candle_time):
            continue

        price_touch = s['ref_open']  # touch of engulfed candle
        trade = build_trade(s, price_touch)
        trades.append(trade)

    return trades