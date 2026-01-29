'use client';

import { motion } from 'framer-motion';
import { Clock, Sun, Moon } from 'lucide-react';
import type { TimeAnalysis as TimeAnalysisType } from '@/lib/analytics';

interface TimeAnalysisProps {
    data: TimeAnalysisType;
}

export function TimeAnalysis({ data }: TimeAnalysisProps) {

    const formatHour = (hour: number) => {
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const h = hour % 12 || 12;
        return `${h}${ampm}`;
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
        >
            {/* Header */}
            <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">Time Analysis</h3>
            </div>

            {/* Insights */}
            <div className="grid grid-cols-2 gap-3">
                {data.bestHour && (
                    <div className="rounded-lg bg-green-500/10 border border-green-500/20 p-3">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Sun className="h-3 w-3" />
                            Best Hour
                        </div>
                        <div className="mt-1 text-lg font-bold text-green-500">
                            {formatHour(data.bestHour.hour)}
                        </div>
                        <div className="text-xs text-green-500/80">
                            {data.bestHour.winRate.toFixed(0)}% win rate
                        </div>
                    </div>
                )}
                {data.worstHour && (
                    <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Moon className="h-3 w-3" />
                            Worst Hour
                        </div>
                        <div className="mt-1 text-lg font-bold text-red-500">
                            {formatHour(data.worstHour.hour)}
                        </div>
                        <div className="text-xs text-red-500/80">
                            {data.worstHour.winRate.toFixed(0)}% win rate
                        </div>
                    </div>
                )}
            </div>

            {/* Hour Bar Chart */}
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <div className="text-xs text-muted-foreground">Performance by Hour</div>
                    <div className="flex items-center gap-4 text-[10px]">
                        <div className="flex items-center gap-1">
                            <div className="w-2 h-2 rounded-full bg-green-500" />
                            <span className="text-muted-foreground">Wins</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <div className="w-2 h-2 rounded-full bg-red-500" />
                            <span className="text-muted-foreground">Losses</span>
                        </div>
                    </div>
                </div>
                <div className="flex items-end gap-0.5 h-36 px-1 bg-secondary/20 rounded-lg p-2">
                    {data.byHour.map((hour) => {
                        const wins = Math.round(hour.trades * (hour.winRate / 100));
                        const losses = hour.trades - wins;
                        // Create array of individual trades: losses first (bottom), then wins (top)
                        const tradeSquares: ('win' | 'loss')[] = [
                            ...Array(losses).fill('loss'),
                            ...Array(wins).fill('win')
                        ];

                        return (
                            <div
                                key={hour.hour}
                                className="flex-1 flex flex-col justify-end items-center h-full group cursor-pointer relative"
                            >
                                {/* Stack of trade squares */}
                                <div className="flex flex-col-reverse gap-[1px] items-center">
                                    {tradeSquares.map((type, idx) => (
                                        <div
                                            key={idx}
                                            className={`w-2 h-2 rounded-[2px] ${type === 'win' ? 'bg-green-500' : 'bg-red-500'
                                                }`}
                                        />
                                    ))}
                                </div>
                                {/* Tooltip on hover */}
                                <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover:block z-20">
                                    <div className="bg-popover border border-border rounded-md px-2 py-1 text-[10px] shadow-xl whitespace-nowrap">
                                        <div className="font-semibold">{hour.hour}:00</div>
                                        <div><span className="text-green-500">{wins}W</span> / <span className="text-red-500">{losses}L</span></div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                {/* X-axis labels - all 24 hours */}
                <div className="flex justify-between text-[8px] text-muted-foreground px-1">
                    {Array.from({ length: 24 }, (_, i) => (
                        <span key={i} className="flex-1 text-center">{i.toString().padStart(2, '0')}</span>
                    ))}
                </div>
            </div>

            {/* Day of Week */}
            <div className="space-y-2">
                <div className="text-xs text-muted-foreground">Performance by Day</div>
                <div className="space-y-1">
                    {data.byDayOfWeek.map((day) => (
                        <div key={day.day} className="flex items-center gap-2">
                            <div className="w-12 text-xs text-muted-foreground">{day.day.slice(0, 3)}</div>
                            <div className="flex-1 h-5 rounded bg-secondary/30 overflow-hidden">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${day.winRate}%` }}
                                    transition={{ delay: 0.2, duration: 0.5 }}
                                    className={`h-full ${day.winRate >= 50 ? 'bg-green-500/70' : 'bg-red-500/70'}`}
                                />
                            </div>
                            <div className="w-16 text-right text-xs">
                                <span className={day.winRate >= 50 ? 'text-green-500' : 'text-red-500'}>
                                    {day.winRate.toFixed(0)}%
                                </span>
                                <span className="text-muted-foreground ml-1">({day.trades})</span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </motion.div>
    );
}
