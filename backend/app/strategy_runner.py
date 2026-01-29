import pandas as pd
import numpy as np
from backtesting import Backtest, Strategy
from backtesting.lib import crossover
from typing import Dict, Any, List, Tuple, Type, Optional
import traceback
from datetime import datetime
import ta  # Technical Analysis library
import pandas_ta as pta  # Pandas Technical Analysis library
import ast
import inspect
import re
import time

STRATEGY_TEMPLATE = '''
from backtesting import Strategy
from backtesting.lib import crossover
import pandas as pd
import numpy as np

class UserStrategy(Strategy):
    # Define parameters here
    n1 = 10
    n2 = 20
    
    def init(self):
        # Initialize indicators here
        close = self.data.Close
        self.sma1 = self.I(lambda x: pd.Series(x).rolling(self.n1).mean(), close)
        self.sma2 = self.I(lambda x: pd.Series(x).rolling(self.n2).mean(), close)
    
    def next(self):
        # Trading logic here
        if crossover(self.sma1, self.sma2):
            self.buy()
        elif crossover(self.sma2, self.sma1):
            self.sell()
'''


def analyze_strategy_code(code: str) -> Dict[str, Any]:
    """
    Analyze strategy code to understand its structure and dependencies.
    Returns a dictionary with analysis results.
    """
    analysis = {
        'imports': [],
        'class_names': [],
        'has_init': False,
        'has_next': False,
        'uses_pandas': False,
        'uses_numpy': False,
        'uses_ta': False,
        'custom_functions': [],
        'potential_issues': []
    }
    
    try:
        tree = ast.parse(code)
        
        for node in ast.walk(tree):
            # Detect imports
            if isinstance(node, ast.Import):
                for alias in node.names:
                    analysis['imports'].append(alias.name)
            elif isinstance(node, ast.ImportFrom):
                if node.module:
                    analysis['imports'].append(node.module)
            
            # Detect class definitions
            elif isinstance(node, ast.ClassDef):
                analysis['class_names'].append(node.name)
                
                # Check for init and next methods
                for item in node.body:
                    if isinstance(item, ast.FunctionDef):
                        if item.name == 'init':
                            analysis['has_init'] = True
                        elif item.name == 'next':
                            analysis['has_next'] = True
            
            # Detect function definitions (outside classes)
            elif isinstance(node, ast.FunctionDef):
                if not any(isinstance(parent, ast.ClassDef) for parent in ast.walk(tree)):
                    analysis['custom_functions'].append(node.name)
        
        # Check for library usage in code
        code_lower = code.lower()
        analysis['uses_pandas'] = 'pd.' in code or 'pandas.' in code
        analysis['uses_numpy'] = 'np.' in code or 'numpy.' in code
        analysis['uses_ta'] = 'ta.' in code or 'pta.' in code or 'pandas_ta.' in code
        
    except SyntaxError as e:
        analysis['potential_issues'].append(f"Syntax error in code: {str(e)}")
    except Exception as e:
        analysis['potential_issues'].append(f"Code analysis error: {str(e)}")
    
    return analysis


def extract_strategy_parameters(code: str) -> List[Dict[str, Any]]:
    """
    Extract class-level parameters from strategy code using AST.
    Returns a list of parameters with their names, values, and types.
    
    Looks for patterns like:
        class MyStrategy(Strategy):
            risk_reward = 1.5  # float
            atr_length = 14    # int
            use_filter = True  # bool
    """
    parameters = []
    
    try:
        tree = ast.parse(code)
        
        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef):
                # Check if this class inherits from Strategy
                is_strategy_class = any(
                    (isinstance(base, ast.Name) and base.id == 'Strategy') or
                    (isinstance(base, ast.Attribute) and base.attr == 'Strategy')
                    for base in node.bases
                )
                
                if not is_strategy_class:
                    continue
                
                # Look for class-level assignments (not inside methods)
                for item in node.body:
                    if isinstance(item, ast.Assign):
                        # Simple assignment like: n1 = 10
                        for target in item.targets:
                            if isinstance(target, ast.Name):
                                param = _extract_param_from_assign(target.id, item.value)
                                if param:
                                    parameters.append(param)
                    
                    elif isinstance(item, ast.AnnAssign) and item.target:
                        # Annotated assignment like: n1: int = 10
                        if isinstance(item.target, ast.Name) and item.value:
                            param = _extract_param_from_assign(item.target.id, item.value)
                            if param:
                                parameters.append(param)
    
    except SyntaxError:
        pass  # Invalid code, return empty list
    except Exception:
        pass  # Unexpected error, return empty list
    
    return parameters


