import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { getCurrentUser, isAdmin } from "../users/utils";
import { requireBetaSurface } from "../lib/capabilities";

// Create a notification (admin only — notifications should be created server-side)
export const create = mutation({
    args: {
        userId: v.id("users"),
        type: v.string(),
        title: v.string(),
        message: v.string(),
        targetScreen: v.string(),
        metadata: v.optional(v.any()),
    },
    handler: async (ctx, args) => {
        requireBetaSurface("social");
        const caller = await getCurrentUser(ctx);
        if (!caller || !isAdmin(caller)) {
            throw new Error("Unauthorized: Only admins can create notifications directly");
        }

        await ctx.db.insert("notifications", {
            userId: args.userId,
            type: args.type,
            title: args.title,
            message: args.message,
            time: Date.now(),
            isRead: false,
            targetScreen: args.targetScreen,
            metadata: args.metadata,
        });
    },
});

// Mark a single notification as read
export const markAsRead = mutation({
    args: {
        notificationId: v.id("notifications"),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        const notification = await ctx.db.get(args.notificationId);
        if (!notification) throw new Error("Notification not found");

        if (notification.userId !== user._id) {
            throw new Error("Unauthorized access to notification");
        }

        await ctx.db.patch(args.notificationId, {
            isRead: true,
        });
    },
});

// Mark all as read
export const markAllAsRead = mutation({
    args: {},
    handler: async (ctx) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        // Indexed range over (userId, isRead=false) — no full scan.
        const unread = await ctx.db
            .query("notifications")
            .withIndex("by_user_isRead", (q) => q.eq("userId", user._id).eq("isRead", false))
            .take(500);

        for (const notif of unread) {
            await ctx.db.patch(notif._id, {
                isRead: true,
            });
        }
    },
});

// Delete notification
export const deleteNotification = mutation({
    args: {
        notificationId: v.id("notifications"),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        const notification = await ctx.db.get(args.notificationId);
        if (!notification) throw new Error("Notification not found");

        if (notification.userId !== user._id) {
            throw new Error("Unauthorized access to notification");
        }

        await ctx.db.delete(args.notificationId);
    },
});
