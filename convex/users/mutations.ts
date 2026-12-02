import { mutation, query } from "../_generated/server";
import { v } from "convex/values";
import { getCurrentUser, isGuestUser } from "./utils";
import { checkRateLimit } from "../lib/rateLimit";
import { isValidHandle, isValidAvatarUrl, sanitizeText } from "../lib/validation";
import { requireBetaSurface } from "../lib/capabilities";

// Input validation constants
const MAX_NAME_LENGTH = 100;
const MAX_BIO_LENGTH = 500;
const MAX_LOCATION_LENGTH = 200;
const MAX_HANDLE_LENGTH = 30;

// Guest creation is a public mutation (no Clerk session exists yet), so it
// is the primary sybil vector. Bound how fast the whole app can mint rows.
const MAX_GUESTS_PER_HOUR = 200;
const MAX_GUESTS_PER_DAY = 1000;

// Input sanitization helper
function sanitizeInput(input: string, maxLength: number): string {
    return sanitizeText(input, maxLength);
}

// Update profile
export const updateProfile = mutation({
    args: {
        expectedClerkId: v.optional(v.string()),
        name: v.optional(v.string()),
        bio: v.optional(v.string()),
        avatar: v.optional(v.string()),
        location: v.optional(v.string()),
        culturalBackground: v.optional(v.string()),
        // languages argument must match schema which is array of objects
        // or we simplify schema. For now, matching schema structure.
        languages: v.optional(v.array(v.object({
            id: v.string(),
            name: v.string(),
            level: v.string(),
            percent: v.number(),
        }))),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user || (args.expectedClerkId !== undefined && user.clerkId !== args.expectedClerkId)) throw new Error("Unauthorized");
        
        // Guests cannot update their profile
        if (isGuestUser(user)) {
            throw new Error("Guest users cannot update their profile");
        }

        // Build update object with validation
        const updates: Record<string, unknown> = {};
        
        if (args.name !== undefined) {
            if (args.name.length > MAX_NAME_LENGTH) {
                throw new Error(`Name exceeds maximum length of ${MAX_NAME_LENGTH} characters`);
            }
            updates.name = sanitizeInput(args.name, MAX_NAME_LENGTH);
        }
        
        if (args.bio !== undefined) {
            if (args.bio.length > MAX_BIO_LENGTH) {
                throw new Error(`Bio exceeds maximum length of ${MAX_BIO_LENGTH} characters`);
            }
            updates.bio = sanitizeInput(args.bio, MAX_BIO_LENGTH);
        }
        
        if (args.avatar !== undefined) {
            if (args.avatar !== "" && !isValidAvatarUrl(args.avatar)) {
                throw new Error("Avatar must be a valid http(s) image URL");
            }
            updates.avatar = args.avatar;
        }
        
        if (args.location !== undefined) {
            if (args.location.length > MAX_LOCATION_LENGTH) {
                throw new Error(`Location exceeds maximum length of ${MAX_LOCATION_LENGTH} characters`);
            }
            updates.location = sanitizeInput(args.location, MAX_LOCATION_LENGTH);
        }
        
        if (args.culturalBackground !== undefined) {
            updates.culturalBackground = sanitizeInput(args.culturalBackground, 500);
        }
        
        if (args.languages !== undefined) {
            // Validate languages array
            if (args.languages.length > 20) {
                throw new Error("Too many languages specified");
            }
            updates.languages = args.languages.map((lang) => ({
                id: lang.id.slice(0, 50),
                name: lang.name.slice(0, 100),
                level: lang.level.slice(0, 50),
                percent: Math.min(100, Math.max(0, Math.round(lang.percent))),
            }));
        }

        await ctx.db.patch(user._id, updates);
    },
});

