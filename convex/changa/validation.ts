import { action, internalQuery, mutation, query } from '../_generated/server';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { isCapabilityEnabled, requireCapability } from '../lib/capabilities';
import { internal } from '../_generated/api';
import {
  isChangaPilotSubjectAdmitted,
  listChangaManagedLanguages,
  requireChangaLanguageManager,
  requireChangaPilotAccount,
  requireChangaPilotReviewer,
  requireChangaPilotTask,
  requireChangaPilotManager,
  isChangaPilotTextTaskType,
} from '../lib/changaPilot';
import {
  assertBoundedString,
  currentRevision,
  currentRound,
  effectiveQuorum,
  isWithdrawn,
  minimalReviewDTO,
  REVIEW_LIMIT,
  REVIEW_VOTE_LIMIT,
  type ReviewTriageReason,
  ReviewUnavailableError,
  REVIEWABLE_STATUS,
  voteFamily,
} from './reviewPolicy';
import { changaAssignmentStatusValidator, changaValidationVoteValidator } from './validators';
import { assertRecordingTaskContract, isTextOnlyTaskTemplate } from './taskLifecycle';
import { CHANGA_MAX_RECORDING_BYTES } from './recordingFormats';
import { notifySubmissionOutcome } from './notifications';
import { recordPilotReview } from './pilotTelemetry';
import { paginationOptsValidator } from 'convex/server';
import { readQueueCursor, writeQueueCursor } from './queuePagination';

const DECISION_EVIDENCE_VERSION = 'private-review-v2';
const MAX_COMMENT = 1000;
const MAX_KEY = 128;
const MAX_VOTES_PER_MINUTE = 20;
const REVIEW_VELOCITY_WINDOW_MS = 60_000;
type Submission = Doc<'changaSubmissions'>;
type Vote = Doc<'changaValidationVotes'>;
type ReviewCtx = QueryCtx | MutationCtx;

async function resolveCampaignTitle(
  ctx: ReviewCtx,
  campaignId: Id<'changaCampaigns'> | undefined,
  cache?: Map<string, string | null>
): Promise<string | undefined> {
  if (!campaignId) return undefined;
  const key = String(campaignId);
  if (cache?.has(key)) return cache.get(key) ?? undefined;
  const campaign = await ctx.db.get(campaignId);
  const title = campaign?.title ?? null;
  cache?.set(key, title);
  return title ?? undefined;
}

function deriveTriageReason(submission: Submission, votes: Vote[]): ReviewTriageReason {
  const families = new Set(votes.map((vote) => voteFamily(vote.vote)).filter((x) => x !== null));
  if (families.size > 1) return 'vote_split';
  if (submission.status === 'submitted') return 'held';
  if ((submission.qualityFlags?.length ?? 0) > 0) return 'flagged';
  return 'peer_escalation';
}

function assertLimit(limit: number | undefined): number {
  const actual = limit ?? 25;
  if (!Number.isSafeInteger(actual) || actual < 1 || actual > REVIEW_LIMIT)
    throw new Error(`Limit must be an integer from 1 to ${REVIEW_LIMIT}`);
  return actual;
}

function assertKey(key: string | undefined): void {
  if (key !== undefined && (!key.trim() || key.length > MAX_KEY))
    throw new Error('Invalid review request key');
}

function familyCounts(votes: Vote[]) {
  const families = votes.map((vote) => voteFamily(vote.vote)).filter((value) => value !== null);
  return {
    voteCount: new Set(votes.map((vote) => vote.validatorId)).size,
    acceptCount: families.filter((family) => family === 'accept').length,
    rejectCount: families.filter((family) => family === 'reject').length,
  };
}

async function requireReviewBinding(
  ctx: ReviewCtx,
  submission: Submission,
  access: Awaited<ReturnType<typeof requireChangaPilotAccount>>
) {
  const language = requireChangaPilotTask(
    access,
    submission.languageCode,
    submission.submissionType
  );
  if (language !== submission.languageCode) throw new Error('Review scope unavailable');
  const task = await ctx.db.get(submission.taskId);
  if (!task || task.languageCode !== language || task.taskType !== submission.submissionType ||
    task.recordingMode !== submission.recordingMode)
    throw new ReviewUnavailableError('Review task binding is invalid');
  try {
    assertRecordingTaskContract(task);
  } catch {
    throw new ReviewUnavailableError('Review recording prompt is invalid');
  }
  const template = task.templateId ? await ctx.db.get(task.templateId) : null;
  if (
    task.templateId &&
    (!template ||
      template.taskType !== task.taskType ||
      (task.templateVersion !== undefined && task.templateVersion !== template.templateVersion) ||
      !isTextOnlyTaskTemplate(template))
  )
    throw new ReviewUnavailableError('Review template binding is invalid');
  return { task, template };
}

async function requireReviewGrant(ctx: ReviewCtx, submission: Submission): Promise<void> {
  if (!submission.userId || !submission.consent.isGranted || !submission.consentPolicyVersion)
    throw new ReviewUnavailableError('Submission is unavailable for review');
  const grants = await ctx.db
    .query('changaConsentRecords')
    .withIndex('by_user_submission', (q) =>
      q.eq('userId', submission.userId!).eq('submissionId', submission._id)
    )
    .take(2);
  if (grants.length !== 1)
    throw new ReviewUnavailableError('Submission review permission is unavailable');
  const grant = grants[0];
  if (
    grant.revokedAt !== undefined ||
    grant.policyVersion !== submission.consentPolicyVersion ||
    !grant.scopes.includes('collection_storage')
  )
    throw new ReviewUnavailableError('Submission review permission is unavailable');
}

function assertReviewable(submission: Submission, reviewerId: Id<'users'>): void {
  if (isWithdrawn(submission) || submission.userId === reviewerId)
    throw new Error('Submission is unavailable for review');
  if (!REVIEWABLE_STATUS.has(submission.status))
    throw new Error('Submission is not available for review');
}

async function currentVotes(
  ctx: ReviewCtx,
  submission: Submission,
  revision: number,
  round: number
): Promise<Vote[]> {
  const rows = await ctx.db
    .query('changaValidationVotes')
    .withIndex('by_submission_revision_round', (q) =>
      q.eq('submissionId', submission._id).eq('sourceRevision', revision).eq('reviewRound', round)
    )
    .take(REVIEW_VOTE_LIMIT + 1);
  if (rows.length > REVIEW_VOTE_LIMIT)
    throw new Error('Review vote history exceeds the supported limit');
  if (new Set(rows.map((row) => row.validatorId)).size !== rows.length)
    throw new Error('Review vote history is ambiguous');
  return rows;
}

