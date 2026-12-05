import { v } from 'convex/values';
import { mutation, query } from '../_generated/server';
import type { QueryCtx } from '../_generated/server';
import { requireBetaSurface } from '../lib/capabilities';
import { editorialLatest } from './feed';
import { PUBLISHERS } from './sourceFormat';
import { WRITERS } from './writers';

const kind = v.union(v.literal('writer'), v.literal('publisher'));
const maxFollows = 50;

async function account(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const rows = await ctx.db
    .query('users')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
    .take(2);
  return rows.length === 1 && !rows[0].isGuest ? rows[0] : null;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    requireBetaSurface('discover');
    const user = await account(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query('radaFollows')
      .withIndex('by_user_kind_key', (q) => q.eq('userId', user._id))
      .take(maxFollows);
    return rows.map(({ kind, key }) => ({ kind, key }));
  },
});

export const setFollow = mutation({
  args: { kind, key: v.string(), following: v.boolean() },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const user = await account(ctx);
    if (!user) throw new Error('Sign in to follow writers or publishers.');
    const key = args.key
      .trim()
      .toLowerCase()
      .replace(/^www\./, '');
    if (
      key.length > 100 ||
      (args.kind === 'writer'
        ? !WRITERS.some((writer) => writer._id === key)
        : !Object.hasOwn(PUBLISHERS, key))
    )
      throw new Error('This writer or publisher is not in Rada’s directory.');
    const row = await ctx.db
      .query('radaFollows')
      .withIndex('by_user_kind_key', (q) =>
        q.eq('userId', user._id).eq('kind', args.kind).eq('key', key)
      )
      .unique();
    if (!args.following) {
      if (row) await ctx.db.delete(row._id);
      return false;
    }
    if (row) return true;
    const existing = await ctx.db
      .query('radaFollows')
      .withIndex('by_user_kind_key', (q) => q.eq('userId', user._id))
      .take(maxFollows);
    if (existing.length >= maxFollows) throw new Error('Unfollow a source before adding another.');
    await ctx.db.insert('radaFollows', { userId: user._id, kind: args.kind, key });
    return true;
  },
});

export const getFollowingFeed = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const user = await account(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query('radaFollows')
      .withIndex('by_user_kind_key', (q) => q.eq('userId', user._id))
      .take(maxFollows);
    if (!rows.length) return [];
    const writers = new Set(rows.filter((row) => row.kind === 'writer').map((row) => row.key));
    const publishers = new Set(
      rows.filter((row) => row.kind === 'publisher').map((row) => row.key)
    );
    const limit = Number.isFinite(args.limit)
      ? Math.max(1, Math.min(40, Math.floor(args.limit!)))
      : 20;
    return editorialLatest(ctx, limit, { writers, publishers });
  },
});

export const getNewsFreshness = query({
  args: {},
  handler: async (ctx) => {
    requireBetaSurface('discover');
    const state = await ctx.db
      .query('radaNewsState')
      .withIndex('by_key', (q) => q.eq('key', 'editorial'))
      .unique();
    return { lastSuccessfulCheckAt: state?.checkedAt ?? null };
  },
});
