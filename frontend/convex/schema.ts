import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

// Trade schema for embedded trades array
const tradeValidator = v.object({
    entry_time: v.number(),
    exit_time: v.number(),
    entry_price: v.number(),
    exit_price: v.number(),
    size: v.number(),
    pnl: v.number(),
    return_pct: v.number(),
    side: v.union(v.literal("long"), v.literal("short")),
});

// Metrics schema for backtest results
const metricsValidator = v.object({
    net_profit: v.number(),
    net_profit_pct: v.number(),
    win_rate: v.number(),
    max_drawdown: v.number(),
    max_drawdown_pct: v.number(),
    sharpe_ratio: v.number(),
    profit_factor: v.number(),
    total_trades: v.number(),
    winning_trades: v.number(),
    losing_trades: v.number(),
    avg_trade_return: v.number(),
    best_trade: v.number(),
    worst_trade: v.number(),
    avg_trade_duration: v.string(),
    exposure_time: v.number(),
});

// Time filters for backtesting
const timeFiltersValidator = v.object({
    enabledDays: v.array(v.boolean()),   // [Sun, Mon, Tue, Wed, Thu, Fri, Sat]
    enabledHours: v.array(v.boolean()),  // [0, 1, 2, ..., 23]
});

// Trade step for visualization
const tradeStepValidator = v.object({
    step: v.number(),
    name: v.string(),
    bar_index: v.number(),
    info: v.string(),
    type: v.union(
        v.literal("bias"),
        v.literal("displacement"),
        v.literal("retracement"),
        v.literal("bos"),
        v.literal("csid"),
        v.literal("entry")
    ),
    shorty: v.optional(v.number()),
    entry_price: v.optional(v.number()),
    sl: v.optional(v.number()),
    tp: v.optional(v.number()),
});

// Setup candle for visualization
const setupCandleValidator = v.object({
    open: v.number(),
    high: v.number(),
    low: v.number(),
    close: v.number(),
    bar_index: v.number(),
});

// Trade setup for visualization
const tradeSetupValidator = v.object({
    direction: v.union(v.literal("long"), v.literal("short")),
    entry_price: v.number(),
    sl: v.number(),
    tp: v.number(),
    risk: v.number(),
    candles: v.array(setupCandleValidator),
    steps: v.array(tradeStepValidator),
    trade_number: v.number(),
});

export default defineSchema({
    // Include auth tables from @convex-dev/auth
    ...authTables,

    // Backtest results table
    backtests: defineTable({
        userId: v.id("users"),
        name: v.optional(v.string()),
        timestamp: v.number(),
        symbol: v.string(),
        timeframe: v.string(),
        startDate: v.string(),
        endDate: v.string(),
        initialCapital: v.number(),
        strategyCode: v.string(),
        timeFilters: v.optional(timeFiltersValidator),
        candles: v.optional(v.array(v.object({
            time: v.number(),
            open: v.number(),
            high: v.number(),
            low: v.number(),
            close: v.number(),
            volume: v.optional(v.number()),
        }))),
        trades: v.array(tradeValidator),
        equityCurve: v.optional(v.array(v.object({
            time: v.number(),
            equity: v.number(),
        }))),
        metrics: v.optional(metricsValidator),
        tradeSetups: v.optional(v.array(tradeSetupValidator)),
        candlesProcessed: v.optional(v.number()),
        executionTimeSeconds: v.optional(v.number()),
        dataSource: v.optional(v.union(v.literal("online"), v.literal("offline"))),
    })
        .index("by_user", ["userId"])
        .index("by_user_timestamp", ["userId", "timestamp"]),

    // Saved strategies table
    strategies: defineTable({
        userId: v.id("users"),
        name: v.string(),
        code: v.string(),
        createdAt: v.number(),
        updatedAt: v.number(),
    })
        .index("by_user", ["userId"])
        .index("by_user_updated", ["userId", "updatedAt"]),
});
