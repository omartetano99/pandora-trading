from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import date


class BacktestRequest(BaseModel):
    strategy_code: str = Field(..., description="Python strategy code")
    symbol: str = Field(..., description="Trading symbol (XAUUSD, EURUSD)")
    timeframe: str = Field(..., description="Timeframe (1m, 5m, 15m, 1h, 4h, 1d)")
    start_date: str = Field(..., description="Start date YYYY-MM-DD")
    end_date: str = Field(..., description="End date YYYY-MM-DD")
    initial_cash: float = Field(default=10000.0, description="Initial capital")
    commission: float = Field(default=0.0002, description="Commission per trade")
    data_source: str = Field(default="online", description="Data source: 'online' or 'offline'")
    # Time filters
    enabled_days: Optional[List[bool]] = Field(default=None, description="Days enabled [Sun-Sat]")
    enabled_hours: Optional[List[bool]] = Field(default=None, description="Hours enabled [0-23]")
    # Strategy parameter overrides
    parameters: Optional[Dict[str, Any]] = Field(default=None, description="Strategy parameter overrides")


class Candle(BaseModel):
    time: int
    open: float
    high: float
    low: float
    close: float
    volume: Optional[float] = None


class Trade(BaseModel):
    entry_time: int
    exit_time: int
    entry_price: float
    exit_price: float
    size: float
    pnl: float
    return_pct: float
    side: str


class Metrics(BaseModel):
    net_profit: float
    net_profit_pct: float
    win_rate: float
    max_drawdown: float
    max_drawdown_pct: float
    sharpe_ratio: float
    profit_factor: float
    total_trades: int
    winning_trades: int
    losing_trades: int
    avg_trade_return: float
    best_trade: float
    worst_trade: float
    avg_trade_duration: str
    exposure_time: float


class EquityPoint(BaseModel):
    time: int
    equity: float


class SetupCandle(BaseModel):
    time: Optional[int] = None
    open: float
    high: float
    low: float
    close: float
    bar_index: Optional[int] = None  # Some strategies include bar_index


class TradeStep(BaseModel):
    step: int
    name: str
    type: str
    bar_index: int
    info: str
    shorty: Optional[float] = None
    entry_price: Optional[float] = None
    sl: Optional[float] = None
    tp: Optional[float] = None


class TradeSetup(BaseModel):
    trade_number: int
    direction: str
    entry_price: float
    sl: float
    tp: float
    candles: List[SetupCandle]
    steps: List[TradeStep]


class BacktestResponse(BaseModel):
    success: bool
    message: Optional[str] = None
    candles: List[Candle] = []
    trades: List[Trade] = []
    equity_curve: List[EquityPoint] = []
    metrics: Optional[Metrics] = None
    trade_setups: Optional[List[TradeSetup]] = None
    candles_processed: Optional[int] = 0
    execution_time_seconds: Optional[float] = 0.0


class DataRequest(BaseModel):
    symbol: str
    timeframe: str
    start_date: str
    end_date: str
    data_source: str = Field(default="online", description="Data source: 'online' or 'offline'")
    max_candles: Optional[int] = Field(default=None, description="Maximum candles to return (for lazy loading). Returns last N candles.")


class DataResponse(BaseModel):
    success: bool
    message: Optional[str] = None
    candles: List[Candle] = []
    symbol: str = ""
    timeframe: str = ""
    has_more_before: bool = False  # True if there are older candles available
    earliest_time: Optional[int] = None  # Earliest timestamp in returned data


class OfflineSymbol(BaseModel):
    id: str
    name: str
    category: str
    timeframes: List[str]
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    data_path: Optional[str] = None # Deprecated in favor of internal logic? Or kept for debug.
    timeframe_dates: Optional[dict] = None # { "1m": { "start": "2020-01-01", "end": "2021-01-01" }, ... }


class OfflineSymbolsResponse(BaseModel):
    success: bool
    message: Optional[str] = None
    symbols: List[OfflineSymbol] = []