async function currentAssignments(
  ctx: ReviewCtx,
  submission: Submission,
  revision: number,
  round: number
) {
  const rows = await ctx.db
    .query('changaValidationAssignments')
    .withIndex('by_submission_revision_round_status', (q) =>
      q.eq('submissionId', submission._id).eq('sourceRevision', revision).eq('reviewRound', round)
    )
    .take(REVIEW_LIMIT + 1);
  if (rows.length > REVIEW_LIMIT)
    throw new Error('Review assignment history exceeds the supported limit');
  const current = rows.filter(
    (assignment) =>
      assignment.sourceRevision === revision &&
      assignment.reviewRound === round &&
      (assignment.status === 'open' || assignment.status === 'assigned')
  );
  if (current.length > 1) throw new Error('Current moderation assignment history is ambiguous');
  return current;
}

async function assertDecisionCapacity(
  ctx: ReviewCtx,
  submission: Submission,
  revision: number,
  round: number
): Promise<void> {
  const rows = await ctx.db
    .query('changaDecisions')
    .withIndex('by_submission_revision_round', (q) =>
      q.eq('submissionId', submission._id).eq('sourceRevision', revision).eq('reviewRound', round)
    )
    .take(REVIEW_LIMIT + 1);
  if (rows.length > REVIEW_LIMIT)
    throw new Error('Review decision history exceeds the supported limit');
}

async function eligibleReviewItem(
  ctx: QueryCtx,
  access: Awaited<ReturnType<typeof requireChangaPilotAccount>>,
  role: 'peer' | 'expert' | 'moderator',
  submission: Submission,
  moderationOnly = false,
  campaignId?: Id<'changaCampaigns'>,
  options?: {
    taskType?: string;
    triageFilter?: string;
    campaignCache?: Map<string, string | null>;
  }
) {
  if (
    isWithdrawn(submission) ||
    submission.userId === access.account._id ||
    submission.correctionSuccessorId !== undefined ||
    !(isChangaPilotTextTaskType(submission.submissionType) ||
      (submission.recordingMode && isCapabilityEnabled('changaAudio'))) ||
    (options?.taskType && submission.submissionType !== options.taskType)
  )
    return null;
  let task: Doc<'changaTasks'>;
  let template: Doc<'changaTaskTemplates'> | null;
  try {
    const binding = await requireReviewBinding(ctx, submission, access);
    task = binding.task;
    template = binding.template;
    if (campaignId && task.campaignId !== campaignId) return null;
    await requireReviewGrant(ctx, submission);
  } catch (error) {
    if (error instanceof ReviewUnavailableError) return null;
    throw error;
  }
  const revision = currentRevision(submission);
  const round = currentRound(submission);
  const assignments = await currentAssignments(ctx, submission, revision, round);
  if (
    (role !== 'moderator' && assignments.length) ||
    (submission.status === 'submitted' && (role !== 'moderator' || assignments.length === 0)) ||
    (moderationOnly && assignments.length === 0) ||
    assignments.some(
      (assignment) => assignment.assignedTo && assignment.assignedTo !== access.account._id
    )
  )
    return null;
  const ownVotes = await ctx.db
    .query('changaValidationVotes')
    .withIndex('by_validator_submission_revision_round', (q) =>
      q
        .eq('validatorId', access.account._id)
        .eq('submissionId', submission._id)
        .eq('sourceRevision', revision)
        .eq('reviewRound', round)
    )
    .take(2);
  if (ownVotes.length > 1) throw new Error('Review vote history is ambiguous');
  if (ownVotes.length > 0 && !(role === 'moderator' && assignments.length > 0)) return null;

  let triageReason: ReviewTriageReason | undefined;
  let assignmentStatus: 'open' | 'assigned' | undefined;
  let assignedToMe: boolean | undefined;
  if (role === 'moderator' && assignments.length > 0) {
    const activeAssignment = assignments[0];
    assignmentStatus = activeAssignment.status === 'assigned' ? 'assigned' : 'open';
    assignedToMe = activeAssignment.assignedTo === access.account._id;
    const itemVotes = await currentVotes(ctx, submission, revision, round);
    triageReason = deriveTriageReason(submission, itemVotes);
    if (options?.triageFilter && options.triageFilter !== 'all') {
      if (options.triageFilter === 'mine') {
        if (!assignedToMe) return null;
      } else if (triageReason !== options.triageFilter) {
        return null;
      }
    }
  }

  const campaignTitle = await resolveCampaignTitle(ctx, task.campaignId, options?.campaignCache);
  return minimalReviewDTO(
    submission,
    { voteCount: 0, acceptCount: 0, rejectCount: 0 },
    assignments.length > 0,
    {
      campaignId: task.campaignId,
      campaignTitle,
      taskInstructions: template?.instructions,
      ...(triageReason ? { triageReason } : {}),
      ...(assignmentStatus ? { assignmentStatus } : {}),
      ...(assignedToMe !== undefined ? { assignedToMe } : {}),
    }
  );
}

const reviewQueueArgs = {
  languageCode: v.optional(v.string()),
  expectedClerkId: v.optional(v.string()),
  moderationOnly: v.optional(v.boolean()),
  campaignId: v.optional(v.id('changaCampaigns')),
  taskType: v.optional(v.string()),
  triageFilter: v.optional(v.string()),
  priority: v.optional(v.union(v.literal('default'), v.literal('resubmissions'))),
};

export const listValidationQueue = query({
  args: { ...reviewQueueArgs, limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const limit = assertLimit(args.limit);
    if (!args.languageCode) throw new Error('Select a permitted review language');
    const role = await requireChangaPilotReviewer(ctx, access, args.languageCode);
    const language = requireChangaPilotTask(access, args.languageCode, 'phrase_translation');
    const statuses =
      role === 'moderator'
        ? (['submitted', 'in_validation'] as const)
        : (['in_validation'] as const);
    const campaignCache = new Map<string, string | null>();
    const result = [];
    for (const status of statuses) {
      const rows = await ctx.db
        .query('changaSubmissions')
        .withIndex('by_language_status', (q) => q.eq('languageCode', language).eq('status', status))
        .order('asc')
        .take(REVIEW_LIMIT);
      for (const row of rows) {
        const item = await eligibleReviewItem(
          ctx,
          access,
          role,
          row,
          args.moderationOnly,
          args.campaignId,
          { taskType: args.taskType, triageFilter: args.triageFilter, campaignCache }
        );
        if (item) result.push(item);
        if (result.length >= limit) return result;
      }
    }
    return result;
  },
});

