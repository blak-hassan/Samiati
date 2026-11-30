import { mutation } from './_generated/server';
import { v } from 'convex/values';

// Preserve this public reference and its old argument validator so callers
// already deployed receive a safe rejection. Caller-selected limiter
// parameters must never operate on the shared rateLimits table.
export const check = mutation({
  args: {
    bucket: v.string(),
    windowMs: v.number(),
    maxRequests: v.number(),
  },
  handler: async () => {
    throw new Error('Wiki search is unavailable');
  },
});
