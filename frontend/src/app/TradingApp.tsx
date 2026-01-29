'use client';

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Code2, BarChart3, List, AlertCircle, Upload, Save, Trash2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Sidebar,
  ControlPanel,
  CandlestickChart,
  StrategyEditor,
  MetricsGrid,
  TradesTable,
  BacktestHistory,
  AdvancedAnalytics,
  AnalyticsPage,
  AdvancedSettings,
  TradeVisualizer,
  type TimeFilters,
} from '@/components/trading';
import type { StrategySettings } from '@/components/trading/ControlPanel';

// Parse strategy code to extract settings
function parseStrategySettings(code: string): StrategySettings | null {
  const settings: StrategySettings = {};

  // Match: initial_capital = 10000
  const capitalMatch = code.match(/initial_capital\s*=\s*(\d+(?:\.\d+)?)/i);
  if (capitalMatch) {
    settings.initial_capital = parseFloat(capitalMatch[1]);
  }

  // Match: preferred_timeframe = "1h" or preferred_timeframe = '15m'
  const tfMatch = code.match(/preferred_timeframe\s*=\s*['"]([\w]+)['"]/i);
  if (tfMatch) {
    settings.preferred_timeframe = tfMatch[1];
  }

  // Match: required_timeframes = ["1h", "15m"] or similar
  const multiTfMatch = code.match(/required_timeframes\s*=\s*\[([^\]]+)\]/i);
  if (multiTfMatch) {
    const tfsRaw = multiTfMatch[1];
    const tfs = tfsRaw.match(/['"]([\w]+)['"]/g);
    if (tfs && tfs.length > 0) {
      settings.required_timeframes = tfs.map(t => t.replace(/['"]/g, ''));
    }
  }

  return Object.keys(settings).length > 0 ? settings : null;
}
import { runBacktest, fetchMarketData, fetchOfflineSymbols, analyzeStrategy, type BacktestResponse, type Candle, type Trade, type EquityPoint, type Metrics, type TradeSetup, type OfflineSymbol, type StrategyParameter } from '@/lib/api';
import { StrategyParametersPanel } from '@/components/trading/StrategyParametersPanel';
import { type BacktestResult, type SavedStrategy } from '@/lib/storage';
import type React from 'react';

// Extended types that include Convex _id (when coming from Convex queries)
export type ConvexBacktest = BacktestResult & { _id?: string };
export type ConvexStrategy = SavedStrategy & { _id?: string };

// Props received from the auth wrapper
export interface TradingAppProps {
  // Backtest data and mutations from Convex
  backtests: ConvexBacktest[];
  onSaveBacktest: (args: Omit<BacktestResult, 'id' | 'name'> & { name?: string }) => Promise<string>;
  onRenameBacktest: (args: { id: string; name?: string }) => Promise<boolean>;
  onDeleteBacktest: (args: { id: string }) => Promise<boolean>;
  onClearAllBacktests: () => Promise<boolean>;
  // Strategy data and mutations from Convex
  strategies: ConvexStrategy[];
  onSaveStrategy: (args: { name: string; code: string }) => Promise<string>;
  onUpdateStrategy: (args: { id: string; name?: string; code?: string }) => Promise<boolean>;
  onDeleteStrategy: (args: { id: string }) => Promise<boolean>;
  // User menu component
  userMenu: React.ReactNode;
}

const DEFAULT_STRATEGY = `from backtesting import Strategy
from backtesting.lib import crossover
import pandas as pd
import numpy as np

class UserStrategy(Strategy):
    # SMA Crossover Strategy Parameters
    n1 = 10  # Fast SMA period
    n2 = 20  # Slow SMA period
    
    def init(self):
        # Calculate Simple Moving Averages
        close = self.data.Close
        self.sma_fast = self.I(lambda x: pd.Series(x).rolling(self.n1).mean(), close)
        self.sma_slow = self.I(lambda x: pd.Series(x).rolling(self.n2).mean(), close)
    
    def next(self):
        # Buy when fast SMA crosses above slow SMA
        if crossover(self.sma_fast, self.sma_slow):
            self.buy()
        # Sell when slow SMA crosses above fast SMA
        elif crossover(self.sma_slow, self.sma_fast):
            self.sell()
`;

export default function TradingApp({
  backtests: propsBacktests,
  onSaveBacktest,
  onRenameBacktest: _onRenameBacktest,
  onDeleteBacktest: _onDeleteBacktest,
  strategies: propsStrategies,
  onSaveStrategy,
  onDeleteStrategy,
  userMenu,
}: TradingAppProps) {
  const [symbol, setSymbol] = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('1h');
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 3);
    return date.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [strategyCode, setStrategyCode] = useState(DEFAULT_STRATEGY);
  const [initialCapital, setInitialCapital] = useState(10000);
  const [isLoading, setIsLoading] = useState(false);
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);  // Loading more historical data
  const [hasMoreBefore, setHasMoreBefore] = useState(false);  // More historical data available
  const [earliestTime, setEarliestTime] = useState<number | null>(null);  // Earliest candle timestamp
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'backtest' | 'history' | 'analytics' | 'candle-creator'>('backtest');

  const [candles, setCandles] = useState<Candle[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [equityCurve, setEquityCurve] = useState<EquityPoint[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [tradeSetups, setTradeSetups] = useState<TradeSetup[]>([]);
  const [backtestHistory, setBacktestHistory] = useState<BacktestResult[]>([]);
  const [timeFilters, setTimeFilters] = useState<TimeFilters>({
    enabledDays: [true, true, true, true, true, true, true],
    enabledHours: Array(24).fill(true),
  });
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // Strategy settings parsed from code (for locking UI controls)
  const [strategySettings, setStrategySettings] = useState<StrategySettings | null>(null);

  // Data source state
  const [dataSource, setDataSource] = useState<'online' | 'offline'>('online');
  const [offlineSymbols, setOfflineSymbols] = useState<OfflineSymbol[]>([]);

  // Unsaved backtest state
  const [unsavedBacktest, setUnsavedBacktest] = useState<Omit<BacktestResult, 'id' | 'name'> | null>(null);
  const [saveName, setSaveName] = useState('');

  // Saved strategies state
  const [savedStrategies, setSavedStrategies] = useState<SavedStrategy[]>([]);
  const [selectedStrategyId, setSelectedStrategyId] = useState<string | null>(null);
  const [strategyName, setStrategyName] = useState('');

  // Strategy parameters extracted from code
  const [strategyParameters, setStrategyParameters] = useState<StrategyParameter[]>([]);
  const [parameterValues, setParameterValues] = useState<Record<string, number | string | boolean>>({});

  // Sync backtest history and saved strategies from props (Convex real-time data)
  useEffect(() => {
    // Map Convex data to local state format
    setBacktestHistory(propsBacktests.map(bt => ({
      ...bt,
      id: bt._id ?? bt.id,
    })) as BacktestResult[]);
    setSavedStrategies(propsStrategies.map(s => ({
      ...s,
      id: s._id ?? s.id,
    })) as SavedStrategy[]);
  }, [propsBacktests, propsStrategies]);

  // Analyze strategy code to extract parameters
  useEffect(() => {
    const analyze = async () => {
      if (!strategyCode.trim()) {
        setStrategyParameters([]);
        setParameterValues({});
        return;
      }
      try {
        const result = await analyzeStrategy(strategyCode);
        if (result.success && result.parameters.length > 0) {
          setStrategyParameters(result.parameters);
          // Initialize parameter values with defaults
          const defaults: Record<string, number | string | boolean> = {};
          result.parameters.forEach(p => {
            defaults[p.name] = p.value;
          });
          setParameterValues(prev => {
            // Preserve existing values if they exist
            const merged = { ...defaults };
            for (const key of Object.keys(prev)) {
              if (key in merged) {
                merged[key] = prev[key];
              }
            }
            return merged;
          });
        } else {
          setStrategyParameters([]);
          setParameterValues({});
        }
      } catch (err) {
        console.error('Failed to analyze strategy:', err);
        setStrategyParameters([]);
      }
    };
    // Debounce the analysis
    const timer = setTimeout(analyze, 500);
    return () => clearTimeout(timer);
  }, [strategyCode]);

  // Load chart data when symbol, timeframe, date range, or data source changes
  useEffect(() => {
    // Skip if offline mode and current symbol not in offline list
    // This prevents the race condition when switching data sources
    if (dataSource === 'offline' && offlineSymbols.length > 0) {
      const hasSymbol = offlineSymbols.some(s => s.id === symbol);
      if (!hasSymbol) {
        console.log(`⏳ Skipping fetch: ${symbol} not in offline list`);
        return;
      }
    }

    // 6 months of 1m candles: 180 days * 24h * 60min = ~259,200 candles
    // For simplicity, use 50,000 as chunk size which covers ~35 days of 1m data
    const MAX_CANDLES = 50000;

    const loadChartData = async () => {
      console.log(`📊 Loading chart: ${symbol} | ${timeframe} | ${startDate} to ${endDate} | ${dataSource}`);
      setIsChartLoading(true);
      try {
        const response = await fetchMarketData({
          symbol,
          timeframe,
          start_date: startDate,
          end_date: endDate,
          data_source: dataSource,
          max_candles: MAX_CANDLES,
        });
        if (response.success) {
          console.log(`✅ Chart loaded: ${response.candles.length} candles (has_more=${response.has_more_before})`);
          setCandles(response.candles);
          setHasMoreBefore(response.has_more_before ?? false);
          setEarliestTime(response.earliest_time ?? null);
        } else {
          console.log(`❌ Chart load failed: ${response.message}`);
        }
      } catch (error) {
        console.error('❌ Failed to load chart data:', error);
      } finally {
        setIsChartLoading(false);
      }
    };
    loadChartData();
  }, [symbol, timeframe, startDate, endDate, dataSource, offlineSymbols]);

  // Load more historical candles (called when user scrolls to left edge)
  const loadMoreCandles = useCallback(async () => {
    if (!hasMoreBefore || isLoadingMore || !earliestTime) return;

    setIsLoadingMore(true);
    console.log(`📊 Loading more candles before ${new Date(earliestTime * 1000).toISOString()}`);

    try {
      // Calculate date 6 months before earliest time
      const earliestDate = new Date(earliestTime * 1000);
      const newEndDate = earliestDate.toISOString().split('T')[0];

      const response = await fetchMarketData({
        symbol,
        timeframe,
        start_date: startDate,
        end_date: newEndDate,
        data_source: dataSource,
        max_candles: 50000,
      });

      if (response.success && response.candles.length > 0) {
        // Prepend older candles to existing data
        setCandles(prev => {
          // Avoid duplicates by filtering based on time
          const existingTimes = new Set(prev.map(c => c.time));
          const newCandles = response.candles.filter(c => !existingTimes.has(c.time));
          console.log(`✅ Prepended ${newCandles.length} older candles`);
          return [...newCandles, ...prev];
        });
        setHasMoreBefore(response.has_more_before ?? false);
        setEarliestTime(response.earliest_time ?? null);
      }
    } catch (error) {
      console.error('❌ Failed to load more candles:', error);
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMoreBefore, isLoadingMore, earliestTime, symbol, timeframe, startDate, dataSource]);

  // Load offline symbols when switching to offline mode
  useEffect(() => {
    if (dataSource === 'offline') {
      const loadOfflineSymbols = async () => {
        try {
          const response = await fetchOfflineSymbols();
          if (response.success) {
            setOfflineSymbols(response.symbols);
            // If current symbol not available in offline, switch to first available
            if (response.symbols.length > 0 && !response.symbols.find(s => s.id === symbol)) {
              const firstSymbol = response.symbols[0];
              setSymbol(firstSymbol.id);
              // Also update timeframe if not available
              if (!firstSymbol.timeframes.includes(timeframe)) {
                setTimeframe(firstSymbol.timeframes[0] || '1h');
              }
              // Only adjust dates if current dates are outside available range
              const minDate = firstSymbol.start_date;
              const maxDate = firstSymbol.end_date;
              if (minDate && maxDate) {
                setStartDate(prev => (prev < minDate || prev > maxDate) ? minDate : prev);
                setEndDate(prev => (prev < minDate || prev > maxDate) ? maxDate : prev);
              }
            }
          }
        } catch (e) {
          console.error('Failed to load offline symbols:', e);
        }
      };
      loadOfflineSymbols();
    }
  }, [dataSource]);

  // Handle data source change
  const handleDataSourceChange = useCallback((newSource: 'online' | 'offline') => {
    setDataSource(newSource);
    if (newSource === 'online') {
      // Reset to default online symbol if current doesn't exist in online list
      const onlineSymbolIds = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD'];
      if (!onlineSymbolIds.includes(symbol)) {
        setSymbol('XAUUSD');
        setTimeframe('1h');
      }
      // For online mode, dates are flexible - no adjustment needed
      // User can pick any date range
    }
  }, [symbol]);

  // Handle symbol change - adjust dates for offline mode only if out of range
  const handleSymbolChange = useCallback((newSymbol: string) => {
    setSymbol(newSymbol);
    if (dataSource === 'offline') {
      const offlineSymbol = offlineSymbols.find(s => s.id === newSymbol);
      if (offlineSymbol) {
        // Get available date range
        let minDate: string | null = null;
        let maxDate: string | null = null;

        if (offlineSymbol.timeframe_dates && offlineSymbol.timeframe_dates[timeframe]) {
          minDate = offlineSymbol.timeframe_dates[timeframe].start;
          maxDate = offlineSymbol.timeframe_dates[timeframe].end;
        } else if (offlineSymbol.start_date && offlineSymbol.end_date) {
          minDate = offlineSymbol.start_date;
          maxDate = offlineSymbol.end_date;
        }

        // Only adjust if current dates are out of range
        if (minDate && maxDate) {
          setStartDate(prev => (prev < minDate! || prev > maxDate!) ? minDate! : prev);
          setEndDate(prev => (prev < minDate! || prev > maxDate!) ? maxDate! : prev);
        }

        // Update timeframe if not available
        if (!offlineSymbol.timeframes.includes(timeframe)) {
          setTimeframe(offlineSymbol.timeframes[0] || '1h');
        }
      }
    }
  }, [dataSource, offlineSymbols, timeframe]);

  // Backend health check
  useEffect(() => {
    const checkBackendHealth = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/health`, {
          method: 'GET',
          signal: AbortSignal.timeout(3000),
        });
        setBackendStatus(response.ok ? 'online' : 'offline');
      } catch {
        setBackendStatus('offline');
      }
    };

    checkBackendHealth();
    const interval = setInterval(checkBackendHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  // Parse strategy settings when code changes
  useEffect(() => {
    const settings = parseStrategySettings(strategyCode);
    setStrategySettings(settings);

    // Auto-apply locked settings
    if (settings?.initial_capital !== undefined) {
      setInitialCapital(settings.initial_capital);
    }
    if (settings?.preferred_timeframe) {
      setTimeframe(settings.preferred_timeframe);
    } else if (settings?.required_timeframes && settings.required_timeframes.length > 0) {
      // Use first timeframe if multiple are required
      setTimeframe(settings.required_timeframes[0]);
    }
  }, [strategyCode]);

  const handleLoadBacktest = useCallback((bt: BacktestResult) => {
    setSymbol(bt.symbol);
    setTimeframe(bt.timeframe);
    setStartDate(bt.startDate);
    setEndDate(bt.endDate);
    setInitialCapital(bt.initialCapital);
    setStrategyCode(bt.strategyCode);
    setCandles(bt.candles ?? []);  // Candles may not be stored (to save space)
    setTrades(bt.trades);
    setEquityCurve(bt.equityCurve ?? []);  // EquityCurve may not be stored
    setMetrics(bt.metrics);
    setTradeSetups(bt.tradeSetups ?? []);  // Restore trade setups for visualization
    // Restore time filters if saved
    if (bt.timeFilters) {
      setTimeFilters(bt.timeFilters);
    }
    setActiveView('backtest');
  }, []);

  const handleDeleteBacktest = useCallback((id: string) => {
    setBacktestHistory(prev => prev.filter(bt => bt.id !== id));
  }, []);

  const handleRenameBacktest = useCallback((id: string, newName: string) => {
    setBacktestHistory(prev => prev.map(bt =>
      bt.id === id ? { ...bt, name: newName || undefined } : bt
    ));
  }, []);

  const handleSaveBacktest = useCallback(async () => {
    if (!unsavedBacktest) return;

    try {
      await onSaveBacktest({
        name: saveName.trim() || undefined,
        ...unsavedBacktest,
      });
      setUnsavedBacktest(null);
      setSaveName('');
    } catch (err) {
      console.error('Failed to save backtest:', err);
    }
  }, [unsavedBacktest, saveName, onSaveBacktest]);

  const handleDiscardBacktest = useCallback(() => {
    setUnsavedBacktest(null);
    setSaveName('');
  }, []);

  // Strategy handlers
  const handleSaveStrategy = useCallback(async () => {
    if (!strategyCode.trim()) return;
    try {
      const savedId = await onSaveStrategy({
        name: strategyName || `Strategy ${new Date().toLocaleDateString()}`,
        code: strategyCode,
      });
      setSelectedStrategyId(savedId);
      setStrategyName('');
    } catch (err) {
      console.error('Failed to save strategy:', err);
    }
  }, [strategyCode, strategyName, onSaveStrategy]);

  const handleLoadStrategy = useCallback((id: string) => {
    const strategy = propsStrategies.find((s: SavedStrategy & { _id?: string }) => (s._id ?? s.id) === id);
    if (strategy) {
      setStrategyCode(strategy.code);
      setSelectedStrategyId(id);
    }
  }, [propsStrategies]);

  const handleDeleteStrategy = useCallback(async (id: string) => {
    try {
      await onDeleteStrategy({ id });
      if (selectedStrategyId === id) {
        setSelectedStrategyId(null);
      }
    } catch (err) {
      console.error('Failed to delete strategy:', err);
    }
  }, [selectedStrategyId, onDeleteStrategy]);

  // Handler for strategy parameter changes
  const handleParameterChange = useCallback((name: string, value: number | string | boolean) => {
    setParameterValues(prev => ({ ...prev, [name]: value }));
  }, []);

  const handleRunBacktest = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Debug: log the filter values being sent
      console.log('🔧 Sending timeFilters:', JSON.stringify(timeFilters));
      console.log('📊 Data source:', dataSource);
      const response: BacktestResponse = await runBacktest({
        strategy_code: strategyCode,
        symbol,
        timeframe,
        start_date: startDate,
        end_date: endDate,
        initial_cash: initialCapital,
        commission: 0.0002,
        data_source: dataSource,
        enabled_days: timeFilters.enabledDays,
        enabled_hours: timeFilters.enabledHours,
      });

      if (!response.success) {
        setError(response.message || 'Backtest failed');
        setCandles(response.candles || []);
        return;
      }

      setCandles(response.candles);
      setTrades(response.trades);
      setEquityCurve(response.equity_curve);
      setMetrics(response.metrics);
      setTradeSetups(response.trade_setups ?? []);

      // Log trades for verification
      console.log('=== BACKTEST RESULTS ===');
      console.log(`Symbol: ${symbol}, Timeframe: ${timeframe}`);
      console.log(`Period: ${startDate} to ${endDate}`);
      console.log(`Total Candles: ${response.candles.length}`);
      console.log(`Total Trades: ${response.trades.length}`);
      console.log(`Execution Time: ${response.execution_time_seconds ?? 0}s`);
      console.log(`Candles Processed: ${response.candles_processed ?? 0}`);
      console.log('');
      console.log('=== TRADE LOG ===');
      response.trades.forEach((trade, i) => {
        const entryDate = new Date(trade.entry_time * 1000).toISOString();
        const exitDate = new Date(trade.exit_time * 1000).toISOString();
        console.log(
          `#${i + 1} | ${trade.side.toUpperCase()} | Entry: ${trade.entry_price.toFixed(2)} @ ${entryDate} | Exit: ${trade.exit_price.toFixed(2)} @ ${exitDate} | P&L: $${trade.pnl.toFixed(2)} (${trade.return_pct >= 0 ? '+' : ''}${trade.return_pct.toFixed(2)}%)`
        );
      });
      console.log('');
      if (response.metrics) {
        console.log('=== METRICS ===');
        console.log(`Net Profit: $${response.metrics.net_profit.toFixed(2)} (${response.metrics.net_profit_pct.toFixed(2)}%)`);
        console.log(`Win Rate: ${response.metrics.win_rate.toFixed(2)}%`);
        console.log(`Max Drawdown: ${response.metrics.max_drawdown_pct.toFixed(2)}%`);
        console.log(`Sharpe Ratio: ${response.metrics.sharpe_ratio.toFixed(2)}`);
        console.log(`Profit Factor: ${response.metrics.profit_factor.toFixed(2)}`);
      }

      // Store unsaved backtest data (don't auto-save)
      setUnsavedBacktest({
        timestamp: Date.now(),
        symbol,
        timeframe,
        startDate,
        endDate,
        initialCapital,
        strategyCode,
        timeFilters,  // Save time filter settings
        candles: response.candles,
        trades: response.trades,
        equityCurve: response.equity_curve,
        metrics: response.metrics,
        tradeSetups: response.trade_setups,  // Save trade setups for visualization
        candlesProcessed: response.candles_processed,
        executionTimeSeconds: response.execution_time_seconds,
        dataSource,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run backtest');
    } finally {
      setIsLoading(false);
    }
  }, [strategyCode, symbol, timeframe, startDate, endDate, initialCapital, timeFilters, dataSource]);

  return (
    <div className="min-h-screen bg-background">
      <Sidebar activeView={activeView} onViewChange={(view) => setActiveView(view as 'backtest' | 'history' | 'analytics' | 'candle-creator')} />


      <main className="min-h-screen overflow-auto md:ml-16 pb-20 md:pb-0">
        <div className="flex min-h-full flex-col gap-4 p-4">
          <motion.header
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between"
          >
            <div>
              <h1 className="text-2xl font-bold tracking-[0.6em] ">
                <span className="text-primary">Pandora</span>
              </h1>
              <p className="text-sm text-muted-foreground">
                Premium Algorithmic Trading Backtesting Platform
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className={`h-2 w-2 rounded-full ${backendStatus === 'online' ? 'bg-green-500 animate-pulse' :
                  backendStatus === 'offline' ? 'bg-red-500' :
                    'bg-yellow-500 animate-pulse'
                  }`} />
                <span className="text-xs text-muted-foreground">
                  {backendStatus === 'online' ? 'Backend Online' :
                    backendStatus === 'offline' ? 'Backend Offline' :
                      'Checking...'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs text-muted-foreground">Real Market Data</span>
              </div>
              {/* User Menu */}
              {userMenu}
            </div>
          </motion.header>

          {activeView === 'analytics' ? (
            <AnalyticsPage backtests={backtestHistory} />
          ) : activeView === 'history' ? (
            <BacktestHistory
              backtests={backtestHistory}
              onLoad={handleLoadBacktest}
              onDelete={handleDeleteBacktest}
              onRename={handleRenameBacktest}
            />
          ) : activeView === 'candle-creator' ? (
            <TradeVisualizer
              backtestHistory={backtestHistory}
              currentTradeSetups={tradeSetups.length > 0 ? tradeSetups : undefined}
            />
          ) : activeView === 'backtest' ? (
            <>
              <ControlPanel
                symbol={symbol}
                timeframe={timeframe}
                startDate={startDate}
                endDate={endDate}
                initialCapital={initialCapital}
                isLoading={isLoading}
                onSymbolChange={handleSymbolChange}
                onTimeframeChange={setTimeframe}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onInitialCapitalChange={setInitialCapital}
                onRunBacktest={handleRunBacktest}
                strategySettings={strategySettings}
                dataSource={dataSource}
                onDataSourceChange={handleDataSourceChange}
                offlineSymbols={offlineSymbols}
                savedStrategies={savedStrategies}
                selectedStrategyId={selectedStrategyId}
                onLoadStrategy={handleLoadStrategy}
                onSaveStrategy={handleSaveStrategy}
                onDeleteStrategy={handleDeleteStrategy}
                strategyName={strategyName}
                onStrategyNameChange={setStrategyName}
              />

              <AdvancedSettings
                filters={timeFilters}
                onChange={setTimeFilters}
              />

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                  >
                    <AlertCircle className="h-4 w-4" />
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Save/Discard Panel - shows when there's unsaved backtest data */}
              <AnimatePresence>
                {unsavedBacktest && trades.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="rounded-xl border border-primary/30 bg-primary/5 p-4"
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <div className="flex-1">
                        <h3 className="font-semibold text-sm mb-1">Backtest Complete!</h3>
                        <p className="text-xs text-muted-foreground">
                          {trades.length} trades • {metrics?.net_profit !== undefined ? (
                            <span className={metrics.net_profit >= 0 ? 'text-green-500' : 'text-red-500'}>
                              {metrics.net_profit >= 0 ? '+' : ''}${metrics.net_profit.toFixed(2)}
                            </span>
                          ) : 'No profit data'}
                          {unsavedBacktest.candlesProcessed && (
                            <span className="ml-2 text-muted-foreground/70">
                              • {unsavedBacktest.candlesProcessed.toLocaleString()} candles in {unsavedBacktest.executionTimeSeconds}s
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <input
                          type="text"
                          value={saveName}
                          onChange={(e) => setSaveName(e.target.value)}
                          placeholder="Name (optional)"
                          className="flex-1 sm:w-48 h-9 px-3 text-sm bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveBacktest();
                          }}
                        />
                        <button
                          onClick={handleSaveBacktest}
                          className="h-9 px-4 bg-primary text-primary-foreground rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-primary/90 transition-colors"
                        >
                          <Save className="h-4 w-4" />
                          Save
                        </button>
                        <button
                          onClick={handleDiscardBacktest}
                          className="h-9 px-3 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium flex items-center gap-2 hover:bg-secondary/80 transition-colors"
                          title="Discard"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 flex flex-col gap-4">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex-1 min-h-[300px] overflow-hidden rounded-xl border border-border bg-card"
                  >
                    <CandlestickChart
                      candles={candles}
                      trades={trades}
                      equityCurve={equityCurve}
                      isLoading={isLoading || isChartLoading}
                      tradeSetups={tradeSetups}
                      onLoadMore={loadMoreCandles}
                      hasMoreBefore={hasMoreBefore}
                      isLoadingMore={isLoadingMore}
                    />
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                  >
                    <MetricsGrid metrics={metrics} isLoading={isLoading} />
                  </motion.div>
                </div>

                <motion.div
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 }}
                  className="flex flex-col min-h-[400px] lg:min-h-0 rounded-xl border border-border bg-card"
                >
                  <Tabs defaultValue="strategy" className="flex h-full flex-col">
                    <TabsList className="w-full justify-start rounded-none border-b border-border bg-transparent px-4">
                      <TabsTrigger
                        value="strategy"
                        className="gap-2 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
                      >
                        <Code2 className="h-4 w-4" />
                        Strategy
                      </TabsTrigger>
                      <TabsTrigger
                        value="trades"
                        className="gap-2 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
                      >
                        <List className="h-4 w-4" />
                        Trades
                        {trades.length > 0 && (
                          <span className="ml-1 rounded-full bg-primary/20 px-1.5 py-0.5 text-xs text-primary">
                            {trades.length}
                          </span>
                        )}
                      </TabsTrigger>
                      <TabsTrigger
                        value="details"
                        className="gap-2 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
                      >
                        <BarChart3 className="h-4 w-4" />
                        Details
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="strategy" className="mt-0 flex-1 overflow-hidden p-0 flex flex-col">
                      <div className="flex items-center justify-between border-b border-border px-4 py-2">
                        <span className="text-xs text-muted-foreground">Python Strategy</span>
                        <label className="flex cursor-pointer items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground transition-colors hover:bg-secondary/80">
                          <Upload className="h-3 w-3" />
                          Upload .py
                          <input
                            type="file"
                            accept=".py"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = (event) => {
                                  const content = event.target?.result as string;
                                  if (content) {
                                    setStrategyCode(content);
                                  }
                                };
                                reader.readAsText(file);
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      <div className="flex-1 min-h-[300px]">
                        <StrategyEditor
                          code={strategyCode}
                          onChange={setStrategyCode}
                        />
                      </div>

                      {/* Strategy Parameters Panel */}
                      {strategyParameters.length > 0 && (
                        <div className="mt-4">
                          <StrategyParametersPanel
                            parameters={strategyParameters}
                            values={parameterValues}
                            onChange={handleParameterChange}
                          />
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="trades" className="mt-0 overflow-auto px-4 py-2 max-h-[500px]">
                      <TradesTable trades={trades} symbol={symbol} />
                    </TabsContent>

                    <TabsContent value="analytics" className="mt-0 overflow-auto p-4 max-h-[600px]">
                      <AdvancedAnalytics trades={trades} />
                    </TabsContent>

                    <TabsContent value="details" className="mt-0 flex-1 overflow-auto p-4">
                      {metrics ? (
                        <div className="space-y-4">
                          <div className="rounded-lg bg-secondary/50 p-4">
                            <h3 className="mb-2 text-sm font-medium text-muted-foreground">Summary</h3>
                            <p className="text-sm text-foreground">
                              Executed <span className="font-medium text-primary">{metrics.total_trades}</span> trades
                              with a win rate of <span className="font-medium text-primary">{metrics.win_rate.toFixed(1)}%</span>.
                              Net profit: <span className={metrics.net_profit >= 0 ? 'text-green-500' : 'text-red-500'}>
                                ${metrics.net_profit.toFixed(2)}
                              </span> ({metrics.net_profit_pct >= 0 ? '+' : ''}{metrics.net_profit_pct.toFixed(2)}%).
                            </p>
                          </div>
                          <div className="rounded-lg bg-secondary/50 p-4">
                            <h3 className="mb-2 text-sm font-medium text-muted-foreground">Risk Analysis</h3>
                            <p className="text-sm text-foreground">
                              Maximum drawdown of <span className="text-red-500">{metrics.max_drawdown_pct.toFixed(1)}%</span>.
                              Sharpe ratio: <span className="font-medium">{metrics.sharpe_ratio.toFixed(2)}</span>.
                              Profit factor: <span className="font-medium">{metrics.profit_factor.toFixed(2)}</span>.
                            </p>
                          </div>
                          <div className="rounded-lg bg-secondary/50 p-4">
                            <h3 className="mb-2 text-sm font-medium text-muted-foreground">Trade Statistics</h3>
                            <p className="text-sm text-foreground">
                              Best trade: <span className="text-green-500">+{metrics.best_trade.toFixed(1)}%</span>.
                              Worst trade: <span className="text-red-500">{metrics.worst_trade.toFixed(1)}%</span>.
                              Average return: <span className={metrics.avg_trade_return >= 0 ? 'text-green-500' : 'text-red-500'}>
                                {metrics.avg_trade_return >= 0 ? '+' : ''}{metrics.avg_trade_return.toFixed(2)}%
                              </span>.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                          Run a backtest to see details
                        </div>
                      )}
                    </TabsContent>
                  </Tabs>
                </motion.div>
              </div>
            </>
          ) : (
            <div className="flex h-full items-center justify-center">
              <p className="text-muted-foreground">Select a view from the sidebar</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