// The cursor advances over inspected records, including ineligible records.
// This makes later eligible work reachable without unbounded scans or leaks.
export const listValidationQueuePage = query({
  args: { ...reviewQueueArgs, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const size = assertLimit(args.paginationOpts.numItems);
    if (!args.languageCode) throw new Error('Select a permitted review language');
    const role = await requireChangaPilotReviewer(ctx, access, args.languageCode);
    const language = requireChangaPilotTask(access, args.languageCode, 'phrase_translation');
    const statuses =
      role === 'moderator'
        ? (['submitted', 'in_validation'] as const)
        : (['in_validation'] as const);
    const scope = JSON.stringify([
      access.account._id,
      language,
      role,
      !!args.moderationOnly,
      args.campaignId ?? null,
      ...(args.taskType || args.triageFilter || args.priority
        ? [args.taskType ?? null, args.triageFilter ?? null, args.priority ?? 'default']
        : []),
    ]);
    const campaignCache = new Map<string, string | null>();
    let state = readQueueCursor(args.paginationOpts.cursor, scope, statuses.length);
    while (state.segment < statuses.length) {
      const queue = () =>
        ctx.db
          .query('changaSubmissions')
          .withIndex('by_language_status', (q) =>
            q.eq('languageCode', language).eq('status', statuses[state.segment])
          )
          .order('asc');
      if (state.cursor === null && !(await queue().first())) {
        state = { segment: state.segment + 1, cursor: null };
        continue;
      }
      const batch = await queue().paginate({ numItems: size, cursor: state.cursor });
      const page = [];
      for (const row of batch.page) {
        const item = await eligibleReviewItem(
          ctx,
          access,
          role,
          row,
          args.moderationOnly,
          args.campaignId,
          { taskType: args.taskType, triageFilter: args.triageFilter, campaignCache }
        );
        if (item) page.push(item);
      }
      if (args.priority === 'resubmissions' && page.length > 1) {
        page.sort((a, b) => Number(b.revision > 1) - Number(a.revision > 1));
      }
      const next = batch.isDone ? state.segment + 1 : state.segment;
      return {
        page,
        isDone: next >= statuses.length,
        continueCursor:
          next >= statuses.length
            ? ''
            : writeQueueCursor(scope, next, batch.isDone ? null : batch.continueCursor),
      };
    }
    return {
      page: [] as Array<NonNullable<Awaited<ReturnType<typeof eligibleReviewItem>>>>,
      isDone: true,
      continueCursor: '',
    };
  },
});

export const getReviewQueueSummary = query({
  args: {
    expectedClerkId: v.optional(v.string()),
    moderationOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const languages = [...access.policy.languages];
    const campaignCache = new Map<string, string | null>();
    const results = [];
    for (const language of languages) {
      let role: 'peer' | 'expert' | 'moderator' | null = null;
      try {
        role = await requireChangaPilotReviewer(ctx, access, language);
      } catch {
        role = null;
      }
      const qualified = role !== null && (!args.moderationOnly || role === 'moderator');
      let pendingCount = 0;
      let moderationCount = 0;
      if (qualified && role) {
        const inValidationRows = await ctx.db
          .query('changaSubmissions')
          .withIndex('by_language_status', (q) =>
            q.eq('languageCode', language).eq('status', 'in_validation')
          )
          .order('asc')
          .take(25);
        for (const row of inValidationRows) {
          const item = await eligibleReviewItem(ctx, access, role, row, false, undefined, {
            campaignCache,
          });
          if (!item) continue;
          if (item.requiresModerator) moderationCount += 1;
          else pendingCount += 1;
        }
        if (role === 'moderator') {
          const heldRows = await ctx.db
            .query('changaSubmissions')
            .withIndex('by_language_status', (q) =>
              q.eq('languageCode', language).eq('status', 'submitted')
            )
            .order('asc')
            .take(25);
          for (const row of heldRows) {
            const item = await eligibleReviewItem(ctx, access, role, row, true, undefined, {
              campaignCache,
            });
            if (item) moderationCount += 1;
          }
        }
      }
      const activeCampaigns = await ctx.db
        .query('changaCampaigns')
        .withIndex('by_language_status', (q) =>
          q.eq('languageCode', language).eq('status', 'active')
        )
        .take(15);
      results.push({
        languageCode: language,
        role,
        qualified,
        pendingCount,
        moderationCount,
        campaigns: activeCampaigns.map((c) => ({ _id: c._id, title: c.title })),
      });
    }
    return results;
  },
});

// Recover older held text through the same explicit assignment boundary.
// The operator inspects a bounded page; no contributor text or identity is
// returned, and already assigned work is left untouched.
export const prepareHeldReviewPage = mutation({
  args: {
    languageCode: v.string(),
    expectedClerkId: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotManager(access);
    const role = await requireChangaPilotReviewer(ctx, access, args.languageCode);
    if (role !== 'moderator') throw new Error('Moderator role required');
    const language = requireChangaPilotTask(access, args.languageCode, 'phrase_translation');
    const scope = JSON.stringify(['legacy-held-v1', access.account._id, language]);
    const state = readQueueCursor(args.paginationOpts.cursor, scope, 1);
    const batch = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_language_status', (q) =>
        q.eq('languageCode', language).eq('status', 'submitted')
      )
      .order('asc')
      .paginate({ cursor: state.cursor, numItems: assertLimit(args.paginationOpts.numItems) });
    let preparedCount = 0;
    for (const row of batch.page) {
      if (
        isWithdrawn(row) ||
        row.userId === access.account._id ||
        row.correctionSuccessorId ||
        !(isChangaPilotTextTaskType(row.submissionType) ||
          (row.recordingMode && isCapabilityEnabled('changaAudio')))
      )
        continue;
      try {
        await requireReviewBinding(ctx, row, access);
        await requireReviewGrant(ctx, row);
      } catch (error) {
        if (error instanceof ReviewUnavailableError) continue;
        throw error;
      }
      const revision = currentRevision(row),
        round = currentRound(row);
      if ((await currentAssignments(ctx, row, revision, round)).length) {
        if (!row.moderationReady) {
          await ctx.db.patch(row._id, { moderationReady: true });
          preparedCount++;
        }
        continue;
      }
      await assertDecisionCapacity(ctx, row, revision, round);
      const now = Date.now();
      await ctx.db.insert('changaValidationAssignments', {
        submissionId: row._id,
        roleRequired: 'moderator',
        status: 'open',
        assignedAt: now,
        sourceRevision: revision,
        reviewRound: round,
        requestKey: `legacy-held:${revision}:${round}`,
        requestedBy: access.account._id,
      });
      await ctx.db.insert('changaDecisions', {
        submissionId: row._id,
        decision: 'escalated',
        reason: 'Moderator prepared existing held text for explicit review.',
        resolverId: access.account._id,
        evidenceVersion: 'legacy-held-preparation-v1',
        createdAt: now,
        sourceRevision: revision,
        reviewRound: round,
      });
      await ctx.db.patch(row._id, { moderationReady: true });
      preparedCount++;
    }
    return {
      preparedCount,
      isDone: batch.isDone,
      continueCursor: batch.isDone ? '' : writeQueueCursor(scope, 0, batch.continueCursor),
    };
  },
});

