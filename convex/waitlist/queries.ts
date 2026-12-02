import { v } from 'convex/values';
import { query } from '../_generated/server';
import { getOwnedWaitlistStatus, getWaitlistCount, getWaitlistPolicy } from './utils';
import { getMusheneeStats, getMusheneeMember, musheneeIdentityArgs } from './mushenee';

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

export const getMusheneeStatus = query({
  args: musheneeIdentityArgs,
  handler: async (ctx, args) => {
    const member = await getMusheneeMember(ctx, args);
    if (!member?.entry) return { joined: false as const };
    const stats = await getMusheneeStats(ctx);
    return { joined: true as const, count: stats?.count ?? 0 };
  },
});
