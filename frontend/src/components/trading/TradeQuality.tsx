'use client';

import { motion } from 'framer-motion';
import { BarChart3, TrendingUp, TrendingDown, Clock, DollarSign } from 'lucide-react';
import type { TradeQuality as TradeQualityType } from '@/lib/analytics';

interface TradeQualityProps {
    data: TradeQualityType;
}

export function TradeQuality({ data }: TradeQualityProps) {
    const formatCurrency = (value: number) => {
        const formatted = Math.abs(value).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
        return value >= 0 ? `$${formatted}` : `-$${formatted}`;
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            {/* Header */}
            <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">Trade Quality</h3>
            </div>

            {/* Risk/Reward Summary */}
            <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-green-500/10 border border-green-500/20 p-3 text-center">
                    <div className="text-xs text-muted-foreground">Avg Win</div>
                    <div className="mt-1 text-lg font-bold text-green-500">
                        {formatCurrency(data.avgWin)}
                    </div>
                </div>
                <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-center">
                    <div className="text-xs text-muted-foreground">Avg Loss</div>
                    <div className="mt-1 text-lg font-bold text-red-500">
                        {formatCurrency(data.avgLoss)}
                    </div>
                </div>
                <div className="rounded-lg bg-primary/10 border border-primary/20 p-3 text-center">
                    <div className="text-xs text-muted-foreground">R:R Ratio</div>
                    <div className={`mt-1 text-lg font-bold ${data.riskRewardRatio >= 1.5 ? 'text-green-500' : data.riskRewardRatio >= 1 ? 'text-yellow-500' : 'text-red-500'}`}>
                        {data.riskRewardRatio.toFixed(2)}
                    </div>
                </div>
            </div>

            {/* Duration Analysis */}
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    Performance by Duration
                </div>
                <div className="space-y-1">
                    {data.durationDistribution.map((bucket) => (
                        <div key={bucket.bucket} className="flex items-center gap-2">
                            <div className="w-14 text-xs text-muted-foreground">{bucket.bucket}</div>
                            <div className="flex-1 h-5 rounded bg-secondary/30 overflow-hidden relative">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{
                                        width: `${Math.min(100, (bucket.count / Math.max(...data.durationDistribution.map(d => d.count))) * 100)}%`
                                    }}
                                    transition={{ delay: 0.2, duration: 0.5 }}
                                    className={`h-full ${bucket.avgPnl >= 0 ? 'bg-green-500/60' : 'bg-red-500/60'}`}
                                />
                            </div>
                            <div className="w-20 text-right text-xs">
                                <span className={bucket.avgPnl >= 0 ? 'text-green-500' : 'text-red-500'}>
                                    {formatCurrency(bucket.avgPnl)}
                                </span>
                                <span className="text-muted-foreground ml-1">({bucket.count})</span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Profit Distribution */}
            <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <DollarSign className="h-3 w-3" />
                    P&L Distribution
                </div>
                <div className="flex h-20 items-end gap-1">
                    {data.profitDistribution.map((bucket, index) => {
                        const maxCount = Math.max(...data.profitDistribution.map(d => d.count));
                        const height = maxCount > 0 ? (bucket.count / maxCount) * 100 : 0;
                        const isProfit = index >= 3;

                        return (
                            <motion.div
                                key={bucket.bucket}
                                initial={{ height: 0 }}
                                animate={{ height: `${height}%` }}
                                transition={{ delay: index * 0.1, duration: 0.3 }}
                                className={`flex-1 rounded-t ${isProfit ? 'bg-green-500/60' : 'bg-red-500/60'} 
                  min-h-[4px] relative group cursor-default`}
                                title={`${bucket.bucket}: ${bucket.count} trades`}
                            >
                                <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] opacity-0 group-hover:opacity-100 whitespace-nowrap">
                                    {bucket.count}
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Loss</span>
                    <span>Profit</span>
                </div>
            </div>

            {/* Largest Trades */}
            {(data.largestWin || data.largestLoss) && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                    {data.largestWin && (
                        <div className="text-center">
                            <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                                <TrendingUp className="h-3 w-3 text-green-500" />
                                Largest Win
                            </div>
                            <div className="text-green-500 font-bold">
                                {formatCurrency(data.largestWin.pnl)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                                +{data.largestWin.return_pct.toFixed(1)}%
                            </div>
                        </div>
                    )}
                    {data.largestLoss && (
                        <div className="text-center">
                            <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                                <TrendingDown className="h-3 w-3 text-red-500" />
                                Largest Loss
                            </div>
                            <div className="text-red-500 font-bold">
                                {formatCurrency(data.largestLoss.pnl)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                                {data.largestLoss.return_pct.toFixed(1)}%
                            </div>
                        </div>
                    )}
                </div>
            )}
        </motion.div>
    );
}
