const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface Trade {
  entry_time: number;
  exit_time: number;
  entry_price: number;
  exit_price: number;
  size: number;
  pnl: number;
  return_pct: number;
  side: 'long' | 'short';
}

export interface EquityPoint {
  time: number;
  equity: number;
}

export interface Metrics {
  net_profit: number;
  net_profit_pct: number;
  win_rate: number;
  max_drawdown: number;
  max_drawdown_pct: number;
  sharpe_ratio: number;
  profit_factor: number;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  avg_trade_return: number;
  best_trade: number;
  worst_trade: number;
  avg_trade_duration: string;
  exposure_time: number;
}

// Trade setup visualization types
export interface SetupCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  bar_index: number;
}

export interface TradeStep {
  step: number;
  name: string;
  bar_index: number;
  info: string;
  type: 'bias' | 'displacement' | 'retracement' | 'bos' | 'csid' | 'entry';
  shorty?: number;
  entry_price?: number;
  sl?: number;
  tp?: number;
}

export interface TradeSetup {
  direction: 'long' | 'short';
  entry_price: number;
  sl: number;
  tp: number;
  risk: number;
  candles: SetupCandle[];
  steps: TradeStep[];
  trade_number: number;
}

// Strategy parameter for control panel
export interface StrategyParameter {
  name: string;
  value: number | string | boolean;
  type: 'int' | 'float' | 'bool' | 'str';
}

export interface BacktestRequest {
  strategy_code: string;
  symbol: string;
  timeframe: string;
  start_date: string;
  end_date: string;
  initial_cash?: number;
  commission?: number;
  data_source?: 'online' | 'offline';
  // Time filters
  enabled_days?: boolean[];  // [Sun, Mon, Tue, Wed, Thu, Fri, Sat]
  enabled_hours?: boolean[];  // [0, 1, 2, ..., 23] - true = enabled
  // Strategy parameter overrides
  parameters?: Record<string, number | string | boolean>;
}

export interface BacktestResponse {
  success: boolean;
  message?: string;
  candles: Candle[];
  trades: Trade[];
  equity_curve: EquityPoint[];
  metrics: Metrics | null;
  trade_setups?: TradeSetup[];  // Trade setup data for visualization
  candles_processed?: number;
  execution_time_seconds?: number;
}

export interface DataRequest {
  symbol: string;
  timeframe: string;
  start_date: string;
  end_date: string;
  data_source?: 'online' | 'offline';
  max_candles?: number;  // For lazy loading - limits returned candles
}

export interface DataResponse {
  success: boolean;
  message?: string;
  candles: Candle[];
  symbol: string;
  timeframe: string;
  has_more_before?: boolean;  // True if older candles are available
  earliest_time?: number;     // Earliest timestamp in returned data
}

export interface Symbol {
  id: string;
  name: string;
  category: string;
}

export interface Timeframe {
  id: string;
  name: string;
  minutes: number;
}

export interface SymbolsResponse {
  symbols: Symbol[];
  timeframes: Timeframe[];
}

// Offline data types
export interface OfflineSymbol {
  id: string;
  name: string;
  category: string;
  timeframes: string[];
  start_date: string | null;
  end_date: string | null;
  data_path?: string;
  timeframe_dates?: Record<string, { start: string; end: string }>;
}

export interface OfflineSymbolsResponse {
  success: boolean;
  message?: string;
  symbols: OfflineSymbol[];
}

export async function fetchSymbols(): Promise<SymbolsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/symbols`);
  if (!response.ok) {
    throw new Error('Failed to fetch symbols');
  }
  return response.json();
}

export async function fetchMarketData(request: DataRequest): Promise<DataResponse> {
  const response = await fetch(`${API_BASE_URL}/api/data`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error('Failed to fetch market data');
  }
  return response.json();
}

export async function runBacktest(request: BacktestRequest): Promise<BacktestResponse> {
  const response = await fetch(`${API_BASE_URL}/api/backtest`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error('Failed to run backtest');
  }
  return response.json();
}

export async function fetchStrategyTemplate(): Promise<{ template: string; description: string }> {
  const response = await fetch(`${API_BASE_URL}/api/strategy/template`);
  if (!response.ok) {
    throw new Error('Failed to fetch strategy template');
  }
  return response.json();
}

export async function fetchOfflineSymbols(): Promise<OfflineSymbolsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/offline-symbols`);
  if (!response.ok) {
    throw new Error('Failed to fetch offline symbols');
  }
  return response.json();
}

export interface StrategyAnalyzeResponse {
  success: boolean;
  parameters: StrategyParameter[];
  error?: string;
}

export async function analyzeStrategy(code: string): Promise<StrategyAnalyzeResponse> {
  const response = await fetch(`${API_BASE_URL}/api/strategy/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  });
  if (!response.ok) {
    throw new Error('Failed to analyze strategy');
  }
  return response.json();
}