export const getValidationBundle = query({
  args: { submissionId: v.id('changaSubmissions'), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission) return null;
    assertReviewable(submission, access.account._id);
    const { task, template } = await requireReviewBinding(ctx, submission, access);
    const role = await requireChangaPilotReviewer(ctx, access, submission.languageCode);
    await requireReviewGrant(ctx, submission);
    const revision = currentRevision(submission);
    const round = currentRound(submission);
    const assignments = await requireReviewAssignments(ctx, submission, access.account._id, role);
    const votes = await currentVotes(ctx, submission, revision, round);
    const ownVote = votes.find((vote) => vote.validatorId === access.account._id);
    const { voteCount } = familyCounts(votes);
    const quorum = effectiveQuorum(task, template);
    if (
      role === 'moderator' &&
      votes.some(
        (vote) =>
          (vote.issueCodes?.length ?? 0) > 10 ||
          (vote.issueCodes ?? []).some((code) => code.length > 100) ||
          (vote.comment?.length ?? 0) > MAX_COMMENT ||
          (vote.suggestedFix?.length ?? 0) > MAX_COMMENT
      )
    )
      throw new Error('Moderation vote evidence exceeds the supported bound');

    const campaignTitle = await resolveCampaignTitle(ctx, task.campaignId);
    let previousRevisionFeedback:
      | {
          revision: number;
          comments: string[];
          issueCodes: string[];
          suggestedFixes: string[];
        }
      | undefined;
    if (revision > 1 && submission.correctionPredecessorId) {
      const predecessor = await ctx.db.get(submission.correctionPredecessorId);
      if (predecessor && predecessor.taskId === submission.taskId) {
        const prevRev = currentRevision(predecessor);
        const prevRound = currentRound(predecessor);
        const [prevVotes, prevDecisions] = await Promise.all([
          ctx.db
            .query('changaValidationVotes')
            .withIndex('by_submission_revision_round', (q) =>
              q
                .eq('submissionId', predecessor._id)
                .eq('sourceRevision', prevRev)
                .eq('reviewRound', prevRound)
            )
            .take(20),
          ctx.db
            .query('changaDecisions')
            .withIndex('by_submission_revision_round', (q) =>
              q
                .eq('submissionId', predecessor._id)
                .eq('sourceRevision', prevRev)
                .eq('reviewRound', prevRound)
            )
            .take(20),
        ]);
        const comments = [
          ...prevDecisions
            .filter((d) => d.decision === 'needs_fix' || d.resolution === 'needs_fix')
            .map((d) => d.reason)
            .filter((r): r is string => Boolean(r && r.length <= MAX_COMMENT)),
          ...prevVotes
            .filter((vRow) => vRow.vote === 'minor_fix')
            .map((vRow) => vRow.comment)
            .filter((c): c is string => Boolean(c && c.length <= MAX_COMMENT)),
        ];
        const issueCodes = Array.from(
          new Set(
            prevVotes
              .filter((vRow) => vRow.vote === 'minor_fix')
              .flatMap((vRow) => vRow.issueCodes ?? [])
              .filter((code) => code.length <= 100)
          )
        ).slice(0, 10);
        const suggestedFixes = prevVotes
          .filter((vRow) => vRow.vote === 'minor_fix')
          .map((vRow) => vRow.suggestedFix)
          .filter((s): s is string => Boolean(s && s.length <= MAX_COMMENT));
        if (comments.length || issueCodes.length || suggestedFixes.length) {
          previousRevisionFeedback = {
            revision: prevRev,
            comments,
            issueCodes,
            suggestedFixes,
          };
        }
      }
    }

    const activeAssignment = assignments[0];
    const moderatorMeta =
      role === 'moderator' && activeAssignment
        ? {
            triageReason: deriveTriageReason(submission, votes),
            assignmentStatus:
              activeAssignment.status === 'assigned'
                ? ('assigned' as const)
                : ('open' as const),
            assignedToMe: activeAssignment.assignedTo === access.account._id,
          }
        : {};

    return {
      ...minimalReviewDTO(
        submission,
        { voteCount: role === 'moderator' ? voteCount : 0, acceptCount: 0, rejectCount: 0 },
        assignments.length > 0,
        {
          campaignId: task.campaignId,
          campaignTitle,
          taskInstructions: template?.instructions,
          ...moderatorMeta,
        }
      ),
      assets: [] as Doc<'changaSubmissionAssets'>[],
      ...(submission.recordingMode ? { recordingMode: submission.recordingMode } : {}),
      votes:
        role === 'moderator'
          ? votes.map((vote) => ({
              vote: vote.vote,
              validatorRole: vote.validatorRole,
              createdAt: vote.createdAt,
              issueCodes: vote.issueCodes ?? [],
              comment: vote.comment,
              ...(vote.suggestedFix ? { suggestedFix: vote.suggestedFix } : {}),
            }))
          : ([] as Array<never>),
      myVote: ownVote?.vote,
      requiredVotes: quorum,
      viewerRole: role,
      ...(previousRevisionFeedback ? { previousRevisionFeedback } : {}),
      canResolve:
        role === 'moderator' &&
        assignments.some(
          (assignment) => !assignment.assignedTo || assignment.assignedTo === access.account._id
        ) &&
        (submission.status === 'submitted' || submission.status === 'in_validation'),
      ...(role === 'moderator'
        ? {
            moderationContext: await (async () => {
              const flags = submission.qualityFlags ?? [];
              if (flags.length > 50 || flags.some((flag) => flag.length > 100))
                throw new Error('Moderation quality evidence exceeds the supported limit');
              const runs = await ctx.db
                .query('changaProcessingRuns')
                .withIndex('by_submission', (q) => q.eq('submissionId', submission._id))
                .take(11);
              if (runs.length > 10)
                throw new Error('Moderation processing evidence exceeds the supported limit');
              const decisions = await ctx.db
                .query('changaDecisions')
                .withIndex('by_submission_revision_round', (q) =>
                  q
                    .eq('submissionId', submission._id)
                    .eq('sourceRevision', revision)
                    .eq('reviewRound', round)
                )
                .take(201);
              if (decisions.length > 200)
                throw new Error('Moderation decision evidence exceeds the supported limit');
              const escalations = decisions.filter((decision) => decision.decision === 'escalated');
              if (
                escalations.length > 20 ||
                escalations.some((decision) => (decision.reason?.length ?? 0) > MAX_COMMENT)
              )
                throw new Error('Moderation escalation evidence exceeds the supported limit');
              return {
                qualityFlags: flags.slice(0, 50),
                processingRuns: runs.map((run) => ({
                  processor: run.processor,
                  status: run.status,
                })),
                escalationReasons: escalations
                  .map((decision) => decision.reason)
                  .filter((reason): reason is string => !!reason),
              };
            })(),
          }
        : {}),
    };
  },
});

