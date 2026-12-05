import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from '../_generated/server';
import { getCurrentUser } from '../users/utils';
import { isPrivateReviewOnly } from './privateReviewMode';

type Db = QueryCtx['db'] | MutationCtx['db'];

export function isRememberablePolicy(policy: Doc<'changaConsentPolicies'> | null): boolean {
  return (
    isPrivateReviewOnly() &&
    policy !== null &&
    policy.isActive &&
    Number.isFinite(policy.effectiveAt) &&
    policy.effectiveAt <= Date.now() &&
    policy.requiredScopes.length === 1 &&
    policy.requiredScopes[0] === 'collection_storage'
  );
}

export async function getPrivateReviewPreference(db: Db, userId: Id<'users'>) {
  return await db
    .query('changaPermissionPreferences')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique();
}

export async function recordExplicitPrivateReviewChoice(
  db: MutationCtx['db'],
  userId: Id<'users'>,
  policyVersion: string
) {
  const pref = await getPrivateReviewPreference(db, userId);
  if (pref?.remember === false || pref?.acceptedPolicyVersion === policyVersion) return;
  const update = { remember: true, acceptedPolicyVersion: policyVersion, acceptedAt: Date.now() };
  if (pref) await db.patch(pref._id, update);
  else await db.insert('changaPermissionPreferences', { userId, ...update });
}

export const get = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.isGuest) return { status: 'unavailable' as const };
    const pref = await getPrivateReviewPreference(ctx.db, user._id);
    const [policy, extra] = await ctx.db
      .query('changaConsentPolicies')
      .withIndex('by_isActive', (q) => q.eq('isActive', true))
      .take(2);
    const remember = pref?.remember !== false;
    return {
      status: 'ready' as const,
      remember,
      remembered:
        remember &&
        !extra &&
        isRememberablePolicy(policy ?? null) &&
        pref?.acceptedPolicyVersion === policy?.policyVersion,
    };
  },
});

export const setRemember = mutation({
  args: { remember: v.boolean() },
  handler: async (ctx, { remember }) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.isGuest)
      throw new Error('Sign in to change your Changa permission settings.');
    const pref = await getPrivateReviewPreference(ctx.db, user._id);
    if (pref) {
      if (remember === pref.remember) return { remember };
      // Enable the preference, not consent; after opting out a fresh agreement
      // in Changa is needed even if the policy version has not changed.
      await ctx.db.patch(pref._id, {
        remember,
        acceptedPolicyVersion: undefined,
        acceptedAt: undefined,
      });
    } else if (!remember) {
      await ctx.db.insert('changaPermissionPreferences', { userId: user._id, remember });
    }
    return { remember };
  },
});