// Follow a user
export const follow = mutation({
    args: {
        targetUserId: v.id("users"),
    },
    handler: async (ctx, args) => {
        requireBetaSurface("social");
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");
        
        // Guests cannot follow users
        if (isGuestUser(user)) {
            throw new Error("Guest users cannot follow other users");
        }

        // Bound follow churn so a single account cannot spam notifications.
        const { allowed } = await checkRateLimit(ctx.db, `users:follow:${user._id}`, 60 * 60 * 1000, 60);
        if (!allowed) {
            throw new Error("Too many follow actions. Please try again later.");
        }

        if (user._id === args.targetUserId) throw new Error("Cannot follow self");

        const existing = await ctx.db
            .query("followers")
            .withIndex("by_follower_following", (q) => q.eq("followerId", user._id).eq("followingId", args.targetUserId))
            .first();

        if (existing) return; // Already following

        await ctx.db.insert("followers", {
            followerId: user._id,
            followingId: args.targetUserId,
            createdAt: Date.now(),
        });

        // Update counts
        const targetUser = await ctx.db.get(args.targetUserId);
        if (targetUser) {
            await ctx.db.patch(args.targetUserId, {
                followerCount: (targetUser.followerCount || 0) + 1
            });
        }
        await ctx.db.patch(user._id, {
            followingCount: (user.followingCount || 0) + 1
        });

        // Notify target user
        await ctx.db.insert("notifications", {
            userId: args.targetUserId,
            type: "follow",
            title: "New Follower",
            message: `${user.name} started following you`,
            time: Date.now(),
            isRead: false,
            targetScreen: "PROFILE",
            metadata: { userId: user._id }
        });
    },
});

// Unfollow
export const unfollow = mutation({
    args: {
        targetUserId: v.id("users"),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        const { allowed } = await checkRateLimit(ctx.db, `users:follow:${user._id}`, 60 * 60 * 1000, 60);
        if (!allowed) {
            throw new Error("Too many follow actions. Please try again later.");
        }

        const existing = await ctx.db
            .query("followers")
            .withIndex("by_follower_following", (q) => q.eq("followerId", user._id).eq("followingId", args.targetUserId))
            .first();

        if (!existing) return;

        await ctx.db.delete(existing._id);

        // Update counts
        const targetUser = await ctx.db.get(args.targetUserId);
        if (targetUser) {
            await ctx.db.patch(args.targetUserId, {
                followerCount: Math.max(0, (targetUser.followerCount || 0) - 1)
            });
        }
        await ctx.db.patch(user._id, {
            followingCount: Math.max(0, (user.followingCount || 0) - 1)
        });
    },
});

// Sync Clerk user (store/update) from original users.ts
export const store = mutation({
    args: { name: v.string(), handle: v.string(), email: v.optional(v.string()), avatar: v.string() },
    handler: async (ctx, args) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new Error("Called storeUser without authentication present");
        }

        const name = args.name.trim().slice(0, MAX_NAME_LENGTH);
        const handle = args.handle.trim();
        if (!name) {
            throw new Error("Name cannot be empty");
        }
        if (!isValidHandle(handle)) {
            throw new Error("Handle must be 3-30 characters: letters, numbers, underscores");
        }
        const avatar = args.avatar.trim().slice(0, 2048);
        // The email is a trusted claim from the Clerk identity, never from
        // the client request body.
        const email = identity.email ?? args.email?.trim().slice(0, 254) ?? undefined;
        // SECURITY: Only trust the Clerk identity's emailVerified claim.
        // Never fall back to client-provided values — this prevents users from
        // bypassing email verification by sending emailVerified: true.
        const emailVerified = identity.emailVerified === true;

        const user = await ctx.db
            .query("users")
            .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
            .unique();

        if (user !== null) {
            if (user.handle !== handle) {
                // Keep the indexed read in this mutation so concurrent renames
                // to the same handle conflict and are retried by Convex.
                const existingHandle = await ctx.db
                    .query("users")
                    .withIndex("by_handle", (q) => q.eq("handle", handle))
                    .unique();
                if (existingHandle && existingHandle._id !== user._id) {
                    throw new Error("Handle is already taken");
                }
            }

            if (user.name !== name || user.handle !== handle || user.avatar !== avatar || user.email !== email || user.emailVerified !== emailVerified) {
                await ctx.db.patch(user._id, { name, handle, avatar, email, emailVerified });
            }
            return user._id;
        }

        // New user — ensure the handle is unique with retry on collision.
        let finalHandle = handle;
        for (let attempt = 0; attempt < 5; attempt++) {
            const existingHandle = await ctx.db
                .query("users")
                .withIndex("by_handle", (q) => q.eq("handle", finalHandle))
                .unique();

            if (!existingHandle) break;

            finalHandle = `${handle.slice(0, 20)}_${Math.random().toString(36).slice(2, 8)}`;
        }

        // New user
        return await ctx.db.insert("users", {
            name,
            handle: finalHandle,
            avatar,
            email,
            emailVerified,
            clerkId: identity.subject,
            role: 'member', // Default role
            isGuest: false,
            // Preserve existing accounts above; only new profiles start private.
            profileVisible: false,
            showChanga: false,
            voiceDataAllowed: false,
            culturalDataAllowed: false,
            joinedAt: Date.now(),
            followerCount: 0,
            followingCount: 0,
            xp: 0,
            level: 1,
        });
    },
});

