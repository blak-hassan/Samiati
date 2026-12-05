import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import type { Doc } from '../_generated/dataModel';
import { query, type QueryCtx } from '../_generated/server';
import { currentRevision, currentRound } from './reviewPolicy';
import {
  isChangaPilotTextTaskType,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
} from '../lib/changaPilot';
import { isCapabilityEnabled } from '../lib/capabilities';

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

export const getMyRequestedFix = query({
  args: { expectedClerkId: v.string(), languageCode: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const language = requireChangaPilotLanguage(access, args.languageCode);
    const rows = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_status', (q) =>
        q.eq('userId', access.account._id).eq('status', 'needs_fix')
      )
      .order('desc')
      .take(30);
    const row = rows.find(
      (item) =>
        item.languageCode === language &&
        item.withdrawnAt === undefined &&
        !item.correctionSuccessorId &&
        (isChangaPilotTextTaskType(item.submissionType) ||
          Boolean(item.recordingMode && isCapabilityEnabled('changaAudio')))
    );
    return row ? { submissionId: row._id } : null;
  },
});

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
          ...(submission.recordingMode ? { recordingMode: submission.recordingMode } : {}),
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

const PROGRESS_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const PROGRESS_MAX_READS = 2_500;

/** Recent accepted dates, independent of the paginated contribution history. */
export const getMyRecentAcceptedProgress = query({
  args: { expectedClerkId: v.string(), languageCode: v.string() },
  handler: async (ctx, args) => {
    const user = await requireActivityOwner(ctx, args.expectedClerkId);
    // Extra time covers the browser's local 28-calendar-day window, including DST.
    const now = Date.now();
    const rows = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_submittedAt', (q) =>
        q
          .eq('userId', user._id)
          .gte('submittedAt', now - PROGRESS_WINDOW_MS)
          .lte('submittedAt', now)
      )
      .order('desc')
      .take(PROGRESS_MAX_READS + 1);

    return {
      complete: rows.length <= PROGRESS_MAX_READS,
      dates: rows
        .slice(0, PROGRESS_MAX_READS)
        .flatMap((row) =>
          row.languageCode === args.languageCode &&
          (activityStatus(row) === 'validated' || activityStatus(row) === 'curated') &&
          !row.correctionSuccessorId &&
          typeof row.submittedAt === 'number'
            ? [{ at: row.submittedAt }]
            : []
        ),
    };
  },
});

/** Owner-only history shown in the profile's Changa tab. */
export const profileHistory = query({
  args: { expectedClerkId: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const owner = await requireActivityOwner(ctx, args.expectedClerkId);
    if (args.paginationOpts.numItems < 1 || args.paginationOpts.numItems > 20)
      throw new Error('Choose a page size from 1 to 20');
    const result = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_updatedAt', (q) => q.eq('userId', owner._id))
      .order('desc')
      .paginate(args.paginationOpts);
    const page = await Promise.all(
      result.page.map(async (submission) => {
        const revision = currentRevision(submission);
        const round = currentRound(submission);
        const [consent, decisions, votes] = await Promise.all([
          ctx.db
            .query('changaConsentRecords')
            .withIndex('by_user_submission', (q) =>
              q.eq('userId', owner._id).eq('submissionId', submission._id)
            )
            .first(),
          ctx.db
            .query('changaDecisions')
            .withIndex('by_submission_revision_round', (q) =>
              q
                .eq('submissionId', submission._id)
                .eq('sourceRevision', revision)
                .eq('reviewRound', round)
            )
            .take(20),
          ctx.db
            .query('changaValidationVotes')
            .withIndex('by_submission_revision_round', (q) =>
              q
                .eq('submissionId', submission._id)
                .eq('sourceRevision', revision)
                .eq('reviewRound', round)
            )
            .take(20),
        ]);
        return {
          id: submission._id,
          type: submission.submissionType,
          language: submission.languageCode,
          status: activityStatus(submission),
          preview: submission.targetText?.slice(0, 160),
          training:
            submission.status === 'draft'
              ? null
              : consent
                ? consent.scopes.includes('training')
                : submission.submittedAt
                  ? submission.consent.isGranted && submission.consent.allowTraining
                  : null,
          feedback: [
            ...decisions
              .filter((d) => d.decision === 'needs_fix' || d.resolution === 'needs_fix')
              .flatMap((d) => (d.reason ? [d.reason] : [])),
            ...votes
              .filter((v) => v.vote === 'minor_fix')
              .flatMap((v) => (v.comment ? [v.comment] : [])),
          ],
        };
      })
    );
    return { ...result, page };
  },
});
