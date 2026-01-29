'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronUp, TrendingUp, TrendingDown, AlertTriangle, History, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createChart, CandlestickSeries, LineSeries, Time } from 'lightweight-charts';
import type { TradeSetup } from '@/lib/api';
import type { BacktestResult } from '@/lib/storage';

interface TradeVisualizerProps {
    backtestHistory: BacktestResult[];
    currentTradeSetups?: TradeSetup[];
}

// Single elegant color palette
const STEP_COLORS: Record<string, string> = {
    bias: '#a78bfa',       // Violet
    displacement: '#fbbf24', // Amber
    retracement: '#22d3ee',  // Cyan
    bos: '#4ade80',         // Green
    csid: '#f472b6',        // Pink
    entry: '#60a5fa',       // Blue
};

// Elegant step numbers with consistent styling
const STEP_LABELS: Record<string, string> = {
    bias: '1',
    displacement: '2',
    retracement: '3',
    bos: '3',
    csid: '4',
    entry: '5',
};

export function TradeVisualizer({ backtestHistory, currentTradeSetups }: TradeVisualizerProps) {
    const [selectedBacktestId, setSelectedBacktestId] = useState<string>('current');
    const [selectedTrade, setSelectedTrade] = useState<number>(0);
    const [expandedSteps, setExpandedSteps] = useState<boolean>(true);
    const [highlightedStep, setHighlightedStep] = useState<number | null>(null);

    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
    const seriesRef = useRef<ReturnType<ReturnType<typeof createChart>['addSeries']> | null>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const entryLineRef = useRef<any>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const slLineRef = useRef<any>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tpLineRef = useRef<any>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const diagonalLineRef = useRef<any>(null);

    const activeTradeSetups = selectedBacktestId === 'current'
        ? (currentTradeSetups ?? [])
        : (backtestHistory.find(bt => bt.id === selectedBacktestId)?.tradeSetups ?? []);

    const selectedBacktest = selectedBacktestId !== 'current'
        ? backtestHistory.find(bt => bt.id === selectedBacktestId)
        : null;

    const currentSetup = activeTradeSetups[selectedTrade];
    const hasCurrentSetups = currentTradeSetups && currentTradeSetups.length > 0;

    useEffect(() => {
        setSelectedTrade(0);
        setHighlightedStep(null);
    }, [selectedBacktestId]);

    // Handle step click - highlight candle temporarily and scroll to it
    const handleStepClick = useCallback((stepIndex: number) => {
        setHighlightedStep(stepIndex);

        // Scroll chart to the highlighted candle
        if (currentSetup && chartRef.current) {
            const step = currentSetup.steps[stepIndex];
            if (step) {
                chartRef.current.timeScale().scrollToPosition(-step.bar_index + 5, false);
            }
        }

        // Auto-clear highlight after 1.5 seconds
        setTimeout(() => {
            setHighlightedStep(null);
        }, 1500);
    }, [currentSetup]);

    // Handle candle click - highlight step
    const handleCandleClick = useCallback((barIndex: number) => {
        if (!currentSetup) return;
        const stepIndex = currentSetup.steps.findIndex(s => s.bar_index === barIndex);
        if (stepIndex !== -1) {
            setHighlightedStep(prev => prev === stepIndex ? null : stepIndex);
        }
    }, [currentSetup]);

    // Chart initialization
    useEffect(() => {
        if (!chartContainerRef.current) return;

        const chart = createChart(chartContainerRef.current, {
            layout: { background: { color: 'transparent' }, textColor: '#9ca3af' },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.03)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.03)' },
            },
            crosshair: {
                mode: 1,
                vertLine: { color: 'rgba(139, 92, 246, 0.3)', width: 1, style: 2 },
                horzLine: { color: 'rgba(139, 92, 246, 0.3)', width: 1, style: 2 },
            },
            rightPriceScale: { borderColor: 'rgba(255, 255, 255, 0.1)' },
            timeScale: {
                borderColor: 'rgba(255, 255, 255, 0.1)',
                timeVisible: false,
                visible: true,
                barSpacing: 12,
            },
            handleScale: { axisPressedMouseMove: { time: true, price: true } },
            handleScroll: { vertTouchDrag: true, horzTouchDrag: true },
        });

        const series = chart.addSeries(CandlestickSeries, {
            upColor: '#10b981',
            downColor: '#ef4444',
            borderUpColor: '#10b981',
            borderDownColor: '#ef4444',
            wickUpColor: '#10b981',
            wickDownColor: '#ef4444',
        });

        // Add horizontal dashed entry line (cyan like in the image)
        const entryLine = chart.addSeries(LineSeries, {
            color: 'rgba(45, 212, 191, 0.9)',
            lineWidth: 2,
            lineStyle: 1, // Dashed
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
        });

        // Take Profit line (green dashed)
        const tpLine = chart.addSeries(LineSeries, {
            color: '#10b981',
            lineWidth: 2,
            lineStyle: 2, // Dotted
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
        });

        // Stop Loss line (red dashed)  
        const slLine = chart.addSeries(LineSeries, {
            color: '#ef4444',
            lineWidth: 2,
            lineStyle: 2, // Dotted
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
        });

        // Diagonal dashed line from entry to TP
        const diagonalLine = chart.addSeries(LineSeries, {
            color: 'rgba(45, 212, 191, 0.6)',
            lineWidth: 1,
            lineStyle: 2, // Dashed
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
        });

        chartRef.current = chart;
        seriesRef.current = series;
        entryLineRef.current = entryLine;
        tpLineRef.current = tpLine;
        slLineRef.current = slLine;
        diagonalLineRef.current = diagonalLine;

        // Click handler for candles
        chart.subscribeClick((param) => {
            if (param.time) {
                // Find which bar was clicked
                const chartData = series.data();
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const clickedIndex = chartData.findIndex((d: any) => d.time === param.time);
                if (clickedIndex !== -1) {
                    handleCandleClick(clickedIndex);
                }
            }
        });

        const handleResize = () => {
            if (chartContainerRef.current) {
                chart.applyOptions({
                    width: chartContainerRef.current.clientWidth,
                    height: chartContainerRef.current.clientHeight,
                });
            }
        };

        handleResize();
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            chart.remove();
        };
    }, [handleCandleClick]);

    // Update chart data
    useEffect(() => {
        if (!seriesRef.current || !currentSetup || !chartRef.current) return;

        const startTime = Math.floor(Date.now() / 1000) - currentSetup.candles.length * 900;

        // Find highlighted bar index
        const highlightedBarIndex = highlightedStep !== null
            ? currentSetup.steps[highlightedStep]?.bar_index
            : null;

        // Create chart data with highlighted candle if applicable
        const chartData = currentSetup.candles.map((c, i) => {
            const isHighlighted = i === highlightedBarIndex;
            return {
                time: (startTime + i * 900) as Time,
                open: c.open,
                high: c.high,
                low: c.low,
                close: c.close,
                // Highlight the candle with gold/yellow color
                ...(isHighlighted ? {
                    color: '#fbbf24',
                    borderColor: '#f59e0b',
                    wickColor: '#f59e0b',
                } : {}),
            };
        });

        seriesRef.current.setData(chartData);

        // Draw Entry, SL, TP lines and shaded zones
        const lastTime = chartData[chartData.length - 1].time;

        // Find entry step to get the entry bar position
        const entryStep = currentSetup.steps.find(s => s.type === 'entry');
        const entryBarIndex = entryStep?.bar_index ?? Math.floor(currentSetup.candles.length / 2);
        const entryTime = (startTime + entryBarIndex * 900) as Time;

        // Ensure we have a valid time range (entryTime must be < lastTime)
        const safeEndTime = (entryTime as number) >= (lastTime as number)
            ? ((entryTime as number) + 900) as Time
            : lastTime;

        // Draw horizontal dashed entry line starting from entry bar
        if (entryLineRef.current && currentSetup.entry_price) {
            if ((entryTime as number) < (safeEndTime as number)) {
                entryLineRef.current.setData([
                    { time: entryTime, value: currentSetup.entry_price },
                    { time: safeEndTime, value: currentSetup.entry_price },
                ]);
            } else {
                entryLineRef.current.setData([]);
            }
        }

        // Draw Take Profit line (green dashed) starting from entry bar
        if (tpLineRef.current && currentSetup.tp) {
            if ((entryTime as number) < (safeEndTime as number)) {
                tpLineRef.current.setData([
                    { time: entryTime, value: currentSetup.tp },
                    { time: safeEndTime, value: currentSetup.tp },
                ]);
            } else {
                tpLineRef.current.setData([]);
            }
        }

        // Draw Stop Loss line (red dashed) starting from entry bar
        if (slLineRef.current && currentSetup.sl) {
            if ((entryTime as number) < (safeEndTime as number)) {
                slLineRef.current.setData([
                    { time: entryTime, value: currentSetup.sl },
                    { time: safeEndTime, value: currentSetup.sl },
                ]);
            } else {
                slLineRef.current.setData([]);
            }
        }

        // Draw diagonal dashed line from entry point to TP
        if (diagonalLineRef.current && currentSetup.entry_price && currentSetup.tp) {
            if ((entryTime as number) < (safeEndTime as number)) {
                diagonalLineRef.current.setData([
                    { time: entryTime, value: currentSetup.entry_price },
                    { time: safeEndTime, value: currentSetup.tp },
                ]);
            } else {
                diagonalLineRef.current.setData([]);
            }
        }

        // Auto-fit content
        chartRef.current.timeScale().fitContent();
    }, [currentSetup, selectedTrade, highlightedStep]);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col gap-4 p-4"
        >
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                    <h2 className="text-xl font-bold">Trade Visualizer</h2>
                    <p className="text-sm text-muted-foreground">
                        Click on chart markers or steps to highlight
                    </p>
                </div>

                {/* Backtest Selector */}
                <div className="flex items-center gap-3">
                    <History className="h-4 w-4 text-muted-foreground" />
                    <Select value={selectedBacktestId} onValueChange={setSelectedBacktestId}>
                        <SelectTrigger className="w-[300px]">
                            <SelectValue placeholder="Select a backtest" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="current">
                                <div className="flex items-center gap-2">
                                    {hasCurrentSetups ? (
                                        <Circle className="h-2 w-2 fill-green-500 text-green-500" />
                                    ) : (
                                        <Circle className="h-2 w-2 text-gray-500" />
                                    )}
                                    <span>Current Backtest</span>
                                    <span className="text-xs text-muted-foreground">
                                        ({currentTradeSetups?.length ?? 0} trades)
                                    </span>
                                </div>
                            </SelectItem>

                            {backtestHistory.length > 0 && (
                                <>
                                    <div className="px-2 py-1.5 text-xs text-muted-foreground border-t border-border mt-1">
                                        Saved Backtests ({backtestHistory.length})
                                    </div>
                                    {backtestHistory.map((bt) => {
                                        const hasSetups = bt.tradeSetups && bt.tradeSetups.length > 0;
                                        return (
                                            <SelectItem key={bt.id} value={bt.id}>
                                                <div className="flex items-center gap-2">
                                                    {hasSetups ? (
                                                        <Circle className="h-2 w-2 fill-green-500 text-green-500" />
                                                    ) : (
                                                        <Circle className="h-2 w-2 text-gray-500" />
                                                    )}
                                                    <span>{bt.name || bt.symbol}</span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {bt.timeframe}
                                                    </span>
                                                    {hasSetups && (
                                                        <span className="text-xs text-green-500">
                                                            ({bt.tradeSetups?.length} setups)
                                                        </span>
                                                    )}
                                                </div>
                                            </SelectItem>
                                        );
                                    })}
                                </>
                            )}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Backtest Info */}
            {selectedBacktest && (
                <div className="flex items-center gap-4 px-3 py-2 bg-secondary/30 rounded-lg text-sm">
                    <span className="font-medium">{selectedBacktest.symbol}</span>
                    <span className="text-muted-foreground">{selectedBacktest.timeframe}</span>
                    <span className="text-muted-foreground">
                        {selectedBacktest.startDate} → {selectedBacktest.endDate}
                    </span>
                </div>
            )}

            {activeTradeSetups.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-[400px] text-muted-foreground border border-dashed border-border rounded-lg">
                    <AlertTriangle className="h-10 w-10 mb-3 opacity-40" />
                    <p className="text-base">No trade setups</p>
                    <p className="text-xs mt-1 opacity-70">Run a backtest with ICT strategy</p>
                </div>
            ) : (
                <>
                    {/* Trade Buttons */}
                    <div className="flex items-center gap-2 flex-wrap">
                        {activeTradeSetups.map((setup, index) => (
                            <Button
                                key={index}
                                variant={selectedTrade === index ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => { setSelectedTrade(index); setHighlightedStep(null); }}
                                className="flex items-center gap-2"
                            >
                                {setup.direction === 'long' ? (
                                    <TrendingUp className="h-3.5 w-3.5 text-green-500" />
                                ) : (
                                    <TrendingDown className="h-3.5 w-3.5 text-red-500" />
                                )}
                                <span>#{setup.trade_number}</span>
                            </Button>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {/* Chart */}
                        <div className="lg:col-span-2 flex flex-col gap-3">
                            {/* Trade Info Bar */}
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-medium uppercase tracking-wide">
                                    {currentSetup?.direction} @ {currentSetup?.entry_price?.toFixed(2)}
                                </span>
                                <div className="flex items-center gap-4">
                                    <span className="flex items-center gap-1.5">
                                        <div className="w-4 h-0.5 rounded bg-teal-400" style={{ background: 'repeating-linear-gradient(90deg, rgba(45, 212, 191, 0.9) 0px, rgba(45, 212, 191, 0.9) 3px, transparent 3px, transparent 6px)' }} />
                                        Entry
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <div className="w-4 h-0.5 rounded" style={{ background: 'repeating-linear-gradient(90deg, #ef4444 0px, #ef4444 2px, transparent 2px, transparent 4px)' }} />
                                        SL: {currentSetup?.sl?.toFixed(2)}
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <div className="w-4 h-0.5 rounded" style={{ background: 'repeating-linear-gradient(90deg, #10b981 0px, #10b981 2px, transparent 2px, transparent 4px)' }} />
                                        TP: {currentSetup?.tp?.toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            <div
                                ref={chartContainerRef}
                                className="h-[400px] w-full rounded-lg border border-border bg-card/50 overflow-hidden cursor-crosshair"
                            />

                            {/* Compact Legend */}
                            <div className="flex items-center gap-3 text-xs">
                                {Object.entries(STEP_COLORS).map(([type, color]) => (
                                    <div key={type} className="flex items-center gap-1">
                                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                                        <span className="capitalize opacity-70">{type}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Steps Panel */}
                        <div className="flex flex-col gap-2">
                            <button
                                onClick={() => setExpandedSteps(!expandedSteps)}
                                className="flex items-center justify-between text-sm font-medium px-1 py-1"
                            >
                                <span>Steps ({currentSetup?.steps?.length ?? 0})</span>
                                {expandedSteps ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>

                            {expandedSteps && currentSetup && (
                                <div className="flex flex-col gap-1.5 max-h-[420px] overflow-y-auto pr-1">
                                    {currentSetup.steps.map((step, index) => {
                                        const isHighlighted = highlightedStep === index;
                                        return (
                                            <motion.button
                                                key={index}
                                                onClick={() => handleStepClick(index)}
                                                initial={{ opacity: 0, x: 10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: index * 0.03 }}
                                                className={`
                                                    relative text-left p-2.5 rounded-lg border transition-all cursor-pointer
                                                    ${isHighlighted
                                                        ? 'border-violet-500 bg-violet-500/10 ring-1 ring-violet-500/50'
                                                        : 'border-border bg-card hover:bg-secondary/50'
                                                    }
                                                `}
                                                style={{
                                                    borderLeftColor: isHighlighted ? '#8b5cf6' : (STEP_COLORS[step.type] || '#888'),
                                                    borderLeftWidth: 3
                                                }}
                                            >
                                                <div className="flex items-center gap-2">
                                                    <div
                                                        className="flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold"
                                                        style={{
                                                            backgroundColor: isHighlighted ? '#8b5cf6' : `${STEP_COLORS[step.type] || '#888'}30`,
                                                            color: isHighlighted ? '#fff' : (STEP_COLORS[step.type] || '#888')
                                                        }}
                                                    >
                                                        {STEP_LABELS[step.type] || step.step}
                                                    </div>
                                                    <span className="font-medium text-xs">{step.name}</span>
                                                    <span className="text-[10px] text-muted-foreground ml-auto">
                                                        Bar {step.bar_index + 1}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-muted-foreground mt-1 pl-7">
                                                    {step.info}
                                                </p>

                                                {step.type === 'entry' && (
                                                    <div className="flex items-center gap-2 mt-1.5 pl-7 text-[10px]">
                                                        <span className="text-blue-400">Entry: {step.entry_price?.toFixed(2)}</span>
                                                        <span className="text-red-400">SL: {step.sl?.toFixed(2)}</span>
                                                        <span className="text-green-400">TP: {step.tp?.toFixed(2)}</span>
                                                    </div>
                                                )}
                                            </motion.button>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Candle Summary */}
                            {currentSetup && (
                                <div className="mt-2 pt-2 border-t border-border">
                                    <div className="text-xs text-muted-foreground">
                                        {currentSetup.candles.length} candles in setup
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </motion.div>
    );
}
