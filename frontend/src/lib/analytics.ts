import type { Trade } from './api';

// ===== Analytics Data Types =====

export interface TimeAnalysis {
    byHour: { hour: number; trades: number; winRate: number; avgPnl: number }[];
    byDayOfWeek: { day: string; trades: number; winRate: number; avgPnl: number }[];
    bestHour: { hour: number; winRate: number } | null;
    worstHour: { hour: number; winRate: number } | null;
    bestDay: { day: string; winRate: number } | null;
    worstDay: { day: string; winRate: number } | null;
}

export interface TradeQuality {
    avgWin: number;
    avgLoss: number;
    riskRewardRatio: number;
    largestWin: Trade | null;
    largestLoss: Trade | null;
    durationDistribution: { bucket: string; count: number; avgPnl: number }[];
    profitDistribution: { bucket: string; count: number }[];
}

export interface StreakAnalysis {
    currentStreak: { type: 'win' | 'loss' | 'none'; count: number };
    longestWinStreak: number;
    longestLossStreak: number;
    avgRecoveryTrades: number;
    performanceAfterWin: number;
    performanceAfterLoss: number;
    tiltRisk: 'low' | 'medium' | 'high';
}

export interface AdvancedAnalytics {
    timeAnalysis: TimeAnalysis;
    tradeQuality: TradeQuality;
    streakAnalysis: StreakAnalysis;
}

// ===== Time Analysis Calculations =====

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function calculateTimeAnalysis(trades: Trade[]): TimeAnalysis {
    if (trades.length === 0) {
        return {
            byHour: Array.from({ length: 24 }, (_, i) => ({ hour: i, trades: 0, winRate: 0, avgPnl: 0 })),
            byDayOfWeek: DAYS.map(day => ({ day, trades: 0, winRate: 0, avgPnl: 0 })),
            bestHour: null,
            worstHour: null,
            bestDay: null,
            worstDay: null,
        };
    }

    // Group by hour
    const hourGroups: Map<number, Trade[]> = new Map();
    const dayGroups: Map<number, Trade[]> = new Map();

    for (const trade of trades) {
        const date = new Date(trade.entry_time * 1000);
        // Use UTC hours/day to match backend filtering (yfinance data is in UTC)
        const hour = date.getUTCHours();
        const day = date.getUTCDay();

        if (!hourGroups.has(hour)) hourGroups.set(hour, []);
        hourGroups.get(hour)!.push(trade);

        if (!dayGroups.has(day)) dayGroups.set(day, []);
        dayGroups.get(day)!.push(trade);
    }

    // Calculate stats by hour
    const byHour = Array.from({ length: 24 }, (_, hour) => {
        const hourTrades = hourGroups.get(hour) || [];
        const wins = hourTrades.filter(t => t.pnl > 0).length;
        const totalPnl = hourTrades.reduce((sum, t) => sum + t.pnl, 0);
        return {
            hour,
            trades: hourTrades.length,
            winRate: hourTrades.length > 0 ? (wins / hourTrades.length) * 100 : 0,
            avgPnl: hourTrades.length > 0 ? totalPnl / hourTrades.length : 0,
        };
    });

    // Calculate stats by day
    const byDayOfWeek = DAYS.map((day, index) => {
        const dayTrades = dayGroups.get(index) || [];
        const wins = dayTrades.filter(t => t.pnl > 0).length;
        const totalPnl = dayTrades.reduce((sum, t) => sum + t.pnl, 0);
        return {
            day,
            trades: dayTrades.length,
            winRate: dayTrades.length > 0 ? (wins / dayTrades.length) * 100 : 0,
            avgPnl: dayTrades.length > 0 ? totalPnl / dayTrades.length : 0,
        };
    });

    // Find best/worst hours and days (minimum 2 trades)
    const validHours = byHour.filter(h => h.trades >= 2);
    const validDays = byDayOfWeek.filter(d => d.trades >= 2);

    const bestHour = validHours.length > 0
        ? validHours.reduce((best, h) => h.winRate > best.winRate ? h : best)
        : null;
    const worstHour = validHours.length > 0
        ? validHours.reduce((worst, h) => h.winRate < worst.winRate ? h : worst)
        : null;
    const bestDay = validDays.length > 0
        ? validDays.reduce((best, d) => d.winRate > best.winRate ? d : best)
        : null;
    const worstDay = validDays.length > 0
        ? validDays.reduce((worst, d) => d.winRate < worst.winRate ? d : worst)
        : null;

    return {
        byHour,
        byDayOfWeek,
        bestHour: bestHour ? { hour: bestHour.hour, winRate: bestHour.winRate } : null,
        worstHour: worstHour ? { hour: worstHour.hour, winRate: worstHour.winRate } : null,
        bestDay: bestDay ? { day: bestDay.day, winRate: bestDay.winRate } : null,
        worstDay: worstDay ? { day: worstDay.day, winRate: worstDay.winRate } : null,
    };
}

