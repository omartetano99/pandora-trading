'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Trash2, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createChart, CandlestickSeries, Time } from 'lightweight-charts';

interface ParsedCandle {
    open: number;
    high: number;
    low: number;
    close: number;
    time: number;
}

// Parse a single candle line from the log format
function parseCandleLine(line: string): ParsedCandle | null {
    // Match format: 🟢 O:2421.62 H:2438.02 L:2420.36 C:2427.51
    // or: O:2421.62 H:2438.02 L:2420.36 C:2427.51
    const match = line.match(/O:(\d+\.?\d*)\s*H:(\d+\.?\d*)\s*L:(\d+\.?\d*)\s*C:(\d+\.?\d*)/i);

    if (match) {
        return {
            open: parseFloat(match[1]),
            high: parseFloat(match[2]),
            low: parseFloat(match[3]),
            close: parseFloat(match[4]),
            time: 0, // Will be set when building the array
        };
    }
    return null;
}

// Parse multiple lines of candle data
function parseCandles(text: string): ParsedCandle[] {
    const lines = text.split('\n').filter(line => line.trim());
    const candles: ParsedCandle[] = [];

    // Start time - arbitrary but consistent
    const startTime = Math.floor(Date.now() / 1000) - lines.length * 900; // 15min intervals going back

    for (let i = 0; i < lines.length; i++) {
        const parsed = parseCandleLine(lines[i]);
        if (parsed) {
            parsed.time = startTime + i * 900; // 15 min intervals
            candles.push(parsed);
        }
    }

    return candles;
}

const EXAMPLE_DATA = `🟢 O:2421.62 H:2438.02 L:2420.36 C:2427.51
🟢 O:2659.23 H:2670.57 L:2652.61 C:2662.64
🟢 O:2675.59 H:2705.29 L:2691.85 C:2699.39
🔴 O:2710.50 H:2715.30 L:2695.20 C:2698.80
🔴 O:2698.80 H:2702.40 L:2680.15 C:2685.30
🟢 O:2758.41 H:2775.80 L:2756.20 C:2762.19`;