def _extract_param_from_assign(name: str, value_node: ast.expr) -> Optional[Dict[str, Any]]:
    """
    Extract parameter info from an AST assignment value node.
    Returns None if the value is not a simple literal (int, float, bool, str).
    """
    # Skip private/internal attributes
    if name.startswith('_'):
        return None
    
    # Skip common non-parameter attributes
    skip_names = {'preferred_timeframe', 'data', 'position', 'orders', 'trades', 'equity', 'closed_trades'}
    if name in skip_names:
        return None
    
    # Extract value based on node type
    if isinstance(value_node, ast.Constant):
        value = value_node.value
        if isinstance(value, bool):
            return {'name': name, 'value': value, 'type': 'bool'}
        elif isinstance(value, int):
            return {'name': name, 'value': value, 'type': 'int'}
        elif isinstance(value, float):
            return {'name': name, 'value': value, 'type': 'float'}
        elif isinstance(value, str):
            return {'name': name, 'value': value, 'type': 'str'}
    
    # Handle legacy Num, Str, NameConstant for older Python AST
    elif isinstance(value_node, ast.Num):  # Python 3.7 compatibility
        value = value_node.n
        if isinstance(value, int):
            return {'name': name, 'value': value, 'type': 'int'}
        elif isinstance(value, float):
            return {'name': name, 'value': value, 'type': 'float'}
    
    elif isinstance(value_node, ast.NameConstant):  # Python 3.7 compatibility
        value = value_node.value
        if isinstance(value, bool):
            return {'name': name, 'value': value, 'type': 'bool'}
    
    elif isinstance(value_node, ast.Str):  # Python 3.7 compatibility
        return {'name': name, 'value': value_node.s, 'type': 'str'}
    
    return None

def find_strategy_class(namespace: Dict[str, Any], code_analysis: Dict[str, Any]) -> Tuple[Optional[str], Optional[Type[Strategy]], List[str]]:
    """
    Intelligently find a Strategy class in the namespace.
    Returns: (class_name, class_object, issues_list)
    """
    issues = []
    candidates = []
    
    # Find all classes that inherit from Strategy
    for name, obj in namespace.items():
        try:
            if isinstance(obj, type) and issubclass(obj, Strategy) and obj is not Strategy:
                candidates.append((name, obj))
        except TypeError:
            # Not a class, skip
            continue
    
    if not candidates:
        issues.append("❌ No Strategy class found in the code")
        issues.append("💡 Your code must define a class that inherits from 'Strategy'")
        issues.append("📖 Example:")
        issues.append("   class MyStrategy(Strategy):")
        issues.append("       def init(self): ...")
        issues.append("       def next(self): ...")
        return None, None, issues
    
    # If only one candidate, use it
    if len(candidates) == 1:
        name, cls = candidates[0]
        return name, cls, []
    
    # Multiple candidates - prioritize common names
    priority_names = ['UserStrategy', 'MyStrategy', 'TradingStrategy', 'Strategy']
    for priority_name in priority_names:
        for cand_name, cand_cls in candidates:
            if cand_name == priority_name:
                issues.append(f"ℹ️  Multiple Strategy classes found, using '{cand_name}'")
                return cand_name, cand_cls, issues
    
    # Use the first one and warn
    name, cls = candidates[0]
    other_names = [n for n, _ in candidates[1:]]
    issues.append(f"⚠️  Multiple Strategy classes found: {', '.join([n for n, _ in candidates])}")
    issues.append(f"ℹ️  Using '{name}' (first found)")
    issues.append(f"💡 To avoid ambiguity, use a common name like 'UserStrategy' or 'MyStrategy'")
    
    return name, cls, issues