// ===== Trade Quality Calculations =====

export function calculateTradeQuality(trades: Trade[]): TradeQuality {
    if (trades.length === 0) {
        return {
            avgWin: 0,
            avgLoss: 0,
            riskRewardRatio: 0,
            largestWin: null,
            largestLoss: null,
            durationDistribution: [],
            profitDistribution: [],
        };
    }

    const wins = trades.filter(t => t.pnl > 0);
    const losses = trades.filter(t => t.pnl < 0);

    const avgWin = wins.length > 0 ? wins.reduce((sum, t) => sum + t.pnl, 0) / wins.length : 0;
    const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0) / losses.length) : 0;
    const riskRewardRatio = avgLoss > 0 ? avgWin / avgLoss : 0;

    const largestWin = wins.length > 0 ? wins.reduce((max, t) => t.pnl > max.pnl ? t : max) : null;
    const largestLoss = losses.length > 0 ? losses.reduce((min, t) => t.pnl < min.pnl ? t : min) : null;

    // Duration distribution
    const durationBuckets = [
        { name: '<1h', maxSeconds: 3600 },
        { name: '1-4h', maxSeconds: 14400 },
        { name: '4-24h', maxSeconds: 86400 },
        { name: '1-3d', maxSeconds: 259200 },
        { name: '>3d', maxSeconds: Infinity },
    ];

    const durationDistribution = durationBuckets.map(bucket => {
        const bucketTrades = trades.filter(t => {
            const duration = t.exit_time - t.entry_time;
            const prevMax = durationBuckets[durationBuckets.indexOf(bucket) - 1]?.maxSeconds || 0;
            return duration > prevMax && duration <= bucket.maxSeconds;
        });
        return {
            bucket: bucket.name,
            count: bucketTrades.length,
            avgPnl: bucketTrades.length > 0 ? bucketTrades.reduce((sum, t) => sum + t.pnl, 0) / bucketTrades.length : 0,
        };
    });

    // Profit distribution
    const profitBuckets = [
        { name: '<-$500', check: (pnl: number) => pnl < -500 },
        { name: '-$500 to -$100', check: (pnl: number) => pnl >= -500 && pnl < -100 },
        { name: '-$100 to $0', check: (pnl: number) => pnl >= -100 && pnl < 0 },
        { name: '$0 to $100', check: (pnl: number) => pnl >= 0 && pnl < 100 },
        { name: '$100 to $500', check: (pnl: number) => pnl >= 100 && pnl < 500 },
        { name: '>$500', check: (pnl: number) => pnl >= 500 },
    ];

    const profitDistribution = profitBuckets.map(bucket => ({
        bucket: bucket.name,
        count: trades.filter(t => bucket.check(t.pnl)).length,
    }));

    return {
        avgWin,
        avgLoss,
        riskRewardRatio,
        largestWin,
        largestLoss,
        durationDistribution,
        profitDistribution,
    };
}

// ===== Streak Analysis Calculations =====

