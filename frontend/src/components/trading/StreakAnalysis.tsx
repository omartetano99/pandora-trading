'use client';

import { motion } from 'framer-motion';
import { Brain, Flame, TrendingUp, TrendingDown, Activity, AlertTriangle } from 'lucide-react';
import type { StreakAnalysis as StreakAnalysisType } from '@/lib/analytics';

interface StreakAnalysisProps {
    data: StreakAnalysisType;
}

export function StreakAnalysis({ data }: StreakAnalysisProps) {
    const getTiltColor = (risk: 'low' | 'medium' | 'high') => {
        switch (risk) {
            case 'low': return 'text-green-500 bg-green-500/10 border-green-500/20';
            case 'medium': return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20';
            case 'high': return 'text-red-500 bg-red-500/10 border-red-500/20';
        }
    };

    const getStreakIcon = () => {
        if (data.currentStreak.type === 'win') return <TrendingUp className="h-4 w-4 text-green-500" />;
        if (data.currentStreak.type === 'loss') return <TrendingDown className="h-4 w-4 text-red-500" />;
        return <Activity className="h-4 w-4 text-muted-foreground" />;
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            {/* Header */}
            <div className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">Psychology & Streaks</h3>
            </div>

            {/* Current Streak */}
            <div className={`rounded-lg p-4 border ${data.currentStreak.type === 'win'
                ? 'bg-green-500/10 border-green-500/20'
                : data.currentStreak.type === 'loss'
                    ? 'bg-red-500/10 border-red-500/20'
                    : 'bg-secondary/30 border-border'
                }`}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        {getStreakIcon()}
                        <span className="text-sm">Current Streak</span>
                    </div>
                    <div className={`text-2xl font-bold ${data.currentStreak.type === 'win' ? 'text-green-500' :
                        data.currentStreak.type === 'loss' ? 'text-red-500' : 'text-muted-foreground'
                        }`}>
                        {data.currentStreak.count} {data.currentStreak.type === 'win' ? 'Wins' : data.currentStreak.type === 'loss' ? 'Losses' : '-'}
                    </div>
                </div>
            </div>

            {/* Streak Records */}
            <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-green-500/10 border border-green-500/20 p-3">
                    <div className="flex items-center gap-2">
                        <Flame className="h-4 w-4 text-green-500" />
                        <span className="text-xs text-muted-foreground">Best Streak</span>
                    </div>
                    <div className="mt-1 text-2xl font-bold text-green-500">
                        {data.longestWinStreak}
                    </div>
                    <div className="text-xs text-green-500/70">consecutive wins</div>
                </div>
                <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3">
                    <div className="flex items-center gap-2">
                        <TrendingDown className="h-4 w-4 text-red-500" />
                        <span className="text-xs text-muted-foreground">Worst Streak</span>
                    </div>
                    <div className="mt-1 text-2xl font-bold text-red-500">
                        {data.longestLossStreak}
                    </div>
                    <div className="text-xs text-red-500/70">consecutive losses</div>
                </div>
            </div>

            {/* Performance After Win/Loss */}
            <div className="space-y-2">
                <div className="text-xs text-muted-foreground">Win Rate After...</div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-secondary/50 p-3">
                        <div className="flex items-center gap-1 text-xs text-green-500">
                            <TrendingUp className="h-3 w-3" />
                            After a Win
                        </div>
                        <div className="text-xl font-bold mt-1">
                            {data.performanceAfterWin.toFixed(0)}%
                        </div>
                    </div>
                    <div className="rounded-lg bg-secondary/50 p-3">
                        <div className="flex items-center gap-1 text-xs text-red-500">
                            <TrendingDown className="h-3 w-3" />
                            After a Loss
                        </div>
                        <div className="text-xl font-bold mt-1">
                            {data.performanceAfterLoss.toFixed(0)}%
                        </div>
                    </div>
                </div>
            </div>

            {/* Recovery & Tilt */}
            <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-secondary/30 p-3">
                    <div className="text-xs text-muted-foreground">Avg Recovery</div>
                    <div className="text-xl font-bold mt-1">
                        {data.avgRecoveryTrades} <span className="text-sm font-normal text-muted-foreground">trades</span>
                    </div>
                    <div className="text-xs text-muted-foreground">to profit after loss</div>
                </div>
                <div className={`rounded-lg p-3 border ${getTiltColor(data.tiltRisk)}`}>
                    <div className="flex items-center gap-1 text-xs">
                        <AlertTriangle className="h-3 w-3" />
                        Tilt Risk
                    </div>
                    <div className="text-xl font-bold mt-1 capitalize">
                        {data.tiltRisk}
                    </div>
                    <div className="text-xs opacity-70">
                        {data.tiltRisk === 'low' ? 'Consistent play' :
                            data.tiltRisk === 'medium' ? 'Monitor emotions' :
                                'Take breaks after losses'}
                    </div>
                </div>
            </div>

            {/* Insight */}
            {data.performanceAfterLoss < data.performanceAfterWin - 15 && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="rounded-lg bg-yellow-500/10 border border-yellow-500/20 p-3 text-sm"
                >
                    <div className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-yellow-500 flex-shrink-0 mt-0.5" />
                        <div>
                            <span className="font-medium text-yellow-500">Insight:</span>{' '}
                            <span className="text-muted-foreground">
                                Your win rate drops {(data.performanceAfterWin - data.performanceAfterLoss).toFixed(0)}% after a loss.
                                Consider taking a break or reducing position size after losing trades.
                            </span>
                        </div>
                    </div>
                </motion.div>
            )}
        </motion.div>
    );
}
