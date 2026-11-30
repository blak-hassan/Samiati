import { MutationCtx, QueryCtx } from '../_generated/server';
import { getCurrentUser, isGuestUser } from '../users/utils';

export const WAITLIST_STATS_KEY = 'global';
export const WAITLIST_DAILY_LIMIT_KEY = 'waitlist:daily-joins:v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export type JoinResult = { alreadyJoined: boolean; position: number | null };
export type WaitlistPolicy = { enabled: boolean; dailyLimit: number | null };

export function getWaitlistPolicy(): WaitlistPolicy {
  const rawLimit = process.env.SAMIATI_WAITLIST_DAILY_JOIN_LIMIT;
  const enabled = process.env.SAMIATI_ENABLE_WAITLIST === 'true';
  if (!enabled || !rawLimit || !/^[1-9]\d*$/.test(rawLimit)) {
    return { enabled: false, dailyLimit: null };
  }
  const dailyLimit = Number(rawLimit);
  if (!Number.isSafeInteger(dailyLimit) || dailyLimit > 1000) {
    return { enabled: false, dailyLimit: null };
  }
  return { enabled: true, dailyLimit };
}

export async function getWaitlistStats(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query('waitlistStats')
    .withIndex('by_key', (q) => q.eq('key', WAITLIST_STATS_KEY))
    .unique();
}

export async function getWaitlistCount(ctx: QueryCtx): Promise<number> {
  const stats = await getWaitlistStats(ctx);
  return stats?.count ?? 0;
}

export async function getOwnedWaitlistStatus(ctx: QueryCtx, expectedClerkId?: string) {
  const policy = getWaitlistPolicy();
  if (!policy.enabled) return { joined: false, position: null, requiresSignIn: true };
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return { joined: false, position: null, requiresSignIn: true };
  if (expectedClerkId !== undefined && expectedClerkId !== identity.subject) {
    return { joined: false, position: null, requiresSignIn: true };
  }
  const user = await getCurrentUser(ctx);
  if (!user || isGuestUser(user)) {
    return { joined: false, position: null, requiresSignIn: true };
  }
  const entry = await ctx.db
    .query('waitlist')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', user.clerkId))
    .first();
  return { joined: entry !== null, position: entry?.position ?? null, requiresSignIn: false };
}

export async function joinWaitlist(
  ctx: MutationCtx,
  args: { visitorId?: string; expectedClerkId?: string }
): Promise<JoinResult> {
  const policy = getWaitlistPolicy();
  if (!policy.enabled || policy.dailyLimit === null)
    throw new Error('Waitlist registration is closed');

  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error('Sign in with a full account to join the waitlist');
  if (args.expectedClerkId !== undefined && args.expectedClerkId !== identity.subject) {
    throw new Error('Waitlist account changed; refresh and try again');
  }
  const user = await getCurrentUser(ctx);
  if (!user || isGuestUser(user))
    throw new Error('Sign in with a full account to join the waitlist');

  const existing = await ctx.db
    .query('waitlist')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', user.clerkId))
    .first();
  if (existing) return { alreadyJoined: true, position: existing.position ?? null };

  const now = Date.now();
  const windowStart = Math.floor(now / DAY_MS) * DAY_MS;
  const counter = await ctx.db
    .query('rateLimits')
    .withIndex('by_key', (q) => q.eq('key', WAITLIST_DAILY_LIMIT_KEY))
    .unique();
  const currentCount = counter?.windowStart === windowStart ? counter.count : 0;
  if (currentCount >= policy.dailyLimit)
    throw new Error('Waitlist registration has reached today’s limit');

  const stats = await getWaitlistStats(ctx);
  const position = (stats?.count ?? 0) + 1;
  await ctx.db.insert('waitlist', {
    joinedVia: 'clerk',
    clerkId: user.clerkId,
    position,
    joinedAt: now,
  });
  if (stats) await ctx.db.patch(stats._id, { count: position });
  else await ctx.db.insert('waitlistStats', { key: WAITLIST_STATS_KEY, count: position });

  if (counter && counter.windowStart === windowStart) {
    await ctx.db.patch(counter._id, { count: currentCount + 1, updatedAt: now });
  } else if (counter) {
    await ctx.db.patch(counter._id, { windowStart, count: 1, updatedAt: now });
  } else {
    await ctx.db.insert('rateLimits', {
      key: WAITLIST_DAILY_LIMIT_KEY,
      windowStart,
      count: 1,
      updatedAt: now,
    });
  }

  return { alreadyJoined: false, position };
}