export function CandleCreator() {
    const [inputText, setInputText] = useState(EXAMPLE_DATA);
    const [candles, setCandles] = useState<ParsedCandle[]>([]);
    const [error, setError] = useState<string | null>(null);

    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
    const seriesRef = useRef<ReturnType<ReturnType<typeof createChart>['addSeries']> | null>(null);

    // Initialize chart
    useEffect(() => {
        if (!chartContainerRef.current) return;

        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { color: 'transparent' },
                textColor: '#9ca3af',
            },
            grid: {
                vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
                horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
            },
            crosshair: {
                mode: 1,
                vertLine: {
                    color: 'rgba(16, 185, 129, 0.5)',
                    width: 1,
                    style: 2,
                },
                horzLine: {
                    color: 'rgba(16, 185, 129, 0.5)',
                    width: 1,
                    style: 2,
                },
            },
            rightPriceScale: {
                borderColor: 'rgba(255, 255, 255, 0.1)',
            },
            timeScale: {
                borderColor: 'rgba(255, 255, 255, 0.1)',
                timeVisible: false,
            },
        });

        const candlestickSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#10b981',
            downColor: '#ef4444',
            borderUpColor: '#10b981',
            borderDownColor: '#ef4444',
            wickUpColor: '#10b981',
            wickDownColor: '#ef4444',
        });

        chartRef.current = chart;
        seriesRef.current = candlestickSeries;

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
    }, []);

    // Update chart when candles change
    useEffect(() => {
        if (!seriesRef.current || candles.length === 0) return;

        const chartData = candles.map((c) => ({
            time: c.time as Time,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
        }));

        seriesRef.current.setData(chartData);
        chartRef.current?.timeScale().fitContent();
    }, [candles]);

    const handleRender = () => {
        const parsed = parseCandles(inputText);
        if (parsed.length === 0) {
            setError('No valid candle data found. Use format: O:1234.56 H:1235.00 L:1233.00 C:1234.80');
            setCandles([]);
        } else {
            setError(null);
            setCandles(parsed);
        }
    };

    const handleClear = () => {
        setInputText('');
        setCandles([]);
        setError(null);
        if (seriesRef.current) {
            seriesRef.current.setData([]);
        }
    };

    const handleLoadExample = () => {
        setInputText(EXAMPLE_DATA);
        setError(null);
    };

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col gap-4 p-4"
        >
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold">Candle Creator</h2>
                    <p className="text-sm text-muted-foreground">
                        Paste candle data from strategy logs to visualize
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Input Area */}
                <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Candle Data (one per line)</span>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleLoadExample}
                                className="text-xs"
                            >
                                Load Example
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleClear}
                                className="text-xs"
                            >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Clear
                            </Button>
                        </div>
                    </div>

                    <textarea
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        placeholder={`Paste candle data here...\n\nFormat: O:1234.56 H:1235.00 L:1233.00 C:1234.80\nor: 🟢 O:1234.56 H:1235.00 L:1233.00 C:1234.80`}
                        className="h-[300px] w-full rounded-lg border border-border bg-secondary/50 p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                    />

                    <Button
                        onClick={handleRender}
                        className="w-full bg-primary hover:bg-primary/90"
                    >
                        <BarChart3 className="h-4 w-4 mr-2" />
                        Render Candles ({parseCandles(inputText).length} found)
                    </Button>

                    {error && (
                        <div className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                            {error}
                        </div>
                    )}

                    {/* Format Help */}
                    <div className="text-xs text-muted-foreground bg-secondary/30 rounded-lg p-3 space-y-1">
                        <p className="font-medium">Supported formats:</p>
                        <p>• <code className="bg-secondary px-1 rounded">O:1234.56 H:1235.00 L:1233.00 C:1234.80</code></p>
                        <p>• <code className="bg-secondary px-1 rounded">🟢 O:1234.56 H:1235.00 L:1233.00 C:1234.80</code></p>
                        <p>• Paste directly from strategy log output</p>
                    </div>
                </div>

                {/* Chart Area */}
                <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                            Candlestick Preview ({candles.length} candles)
                        </span>
                    </div>

                    <div
                        ref={chartContainerRef}
                        className="h-[400px] w-full rounded-lg border border-border bg-card overflow-hidden"
                    />

                    {/* Candle List */}
                    {candles.length > 0 && (
                        <div className="max-h-[150px] overflow-y-auto rounded-lg border border-border bg-secondary/30">
                            <table className="w-full text-xs">
                                <thead className="sticky top-0 bg-secondary">
                                    <tr className="border-b border-border">
                                        <th className="px-2 py-1.5 text-left font-medium">#</th>
                                        <th className="px-2 py-1.5 text-right font-medium">Open</th>
                                        <th className="px-2 py-1.5 text-right font-medium">High</th>
                                        <th className="px-2 py-1.5 text-right font-medium">Low</th>
                                        <th className="px-2 py-1.5 text-right font-medium">Close</th>
                                        <th className="px-2 py-1.5 text-center font-medium">Type</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {candles.map((c, i) => (
                                        <tr key={i} className="border-b border-border/50 hover:bg-secondary/50">
                                            <td className="px-2 py-1 text-muted-foreground">{i + 1}</td>
                                            <td className="px-2 py-1 text-right font-mono">{c.open.toFixed(2)}</td>
                                            <td className="px-2 py-1 text-right font-mono">{c.high.toFixed(2)}</td>
                                            <td className="px-2 py-1 text-right font-mono">{c.low.toFixed(2)}</td>
                                            <td className="px-2 py-1 text-right font-mono">{c.close.toFixed(2)}</td>
                                            <td className="px-2 py-1 text-center">
                                                {c.close > c.open ? '🟢' : c.close < c.open ? '🔴' : '⚪'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
}
