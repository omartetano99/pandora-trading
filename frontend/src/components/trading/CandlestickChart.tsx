'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, Time, CandlestickSeries, LineSeries, createSeriesMarkers } from 'lightweight-charts';
import { motion } from 'framer-motion';
import type { Candle, Trade, EquityPoint, TradeSetup } from '@/lib/api';

// Step colors matching TradeVisualizer
const STEP_COLORS: Record<string, string> = {
  bias: '#a78bfa',       // Violet
  displacement: '#fbbf24', // Amber
  retracement: '#22d3ee',  // Cyan
  bos: '#4ade80',         // Green
  csid: '#f472b6',        // Pink
  entry: '#60a5fa',       // Blue
};

interface CandlestickChartProps {
  candles: Candle[];
  trades: Trade[];
  equityCurve: EquityPoint[];
  isLoading?: boolean;
  tradeSetups?: TradeSetup[];
  onLoadMore?: () => void;  // Callback to load more historical data
  hasMoreBefore?: boolean;  // True if more historical data is available
  isLoadingMore?: boolean;  // True while loading more data
}

export function CandlestickChart({ candles, trades, equityCurve, isLoading, tradeSetups, onLoadMore, hasMoreBefore, isLoadingMore }: CandlestickChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const candlestickSeriesRef = useRef<any>(null);
  const equitySeriesRef = useRef<any>(null);
  const markersRef = useRef<any>(null);
  const levelSeriesRef = useRef<any[]>([]);  // LineSeries for bounded SL/TP/Entry lines
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const [showEquity, setShowEquity] = useState(false);
  const [showSetups, setShowSetups] = useState(true);
  const [isChartActive, setIsChartActive] = useState(false);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: 'transparent' },
        textColor: '#9ca3af',
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.5)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.5)' },
      },
      crosshair: {
        mode: 1,
        vertLine: {
          color: '#22c55e',
          width: 1,
          style: 2,
          labelBackgroundColor: '#22c55e',
        },
        horzLine: {
          color: '#22c55e',
          width: 1,
          style: 2,
          labelBackgroundColor: '#22c55e',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(42, 46, 57, 0.8)',
        scaleMargins: {
          top: 0.1,
          bottom: 0.2,
        },
      },
      timeScale: {
        borderColor: 'rgba(42, 46, 57, 0.8)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: {
        vertTouchDrag: false,
      },
    });

    chartRef.current = chart;

    // Start with chart interactions disabled
    chart.applyOptions({
      handleScroll: false,
      handleScale: false,
    });

    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22c55e',
      downColor: '#ef4444',
      borderUpColor: '#22c55e',
      borderDownColor: '#ef4444',
      wickUpColor: '#22c55e',
      wickDownColor: '#ef4444',
    });

    candlestickSeriesRef.current = candlestickSeries;

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    // Handle clicks outside chart to deactivate
    const handleClickOutside = (e: MouseEvent) => {
      if (chartContainerRef.current && !chartContainerRef.current.contains(e.target as Node)) {
        setIsChartActive(false);
        chart.applyOptions({
          handleScroll: false,
          handleScale: false,
        });
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('mousedown', handleClickOutside);
      chart.remove();
    };
  }, []);

  // Scroll detection for lazy loading - trigger loadMore when user scrolls to left edge
  useEffect(() => {
    if (!chartRef.current || !onLoadMore || !hasMoreBefore || isLoadingMore) return;

    const chart = chartRef.current;
    const timeScale = chart.timeScale();

    const handleVisibleRangeChange = () => {
      const logicalRange = timeScale.getVisibleLogicalRange();
      if (!logicalRange) return;

      // If user has scrolled to show the first few bars (index < 5), load more
      if (logicalRange.from < 5) {
        console.log('📜 User scrolled to edge, loading more candles...');
        onLoadMore();
      }
    };

    timeScale.subscribeVisibleLogicalRangeChange(handleVisibleRangeChange);

    return () => {
      timeScale.unsubscribeVisibleLogicalRangeChange(handleVisibleRangeChange);
    };
  }, [onLoadMore, hasMoreBefore, isLoadingMore]);

  // Update chart data, trade markers, and setup visualization
  useEffect(() => {
    if (!candlestickSeriesRef.current || candles.length === 0) return;

    const chartData = candles.map((candle) => ({
      time: candle.time as Time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    }));

    candlestickSeriesRef.current.setData(chartData);

    // Clear old level line series
    levelSeriesRef.current.forEach(series => {
      try {
        if (chartRef.current) {
          chartRef.current.removeSeries(series);
        }
      } catch {
        // Series may already be removed
      }
    });
    levelSeriesRef.current = [];

    // Build markers array
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const allMarkers: any[] = [];

    // Add trade entry/exit markers
    if (trades.length > 0) {
      trades.forEach((trade) => {
        allMarkers.push({
          time: trade.entry_time as Time,
          position: trade.side === 'long' ? 'belowBar' : 'aboveBar',
          color: trade.side === 'long' ? '#22c55e' : '#ef4444',
          shape: trade.side === 'long' ? 'arrowUp' : 'arrowDown',
          text: trade.side === 'long' ? 'BUY' : 'SELL',
        });

        allMarkers.push({
          time: trade.exit_time as Time,
          position: trade.side === 'long' ? 'aboveBar' : 'belowBar',
          color: trade.pnl >= 0 ? '#22c55e' : '#ef4444',
          shape: 'circle',
          text: `${trade.pnl >= 0 ? '+' : ''}${trade.return_pct.toFixed(1)}%`,
        });
      });
    }

    // Add setup step markers if enabled
    if (showSetups && tradeSetups && tradeSetups.length > 0) {
      // Create a time lookup map from candles (candle index -> time)
      const candleTimeMap = new Map<number, Time>();
      candles.forEach((c, idx) => {
        candleTimeMap.set(idx, c.time as Time);
      });

      tradeSetups.forEach((setup, setupIndex) => {
        // Add step markers
        setup.steps.forEach((step) => {
          // Get the candle time for this step's bar_index
          // The step.bar_index is relative to the setup's candle window
          // We need to map it to the actual candle time

          // For now, let's find the entry step and calculate offsets
          const entryStep = setup.steps.find(s => s.type === 'entry');
          if (!entryStep) return;

          // Find the entry candle in our candles array by matching entry_price and time
          // This is approximate - we look for candles near the entry price
          let entryCandle: Candle | undefined;
          for (let i = 0; i < trades.length; i++) {
            if (Math.abs(trades[i].entry_price - setup.entry_price) < 0.01) {
              // Found matching trade, find its entry candle
              entryCandle = candles.find(c => c.time === trades[i].entry_time);
              break;
            }
          }

          if (!entryCandle) return;

          // Calculate the offset in the candles array
          const entryIdx = candles.findIndex(c => c.time === entryCandle!.time);
          if (entryIdx === -1) return;

          // Map step bar_index (relative to setup) to actual candle index
          const barOffset = entryStep.bar_index - step.bar_index;
          const actualIdx = entryIdx - barOffset;

          if (actualIdx >= 0 && actualIdx < candles.length) {
            const candle = candles[actualIdx];

            // Create marker for this step
            const color = STEP_COLORS[step.type] || '#888888';
            const stepLabel = step.type.charAt(0).toUpperCase() + step.type.slice(1);

            allMarkers.push({
              time: candle.time as Time,
              position: step.type === 'entry' ? 'belowBar' : 'aboveBar',
              color: color,
              shape: step.type === 'entry' ? 'arrowUp' : 'square',
              text: `${setupIndex + 1}: ${stepLabel}`,
            });
          }
        });

        // Add SL/TP/Entry lines for each setup (bounded to trade duration)
        if (setup.sl && setup.tp && chartRef.current) {
          // Find the matching trade to get entry/exit times
          const matchingTrade = trades.find(t =>
            Math.abs(t.entry_price - setup.entry_price) < 0.01
          );

          if (matchingTrade) {
            const startTime = matchingTrade.entry_time as Time;
            const endTime = matchingTrade.exit_time as Time;

            // SL line (red dashed)
            const slSeries = chartRef.current.addSeries(LineSeries, {
              color: '#ef4444',
              lineWidth: 2,
              lineStyle: 2, // Dashed
              priceLineVisible: false,
              lastValueVisible: false,
              crosshairMarkerVisible: false,
            });
            slSeries.setData([
              { time: startTime, value: setup.sl },
              { time: endTime, value: setup.sl },
            ]);
            levelSeriesRef.current.push(slSeries);

            // TP line (green dashed)
            const tpSeries = chartRef.current.addSeries(LineSeries, {
              color: '#22c55e',
              lineWidth: 2,
              lineStyle: 2, // Dashed
              priceLineVisible: false,
              lastValueVisible: false,
              crosshairMarkerVisible: false,
            });
            tpSeries.setData([
              { time: startTime, value: setup.tp },
              { time: endTime, value: setup.tp },
            ]);
            levelSeriesRef.current.push(tpSeries);

            // Entry line (blue solid)
            const entrySeries = chartRef.current.addSeries(LineSeries, {
              color: '#60a5fa',
              lineWidth: 1,
              lineStyle: 0, // Solid
              priceLineVisible: false,
              lastValueVisible: false,
              crosshairMarkerVisible: false,
            });
            entrySeries.setData([
              { time: startTime, value: setup.entry_price },
              { time: endTime, value: setup.entry_price },
            ]);
            levelSeriesRef.current.push(entrySeries);
          }
        }
      });
    }

    // Sort and apply markers
    allMarkers.sort((a, b) => (a.time as number) - (b.time as number));

    if (allMarkers.length > 0) {
      if (markersRef.current) {
        markersRef.current.setMarkers(allMarkers);
      } else {
        markersRef.current = createSeriesMarkers(candlestickSeriesRef.current, allMarkers);
      }
    } else if (markersRef.current) {
      markersRef.current.setMarkers([]);
    }

    if (chartRef.current) {
      chartRef.current.timeScale().fitContent();
    }
  }, [candles, trades, tradeSetups, showSetups]);

  useEffect(() => {
    if (!chartRef.current) return;

    if (showEquity && equityCurve.length > 0) {
      if (!equitySeriesRef.current) {
        equitySeriesRef.current = chartRef.current.addSeries(LineSeries, {
          color: '#0ea5e9',
          lineWidth: 2,
          priceScaleId: 'equity',
          lastValueVisible: false,
          priceLineVisible: false,
        });

        chartRef.current.priceScale('equity').applyOptions({
          scaleMargins: {
            top: 0.7,
            bottom: 0.05,
          },
        });
      }

      const equityData = equityCurve.map((point) => ({
        time: point.time as Time,
        value: point.equity,
      }));

      equitySeriesRef.current.setData(equityData);
    } else if (equitySeriesRef.current && chartRef.current) {
      chartRef.current.removeSeries(equitySeriesRef.current);
      equitySeriesRef.current = null;
    }
  }, [showEquity, equityCurve]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="relative h-full w-full"
    >
      {isLoading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/90 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-4 w-64">
            {/* Animated progress bar container */}
            <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
              {/* Indeterminate animated progress bar */}
              <div
                className="h-full bg-gradient-to-r from-primary via-emerald-400 to-primary rounded-full animate-pulse"
                style={{
                  width: '100%',
                  animation: 'shimmer 1.5s ease-in-out infinite, pulse 2s ease-in-out infinite',
                }}
              />
            </div>
            {/* Subtle text below */}
            <span className="text-xs text-muted-foreground/70">Loading data...</span>
          </div>
          <style jsx>{`
            @keyframes shimmer {
              0% { transform: translateX(-100%); }
              50% { transform: translateX(0%); }
              100% { transform: translateX(100%); }
            }
          `}</style>
        </div>
      )}

      {candles.length === 0 && !isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <p className="text-lg text-muted-foreground">No data to display</p>
            <p className="text-sm text-muted-foreground/60">Run a backtest to see results</p>
          </div>
        </div>
      )}

      <div
        ref={chartContainerRef}
        className={`h-full w-full transition-all ${isChartActive ? 'ring-2 ring-primary/50 rounded-lg' : ''}`}
        onClick={() => {
          setIsChartActive(true);
          if (chartRef.current) {
            chartRef.current.applyOptions({
              handleScroll: true,
              handleScale: true,
            });
          }
        }}
      />

      {!isChartActive && candles.length > 0 && (
        <div className="absolute bottom-4 left-4 rounded-md bg-secondary/80 px-2 py-1 text-xs text-muted-foreground backdrop-blur-sm">
          Click chart to interact
        </div>
      )}

      {/* Control buttons */}
      <div className="absolute right-4 top-4 flex gap-2">
        {tradeSetups && tradeSetups.length > 0 && (
          <button
            onClick={() => setShowSetups(!showSetups)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${showSetups
              ? 'bg-violet-500/20 text-violet-400 border border-violet-500/40'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
          >
            {showSetups ? 'Hide Setups' : 'Show Setups'}
          </button>
        )}
        {equityCurve.length > 0 && (
          <button
            onClick={() => setShowEquity(!showEquity)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all ${showEquity
              ? 'bg-accent text-accent-foreground'
              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
          >
            {showEquity ? 'Hide Equity' : 'Show Equity'}
          </button>
        )}
      </div>

      {/* Setup legend */}
      {showSetups && tradeSetups && tradeSetups.length > 0 && (
        <div className="absolute bottom-4 right-4 rounded-md bg-secondary/90 px-3 py-2 text-xs backdrop-blur-sm">
          <div className="flex flex-wrap gap-3">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STEP_COLORS.bias }}></span>
              Bias
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STEP_COLORS.displacement }}></span>
              Displacement
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STEP_COLORS.entry }}></span>
              Entry
            </span>
          </div>
        </div>
      )}
    </motion.div>
  );
}
