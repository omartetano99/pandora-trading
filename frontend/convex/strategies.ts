import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

// Maximum strategies per user
const MAX_STRATEGIES = 20;

// List all strategies for the authenticated user
export const list = query({
    args: {},
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) return [];

        const strategies = await ctx.db
            .query("strategies")
            .withIndex("by_user_updated", (q) => q.eq("userId", userId))
            .order("desc")
            .collect();

        return strategies;
    },
});

// Get a single strategy by ID
export const get = query({
    args: { id: v.id("strategies") },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) return null;

        const strategy = await ctx.db.get(args.id);
        if (!strategy || strategy.userId !== userId) return null;

        return strategy;
    },
});

// Save a new strategy
export const save = mutation({
    args: {
        name: v.string(),
        code: v.string(),
    },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        const now = Date.now();

        // Check if user has too many strategies, delete oldest if needed
        const existing = await ctx.db
            .query("strategies")
            .withIndex("by_user_updated", (q) => q.eq("userId", userId))
            .order("asc")
            .collect();

        if (existing.length >= MAX_STRATEGIES) {
            const toDelete = existing.slice(0, existing.length - MAX_STRATEGIES + 1);
            for (const s of toDelete) {
                await ctx.db.delete(s._id);
            }
        }

        const id = await ctx.db.insert("strategies", {
            userId,
            name: args.name.trim() || `Strategy ${new Date().toLocaleDateString()}`,
            code: args.code,
            createdAt: now,
            updatedAt: now,
        });

        return id;
    },
});

// Update a strategy
export const update = mutation({
    args: {
        id: v.id("strategies"),
        name: v.optional(v.string()),
        code: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        const strategy = await ctx.db.get(args.id);
        if (!strategy || strategy.userId !== userId) {
            throw new Error("Strategy not found");
        }

        const updates: { name?: string; code?: string; updatedAt: number } = {
            updatedAt: Date.now(),
        };

        if (args.name !== undefined) {
            updates.name = args.name.trim();
        }
        if (args.code !== undefined) {
            updates.code = args.code;
        }

        await ctx.db.patch(args.id, updates);
        return true;
    },
});

// Delete a strategy
export const remove = mutation({
    args: { id: v.id("strategies") },
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (!userId) throw new Error("Not authenticated");

        const strategy = await ctx.db.get(args.id);
        if (!strategy || strategy.userId !== userId) {
            throw new Error("Strategy not found");
        }

        await ctx.db.delete(args.id);
        return true;
    },
});