async function requireReviewAssignments(
  ctx: QueryCtx,
  submission: Submission,
  reviewer: Id<'users'>,
  role: Awaited<ReturnType<typeof requireChangaPilotReviewer>>
) {
  const assignments = await currentAssignments(ctx, submission, currentRevision(submission), currentRound(submission));
  if (submission.status === 'submitted' && assignments.length === 0)
    throw new Error('Held submission has no explicit moderation assignment');
  if (assignments.some((assignment) => assignment.assignedTo && assignment.assignedTo !== reviewer))
    throw new Error('Submission is assigned to another moderator');
  if ((submission.status === 'submitted' || assignments.length > 0) && role !== 'moderator')
    throw new Error('Submission requires moderator review');
  return assignments;
}

const recordingPlaybackArgs = {
  submissionId: v.id('changaSubmissions'),
  expectedClerkId: v.string(),
  revision: v.number(),
  reviewRound: v.number(),
  owner: v.optional(v.boolean()),
};

export const authorizeRecordingPlayback = internalQuery({
  args: recordingPlaybackArgs,
  handler: async (ctx, args) => {
    requireCapability('changaAudio');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission?.recordingMode || isWithdrawn(submission) || submission.status === 'draft' ||
      submission.correctionSuccessorId || currentRevision(submission) !== args.revision ||
      currentRound(submission) !== args.reviewRound)
      throw new Error('This recording is no longer available');
    await requireReviewBinding(ctx, submission, access);
    await requireReviewGrant(ctx, submission);
    if (args.owner) {
      if (submission.userId !== access.account._id) throw new Error('Recording access denied');
    } else {
      assertReviewable(submission, access.account._id);
      const role = await requireChangaPilotReviewer(ctx, access, submission.languageCode);
      await requireReviewAssignments(ctx, submission, access.account._id, role);
    }
    const asset = await ctx.db.query('changaSubmissionAssets').withIndex('by_submission', (q) => q.eq('submissionId', submission._id)).unique();
    if (asset?.assetType !== 'audio' || !asset.sha256 || !asset.sizeBytes || asset.sizeBytes > CHANGA_MAX_RECORDING_BYTES)
      throw new Error('The recording is unavailable');
    return { storageId: asset.storageId, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes };
  },
});

export const loadPrivateRecording = action({
  args: recordingPlaybackArgs,
  handler: async (ctx, args): Promise<{ bytes: ArrayBuffer; mimeType: string }> => {
    const authorized = await ctx.runQuery(internal.changa.validation.authorizeRecordingPlayback, args);
    const blob = await ctx.storage.get(authorized.storageId);
    if (!blob || blob.size !== authorized.sizeBytes) throw new Error('The recording is unavailable');
    await ctx.runQuery(internal.changa.validation.authorizeRecordingPlayback, args);
    return { bytes: await blob.arrayBuffer(), mimeType: authorized.mimeType };
  },
});

export const getSubmissionAssetUrl = query({
  args: { assetId: v.id('changaSubmissionAssets') },
  handler: async () => {
    throw new Error('Changa review is text-only; asset review is unavailable');
  },
});

