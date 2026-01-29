import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

// Maximum backtests per user
const MAX_BACKTESTS = 50;

// List all backtests for the authenticated user
export const list = query({
    args: {},
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) return [];

        const backtests = await ctx.db
            .query("backtests")
            .withIndex("by_user_timestamp", (q) => q.eq("userId", userId))
            .order("desc")
            .collect();

        return backtests;
    },
});

// Get a single backtest by ID
export const get = query({
    args: { id: v.id("backtests") },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) return null;

        const backtest = await ctx.db.get(args.id);
        if (!backtest || backtest.userId !== userId) return null;

        return backtest;
    },
});

// Save a new backtest
export const save = mutation({
    args: {
        name: v.optional(v.string()),
        timestamp: v.number(),
        symbol: v.string(),
        timeframe: v.string(),
        startDate: v.string(),
        endDate: v.string(),
        initialCapital: v.number(),
        strategyCode: v.string(),
        timeFilters: v.optional(v.object({
            enabledDays: v.array(v.boolean()),
            enabledHours: v.array(v.boolean()),
        })),
        candles: v.optional(v.array(v.object({
            time: v.number(),
            open: v.number(),
            high: v.number(),
            low: v.number(),
            close: v.number(),
            volume: v.optional(v.number()),
        }))),
        trades: v.array(v.object({
            entry_time: v.number(),
            exit_time: v.number(),
            entry_price: v.number(),
            exit_price: v.number(),
            size: v.number(),
            pnl: v.number(),
            return_pct: v.number(),
            side: v.union(v.literal("long"), v.literal("short")),
        })),
        equityCurve: v.optional(v.array(v.object({
            time: v.number(),
            equity: v.number(),
        }))),
        metrics: v.optional(v.object({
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
        })),
        tradeSetups: v.optional(v.array(v.any())), // Complex nested type, use any
        candlesProcessed: v.optional(v.number()),
        executionTimeSeconds: v.optional(v.number()),
        dataSource: v.optional(v.union(v.literal("online"), v.literal("offline"))),
    },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        // Check if user has too many backtests, delete oldest if needed
        const existing = await ctx.db
            .query("backtests")
            .withIndex("by_user_timestamp", (q) => q.eq("userId", userId))
            .order("asc")
            .collect();

        if (existing.length >= MAX_BACKTESTS) {
            // Delete oldest backtests to make room
            const toDelete = existing.slice(0, existing.length - MAX_BACKTESTS + 1);
            for (const bt of toDelete) {
                await ctx.db.delete(bt._id);
            }
        }

        const id = await ctx.db.insert("backtests", {
            userId,
            ...args,
        });

        return id;
    },
});

// Rename a backtest
export const rename = mutation({
    args: {
        id: v.id("backtests"),
        name: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        const backtest = await ctx.db.get(args.id);
        if (!backtest || backtest.userId !== userId) {
            throw new Error("Backtest not found");
        }

        await ctx.db.patch(args.id, { name: args.name });
        return true;
    },
});

// Delete a backtest
export const remove = mutation({
    args: { id: v.id("backtests") },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        const backtest = await ctx.db.get(args.id);
        if (!backtest || backtest.userId !== userId) {
            throw new Error("Backtest not found");
        }

        await ctx.db.delete(args.id);
        return true;
    },
});

// Delete all backtests for the user
export const clearAll = mutation({
    args: {},
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        const backtests = await ctx.db
            .query("backtests")
            .withIndex("by_user", (q) => q.eq("userId", userId))
            .collect();

        for (const bt of backtests) {
            await ctx.db.delete(bt._id);
        }

        return true;
    },
});