def validate_strategy_class(strategy_class: Type[Strategy], class_name: str) -> Tuple[bool, List[str]]:
    """
    Validate that a strategy class has all required components.
    Returns: (is_valid, issues_list)
    """
    issues = []
    is_valid = True
    
    # Check for 'next' method (REQUIRED by backtesting.py)
    if not hasattr(strategy_class, 'next') or \
       (hasattr(strategy_class.next, '__isabstractmethod__') and strategy_class.next.__isabstractmethod__):
        is_valid = False
        issues.append(f"❌ CRITICAL: Strategy class '{class_name}' is missing the required 'next()' method")
        issues.append("💡 The next() method contains your trading logic and is called for each bar")
        issues.append("📖 Add this method:")
        issues.append(f"   class {class_name}(Strategy):")
        issues.append("       def next(self):")
        issues.append("           # Your trading logic here")
        issues.append("           if <condition>:")
        issues.append("               self.buy()")
    
    # Check for 'init' method (REQUIRED by backtesting.py - it's abstract)
    if not hasattr(strategy_class, 'init') or \
       (hasattr(strategy_class.init, '__isabstractmethod__') and strategy_class.init.__isabstractmethod__):
        is_valid = False
        issues.append(f"❌ CRITICAL: Strategy class '{class_name}' is missing the required 'init()' method")
        issues.append("💡 The init() method is where you set up indicators and is required by backtesting.py")
        issues.append("📖 Add this method (even if empty):")
        issues.append(f"   class {class_name}(Strategy):")
        issues.append("       def init(self):")
        issues.append("           # Initialize indicators here")
        issues.append("           pass  # Or add your indicator setup")
        return is_valid, issues
    
    # Inspect the 'next' method signature
    try:
        next_method = getattr(strategy_class, 'next')
        sig = inspect.signature(next_method)
        params = list(sig.parameters.keys())
        
        # Should only have 'self' parameter
        if len(params) > 1:
            issues.append(f"⚠️  The next() method has unexpected parameters: {params[1:]}")
            issues.append("💡 The next() method should only have 'self' as a parameter")
    except Exception as e:
        issues.append(f"⚠️  Could not inspect next() method: {str(e)}")
    
    return is_valid, issues


def build_enhanced_namespace(code_analysis: Dict[str, Any]) -> Dict[str, Any]:
    """
    Build a comprehensive namespace with all commonly needed imports.
    This allows strategies to work without explicit imports.
    """
    namespace = {
        # Core backtesting components
        'Strategy': Strategy,
        'crossover': crossover,
        'Backtest': Backtest,
        
        # Pandas (multiple aliases for flexibility)
        'pd': pd,
        'pandas': pd,
        
        # Numpy (multiple aliases)
        'np': np,
        'numpy': np,
        
        # Technical Analysis libraries
        'ta': ta,
        'pta': pta,
        'pandas_ta': pta,
        
        # Common Python modules
        'datetime': datetime,
        'timedelta': pd.Timedelta,
    }
    
    # Add math functions if numpy is used
    if code_analysis.get('uses_numpy', False):
        import math
        namespace['math'] = math
    
    return namespace


