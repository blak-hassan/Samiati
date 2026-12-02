import { z } from 'zod';

export const composePostSchema = z.object({
  text: z.string().max(500, 'Post must be 500 characters or less'),
  cw: z.string().max(100, 'Content warning too long'),
  visibility: z.enum(['Public', 'Unlisted', 'Followers', 'Direct']),
  showPoll: z.boolean(),
  pollOptions: z.array(z.object({ value: z.string() })),
  pollDuration: z.string(),
});
