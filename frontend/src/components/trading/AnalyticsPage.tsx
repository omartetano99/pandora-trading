'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Brain, Calendar, TrendingUp } from 'lucide-react';
import { AdvancedAnalytics } from './AdvancedAnalytics';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { BacktestResult } from '@/lib/storage';

interface AnalyticsPageProps {
    backtests: BacktestResult[];
}

export function AnalyticsPage({ backtests }: AnalyticsPageProps) {
    // Sort by timestamp descending (newest first)
    const sortedBacktests = useMemo(() => {
        return [...backtests].sort((a, b) => b.timestamp - a.timestamp);
    }, [backtests]);

    const [selectedBacktestId, setSelectedBacktestId] = useState<string | null>(
        sortedBacktests.length > 0 ? sortedBacktests[0].id : null
    );

    const selectedBacktest = useMemo(() => {
        return sortedBacktests.find(bt => bt.id === selectedBacktestId) || null;
    }, [sortedBacktests, selectedBacktestId]);

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    if (backtests.length === 0) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex h-[60vh] flex-col items-center justify-center text-center"
            >
                <Brain className="h-16 w-16 text-muted-foreground/30 mb-4" />
                <h2 className="text-xl font-semibold text-muted-foreground">No Backtests Available</h2>
                <p className="text-sm text-muted-foreground/70 mt-2 max-w-md">
                    Run some backtests first to see advanced analytics. Your backtest history will appear here for analysis.
                </p>
            </motion.div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
        >
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                        <Brain className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                        <h2 className="text-xl font-semibold">Advanced Analytics</h2>
                        <p className="text-sm text-muted-foreground">Deep insights from your trading data</p>
                    </div>
                </div>
            </div>

            {/* Backtest Selector */}
            <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex-1 min-w-[250px]">
                        <label className="text-xs text-muted-foreground mb-2 block">Select Backtest</label>
                        <Select
                            value={selectedBacktestId || undefined}
                            onValueChange={setSelectedBacktestId}
                        >
                            <SelectTrigger className="w-full bg-secondary border-border">
                                <SelectValue placeholder="Select a backtest" />
                            </SelectTrigger>
                            <SelectContent>
                                {sortedBacktests.map((bt, index) => (
                                    <SelectItem key={bt.id} value={bt.id}>
                                        <div className="flex items-center gap-3">
                                            {index === 0 && <span className="text-[10px] bg-primary/20 text-primary px-1.5 py-0.5 rounded">Latest</span>}
                                            <span className="font-medium">{bt.symbol}</span>
                                            <span className="text-muted-foreground">{bt.timeframe}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {formatDate(bt.startDate)} - {formatDate(bt.endDate)}
                                            </span>
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Selected Backtest Info */}
                    {selectedBacktest && (
                        <div className="flex items-center gap-6 text-sm">
                            <div className="flex items-center gap-2">
                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                <span className="text-muted-foreground">
                                    {formatDate(selectedBacktest.startDate)} → {formatDate(selectedBacktest.endDate)}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                                <span className="text-muted-foreground">
                                    {selectedBacktest.trades.length} trades
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className={`font-medium ${(selectedBacktest.metrics?.net_profit || 0) >= 0 ? 'text-green-500' : 'text-red-500'
                                    }`}>
                                    {(selectedBacktest.metrics?.net_profit || 0) >= 0 ? '+' : ''}
                                    ${selectedBacktest.metrics?.net_profit.toFixed(2) || '0.00'}
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Analytics Content */}
            {selectedBacktest ? (
                <AdvancedAnalytics trades={selectedBacktest.trades} />
            ) : (
                <div className="flex h-[40vh] items-center justify-center text-muted-foreground">
                    Select a backtest to view analytics
                </div>
            )}
        </motion.div>
    );
}
