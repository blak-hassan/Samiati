import { query } from "../_generated/server";
import { v } from "convex/values";
import { getCurrentUser } from "../users/utils";
import { paginationOptsValidator } from "convex/server";
import { requireBetaSurface } from "../lib/capabilities";

// Get main feed posts
export const feed = query({
    args: {
        paginationOpts: paginationOptsValidator,
        filter: v.optional(v.string()), // 'all', 'following', 'fireplace'
        communityId: v.optional(v.id("communities")),
    },
    handler: async (ctx, args) => {
        requireBetaSurface("social");
        const user = await getCurrentUser(ctx);

        let posts;

        if (args.communityId) {
            posts = await ctx.db.query("posts")
                .withIndex("by_community_timestamp", (q) => q.eq("communityId", args.communityId))
                .order("desc")
                .paginate(args.paginationOpts);
        } else if (args.filter === 'fireplace') {
            posts = await ctx.db.query("posts")
                .withIndex("by_fireplace_timestamp", (q) => q.eq("isFireplace", true))
                .order("desc")
                .paginate(args.paginationOpts);
        } else {
            posts = await ctx.db.query("posts")
                .order("desc")
                .paginate(args.paginationOpts);
        }

        // Batch fetch all authors in parallel
        const authorIds = [...new Set(posts.page.map(p => p.authorId))];
        const authors = await Promise.all(authorIds.map(id => ctx.db.get(id)));
        const authorMap = new Map(authors.filter(Boolean).map(a => [a!._id, a]));

        // Fetch only interactions for this page, independent of history size.
        const likedPostIds = new Set<string>();
        const repostedPostIds = new Set<string>();
        const validatedPostIds = new Set<string>();

        if (user && posts.page.length > 0) {
            await Promise.all(posts.page.map(async (post) => {
                const [like, repost, validation] = await Promise.all([
                    ctx.db.query("likes")
                        .withIndex("by_post", (q) => q.eq("postId", post._id).eq("userId", user._id))
                        .first(),
                    ctx.db.query("reposts")
                        .withIndex("by_user_post", (q) => q.eq("userId", user._id).eq("postId", post._id))
                        .first(),
                    ctx.db.query("validations")
                        .withIndex("by_user_post", (q) => q.eq("userId", user._id).eq("postId", post._id))
                        .first(),
                ]);

                if (like) likedPostIds.add(post._id);
                if (repost) repostedPostIds.add(post._id);
                if (validation) validatedPostIds.add(post._id);
            }));
        }

        // Enrich posts
        const postsWithDetails = posts.page.map((post) => {
            const author = authorMap.get(post.authorId);
            return {
                ...post,
                author: {
                    name: author?.name ?? "Unknown",
                    handle: author?.handle ?? "unknown",
                    avatar: author?.avatar ?? "",
                    isVerified: author?.role === 'admin' || author?.role === 'moderator',
                },
                isLiked: likedPostIds.has(post._id),
                isReposted: repostedPostIds.has(post._id),
                isValidated: validatedPostIds.has(post._id),
            };
        });

        return {
            ...posts,
            page: postsWithDetails,
        };
    },
});

// Get single post details
export const get = query({
    args: {
        postId: v.id("posts"),
    },
    handler: async (ctx, args) => {
        requireBetaSurface("social");
        const post = await ctx.db.get(args.postId);
        if (!post) return null;

        const author = await ctx.db.get(post.authorId);

        return {
            ...post,
            author: {
                name: author?.name ?? "Unknown",
                handle: author?.handle,
                avatar: author?.avatar,
            },
        };
    },
});
