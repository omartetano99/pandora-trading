import type { Candle, Trade, EquityPoint, Metrics, TradeSetup } from './api';

// Time filters interface (duplicated here to avoid circular imports)
export interface TimeFiltersData {
  enabledDays: boolean[];  // [Sun, Mon, Tue, Wed, Thu, Fri, Sat]
  enabledHours: boolean[]; // [0, 1, 2, ..., 23]
}

export interface BacktestResult {
  id: string;
  name?: string; // Optional custom name for the backtest
  timestamp: number;
  symbol: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  strategyCode: string;
  timeFilters?: TimeFiltersData;  // Advanced time settings
  candles?: Candle[];  // Optional - not stored to save space
  trades: Trade[];
  equityCurve?: EquityPoint[];  // Optional - not stored to save space
  metrics: Metrics | null;
  tradeSetups?: TradeSetup[];  // Trade setup data for visualization
  candlesProcessed?: number;
  executionTimeSeconds?: number;
  dataSource?: 'online' | 'offline';
}

const STORAGE_KEY = 'trader_windsurf_backtests';
const MAX_STORED_BACKTESTS = 50;

export function generateBacktestId(): string {
  return `bt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function getStoredBacktests(): BacktestResult[] {
  if (typeof window === 'undefined') return [];

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return JSON.parse(stored);
  } catch (e) {
    console.error('Failed to load backtests from storage:', e);
    return [];
  }
}

export function saveBacktest(result: BacktestResult): void {
  if (typeof window === 'undefined') return;

  try {
    // Create a lightweight version without candles and equityCurve to save space
    const lightResult: BacktestResult = {
      id: result.id,
      name: result.name,
      timestamp: result.timestamp,
      symbol: result.symbol,
      timeframe: result.timeframe,
      startDate: result.startDate,
      endDate: result.endDate,
      initialCapital: result.initialCapital,
      strategyCode: result.strategyCode,
      timeFilters: result.timeFilters,  // Store time filter settings
      trades: result.trades,
      metrics: result.metrics,
      tradeSetups: result.tradeSetups,  // Store trade setup data for visualization
      candlesProcessed: result.candlesProcessed,
      executionTimeSeconds: result.executionTimeSeconds,
      dataSource: result.dataSource,
      // candles and equityCurve are NOT stored - they're large and can be regenerated
    };

    const existing = getStoredBacktests();
    const updated = [lightResult, ...existing].slice(0, MAX_STORED_BACKTESTS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save backtest to storage:', e);
    // If still failing, try to clear old backtests
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      try {
        const existing = getStoredBacktests();
        // Keep only 10 most recent backtests
        const trimmed = existing.slice(0, 10);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
        console.log('Trimmed old backtests to save space');
      } catch {
        console.error('Failed to trim backtests');
      }
    }
  }
}

export function deleteBacktest(id: string): void {
  if (typeof window === 'undefined') return;

  try {
    const existing = getStoredBacktests();
    const updated = existing.filter(bt => bt.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to delete backtest:', e);
  }
}

export function renameBacktest(id: string, newName: string): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const existing = getStoredBacktests();
    const index = existing.findIndex(bt => bt.id === id);
    if (index === -1) return false;

    existing[index].name = newName.trim() || undefined;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
    return true;
  } catch (e) {
    console.error('Failed to rename backtest:', e);
    return false;
  }
}

export function getBacktestById(id: string): BacktestResult | null {
  const backtests = getStoredBacktests();
  return backtests.find(bt => bt.id === id) || null;
}

export function clearAllBacktests(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}

export function exportBacktestAsJSON(result: BacktestResult): void {
  // Create lightweight export with only essential data
  const exportData = {
    id: result.id,
    timestamp: result.timestamp,
    symbol: result.symbol,
    timeframe: result.timeframe,
    startDate: result.startDate,
    endDate: result.endDate,
    initialCapital: result.initialCapital,
    // Include only essential strategy info (not full code)
    strategyInfo: {
      codeLength: result.strategyCode.length,
      preview: result.strategyCode.substring(0, 200) + '...'
    },
    // Core data: trades and metrics only
    trades: result.trades,
    metrics: result.metrics,
    // Summary stats
    summary: {
      totalTrades: result.trades.length,
      totalCandles: result.candles?.length ?? 0,
      dataQuality: {
        candlesIncluded: false,
        equityCurveIncluded: false,
        note: 'Lightweight export - contains only trades and metrics for easy sharing'
      }
    }
  };

  const dataStr = JSON.stringify(exportData, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `backtest_${result.symbol}_${result.timeframe}_${new Date(result.timestamp).toISOString().split('T')[0]}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportBacktestAsCSV(result: BacktestResult): void {
  const headers = ['#', 'Side', 'Entry Time', 'Entry Price', 'Exit Time', 'Exit Price', 'P&L', 'Return %'];
  const rows = result.trades.map((trade, i) => [
    i + 1,
    trade.side.toUpperCase(),
    new Date(trade.entry_time * 1000).toISOString(),
    trade.entry_price,
    new Date(trade.exit_time * 1000).toISOString(),
    trade.exit_price,
    trade.pnl.toFixed(2),
    trade.return_pct.toFixed(2)
  ]);

  const csvContent = [
    `# Backtest: ${result.symbol} ${result.timeframe}`,
    `# Period: ${result.startDate} to ${result.endDate}`,
    `# Capital: $${result.initialCapital}`,
    `# Total Trades: ${result.trades.length}`,
    `# Net Profit: $${result.metrics?.net_profit.toFixed(2) || 0}`,
    '',
    headers.join(','),
    ...rows.map(row => row.join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `backtest_${result.symbol}_${result.timeframe}_${new Date(result.timestamp).toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ==========================================
// SAVED STRATEGIES
// ==========================================

const STRATEGIES_KEY = 'trader_windsurf_strategies';
const MAX_SAVED_STRATEGIES = 20;

export interface SavedStrategy {
  id: string;
  name: string;
  code: string;
  createdAt: number;
  updatedAt: number;
}

export function generateStrategyId(): string {
  return `strat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function getSavedStrategies(): SavedStrategy[] {
  if (typeof window === 'undefined') return [];

  try {
    const stored = localStorage.getItem(STRATEGIES_KEY);
    if (!stored) return [];
    return JSON.parse(stored);
  } catch (e) {
    console.error('Failed to load strategies from storage:', e);
    return [];
  }
}

export function saveStrategy(name: string, code: string): SavedStrategy {
  const now = Date.now();
  const strategy: SavedStrategy = {
    id: generateStrategyId(),
    name: name.trim() || `Strategy ${new Date().toLocaleDateString()}`,
    code,
    createdAt: now,
    updatedAt: now,
  };

  const existing = getSavedStrategies();
  const updated = [strategy, ...existing].slice(0, MAX_SAVED_STRATEGIES);
  localStorage.setItem(STRATEGIES_KEY, JSON.stringify(updated));
  return strategy;
}

export function updateStrategy(id: string, updates: Partial<Pick<SavedStrategy, 'name' | 'code'>>): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const existing = getSavedStrategies();
    const index = existing.findIndex(s => s.id === id);
    if (index === -1) return false;

    if (updates.name !== undefined) existing[index].name = updates.name.trim();
    if (updates.code !== undefined) existing[index].code = updates.code;
    existing[index].updatedAt = Date.now();

    localStorage.setItem(STRATEGIES_KEY, JSON.stringify(existing));
    return true;
  } catch (e) {
    console.error('Failed to update strategy:', e);
    return false;
  }
}

export function deleteStrategy(id: string): void {
  if (typeof window === 'undefined') return;

  try {
    const existing = getSavedStrategies();
    const updated = existing.filter(s => s.id !== id);
    localStorage.setItem(STRATEGIES_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to delete strategy:', e);
  }
}

export function getStrategyById(id: string): SavedStrategy | null {
  const strategies = getSavedStrategies();
  return strategies.find(s => s.id === id) || null;
}
