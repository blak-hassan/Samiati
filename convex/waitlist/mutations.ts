import { v } from 'convex/values';
import { mutation } from '../_generated/server';
import { joinWaitlist } from './utils';
import { joinMusheneeWaitlist, musheneeIdentityArgs } from './mushenee';

export const join = mutation({
  args: {
    visitorId: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: joinWaitlist,
});

export const joinMushenee = mutation({
  args: musheneeIdentityArgs,
  handler: joinMusheneeWaitlist,
});