export const submitValidationVote = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    vote: changaValidationVoteValidator,
    confidence: v.optional(v.number()),
    issueCodes: v.optional(v.array(v.string())),
    comment: v.optional(v.string()),
    suggestedFix: v.optional(v.string()),
    finalizeImmediately: v.optional(v.boolean()),
    expectedClerkId: v.optional(v.string()),
    expectedRevision: v.optional(v.number()),
    expectedReviewRound: v.optional(v.number()),
    requestKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission) throw new Error('Submission not found');
    const { task, template } = await requireReviewBinding(ctx, submission, access);
    const role = await requireChangaPilotReviewer(ctx, access, submission.languageCode);
    await requireReviewGrant(ctx, submission);
    if (args.finalizeImmediately === true && role !== 'expert' && role !== 'moderator') {
      throw new Error('Expert or moderator authority required to finalize directly');
    }
    const revision = currentRevision(submission);
    const round = currentRound(submission);
    if (isWithdrawn(submission) || submission.userId === access.account._id)
      throw new Error('Submission is unavailable for review');
    if (args.expectedRevision !== undefined && args.expectedRevision !== revision)
      throw new Error('Review revision is stale');
    if (args.expectedReviewRound !== undefined && args.expectedReviewRound !== round)
      throw new Error('Review round is stale');
    if (
      (revision > 1 || round > 0) &&
      (args.expectedRevision !== revision || args.expectedReviewRound !== round)
    )
      throw new Error('Current revision and review round are required');
    assertKey(args.requestKey);
    const priorKeyRows = args.requestKey
      ? await ctx.db
          .query('changaValidationVotes')
          .withIndex('by_validator_request_key', (q) =>
            q.eq('validatorId', access.account._id).eq('requestKey', args.requestKey)
          )
          .take(2)
      : [];
    if (priorKeyRows.length > 1) throw new Error('Review request key history is ambiguous');
    const priorKey = priorKeyRows[0];
    if (priorKey) {
      if (
        priorKey.validatorId !== access.account._id ||
        priorKey.submissionId !== submission._id ||
        priorKey.sourceRevision !== revision ||
        priorKey.reviewRound !== round ||
        priorKey.vote !== args.vote ||
        priorKey.comment !== args.comment ||
        priorKey.suggestedFix !== args.suggestedFix ||
        priorKey.confidence !== args.confidence ||
        JSON.stringify(priorKey.issueCodes ?? []) !== JSON.stringify(args.issueCodes ?? [])
      )
        throw new Error('Review request key was reused with a different payload');
      return {
        submissionId: submission._id,
        status: submission.status,
        receipt: true,
        voteCount: 0,
        acceptCount: 0,
        rejectCount: 0,
        escalated: false,
      };
    }
    assertReviewable(submission, access.account._id);
    if (submission.status !== 'in_validation')
      throw new Error('Held work requires explicit moderation resolution');
    assertBoundedString(args.comment, MAX_COMMENT);
    assertBoundedString(args.suggestedFix, MAX_COMMENT);
    if (
      args.issueCodes &&
      (args.issueCodes.length > 10 || args.issueCodes.some((code) => code.length > 100))
    )
      throw new Error('Invalid issue codes');
    if (
      args.confidence !== undefined &&
      (!Number.isFinite(args.confidence) || args.confidence < 0 || args.confidence > 100)
    )
      throw new Error('Invalid confidence');
    const assignments = await currentAssignments(ctx, submission, revision, round);
    if (
      assignments.some(
        (assignment) => assignment.assignedTo && assignment.assignedTo !== access.account._id
      )
    )
      throw new Error('Submission is assigned to another moderator');
    if (assignments.length && role !== 'moderator')
      throw new Error('Submission requires moderation');
    const priorRows = await ctx.db
      .query('changaValidationVotes')
      .withIndex('by_validator_submission_revision_round', (q) =>
        q
          .eq('validatorId', access.account._id)
          .eq('submissionId', submission._id)
          .eq('sourceRevision', revision)
          .eq('reviewRound', round)
      )
      .take(2);
    if (priorRows.length > 1) throw new Error('Ambiguous reviewer history');
    const now = Date.now();
    if (!priorRows[0]) {
      const recentVotes = await ctx.db
        .query('changaValidationVotes')
        .withIndex('by_validator', (q) => q.eq('validatorId', access.account._id))
        .order('desc')
        .take(MAX_VOTES_PER_MINUTE);
      if (
        recentVotes.length === MAX_VOTES_PER_MINUTE &&
        now - recentVotes[MAX_VOTES_PER_MINUTE - 1].createdAt < REVIEW_VELOCITY_WINDOW_MS
      ) {
        throw new Error(
          'Review rate limit reached. Please pause briefly and inspect each entry carefully.'
        );
      }
    }
    const voteDoc = {
      submissionId: submission._id,
      validatorId: access.account._id,
      validatorRole:
        role === 'moderator'
          ? ('moderator' as const)
          : role === 'expert'
            ? ('expert' as const)
            : ('peer' as const),
      vote: args.vote,
      confidence: args.confidence,
      issueCodes: args.issueCodes,
      comment: args.comment,
      suggestedFix: args.suggestedFix,
      trustSnapshot: 0,
      createdAt: now,
      sourceRevision: revision,
      reviewRound: round,
      requestKey: args.requestKey,
    };
    if (priorRows[0]) await ctx.db.patch(priorRows[0]._id, voteDoc);
    else await ctx.db.insert('changaValidationVotes', voteDoc);
    const current = await currentVotes(ctx, submission, revision, round);
    const families = new Set(
      current.map((item) => voteFamily(item.vote)).filter((x) => x !== null)
    );
    const counts =
      role === 'moderator'
        ? familyCounts(current)
        : { voteCount: 0, acceptCount: 0, rejectCount: 0 };
    const quorum = effectiveQuorum(task, template);
    if (families.size > 1) {
      if (!assignments.length)
        await ctx.db.insert('changaValidationAssignments', {
          submissionId: submission._id,
          roleRequired: 'moderator',
          status: 'open',
          assignedAt: now,
          sourceRevision: revision,
          reviewRound: round,
        });
      return {
        submissionId: submission._id,
        status: submission.status,
        ...counts,
        escalated: true,
      };
    }
    if (role === 'moderator' && assignments.length)
      return {
        submissionId: submission._id,
        status: submission.status,
        ...counts,
        escalated: false,
      };
    const directFinalize =
      args.finalizeImmediately === true && (role === 'expert' || role === 'moderator');
    if (!directFinalize && current.length < quorum)
      return {
        submissionId: submission._id,
        status: submission.status,
        ...counts,
        escalated: false,
      };
    const only = [...families][0];
    const nextStatus: Submission['status'] =
      only === 'accept' ? 'validated' : only === 'reject' ? 'rejected' : 'needs_fix';
    await assertDecisionCapacity(ctx, submission, revision, round);
    await ctx.db.patch(submission._id, { status: nextStatus, updatedAt: now });
    await ctx.db.insert('changaDecisions', {
      submissionId: submission._id,
      decision: nextStatus === 'validated' ? 'accepted' : nextStatus,
      ...(directFinalize
        ? {
            reason:
              args.comment?.trim() ||
              (role === 'expert'
                ? 'Finalized directly by verified expert review.'
                : 'Finalized directly by language moderator review.'),
          }
        : {}),
      resolverId: access.account._id,
      evidenceVersion: DECISION_EVIDENCE_VERSION,
      createdAt: now,
      sourceRevision: revision,
      reviewRound: round,
    });
    if (nextStatus === 'validated' || nextStatus === 'rejected' || nextStatus === 'needs_fix')
      await notifySubmissionOutcome(ctx, submission, nextStatus);
    await recordPilotReview(ctx, submission, now);
    return {
      submissionId: submission._id,
      status: nextStatus,
      ...counts,
      escalated: false,
      ...(directFinalize ? { finalizedDirectly: true } : {}),
    };
  },
});

export const escalateSubmission = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    reason: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
    expectedRevision: v.optional(v.number()),
    expectedReviewRound: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission) throw new Error('Submission not found');
    assertReviewable(submission, access.account._id);
    await requireChangaPilotReviewer(ctx, access, submission.languageCode);
    await requireReviewBinding(ctx, submission, access);
    await requireReviewGrant(ctx, submission);
    const revision = currentRevision(submission);
    const round = currentRound(submission);
    if (
      (args.expectedRevision !== undefined && args.expectedRevision !== revision) ||
      (args.expectedReviewRound !== undefined && args.expectedReviewRound !== round) ||
      ((revision > 1 || round > 0) &&
        (args.expectedRevision !== revision || args.expectedReviewRound !== round))
    )
      throw new Error('Escalation target is stale; current revision and round are required');
    assertBoundedString(args.reason);
    const now = Date.now();
    const existing = await currentAssignments(ctx, submission, revision, round);
    if (!existing.length) {
      await assertDecisionCapacity(ctx, submission, revision, round);
      await ctx.db.insert('changaValidationAssignments', {
        submissionId: submission._id,
        roleRequired: 'moderator',
        status: 'open',
        assignedAt: now,
        sourceRevision: revision,
        reviewRound: round,
        requestedBy: access.account._id,
      });
      await ctx.db.insert('changaDecisions', {
        submissionId: submission._id,
        decision: 'escalated',
        reason: args.reason,
        resolverId: access.account._id,
        evidenceVersion: DECISION_EVIDENCE_VERSION,
        createdAt: now,
        sourceRevision: revision,
        reviewRound: round,
      });
    }
    return submission._id;
  },
});