def generate_error_report(
    error: Exception,
    code_analysis: Dict[str, Any],
    namespace: Dict[str, Any],
    strategy_class_name: Optional[str] = None
) -> Dict[str, Any]:
    """
    Generate an intelligent error report with suggestions.
    """
    error_type = type(error).__name__
    error_msg = str(error)
    suggestions = []
    
    # Analyze the error and provide specific suggestions
    if 'NameError' in error_type:
        # Variable/function not found
        missing_name = error_msg.split("'")[1] if "'" in error_msg else "unknown"
        suggestions.append(f"❌ '{missing_name}' is not defined")
        
        # Common suggestions
        if missing_name in ['pd', 'pandas']:
            suggestions.append("💡 Pandas is already available, try using 'pd' directly")
        elif missing_name in ['np', 'numpy']:
            suggestions.append("💡 Numpy is already available, try using 'np' directly")
        elif missing_name in ['ta', 'pta', 'pandas_ta']:
            suggestions.append("💡 Technical analysis libraries are available: use 'ta' or 'pta'")
        else:
            suggestions.append(f"💡 Make sure '{missing_name}' is defined before using it")
            suggestions.append("📖 Available in namespace: " + ", ".join(list(namespace.keys())[:10]) + "...")
    
    elif 'AttributeError' in error_type:
        suggestions.append("❌ Attribute error - trying to access a property/method that doesn't exist")
        if 'self.data' in error_msg:
            suggestions.append("💡 Make sure you're accessing valid data columns: Open, High, Low, Close, Volume")
        elif 'self.I' in error_msg:
            suggestions.append("💡 Indicators must be created in init() using self.I()")
    
    elif 'IndexError' in error_type:
        suggestions.append("❌ Index error - trying to access data outside available range")
        suggestions.append("💡 Use negative indexing: self.data.Close[-1] for current bar")
        suggestions.append("💡 Check if you have enough data before accessing historical bars")
    
    elif 'TypeError' in error_type:
        suggestions.append("❌ Type error - incompatible data types in operation")
        suggestions.append("💡 Ensure you're using numeric types for calculations")
        suggestions.append("💡 Convert data with float() or int() if needed")
    
    elif 'SyntaxError' in error_type:
        suggestions.append("❌ Syntax error in your code")
        suggestions.append("💡 Check for:")
        suggestions.append("   - Missing colons (:) after if/for/def statements")
        suggestions.append("   - Incorrect indentation")
        suggestions.append("   - Unmatched parentheses/brackets")
    
    # Add general debugging tips
    suggestions.append("\n🔍 Debugging tips:")
    suggestions.append("   - Check that all indicators are initialized in init()")
    suggestions.append("   - Ensure trading logic in next() uses self.data correctly")
    suggestions.append("   - Verify method names: init() and next() (not __init__)")
    
    return {
        "success": False,
        "error": error_msg,
        "error_type": error_type,
        "traceback": traceback.format_exc(),
        "suggestions": suggestions,
        "code_analysis": code_analysis
    }


def prepare_dataframe_for_backtest(df: pd.DataFrame) -> pd.DataFrame:
    bt_df = df.copy()
    
    if 'date' in bt_df.columns:
        bt_df['Date'] = pd.to_datetime(bt_df['date'])
        bt_df = bt_df.set_index('Date')
    
    column_map = {
        'open': 'Open',
        'high': 'High',
        'low': 'Low',
        'close': 'Close',
        'volume': 'Volume'
    }
    bt_df = bt_df.rename(columns=column_map)
    
    required_cols = ['Open', 'High', 'Low', 'Close', 'Volume']
    for col in required_cols:
        if col not in bt_df.columns:
            if col == 'Volume':
                bt_df[col] = 0
            else:
                raise ValueError(f"Missing required column: {col}")
    
    return bt_df[required_cols]


