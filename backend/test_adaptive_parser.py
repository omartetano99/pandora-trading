#!/usr/bin/env python3
"""
Quick test script to verify the adaptive strategy parser works correctly.
"""
import sys
sys.path.insert(0, '/Volumes/ExternalSSD/aicoding/trader-windsurf/backend')

from app.strategy_runner import execute_strategy, analyze_strategy_code
import pandas as pd
import numpy as np

# Create sample market data
np.random.seed(42)
dates = pd.date_range(start='2023-01-01', periods=100, freq='D')
data = pd.DataFrame({
    'date': dates,
    'open': 100 + np.random.randn(100).cumsum(),
    'high': 102 + np.random.randn(100).cumsum(),
    'low': 98 + np.random.randn(100).cumsum(),
    'close': 100 + np.random.randn(100).cumsum(),
    'volume': np.random.randint(1000, 10000, 100)
})

print("=" * 80)
print("ADAPTIVE STRATEGY PARSER - VERIFICATION TESTS")
print("=" * 80)

# Test 1: Standard format (backwards compatibility)
print("\n[TEST 1] Standard UserStrategy format (backwards compatibility)")
print("-" * 80)
strategy1 = '''
class UserStrategy(Strategy):
    n1 = 10
    n2 = 20
    
    def init(self):
        close = self.data.Close
        self.sma1 = self.I(lambda x: pd.Series(x).rolling(self.n1).mean(), close)
        self.sma2 = self.I(lambda x: pd.Series(x).rolling(self.n2).mean(), close)
    
    def next(self):
        if crossover(self.sma1, self.sma2):
            self.buy()
        elif crossover(self.sma2, self.sma1):
            if self.position:
                self.position.close()
'''

result1 = execute_strategy(strategy1, data)
if result1['success']:
    print("✅ SUCCESS - Standard format works!")
    print(f"   Strategy: {result1.get('strategy_info', {}).get('class_name', 'UserStrategy')}")
    print(f"   Trades: {result1['metrics']['total_trades']}")
    if 'warnings' in result1:
        print(f"   Warnings: {result1['warnings']}")
else:
    print("❌ FAILED")
    print(f"   Error: {result1.get('error')}")
    if 'suggestions' in result1:
        for suggestion in result1['suggestions']:
            print(f"   {suggestion}")

# Test 2: Custom class name
print("\n[TEST 2] Custom class name (MyStrategy)")
print("-" * 80)
strategy2 = '''
class MyStrategy(Strategy):
    def init(self):
        self.sma = self.I(lambda x: pd.Series(x).rolling(20).mean(), self.data.Close)
    
    def next(self):
        if self.data.Close[-1] > self.sma[-1]:
            if not self.position:
                self.buy()
        else:
            if self.position:
                self.position.close()
'''

result2 = execute_strategy(strategy2, data)
if result2['success']:
    print("✅ SUCCESS - Custom class name detected!")
    print(f"   Strategy: {result2.get('strategy_info', {}).get('class_name', 'Unknown')}")
    print(f"   Trades: {result2['metrics']['total_trades']}")
else:
    print("❌ FAILED")
    print(f"   Error: {result2.get('error')}")

# Test 3: No explicit imports
print("\n[TEST 3] No explicit imports (namespace injection)")
print("-" * 80)
strategy3 = '''
class TrendFollower(Strategy):
    period = 20
    
    def init(self):
        self.sma = self.I(lambda x: pd.Series(x).rolling(self.period).mean(), self.data.Close)
    
    def next(self):
        if self.data.Close[-1] > self.sma[-1]:
            if not self.position:
                self.buy()
        elif self.position:
            self.position.close()
'''

result3 = execute_strategy(strategy3, data)
if result3['success']:
    print("✅ SUCCESS - Works without explicit imports!")
    print(f"   Strategy: {result3.get('strategy_info', {}).get('class_name', 'Unknown')}")
    print(f"   Trades: {result3['metrics']['total_trades']}")
else:
    print("❌ FAILED")
    print(f"   Error: {result3.get('error')}")

# Test 4: Missing next() method (should fail gracefully)
print("\n[TEST 4] Missing next() method (validation test)")
print("-" * 80)
strategy4 = '''
class BrokenStrategy(Strategy):
    def init(self):
        self.sma = self.I(lambda x: pd.Series(x).rolling(20).mean(), self.data.Close)
'''

result4 = execute_strategy(strategy4, data)
if not result4['success']:
    print("✅ VALIDATION WORKS - Detected missing next() method!")
    print(f"   Error: {result4.get('error')}")
    if 'suggestions' in result4:
        print("   Suggestions provided:")
        for i, suggestion in enumerate(result4['suggestions'][:3], 1):
            print(f"   {i}. {suggestion}")
else:
    print("❌ VALIDATION FAILED - Should have detected missing next()")

# Test 5: No init() method (should work with warning)
print("\n[TEST 5] No init() method (should work with warning)")
print("-" * 80)
strategy5 = '''
class SimpleStrategy(Strategy):
    def next(self):
        if self.data.Close[-1] > self.data.Close[-2]:
            if not self.position:
                self.buy()
        else:
            if self.position:
                self.position.close()
'''

result5 = execute_strategy(strategy5, data)
if result5['success']:
    print("✅ SUCCESS - Works without init()!")
    print(f"   Strategy: {result5.get('strategy_info', {}).get('class_name', 'Unknown')}")
    print(f"   Trades: {result5['metrics']['total_trades']}")
    if 'warnings' in result5:
        print(f"   Warnings: Yes ({len(result5['warnings'])} warnings)")
else:
    print("❌ FAILED")
    print(f"   Error: {result5.get('error')}")

# Code Analysis Test
print("\n[CODE ANALYSIS TEST] Analyzing strategy code")
print("-" * 80)
analysis = analyze_strategy_code(strategy1)
print(f"Classes found: {analysis['class_names']}")
print(f"Has init(): {analysis['has_init']}")
print(f"Has next(): {analysis['has_next']}")
print(f"Uses pandas: {analysis['uses_pandas']}")

print("\n" + "=" * 80)
print("VERIFICATION COMPLETE!")
print("=" * 80)