export const seedGoldTask = mutation({
  args: {
    languageCode: v.string(),
    promptSourceText: v.string(),
    goldAnswerText: v.string(),
    expectedVerdict: v.union(v.literal('accept'), v.literal('reject')),
  },
  handler: async () => {
    requireCapability('changaIntake');
    throw new Error(
      'Gold task seeding is retired; no synthetic consent or validation tasks are created'
    );
  },
});

export const assignModeratorReview = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    assignedTo: v.optional(v.id('users')),
    roleRequired: v.optional(
      v.union(v.literal('peer'), v.literal('moderator'), v.literal('expert'))
    ),
    status: v.optional(changaAssignmentStatusValidator),
    expectedClerkId: v.optional(v.string()),
    expectedRevision: v.optional(v.number()),
    expectedReviewRound: v.optional(v.number()),
    requestKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission || isWithdrawn(submission)) {
      requireChangaPilotManager(access);
      throw new Error('Submission unavailable');
    }
    await requireChangaLanguageManager(ctx, access, submission.languageCode);
    await requireReviewBinding(ctx, submission, access);
    const managerRole = await requireChangaPilotReviewer(ctx, access, submission.languageCode);
    if (managerRole !== 'moderator') throw new Error('Moderator role required');
    await requireReviewGrant(ctx, submission);
    if (args.status === 'completed' || args.status === 'skipped')
      throw new Error('Assignment status is server-derived');
    if (args.roleRequired !== undefined && args.roleRequired !== 'moderator')
      throw new Error('Only moderator assignments are supported');
    assertKey(args.requestKey);
    const revision = currentRevision(submission);
    const round = currentRound(submission);
    if (
      (args.expectedRevision !== undefined && args.expectedRevision !== revision) ||
      (args.expectedReviewRound !== undefined && args.expectedReviewRound !== round) ||
      ((revision > 1 || round > 0) &&
        (args.expectedRevision !== revision || args.expectedReviewRound !== round))
    )
      throw new Error('Assignment target is stale; current revision and round are required');
    const now = Date.now();
    const indexed = args.requestKey
      ? await ctx.db
          .query('changaValidationAssignments')
          .withIndex('by_requester_request_key', (q) =>
            q.eq('requestedBy', access.account._id).eq('requestKey', args.requestKey)
          )
          .take(2)
      : [];
    if (indexed.length > 1) throw new Error('Assignment request key history is ambiguous');
    if (indexed[0]) {
      if (
        indexed[0].assignedTo !== args.assignedTo ||
        indexed[0].submissionId !== submission._id ||
        indexed[0].sourceRevision !== revision ||
        indexed[0].reviewRound !== round
      )
        throw new Error('Assignment request key conflict');
      if (submission.status === 'submitted' && !submission.moderationReady)
        await ctx.db.patch(submission._id, { moderationReady: true });
      return indexed[0]._id;
    }
    if (!REVIEWABLE_STATUS.has(submission.status))
      throw new Error('Submission is not assignable for review');
    if (args.assignedTo) {
      if (args.assignedTo === submission.userId)
        throw new Error('Contributor cannot moderate own submission');
      const target = await ctx.db.get(args.assignedTo);
      if (
        !target ||
        target.isGuest ||
        !target.clerkId ||
        !isChangaPilotSubjectAdmitted(access.policy, target.clerkId)
      )
        throw new Error('Assignment target is unavailable');
      const targetAccess = {
        account: {
          _id: target._id,
          clerkId: target.clerkId,
          isGuest: target.isGuest,
          role: target.role,
        },
        policy: access.policy,
      };
      if (
        (await requireChangaPilotReviewer(ctx, targetAccess, submission.languageCode)) !==
        'moderator'
      )
        throw new Error('Assignment target is not a qualified moderator');
    }
    const open = await currentAssignments(ctx, submission, revision, round);
    if (!args.requestKey && open.length === 1 && open[0].assignedTo === args.assignedTo) {
      if (!submission.moderationReady)
        await ctx.db.patch(submission._id, { moderationReady: true });
      return open[0]._id;
    }
    for (const old of open) await ctx.db.patch(old._id, { status: 'skipped', completedAt: now });
    await ctx.db.patch(submission._id, { moderationReady: true });
    return ctx.db.insert('changaValidationAssignments', {
      submissionId: submission._id,
      assignedTo: args.assignedTo,
      roleRequired: 'moderator',
      status: args.assignedTo ? 'assigned' : 'open',
      assignedAt: now,
      sourceRevision: revision,
      reviewRound: round,
      requestKey: args.requestKey,
      requestedBy: access.account._id,
    });
  },
});

export const resolveModeration = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    expectedClerkId: v.string(),
    expectedRevision: v.number(),
    expectedReviewRound: v.number(),
    resolution: v.union(
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('needs_fix'),
      v.literal('resume_peer_review')
    ),
    reason: v.string(),
    requestKey: v.string(),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission || isWithdrawn(submission)) throw new Error('Submission unavailable');
    await requireReviewBinding(ctx, submission, access);
    if ((await requireChangaPilotReviewer(ctx, access, submission.languageCode)) !== 'moderator')
      throw new Error('Moderator authority required');
    if (submission.userId === access.account._id) throw new Error('Cannot moderate own submission');
    await requireReviewGrant(ctx, submission);
    const revision = currentRevision(submission);
    const round = currentRound(submission);
    assertKey(args.requestKey);
    if (!args.reason.trim() || args.reason.length > 1000)
      throw new Error('A bounded moderation reason is required');
    const prior = await ctx.db
      .query('changaDecisions')
      .withIndex('by_resolver_request_key', (q) =>
        q.eq('resolverId', access.account._id).eq('requestKey', args.requestKey)
      )
      .take(2);
    if (prior.length > 1) throw new Error('Moderation request key history is ambiguous');
    if (prior[0]) {
      if (
        prior[0].resolverId !== access.account._id ||
        prior[0].submissionId !== submission._id ||
        prior[0].sourceRevision !== revision ||
        (prior[0].reviewRound !== round &&
          !(prior[0].resolution === 'resume_peer_review' && prior[0].reviewRound! + 1 === round)) ||
        prior[0].sourceRevision !== args.expectedRevision ||
        prior[0].reviewRound !== args.expectedReviewRound ||
        prior[0].resolution !== args.resolution ||
        prior[0].reason !== args.reason
      )
        throw new Error('Moderation request key conflict');
      return {
        submissionId: submission._id,
        status: submission.status,
        reviewRound: round,
        receipt: true,
      };
    }
    if (args.expectedRevision !== revision || args.expectedReviewRound !== round)
      throw new Error('Moderation target is stale');
    const assignments = await currentAssignments(ctx, submission, revision, round);
    const explicit = assignments.filter(
      (assignment) => !assignment.assignedTo || assignment.assignedTo === access.account._id
    );
    if (!explicit.length) throw new Error('No current moderation assignment');
    if (submission.status !== 'submitted' && submission.status !== 'in_validation')
      throw new Error('Submission is not held for moderation');
    const now = Date.now();
    for (const assignment of explicit)
      await ctx.db.patch(assignment._id, {
        status: 'completed',
        assignedTo: access.account._id,
        completedAt: now,
      });
    if (args.resolution === 'resume_peer_review') {
      if (round >= Number.MAX_SAFE_INTEGER) throw new Error('Review round limit reached');
      await assertDecisionCapacity(ctx, submission, revision, round);
      await ctx.db.insert('changaDecisions', {
        submissionId: submission._id,
        decision: 'escalated',
        resolution: args.resolution,
        reason: args.reason,
        resolverId: access.account._id,
        evidenceVersion: DECISION_EVIDENCE_VERSION,
        createdAt: now,
        sourceRevision: revision,
        reviewRound: round,
        requestKey: args.requestKey,
      });
      await ctx.db.patch(submission._id, {
        status: 'in_validation',
        reviewRound: round + 1,
        updatedAt: now,
      });
      return { submissionId: submission._id, status: 'in_validation', reviewRound: round + 1 };
    }
    const status: Submission['status'] =
      args.resolution === 'accepted'
        ? 'validated'
        : args.resolution === 'rejected'
          ? 'rejected'
          : 'needs_fix';
    await assertDecisionCapacity(ctx, submission, revision, round);
    await ctx.db.insert('changaDecisions', {
      submissionId: submission._id,
      decision: args.resolution,
      resolution: args.resolution,
      reason: args.reason,
      resolverId: access.account._id,
      evidenceVersion: DECISION_EVIDENCE_VERSION,
      createdAt: now,
      sourceRevision: revision,
      reviewRound: round,
      requestKey: args.requestKey,
    });
    await ctx.db.patch(submission._id, { status, updatedAt: now });
    if (status === 'validated' || status === 'rejected' || status === 'needs_fix')
      await notifySubmissionOutcome(ctx, submission, status);
    await recordPilotReview(ctx, submission, now);
    return { submissionId: submission._id, status };
  },
});