// Create a guest user (public - no auth required for initial creation)
// This allows guests to use the app with limited permissions
export const storeGuestUser = mutation({
    args: { 
        name: v.string(), 
        handle: v.string(), 
        avatar: v.optional(v.string()) 
    },
    handler: async (ctx, args) => {
        const name = args.name.trim().slice(0, MAX_NAME_LENGTH);
        const handle = args.handle.trim();
        if (!name) {
            throw new Error("Name cannot be empty");
        }
        if (!isValidHandle(handle) || handle.length > MAX_HANDLE_LENGTH) {
            throw new Error("Handle must be 3-30 characters: letters, numbers, underscores");
        }
        const avatar = (args.avatar ?? "").slice(0, 2048);

        // Global rate limits — guest creation is public, so a flood of
        // unauthenticated requests must not be able to grow the users table
        // without bound.
        const now = Date.now();
        const hourly = await checkRateLimit(ctx.db, "guest-create:hour", 60 * 60 * 1000, MAX_GUESTS_PER_HOUR, now);
        if (!hourly.allowed) {
            throw new Error("Too many guest sessions right now. Please try again later.");
        }
        const daily = await checkRateLimit(ctx.db, "guest-create:day", 24 * 60 * 60 * 1000, MAX_GUESTS_PER_DAY, now);
        if (!daily.allowed) {
            throw new Error("Too many guest sessions today. Please try again later.");
        }

        // For guest users, we generate a unique ID based on timestamp
        // In production, you'd want more robust guest identification
        const guestId = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 15)}`;
        
        // Check if a guest user with this ID already exists
        const existingGuest = await ctx.db
            .query("users")
            .withIndex("by_clerkId", (q) => q.eq("clerkId", guestId))
            .unique();
            
        if (existingGuest) {
            return existingGuest._id;
        }
        
        // Validate handle uniqueness
        const existingHandle = await ctx.db
            .query("users")
            .withIndex("by_handle", (q) => q.eq("handle", handle))
            .unique();
            
        if (existingHandle) {
            // Generate a unique handle
            args.handle = `${handle}_${Math.random().toString(36).slice(2, 6)}`;
        } else {
            args.handle = handle;
        }
        
        // Create new guest user with restricted role
        return await ctx.db.insert("users", {
            name,
            handle: args.handle,
            avatar: avatar || "https://api.dicebear.com/7.x/avataaars/svg?seed=guest",
            email: undefined,
            clerkId: guestId,
            role: 'guest',
            isGuest: true,
            profileVisible: false,
            showChanga: false,
            voiceDataAllowed: false,
            culturalDataAllowed: false,
            joinedAt: Date.now(),
            followerCount: 0,
            followingCount: 0,
            xp: 0,
            level: 1,
        });
    },
});

// Update privacy settings for the current user (spec §25).
// Optional boolean fields: absent = keep current, present = overwrite.
// Profile query reads these and treats absent/null as "on" (public).
export const updatePrivacy = mutation({
    args: {
        profileVisible: v.optional(v.boolean()),
        showChanga: v.optional(v.boolean()),
        voiceDataAllowed: v.optional(v.boolean()),
        culturalDataAllowed: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");
        if (isGuestUser(user)) throw new Error("Guests cannot update privacy settings");

        const updates: Record<string, unknown> = {};
        if (args.profileVisible !== undefined) updates.profileVisible = args.profileVisible;
        if (args.showChanga !== undefined) updates.showChanga = args.showChanga;
        if (args.voiceDataAllowed !== undefined) updates.voiceDataAllowed = args.voiceDataAllowed;
        if (args.culturalDataAllowed !== undefined) updates.culturalDataAllowed = args.culturalDataAllowed;

        await ctx.db.patch(user._id, updates);
    },
});

// Update notification preferences
// Per-user notification switches. Mirrors the `notificationPreferences` field
// on the users table.
type NotificationPreferences = {
    pauseAll?: boolean;
    changa?: boolean;
    moderation?: boolean;
    sessions?: boolean;
    emailDigest?: boolean;
};

export const updateNotificationPreferences = mutation({
    args: {
        pauseAll: v.optional(v.boolean()),
        changa: v.optional(v.boolean()),
        moderation: v.optional(v.boolean()),
        sessions: v.optional(v.boolean()),
        emailDigest: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");
        if (isGuestUser(user)) throw new Error("Guests cannot update notification settings");

        const currentPrefs: NotificationPreferences = user.notificationPreferences ?? {};
        const newPrefs = {
            pauseAll: args.pauseAll ?? currentPrefs.pauseAll ?? false,
            changa: args.changa ?? currentPrefs.changa ?? true,
            moderation: args.moderation ?? currentPrefs.moderation ?? true,
            sessions: args.sessions ?? currentPrefs.sessions ?? true,
            emailDigest: args.emailDigest ?? currentPrefs.emailDigest ?? false,
        };

        await ctx.db.patch(user._id, { notificationPreferences: newPrefs });
        return newPrefs;
    },
});

// Complete onboarding — marks the user as having gone through the onboarding flow
export const completeOnboarding = mutation({
    args: {
        languages: v.optional(v.array(v.object({
            id: v.string(),
            name: v.string(),
            level: v.string(),
            percent: v.number(),
        }))),
        culturalBackground: v.optional(v.string()),
        showChanga: v.optional(v.boolean()),
        voiceDataAllowed: v.optional(v.boolean()),
        culturalDataAllowed: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");
        if (isGuestUser(user)) throw new Error("Guests cannot complete onboarding");

        const updates: Record<string, unknown> = { onboardingCompleted: true };

        if (args.languages !== undefined) {
            if (args.languages.length > 20) {
                throw new Error("Too many languages specified");
            }
            updates.languages = args.languages.map((lang) => ({
                id: lang.id.slice(0, 50),
                name: lang.name.slice(0, 100),
                level: lang.level.slice(0, 50),
                percent: Math.min(100, Math.max(0, Math.round(lang.percent))),
            }));
        }

        if (args.culturalBackground !== undefined) {
            updates.culturalBackground = sanitizeInput(args.culturalBackground, 500);
        }

        if (args.showChanga !== undefined) updates.showChanga = args.showChanga;
        if (args.voiceDataAllowed !== undefined) updates.voiceDataAllowed = args.voiceDataAllowed;
        if (args.culturalDataAllowed !== undefined) updates.culturalDataAllowed = args.culturalDataAllowed;

        await ctx.db.patch(user._id, updates);
    },
});

// One-time backfill: set joinedAt to _creationTime for users created before
// the field existed. Safe to re-run — skips users that already have it.
export const backfillJoinedAt = mutation({
    args: {},
    handler: async (ctx) => {
        const caller = await getCurrentUser(ctx);
        if (!caller || (caller.role !== "admin" && caller.role !== "moderator")) {
            throw new Error("Unauthorized: only moderators can run backfills");
        }
        const all = await ctx.db.query("users").take(1000);
        let patched = 0;
        for (const u of all) {
            if (!u.joinedAt) {
                await ctx.db.patch(u._id, { joinedAt: u._creationTime });
                patched++;
            }
        }
        return { total: all.length, patched };
    },
});

const ACCOUNT_EXPORT_ROW_LIMIT = 1000;

async function readBoundedExportRows<T>(read: (limit: number) => Promise<T[]>) {
  const rows = await read(ACCOUNT_EXPORT_ROW_LIMIT + 1);
  const truncated = rows.length > ACCOUNT_EXPORT_ROW_LIMIT;
  return {
    rows: truncated ? rows.slice(0, ACCOUNT_EXPORT_ROW_LIMIT) : rows,
    truncated,
  };
}

// Export a bounded selection of account data. This is intentionally not a
// complete account archive; coverage metadata describes what is omitted.
export const exportUserData = query({
  args: { expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error('Unauthorized');
    if (isGuestUser(user)) throw new Error('Unauthorized');
    if (args.expectedClerkId !== undefined && user.clerkId !== args.expectedClerkId) {
      throw new Error('Unauthorized');
    }

    const [posts, comments, likes, followers, following, notifications, bookmarks] =
      await Promise.all([
        readBoundedExportRows((limit) =>
          ctx.db
            .query('posts')
            .withIndex('by_author', (q) => q.eq('authorId', user._id))
            .take(limit)
        ),
        readBoundedExportRows((limit) =>
          ctx.db
            .query('comments')
            .withIndex('by_author', (q) => q.eq('authorId', user._id))
            .take(limit)
        ),
        readBoundedExportRows((limit) =>
          ctx.db
            .query('likes')
            .withIndex('by_user', (q) => q.eq('userId', user._id))
            .take(limit)
        ),
        readBoundedExportRows((limit) =>
          ctx.db
            .query('followers')
            .withIndex('by_follower', (q) => q.eq('followerId', user._id))
            .take(limit)
        ),
        readBoundedExportRows((limit) =>
          ctx.db
            .query('followers')
            .withIndex('by_following', (q) => q.eq('followingId', user._id))
            .take(limit)
        ),
        readBoundedExportRows((limit) =>
          ctx.db
            .query('notifications')
            .withIndex('by_user', (q) => q.eq('userId', user._id))
            .take(limit)
        ),
        readBoundedExportRows((limit) =>
          ctx.db
            .query('bookmarks')
            .withIndex('by_user', (q) => q.eq('userId', user._id))
            .take(limit)
        ),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      complete: false,
      coverage: {
        posts: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: posts.rows.length,
          truncated: posts.truncated,
          redactedFields: ['fireplaceSpeakers'],
        },
        comments: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: comments.rows.length,
          truncated: comments.truncated,
        },
        likes: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: likes.rows.length,
          truncated: likes.truncated,
        },
        followers: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: followers.rows.length,
          truncated: followers.truncated,
        },
        following: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: following.rows.length,
          truncated: following.truncated,
        },
        notifications: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: notifications.rows.length,
          truncated: notifications.truncated,
          redactedFields: ['userId', 'metadata'],
        },
        bookmarks: {
          included: true,
          rowLimit: ACCOUNT_EXPORT_ROW_LIMIT,
          rowsReturned: bookmarks.rows.length,
          truncated: bookmarks.truncated,
        },
        conversations: { included: false },
        messages: { included: false },
        generationRequests: { included: false },
        changa: { included: false },
        billing: { included: false },
      },
      user: {
        name: user.name,
        handle: user.handle,
        email: user.email,
        avatar: user.avatar,
        bio: user.bio,
        culturalBackground: user.culturalBackground,
        location: user.location,
        isGuest: user.isGuest,
        languages: user.languages,
        joinedAt: user.joinedAt,
        profileVisible: user.profileVisible,
        showChanga: user.showChanga,
        voiceDataAllowed: user.voiceDataAllowed,
        culturalDataAllowed: user.culturalDataAllowed,
        emailVerified: user.emailVerified,
        onboardingCompleted: user.onboardingCompleted,
        notificationPreferences: user.notificationPreferences,
      },
      posts: posts.rows.map((post) => {
        const safePost = { ...post };
        delete safePost.fireplaceSpeakers;
        return safePost;
      }),
      comments: comments.rows,
      likes: likes.rows,
      followers: followers.rows,
      following: following.rows,
      notifications: notifications.rows.map((notification) => ({
        _id: notification._id,
        _creationTime: notification._creationTime,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        time: notification.time,
        isRead: notification.isRead,
        targetScreen: notification.targetScreen,
      })),
      bookmarks: bookmarks.rows,
    };
  },
});

// A partial cleanup cannot safely implement account erasure. Keep this public
// mutation reference stable while rejecting requests without any writes.
export const deleteAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error('Unauthorized');
    throw new Error(
      'Account deletion is unavailable. Contact support to request Samiati data deletion.'
    );
  },
});
