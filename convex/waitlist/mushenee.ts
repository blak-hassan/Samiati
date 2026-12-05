import { ConvexError, v } from 'convex/values';
import type { MutationCtx, QueryCtx } from '../_generated/server';

const STATS_KEY = 'mushenee';
const GUEST_LIMIT_KEY = 'mushenee:daily-guest-joins:v1';
const DAILY_GUEST_LIMIT = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const VISITOR_ID =
  /^(?:[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}|vid-[a-z\d]{1,12}(?:-[a-z\d]{0,8}){2})$/i;

// Convex requires an object at the top level of a function's argument validator.
export const musheneeIdentityArgs = {
  expectedClerkId: v.optional(v.string()),
  visitorId: v.optional(v.string()),
};

type MusheneeIdentity = { expectedClerkId?: string; visitorId?: string };

export function getMusheneeStats(ctx: QueryCtx | MutationCtx) {
  return ctx.db
    .query('waitlistStats')
    .withIndex('by_key', (q) => q.eq('key', STATS_KEY))
    .unique();
}

export async function getMusheneeMember(ctx: QueryCtx | MutationCtx, args: MusheneeIdentity) {
  const identity = await ctx.auth.getUserIdentity();
  let memberKey: string;
  if (args.expectedClerkId !== undefined) {
    if (args.visitorId !== undefined || !identity || identity.subject !== args.expectedClerkId) return null;
    memberKey = `account:${identity.subject}`;
  } else {
    if (identity || args.visitorId === undefined || !VISITOR_ID.test(args.visitorId)) return null;
    memberKey = `browser:${args.visitorId.toLowerCase()}`;
  }

  const entry = await ctx.db
    .query('musheneeWaitlist')
    .withIndex('by_memberKey', (q) => q.eq('memberKey', memberKey))
    .unique();
  return { memberKey, entry };
}

async function countNewGuestJoin(ctx: MutationCtx) {
  const now = Date.now();
  const windowStart = Math.floor(now / DAY_MS) * DAY_MS;
  const counter = await ctx.db
    .query('rateLimits')
    .withIndex('by_key', (q) => q.eq('key', GUEST_LIMIT_KEY))
    .unique();
  const count = (counter?.windowStart === windowStart ? counter.count : 0) + 1;
  if (count > DAILY_GUEST_LIMIT) throw new ConvexError('GUEST_LIMIT_REACHED');

  const update = { windowStart, count, updatedAt: now };
  if (counter) await ctx.db.patch(counter._id, update);
  else await ctx.db.insert('rateLimits', { key: GUEST_LIMIT_KEY, ...update });
}

export async function joinMusheneeWaitlist(ctx: MutationCtx, args: MusheneeIdentity) {
  const member = await getMusheneeMember(ctx, args);
  if (!member) throw new ConvexError('INVALID_WAITLIST_IDENTITY');

  const stats = await getMusheneeStats(ctx);
  const count = stats?.count ?? 0;
  if (member.entry) return { count };
  if (args.visitorId !== undefined) await countNewGuestJoin(ctx);

  await ctx.db.insert('musheneeWaitlist', { memberKey: member.memberKey });
  if (stats) await ctx.db.patch(stats._id, { count: count + 1 });
  else await ctx.db.insert('waitlistStats', { key: STATS_KEY, count: count + 1 });
  return { count: count + 1 };
}