export function calculateStreakAnalysis(trades: Trade[]): StreakAnalysis {
    if (trades.length === 0) {
        return {
            currentStreak: { type: 'none', count: 0 },
            longestWinStreak: 0,
            longestLossStreak: 0,
            avgRecoveryTrades: 0,
            performanceAfterWin: 0,
            performanceAfterLoss: 0,
            tiltRisk: 'low',
        };
    }

    // Sort by entry time
    const sortedTrades = [...trades].sort((a, b) => a.entry_time - b.entry_time);

    // Calculate streaks
    let currentStreak: { type: 'win' | 'loss' | 'none'; count: number } = { type: 'none', count: 0 };
    let longestWinStreak = 0;
    let longestLossStreak = 0;
    let tempWinStreak = 0;
    let tempLossStreak = 0;

    for (const trade of sortedTrades) {
        if (trade.pnl > 0) {
            tempWinStreak++;
            tempLossStreak = 0;
            longestWinStreak = Math.max(longestWinStreak, tempWinStreak);
        } else {
            tempLossStreak++;
            tempWinStreak = 0;
            longestLossStreak = Math.max(longestLossStreak, tempLossStreak);
        }
    }

    // Current streak (from last trade)
    const lastTrade = sortedTrades[sortedTrades.length - 1];
    if (lastTrade.pnl > 0) {
        let count = 0;
        for (let i = sortedTrades.length - 1; i >= 0 && sortedTrades[i].pnl > 0; i--) count++;
        currentStreak = { type: 'win', count };
    } else {
        let count = 0;
        for (let i = sortedTrades.length - 1; i >= 0 && sortedTrades[i].pnl <= 0; i--) count++;
        currentStreak = { type: 'loss', count };
    }

    // Performance after win/loss
    const afterWinTrades: Trade[] = [];
    const afterLossTrades: Trade[] = [];

    for (let i = 1; i < sortedTrades.length; i++) {
        if (sortedTrades[i - 1].pnl > 0) {
            afterWinTrades.push(sortedTrades[i]);
        } else {
            afterLossTrades.push(sortedTrades[i]);
        }
    }

    const performanceAfterWin = afterWinTrades.length > 0
        ? (afterWinTrades.filter(t => t.pnl > 0).length / afterWinTrades.length) * 100
        : 0;
    const performanceAfterLoss = afterLossTrades.length > 0
        ? (afterLossTrades.filter(t => t.pnl > 0).length / afterLossTrades.length) * 100
        : 0;

    // Calculate average recovery (trades to get back to profit after a loss)
    const recoveryTrades: number[] = [];
    let inLoss = false;
    let tradesInRecovery = 0;

    for (const trade of sortedTrades) {
        if (trade.pnl <= 0) {
            inLoss = true;
            tradesInRecovery++;
        } else if (inLoss) {
            tradesInRecovery++;
            recoveryTrades.push(tradesInRecovery);
            inLoss = false;
            tradesInRecovery = 0;
        }
    }

    const avgRecoveryTrades = recoveryTrades.length > 0
        ? recoveryTrades.reduce((sum, r) => sum + r, 0) / recoveryTrades.length
        : 0;

    // Tilt risk assessment
    const performanceDrop = performanceAfterWin - performanceAfterLoss;
    let tiltRisk: 'low' | 'medium' | 'high' = 'low';
    if (performanceDrop > 30) tiltRisk = 'high';
    else if (performanceDrop > 15) tiltRisk = 'medium';

    return {
        currentStreak,
        longestWinStreak,
        longestLossStreak,
        avgRecoveryTrades: Math.round(avgRecoveryTrades * 10) / 10,
        performanceAfterWin: Math.round(performanceAfterWin * 100) / 100,
        performanceAfterLoss: Math.round(performanceAfterLoss * 100) / 100,
        tiltRisk,
    };
}

// ===== Main Analytics Function =====

export function calculateAdvancedAnalytics(trades: Trade[]): AdvancedAnalytics {
    return {
        timeAnalysis: calculateTimeAnalysis(trades),
        tradeQuality: calculateTradeQuality(trades),
        streakAnalysis: calculateStreakAnalysis(trades),
    };
}