export const claimModerationItem = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    expectedClerkId: v.optional(v.string()),
    expectedRevision: v.number(),
    expectedReviewRound: v.number(),
    assignToMe: v.boolean(),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission || isWithdrawn(submission)) throw new Error('Submission unavailable');
    if (submission.userId === access.account._id)
      throw new Error('Contributor cannot moderate own submission');
    await requireReviewBinding(ctx, submission, access);
    const role = await requireChangaPilotReviewer(ctx, access, submission.languageCode);
    if (role !== 'moderator') throw new Error('Moderator authority required');
    await requireReviewGrant(ctx, submission);
    const revision = currentRevision(submission);
    const round = currentRound(submission);
    if (args.expectedRevision !== revision || args.expectedReviewRound !== round)
      throw new Error('Moderation target is stale');
    const assignments = await currentAssignments(ctx, submission, revision, round);
    if (!assignments.length) throw new Error('No current moderation assignment');
    const active = assignments[0];
    if (active.assignedTo && active.assignedTo !== access.account._id) {
      throw new Error('Submission is assigned to another moderator');
    }
    await ctx.db.patch(active._id, {
      status: args.assignToMe ? 'assigned' : 'open',
      assignedTo: args.assignToMe ? access.account._id : undefined,
    });
    return {
      assignmentId: active._id,
      assignedToMe: args.assignToMe,
    };
  },
});

export const listModerationAuditLog = query({
  args: {
    expectedClerkId: v.optional(v.string()),
    languageCode: v.optional(v.string()),
    decisionFilter: v.optional(v.string()),
    search: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const managedLanguages = await listChangaManagedLanguages(ctx, access);
    if (!managedLanguages.length) {
      throw new Error('Moderator authority required');
    }
    const allowedLanguages = new Set<string>(managedLanguages);
    if (args.languageCode && !allowedLanguages.has(args.languageCode)) {
      throw new Error('Changa manager access denied');
    }
    const maxItems = Math.min(Math.max(args.limit ?? 50, 1), 100);
    const decisions = await ctx.db
      .query('changaDecisions')
      .withIndex('by_createdAt')
      .order('desc')
      .take(200);

    const searchNeedle = args.search?.trim().toLowerCase() || '';
    const userCache = new Map<string, { name: string; handle: string }>();
    const submissionCache = new Map<string, Doc<'changaSubmissions'> | null>();
    const rows = [];

    for (const entry of decisions) {
      if (rows.length >= maxItems) break;
      const subKey = String(entry.submissionId);
      let submission = submissionCache.get(subKey);
      if (submission === undefined) {
        submission = await ctx.db.get(entry.submissionId);
        submissionCache.set(subKey, submission);
      }
      if (!submission || !allowedLanguages.has(submission.languageCode)) continue;
      if (args.languageCode && submission.languageCode !== args.languageCode) continue;

      const effectiveKey = entry.resolution ?? entry.decision;
      if (args.decisionFilter && args.decisionFilter !== 'all') {
        if (effectiveKey !== args.decisionFilter && entry.decision !== args.decisionFilter) {
          continue;
        }
      }

      const resolverKey = String(entry.resolverId);
      let resolver = userCache.get(resolverKey);
      if (!resolver) {
        const userDoc = await ctx.db.get(entry.resolverId);
        resolver = {
          name: userDoc?.name || 'Moderator',
          handle: userDoc?.handle ? `@${userDoc.handle.replace(/^@/, '')}` : '@moderator',
        };
        userCache.set(resolverKey, resolver);
      }

      const sourcePreview = (submission.sourceText ?? '').slice(0, 180);
      const targetPreview = (submission.targetText ?? '').slice(0, 180);
      if (searchNeedle) {
        const haystack = [
          sourcePreview,
          targetPreview,
          entry.reason ?? '',
          resolver.name,
          resolver.handle,
          submission.languageCode,
          submission.submissionType,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchNeedle)) continue;
      }

      rows.push({
        _id: entry._id,
        submissionId: entry.submissionId,
        languageCode: submission.languageCode,
        submissionType: submission.submissionType,
        sourceText: sourcePreview || undefined,
        targetText: targetPreview || undefined,
        decision: entry.decision,
        resolution: entry.resolution,
        reason: entry.reason,
        sourceRevision: entry.sourceRevision ?? 1,
        reviewRound: entry.reviewRound ?? 0,
        createdAt: entry.createdAt,
        resolverName: resolver.name,
        resolverHandle: resolver.handle,
      });
    }

    return {
      managedLanguages,
      items: rows,
    };
  },
});
