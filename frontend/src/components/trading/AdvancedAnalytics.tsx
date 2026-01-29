'use client';

import { motion } from 'framer-motion';
import { BarChart3, LineChart } from 'lucide-react';
import { TimeAnalysis } from './TimeAnalysis';
import { TradeQuality } from './TradeQuality';
import { StreakAnalysis } from './StreakAnalysis';
import { calculateAdvancedAnalytics } from '@/lib/analytics';
import type { Trade } from '@/lib/api';
import { useMemo } from 'react';

interface AdvancedAnalyticsProps {
    trades: Trade[];
}

export function AdvancedAnalytics({ trades }: AdvancedAnalyticsProps) {
    const analytics = useMemo(() => calculateAdvancedAnalytics(trades), [trades]);

    if (trades.length === 0) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex h-full flex-col items-center justify-center text-center p-8"
            >
                <LineChart className="h-12 w-12 text-muted-foreground/50 mb-4" />
                <div className="text-lg font-medium text-muted-foreground">No Analytics Available</div>
                <div className="text-sm text-muted-foreground/70 mt-1">
                    Run a backtest to see advanced analytics
                </div>
            </motion.div>
        );
    }

    if (trades.length < 3) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex h-full flex-col items-center justify-center text-center p-8"
            >
                <BarChart3 className="h-12 w-12 text-muted-foreground/50 mb-4" />
                <div className="text-lg font-medium text-muted-foreground">Insufficient Data</div>
                <div className="text-sm text-muted-foreground/70 mt-1">
                    Need at least 3 trades for meaningful analytics
                </div>
                <div className="text-xs text-muted-foreground/50 mt-2">
                    Current: {trades.length} trade{trades.length !== 1 ? 's' : ''}
                </div>
            </motion.div>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
        >
            {/* Time Analysis */}
            <div className="rounded-xl border border-border bg-card p-4">
                <TimeAnalysis data={analytics.timeAnalysis} />
            </div>

            {/* Trade Quality */}
            <div className="rounded-xl border border-border bg-card p-4">
                <TradeQuality data={analytics.tradeQuality} />
            </div>

            {/* Psychology & Streaks */}
            <div className="rounded-xl border border-border bg-card p-4">
                <StreakAnalysis data={analytics.streakAnalysis} />
            </div>
        </motion.div>
    );
}