def execute_strategy(
    strategy_code: str,
    df: pd.DataFrame,
    initial_cash: float = 10000,
    commission: float = 0.0002,
    parameters: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Execute a trading strategy with intelligent parsing and validation.
    Accepts any Python-written strategy regardless of naming conventions.
    
    Strategy classes can define these settings to suggest overrides:
    - initial_capital: Recommended starting capital
    - preferred_timeframe: Recommended timeframe (e.g., "1h", "15m")
    
    Args:
        strategy_code: The Python code containing the strategy
        df: DataFrame with OHLCV data
        initial_cash: Starting capital
        commission: Commission per trade
        parameters: Optional dict of parameter overrides (e.g., {'risk_reward': 2.0})
    """
    try:
        # Step 1: Analyze the strategy code
        code_analysis = analyze_strategy_code(strategy_code)
        
        # Check for syntax errors caught during analysis
        if code_analysis['potential_issues']:
            return {
                "success": False,
                "error": "Code analysis found issues",
                "suggestions": code_analysis['potential_issues'],
                "code_analysis": code_analysis
            }
        
        # Step 2: Prepare data
        bt_df = prepare_dataframe_for_backtest(df)
        
        # Step 3: Build enhanced namespace
        namespace = build_enhanced_namespace(code_analysis)
        
        # Step 4: Execute the strategy code
        try:
            exec(strategy_code, namespace)
        except Exception as exec_error:
            return generate_error_report(exec_error, code_analysis, namespace)
        
        # Step 5: Find the Strategy class
        class_name, StrategyClass, detection_issues = find_strategy_class(namespace, code_analysis)
        
        if StrategyClass is None:
            return {
                "success": False,
                "error": "No valid Strategy class found",
                "suggestions": detection_issues,
                "code_analysis": code_analysis
            }
        
        # Step 6: Validate the Strategy class
        is_valid, validation_issues = validate_strategy_class(StrategyClass, class_name)
        
        if not is_valid:
            return {
                "success": False,
                "error": f"Strategy class '{class_name}' validation failed",
                "suggestions": validation_issues,
                "code_analysis": code_analysis
            }
        
        # Collect all non-critical warnings
        warnings = detection_issues + validation_issues
        
        # Step 6.5: Extract strategy settings (for potential overrides)
        strategy_settings = {}
        if hasattr(StrategyClass, 'initial_capital'):
            strategy_settings['initial_capital'] = getattr(StrategyClass, 'initial_capital')
            # Use strategy's capital if it differs significantly from default
            if strategy_settings['initial_capital'] != 10000:
                initial_cash = strategy_settings['initial_capital']
                warnings.append(f"ℹ️  Using strategy's initial_capital: ${initial_cash}")
        
        if hasattr(StrategyClass, 'preferred_timeframe'):
            strategy_settings['preferred_timeframe'] = getattr(StrategyClass, 'preferred_timeframe')
            warnings.append(f"ℹ️  Strategy recommends timeframe: {strategy_settings['preferred_timeframe']}")
        
        # Step 6.6: Apply parameter overrides if provided
        if parameters:
            for param_name, param_value in parameters.items():
                if hasattr(StrategyClass, param_name):
                    old_value = getattr(StrategyClass, param_name)
                    setattr(StrategyClass, param_name, param_value)
                    warnings.append(f"📝 Parameter override: {param_name} = {param_value} (was {old_value})")
                else:
                    warnings.append(f"⚠️  Unknown parameter ignored: {param_name}")
        
        # Step 7: Run the backtest
        try:
            start_time = time.time()
            bt = Backtest(
                bt_df,
                StrategyClass,
                cash=initial_cash,
                commission=commission,
                exclusive_orders=True,
                trade_on_close=True,
                margin=0.1  # 10x leverage (realistic for forex/crypto trading)
            )
            
            stats = bt.run()
            
            # Step 8: Parse results
            results = parse_backtest_results(stats, bt_df, initial_cash)
            
            # Add warnings if any
            if warnings:
                results['warnings'] = warnings
            
            # Add metadata about the strategy
            results['strategy_info'] = {
                'class_name': class_name,
                'has_init': code_analysis['has_init'],
                'has_next': code_analysis['has_next'],
                'custom_functions': code_analysis['custom_functions'],
                'settings': strategy_settings
            }
            
            # Step 9: Extract trade_setups if available (for visualization)
            try:
                strategy_instance = stats._strategy
                if hasattr(strategy_instance, 'trade_setups'):
                    results['trade_setups'] = strategy_instance.trade_setups
            except Exception:
                # Silently ignore if we can't extract trade setups
                pass
            
            execution_time = time.time() - start_time
            results['candles_processed'] = len(bt_df)
            results['execution_time_seconds'] = round(execution_time, 2)
            
            return results
            
        except Exception as backtest_error:
            return generate_error_report(backtest_error, code_analysis, namespace, class_name)
        
    except Exception as e:
        # Catch-all for unexpected errors
        return {
            "success": False,
            "error": str(e),
            "error_type": type(e).__name__,
            "traceback": traceback.format_exc(),
            "suggestions": [
                "❌ Unexpected error occurred",
                "💡 Please check your strategy code for issues",
                "💡 Ensure your code follows Python syntax",
                "📖 Contact support if the issue persists"
            ]
        }


def parse_backtest_results(stats, df: pd.DataFrame, initial_cash: float = 10000) -> Dict[str, Any]:
    
    def to_utc_timestamp(dt) -> int:
        """Convert datetime to UTC timestamp consistently."""
        if pd.isna(dt) or dt is None:
            return 0
        # Handle pandas Timestamp with timezone
        if hasattr(dt, 'tz') and dt.tz is not None:
            dt = dt.tz_convert('UTC')
        # Handle standard datetime with tzinfo
        elif hasattr(dt, 'tzinfo') and dt.tzinfo is not None:
            dt = dt.astimezone(pd.Timestamp.now('UTC').tz)
        return int(dt.timestamp())
    
    trades = []
    if hasattr(stats, '_trades') and stats._trades is not None and len(stats._trades) > 0:
        for _, trade in stats._trades.iterrows():
            entry_time = to_utc_timestamp(trade['EntryTime'])
            exit_time = to_utc_timestamp(trade['ExitTime'])
            
            trades.append({
                "entry_time": entry_time,
                "exit_time": exit_time,
                "entry_price": round(float(trade['EntryPrice']), 5),
                "exit_price": round(float(trade['ExitPrice']), 5),
                "size": float(trade['Size']),
                "pnl": round(float(trade['PnL']), 2),
                "return_pct": round(float(trade['ReturnPct']) * 100, 2),
                "side": "long" if trade['Size'] > 0 else "short"
            })
    
    equity_curve = []
    if hasattr(stats, '_equity_curve') and stats._equity_curve is not None:
        eq = stats._equity_curve
        for idx, row in eq.iterrows():
            timestamp = to_utc_timestamp(idx)
            equity_curve.append({
                "time": timestamp,
                "equity": round(float(row['Equity']), 2)
            })
    
    def safe_float(val, default=0.0):
        if pd.isna(val) or val is None:
            return default
        return float(val)
    
    def format_duration(td):
        if pd.isna(td) or td is None:
            return "0:00:00"
        total_seconds = int(td.total_seconds())
        hours, remainder = divmod(total_seconds, 3600)
        minutes, seconds = divmod(remainder, 60)
        return f"{hours}:{minutes:02d}:{seconds:02d}"
    
    # Calculate metrics directly from trades for accuracy
    total_profit = 0.0
    total_loss = 0.0
    winning_count = 0
    losing_count = 0
    total_pnl = 0.0
    
    # Calculate from actual trades
    if trades:
        for trade in trades:
            pnl = trade['pnl']
            total_pnl += pnl
            if pnl > 0:
                total_profit += pnl
                winning_count += 1
            elif pnl < 0:
                total_loss += abs(pnl)
                losing_count += 1
    
    # Calculate profit factor correctly
    if total_loss > 0:
        calculated_profit_factor = total_profit / total_loss
    else:
        calculated_profit_factor = 0.0 if total_profit == 0 else float('inf')
    
    # Use actual trade count (includes break-even trades)
    total_trades_count = len(trades)
    calculated_win_rate = (winning_count / total_trades_count * 100) if total_trades_count > 0 else 0.0
    
    metrics = {
        "net_profit": round(total_pnl, 2),  # Use actual sum of trade P&Ls
        "net_profit_pct": round((total_pnl / initial_cash) * 100, 2),  # Calculate from actual P&L
        "win_rate": round(calculated_win_rate, 2),  # Use calculated win rate
        "max_drawdown": round(safe_float(stats.get('Max. Drawdown [$]', 0)), 2),
        "max_drawdown_pct": round(abs(safe_float(stats.get('Max. Drawdown [%]', 0))), 2),
        "sharpe_ratio": round(safe_float(stats.get('Sharpe Ratio', 0)), 2),
        "profit_factor": round(calculated_profit_factor, 2),  # Use our calculated value
        "total_trades": total_trades_count,  # Use actual count
        "winning_trades": winning_count,  # Use actual count
        "losing_trades": losing_count,  # Use actual count
        "avg_trade_return": round(safe_float(stats.get('Avg. Trade [%]', 0)), 2),
        "best_trade": round(safe_float(stats.get('Best Trade [%]', 0)), 2),
        "worst_trade": round(safe_float(stats.get('Worst Trade [%]', 0)), 2),
        "avg_trade_duration": format_duration(stats.get('Avg. Trade Duration')),
        "exposure_time": round(safe_float(stats.get('Exposure Time [%]', 0)), 2)
    }
    
    return {
        "success": True,
        "trades": trades,
        "equity_curve": equity_curve,
        "metrics": metrics
    }


def get_default_strategy() -> str:
    return STRATEGY_TEMPLATE
