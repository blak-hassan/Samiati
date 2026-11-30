import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import type { Doc } from '../_generated/dataModel';
import { query, type QueryCtx } from '../_generated/server';
import { currentRevision, currentRound } from './reviewPolicy';

async function requireActivityOwner(ctx: QueryCtx, expectedClerkId: string) {
  if (!expectedClerkId) throw new Error('Expected account subject is required');
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.subject !== expectedClerkId) throw new Error('Unauthorized');
  const accounts = await ctx.db
    .query('users')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
    .take(2);
  if (accounts.length !== 1 || accounts[0].isGuest) throw new Error('Unauthorized');
  return accounts[0];
}

function activityStatus(submission: Doc<'changaSubmissions'>): string {
  return submission.withdrawnAt !== undefined || submission.status === 'withdrawn'
    ? 'withdrawn'
    : submission.status;
}

export const listMyContributionHistory = query({
  args: {
    expectedClerkId: v.string(),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await requireActivityOwner(ctx, args.expectedClerkId);
    if (
      !Number.isSafeInteger(args.paginationOpts.numItems) ||
      args.paginationOpts.numItems < 1 ||
      args.paginationOpts.numItems > 100
    )
      throw new Error('Page size must be an integer from 1 to 100');

    const page = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_updatedAt', (q) => q.eq('userId', user._id))
      .order('desc')
      .paginate(args.paginationOpts);

    const pageItems = await Promise.all(
      page.page.map(async (submission) => {
        let correctionSuccessorId: Doc<'changaSubmissions'>['_id'] | undefined;
        if (submission.correctionSuccessorId) {
          const successor = await ctx.db.get(submission.correctionSuccessorId);
          if (
            successor &&
            successor.userId === user._id &&
            successor.taskId === submission.taskId &&
            successor.correctionPredecessorId === submission._id
          )
            correctionSuccessorId = successor._id;
        }
        const preview = submission.targetText?.slice(0, 160);
        return {
          _id: submission._id,
          taskId: submission.taskId,
          submissionType: submission.submissionType,
          languageCode: submission.languageCode,
          status: activityStatus(submission),
          revision: currentRevision(submission),
          reviewRound: currentRound(submission),
          updatedAt: submission.updatedAt,
          ...(submission.submittedAt !== undefined ? { submittedAt: submission.submittedAt } : {}),
          ...(preview !== undefined ? { previewText: preview } : {}),
          ...(correctionSuccessorId ? { correctionSuccessorId } : {}),
        };
      })
    );
    return { ...page, page: pageItems };
  },
});
