import { v } from 'convex/values';
import { query } from '../_generated/server';
import { getOwnedWaitlistStatus, getWaitlistCount, getWaitlistPolicy } from './utils';

export const getCount = query({
  args: {},
  handler: async (ctx) => {
    const policy = getWaitlistPolicy();
    return {
      count: await getWaitlistCount(ctx),
      registrationEnabled: policy.enabled,
      requiresSignIn: true,
    };
  },
});

export const getStatus = query({
  args: {
    visitorId: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await getOwnedWaitlistStatus(ctx, args.expectedClerkId);
  },
});
