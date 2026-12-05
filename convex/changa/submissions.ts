import {
  assertPrivateReviewConsent,
  isPilotConsentScope,
  isPrivateReviewOnly,
} from './privateReviewMode';
import { action, internalMutation, mutation, query, type MutationCtx } from '../_generated/server';
import { v, type Infer } from 'convex/values';
import { internal } from '../_generated/api';
import type { GenericDatabaseReader } from 'convex/server';
import type { DataModel, Doc, Id } from '../_generated/dataModel';
import { getCurrentUser } from '../users/utils';
import { getPrivateReviewPreference, isRememberablePolicy, recordExplicitPrivateReviewChoice } from './permissionPreferences';
import { requireCapability } from '../lib/capabilities';
import { checkRateLimit } from '../lib/rateLimit';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import {
  requireChangaPilotAccount,
  isChangaPilotTextTaskType,
  requireChangaPilotTask,
  requireChangaPilotManager,
} from '../lib/changaPilot';
import { enqueueSubmissionProcessing, runSubmissionChecks } from './processing';
import { recordPilotSubmission } from './pilotTelemetry';
import { collectionCapacity } from './collectionCapacity';
import { insertConsentRecord } from './consent';
import { FALLBACK_CONSENT_POLICY_VERSION } from './constants';
import {
  assertCanReacquireClaim,
  assertRecordingTaskContract,
  assertFiniteVersion,
  assertRequestKey,
  assertTextLengths,
  isWithdrawn,
  requireEligibleTask,
  requireTaskCapacity,
  isTextOnlyTaskTemplate,
  TASK_CLAIM_DURATION_MS,
} from './taskLifecycle';
import {
  changaAutoChecksValidator,
  changaConsentValidator,
  changaLicenseValidator,
  changaSpeakerProfileValidator,
  changaSubmissionStatusValidator,
  changaTaskTypeValidator,
} from './validators';
import {
  DAY_WINDOW_MS,
  MAX_SUBMISSIONS_PER_DAY,
  MAX_SUBMISSIONS_PER_HOUR,
  VELOCITY_WINDOW_MS,
} from './constants';
import {
  attachPrivateRecording,
  privateRecordingValidator,
  requirePrivateRecordingConsent,
  withPrivateRecording,
  type PrivateRecording,
} from './privateRecordings';

function createDefaultConsent() {
  // Consent is never assumed: a contributor must opt in explicitly before
  // their data may be used for training or research.
  return {
    isGranted: false,
    allowTraining: false,
    allowResearch: false,
    allowPublicAttribution: false,
    grantedAt: Date.now(),
  };
}

function isOwnerOnlySubmission(submission: Doc<'changaSubmissions'>): boolean {
  return submission.status === 'draft' || isWithdrawn(submission);
}

function ensureRequiredTaskAnswer(
  taskType: string | undefined,
  args: {
    targetText?: string;
    transcriptText?: string;
  }
) {
  const answer = taskType === 'transcription' ? args.transcriptText : args.targetText;
  if (!answer?.trim()) {
    throw new Error('Please provide an answer before submitting this task');
  }
}

export async function getCurrentConsentPolicy(
  db: GenericDatabaseReader<DataModel>
): Promise<Doc<'changaConsentPolicies'> | null> {
  const active = await db
    .query('changaConsentPolicies')
    .withIndex('by_isActive', (q) => q.eq('isActive', true))
    .take(51);
  if (active.length > 50) throw new Error('Consent policy history exceeds the supported limit');
  if (active.some((policy) => !Number.isFinite(policy.effectiveAt)))
    throw new Error('Consent policy history is invalid');
  return active.reduce<Doc<'changaConsentPolicies'> | null>(
    (latest, candidate) =>
      !latest || candidate.effectiveAt > latest.effectiveAt ? candidate : latest,
    null
  );
}

// Max input lengths
// Anti-abuse velocity limits. These are deliberately conservative for the
// pilot; they prevent a single account from flooding the review queue.
//
// The limits live in ./constants.ts so every path that creates a submission —
// including the feedback-correction promotion — shares one budget.

export const listUserSubmissions = query({
  args: {
    userId: v.optional(v.id('users')),
    status: v.optional(changaSubmissionStatusValidator),
    limit: v.optional(v.number()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const targetUserId = args.userId ?? access.account._id;
    if (targetUserId !== access.account._id) requireChangaPilotManager(access);
    const limit = args.limit ?? 50;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw new Error('Limit must be an integer from 1 to 100');
    const submissions = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_status', (q) => q.eq('userId', targetUserId))
      .take(limit + 1);
    if (submissions.length > limit)
      throw new Error('Submission history exceeds the supported limit');
    return submissions
      .filter(
        (submission) =>
          submission.userId === access.account._id || !isOwnerOnlySubmission(submission)
      )
      .filter((submission) => {
        try {
          return (
            requireChangaPilotTask(access, submission.languageCode, submission.submissionType) ===
            submission.languageCode
          );
        } catch {
          return false;
        }
      })
      .filter((submission) => !args.status || submission.status === args.status)
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, limit);
  },
});

// Admin query: list all submissions (moderator only)
export const listAllSubmissions = query({
  args: {
    status: v.optional(changaSubmissionStatusValidator),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx);
    requireChangaPilotManager(access);
    const limit = args.limit ?? 50;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw new Error('Limit must be an integer from 1 to 100');
    const batches = await Promise.all(
      [...access.policy.languages].map(async (language) =>
        ctx.db
          .query('changaSubmissions')
          .withIndex('by_language_status', (q) =>
            args.status
              ? q.eq('languageCode', language).eq('status', args.status)
              : q.eq('languageCode', language)
          )
          .take(limit + 1)
      )
    );
    if (batches.some((rows) => rows.length > limit))
      throw new Error('Submission history exceeds the supported limit');
    const submissions = batches.flat();
    const unique = new Map(submissions.map((row) => [row._id, row]));
    const rows = [...unique.values()].filter((submission) => {
      if (submission.userId !== access.account._id && isOwnerOnlySubmission(submission))
        return false;
      try {
        if (
          requireChangaPilotTask(access, submission.languageCode, submission.submissionType) !==
          submission.languageCode
        )
          return false;
        return true;
      } catch {
        return false;
      }
    });
    if (rows.length > [...access.policy.languages].length * limit)
      throw new Error('Submission history exceeds the supported limit');
    return rows.sort((left, right) => right.updatedAt - left.updatedAt).slice(0, limit);
  },
});

export const getSubmission = query({
  args: {
    submissionId: v.id('changaSubmissions'),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (!submission) {
      return null;
    }
    if (submission.userId !== access.account._id) throw new Error('Submission access denied');
    if (
      requireChangaPilotTask(access, submission.languageCode, submission.submissionType) !==
      submission.languageCode
    )
      throw new Error('Submission language is not canonical');
    const task = await ctx.db.get(submission.taskId);
    if (
      !task ||
      task.taskType !== submission.submissionType ||
      task.languageCode !== submission.languageCode ||
      task.recordingMode !== submission.recordingMode
    )
      throw new Error('Submission task binding is invalid');
    assertRecordingTaskContract(task);

    // The authenticated playback action supplies the bytes for these records.
    // Storage identifiers are usable outside this authorization boundary.
    const assets = submission.recordingMode
      ? []
      : await ctx.db
          .query('changaSubmissionAssets')
          .withIndex('by_submission', (q) => q.eq('submissionId', args.submissionId))
          .take(101);
    if (assets.length > 100)
      throw new Error('Submission asset history exceeds the supported limit');

    return {
      ...submission,
      assets,
    };
  },
});

export const getSubmissionProcessingRuns = query({
  args: {
    submissionId: v.id('changaSubmissions'),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);

    const submission = await ctx.db.get(args.submissionId);
    if (!submission) throw new Error('Submission not found');
    if (submission.userId !== access.account._id) throw new Error('Submission access denied');
    if (
      requireChangaPilotTask(access, submission.languageCode, submission.submissionType) !==
      submission.languageCode
    )
      throw new Error('Submission language is not canonical');
    const task = await ctx.db.get(submission.taskId);
    if (
      !task ||
      task.taskType !== submission.submissionType ||
      task.languageCode !== submission.languageCode
    )
      throw new Error('Submission task binding is invalid');

    const runs = await ctx.db
      .query('changaProcessingRuns')
      .withIndex('by_submission', (q) => q.eq('submissionId', args.submissionId))
      .take(101);
    if (runs.length > 100) throw new Error('Processing run history exceeds the supported limit');
    return runs;
  },
});

function canRememberForTask(
  policy: Doc<'changaConsentPolicies'> | null,
  task: Doc<'changaTasks'>,
  required: ReadonlySet<string>
) {
  return isRememberablePolicy(policy) && !task.recordingMode && !task.promptAudioAssetId &&
    !task.promptFields?.some((field) => field.inputType === 'audio') &&
    isChangaPilotTextTaskType(task.taskType) &&
    required.size === 1 && required.has('collection_storage');
}

export const getTaskConsent = query({
  args: { taskId: v.id('changaTasks'), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (!task || task.domain === AI_CORRECTION_DOMAIN) throw new Error('Task consent unavailable');
    if (requireChangaPilotTask(access, task.languageCode, task.taskType) !== task.languageCode)
      throw new Error('Task consent unavailable');
    if (task.promptAudioAssetId) throw new Error('Task consent unavailable');
    const template = task.templateId ? await ctx.db.get(task.templateId) : null;
    if (
      task.templateId &&
      (!template ||
        !template.isActive ||
        template.taskType !== task.taskType ||
        (task.templateVersion !== undefined && template.templateVersion !== task.templateVersion) ||
        !isTextOnlyTaskTemplate(template))
    ) {
      throw new Error('Task consent unavailable');
    }
    const policy = await getCurrentConsentPolicy(ctx.db);
    const required = new Set<string>([
      ...(policy?.requiredScopes ?? ['collection_storage']),
      ...(template?.requiredConsentScopes ?? []),
    ]);
    if ([...required].some((scope) => !isPilotConsentScope(scope))) {
      throw new Error('Task requires unsupported consent scopes');
    }
    const eligible = canRememberForTask(policy, task, required);
    const preference = eligible ? await getPrivateReviewPreference(ctx.db, access.account._id) : null;
    const remember = preference?.remember !== false;
    return {
      ...(eligible ? {
        rememberPrivateReview: remember,
        rememberedPrivateReview: Boolean(remember && policy && preference?.acceptedPolicyVersion === policy.policyVersion),
      } : {}),
      policyVersion: policy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION,
      ...(policy?.summaryText ? { summaryText: policy.summaryText } : {}),
      ...(policy?.fullText ? { fullText: policy.fullText } : {}),
      requiredScopes: [...required] as Array<'collection_storage' | 'training' | 'research'>,
      ...(isPrivateReviewOnly() ? { privateReviewOnly: true as const } : {}),
    };
  },
});

export const getMyTaskReceipt = query({
  args: { taskId: v.id('changaTasks'), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (!task || task.domain === AI_CORRECTION_DOMAIN) throw new Error('Task receipt unavailable');
    if (requireChangaPilotTask(access, task.languageCode, task.taskType) !== task.languageCode)
      throw new Error('Task receipt unavailable');
    const history = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_task_status', (q) =>
        q.eq('userId', access.account._id).eq('taskId', task._id)
      )
      .take(101);
    if (history.length > 100) throw new Error('Task receipt history exceeds the supported limit');
    const completed = history.filter((row) => row.status !== 'draft' && !isWithdrawn(row));
    if (completed.length > 1) throw new Error('Task receipt history is ambiguous');
    const row = completed[0];
    if (!row) return null;
    if (row.submissionType !== task.taskType || row.languageCode !== task.languageCode)
      throw new Error('Task receipt scope is invalid');
    return { submissionId: row._id, status: row.status };
  },
});

export const createDraftSubmission = mutation({
  args: {
    taskId: v.id('changaTasks'),
    submissionType: changaTaskTypeValidator,
    languageCode: v.string(),
    dialectCode: v.optional(v.string()),
    regionCode: v.optional(v.string()),
    sourceText: v.optional(v.string()),
    targetText: v.optional(v.string()),
    transcriptText: v.optional(v.string()),
    contextNote: v.optional(v.string()),
    gloss: v.optional(v.string()),
    partOfSpeech: v.optional(v.string()),
    speakerProfile: v.optional(changaSpeakerProfileValidator),
    consent: v.optional(changaConsentValidator),
    license: v.optional(changaLicenseValidator),
    qualityFlags: v.optional(v.array(v.string())),
    autoChecks: v.optional(changaAutoChecksValidator),
    clientIdempotencyKey: v.optional(v.string()),
  },
  handler: async () => {
    requireCapability('changaIntake');
    throw new Error('This draft writer is retired. Use the claim and task draft flow.');
  },
});

export const getMyTaskDraft = query({
  args: { taskId: v.id('changaTasks'), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (!task) throw new Error('This task is no longer available');
    if (requireChangaPilotTask(access, task.languageCode, task.taskType) !== task.languageCode)
      throw new Error('Task language is not canonical');
    const drafts = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_task_status', (q) =>
        q.eq('userId', access.account._id).eq('taskId', task._id).eq('status', 'draft')
      )
      .take(101);
    if (drafts.length > 100) throw new Error('Draft history exceeds the supported limit');
    const activeDrafts = drafts.filter((draft) => !isWithdrawn(draft));
    if (activeDrafts.length > 1)
      throw new Error('Draft history is ambiguous; contact support before editing');
    const submission = activeDrafts[0];
    if (!submission) return null;
    if (
      submission.submissionType !== task.taskType ||
      submission.languageCode !== task.languageCode
    ) {
      throw new Error('Draft scope does not match its task');
    }
    let claimId = submission.taskClaimId;
    if (claimId) {
      const claim = await ctx.db.get(claimId);
      if (
        !claim ||
        claim.userId !== access.account._id ||
        claim.taskId !== task._id ||
        claim.submissionId !== submission._id
      ) {
        throw new Error('Draft claim link is ambiguous');
      }
    } else {
      const claims = await ctx.db
        .query('changaTaskClaims')
        .withIndex('by_user_task', (q) => q.eq('userId', access.account._id).eq('taskId', task._id))
        .take(101);
      const linked = claims.filter((claim) => claim.submissionId === submission._id);
      if (claims.length > 100 || linked.length > 1)
        throw new Error('Draft claim link is ambiguous');
      claimId = linked[0]?._id;
    }
    return {
      submissionId: submission._id,
      taskId: task._id,
      ...(claimId ? { claimId } : {}),
      targetText: submission.targetText ?? '',
      ...(submission.contextNote !== undefined ? { contextNote: submission.contextNote } : {}),
      ...(submission.gloss !== undefined ? { gloss: submission.gloss } : {}),
      ...(submission.partOfSpeech !== undefined ? { partOfSpeech: submission.partOfSpeech } : {}),
      draftVersion: submission.draftVersion ?? 0,
      updatedAt: submission.updatedAt,
    };
  },
});

export const saveTaskDraft = mutation({
  args: {
    claimId: v.id('changaTaskClaims'),
    expectedClerkId: v.string(),
    expectedDraftVersion: v.number(),
    requestKey: v.string(),
    targetText: v.string(),
    contextNote: v.optional(v.string()),
    gloss: v.optional(v.string()),
    partOfSpeech: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    assertFiniteVersion(args.expectedDraftVersion);
    assertRequestKey(args.requestKey);
    assertTextLengths(args);
    const claim = await ctx.db.get(args.claimId);
    if (!claim || claim.userId !== access.account._id) throw new Error('Task claim not found');
    const task = await ctx.db.get(claim.taskId);
    if (!task) throw new Error('This task is no longer available');
    if (requireChangaPilotTask(access, task.languageCode, task.taskType) !== task.languageCode)
      throw new Error('Task language is not canonical');

    const keyRows = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_draft_key', (q) =>
        q.eq('userId', access.account._id).eq('lastDraftRequestKey', args.requestKey)
      )
      .take(2);
    if (keyRows.length > 1) throw new Error('Draft request key history is ambiguous');
    const drafts = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_task_status', (q) =>
        q.eq('userId', access.account._id).eq('taskId', task._id).eq('status', 'draft')
      )
      .take(101);
    if (drafts.length > 100) throw new Error('Draft history exceeds the supported limit');
    if (drafts.some((draft) => draft.taskClaimId === args.claimId && isWithdrawn(draft))) {
      throw new Error('Withdrawn drafts cannot be reopened');
    }
    const liveDrafts = drafts.filter((draft) => !isWithdrawn(draft));
    if (liveDrafts.length > 1)
      throw new Error('Draft history is ambiguous; contact support before editing');
    const submission = liveDrafts[0];
    const now = Date.now();

    if (submission) {
      if (
        claim.submissionId !== submission._id ||
        (submission.taskClaimId !== undefined && submission.taskClaimId !== args.claimId) ||
        submission.submissionType !== task.taskType ||
        submission.languageCode !== task.languageCode
      ) {
        throw new Error('Draft and claim do not match');
      }
      const claimRows = await ctx.db
        .query('changaTaskClaims')
        .withIndex('by_user_task', (q) => q.eq('userId', access.account._id).eq('taskId', task._id))
        .take(101);
      if (
        claimRows.length > 100 ||
        claimRows.filter((row) => row.submissionId === submission._id).length !== 1
      ) {
        throw new Error('Draft claim history is ambiguous');
      }
    }

    if (keyRows[0]) {
      const previous = keyRows[0];
      const previousLinkMatches =
        previous.taskClaimId === args.claimId ||
        (previous.taskClaimId === undefined && claim.submissionId === previous._id);
      if (
        previous._id !== submission?._id ||
        !previousLinkMatches ||
        previous.taskId !== task._id
      ) {
        throw new Error('Draft request key is already bound to another target');
      }
      if (previous.status !== 'draft' || isWithdrawn(previous))
        throw new Error('This draft is no longer editable');
      const sameSnapshot =
        previous.targetText === args.targetText &&
        previous.contextNote === args.contextNote &&
        previous.gloss === args.gloss &&
        previous.partOfSpeech === args.partOfSpeech;
      if (!sameSnapshot)
        throw new Error('Draft request key was already used with different content');
      return {
        submissionId: previous._id,
        draftVersion: previous.draftVersion ?? 0,
        savedAt: previous.updatedAt,
      };
    }

    if (submission) {
      if (isWithdrawn(submission)) throw new Error('Withdrawn drafts cannot be reopened');
      if (submission.taskClaimId === undefined)
        await ctx.db.patch(submission._id, { taskClaimId: args.claimId });
      const version = submission.draftVersion ?? 0;
      if (args.expectedDraftVersion !== version) {
        throw new Error(
          args.expectedDraftVersion < version
            ? 'Draft changed elsewhere; reload before saving'
            : 'Draft version conflict'
        );
      }
      await ctx.db.patch(submission._id, {
        targetText: args.targetText,
        contextNote: args.contextNote,
        gloss: args.gloss,
        partOfSpeech: args.partOfSpeech,
        draftVersion: version + 1,
        lastDraftRequestKey: args.requestKey,
        updatedAt: now,
      });
      return { submissionId: submission._id, draftVersion: version + 1, savedAt: now };
    }

    if (args.expectedDraftVersion !== 0) throw new Error('Draft version conflict');
    if (task.domain === AI_CORRECTION_DOMAIN)
      throw new Error('Feedback review tasks cannot be started as contributor drafts');
    await requireEligibleTask(ctx, access, task, now, false);
    await requireTaskCapacity(ctx, task, now, false);
    if (claim.status !== 'active' || claim.expiresAt <= now || claim.submissionId) {
      throw new Error('Task claim expired; claim the task again before starting a draft');
    }
    const claimHistory = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_task', (q) => q.eq('userId', access.account._id).eq('taskId', task._id))
      .take(101);
    if (claimHistory.length > 100)
      throw new Error('Task claim history exceeds the supported limit');
    const priorDrafts = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', 'draft'))
      .take(101);
    if (priorDrafts.length > 100) throw new Error('Task allocation history is too large to verify');
    if (priorDrafts.some((draft) => draft.userId === access.account._id && !isWithdrawn(draft))) {
      throw new Error('An existing draft must be recovered through its original claim');
    }
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId: task._id,
      userId: access.account._id,
      submissionType: task.taskType,
      ...(task.recordingMode ? { recordingMode: task.recordingMode } : {}),
      languageCode: task.languageCode,
      dialectCode: task.dialectCode,
      regionCode: task.regionCode,
      sourceText: task.promptSourceText,
      targetText: args.targetText,
      contextNote: args.contextNote,
      gloss: args.gloss,
      partOfSpeech: args.partOfSpeech,
      consent: createDefaultConsent(),
      license: 'internal',
      qualityFlags: [],
      taskClaimId: args.claimId,
      draftVersion: 1,
      lastDraftRequestKey: args.requestKey,
      status: 'draft',
      updatedAt: now,
    });
    await ctx.db.patch(args.claimId, { submissionId });
    return { submissionId, draftVersion: 1, savedAt: now };
  },
});

export const startClaimedSubmission = mutation({
  args: {
    claimId: v.id('changaTaskClaims'),
    consent: changaConsentValidator,
    consentPolicyVersion: v.string(),
    clientIdempotencyKey: v.optional(v.string()),
    startRequestKey: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const user = access.account;
    if (isPrivateReviewOnly()) throw new Error('Start with the current private review task form.');
    if (!args.consent.isGranted || !args.consent.allowTraining) {
      throw new Error('Training consent is required for this task');
    }
    const activePolicy = await getCurrentConsentPolicy(ctx.db);
    const activePolicyVersion = activePolicy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION;
    if (args.consentPolicyVersion !== activePolicyVersion) {
      throw new Error('This task needs the latest consent policy. Please refresh and try again.');
    }
    const claim = await ctx.db.get(args.claimId);
    const now = Date.now();
    if (!claim || claim.userId !== user._id) {
      throw new Error('Task claim not found');
    }
    if (args.startRequestKey !== undefined) assertRequestKey(args.startRequestKey);
    const task = await requireEligibleTask(ctx, access, await ctx.db.get(claim.taskId), now, false);
    if (task.recordingMode) throw new Error('Recording tasks use the private submission flow');
    if (claim.status === 'released') throw new Error('Released claims cannot be reopened');
    if (task.domain === AI_CORRECTION_DOMAIN)
      throw new Error('Feedback review tasks cannot be started as contributor drafts');
    const language = requireChangaPilotTask(access, task.languageCode, task.taskType);
    const claimHistory = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_task', (q) => q.eq('userId', user._id).eq('taskId', task._id))
      .take(101);
    const draftHistory = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_task_status', (q) =>
        q.eq('userId', user._id).eq('taskId', task._id).eq('status', 'draft')
      )
      .take(101);
    if (claimHistory.length > 100 || draftHistory.length > 100)
      throw new Error('Task claim or draft history exceeds the supported limit');
    if (claimHistory.filter((row) => row.status === 'active').length > 1)
      throw new Error('Task claim history is ambiguous');
    const liveDraftHistory = draftHistory.filter((row) => !isWithdrawn(row));
    if (liveDraftHistory.length > 1) throw new Error('Task draft history is ambiguous');
    for (const historicalDraft of liveDraftHistory) {
      const reverse = claimHistory.filter((row) => row.submissionId === historicalDraft._id);
      const forwardId = historicalDraft.taskClaimId;
      if (
        reverse.length !== 1 ||
        reverse[0].userId !== user._id ||
        reverse[0].taskId !== task._id ||
        (forwardId !== undefined && forwardId !== reverse[0]._id)
      )
        throw new Error('Task draft link is missing or ambiguous');
    }
    if (claim.submissionId === undefined && liveDraftHistory.length > 0)
      throw new Error('An existing draft has no unambiguous claim link');
    await requireTaskCapacity(ctx, task, now, false);
    const template = task.templateId ? await ctx.db.get(task.templateId) : null;
    const requiredScopes = new Set<string>([
      ...(activePolicy?.requiredScopes ?? ['collection_storage']),
      ...(template?.requiredConsentScopes ?? []),
    ]);
    const supportedScopes = new Set(['collection_storage', 'training', 'research']);
    if ([...requiredScopes].some((scope) => !supportedScopes.has(scope))) {
      throw new Error('This task requires consent scopes that the text pilot cannot record');
    }
    const scopes: Array<'collection_storage' | 'training' | 'research'> = ['collection_storage'];
    if (args.consent.allowTraining) scopes.push('training');
    if (args.consent.allowResearch) scopes.push('research');
    if (
      [...requiredScopes].some(
        (scope) => !scopes.includes(scope as 'collection_storage' | 'training' | 'research')
      )
    ) {
      throw new Error('Consent is missing a required scope for this task');
    }

    if (args.startRequestKey !== undefined) {
      const keyed = await ctx.db
        .query('changaSubmissions')
        .withIndex('by_user_start_key', (q) =>
          q.eq('userId', user._id).eq('startRequestKey', args.startRequestKey)
        )
        .take(2);
      if (keyed.length > 1) throw new Error('Start request key history is ambiguous');
      if (keyed[0]) {
        const previous = keyed[0];
        if (
          (previous.taskClaimId !== undefined && previous.taskClaimId !== claim._id) ||
          (previous.taskClaimId === undefined && claim.submissionId !== previous._id) ||
          previous.taskId !== task._id ||
          previous.userId !== user._id ||
          claim.submissionId !== previous._id ||
          previous.submissionType !== task.taskType ||
          previous.languageCode !== language
        ) {
          throw new Error('Start request key is already bound to another target');
        }
        if (isWithdrawn(previous)) throw new Error('Withdrawn drafts cannot be reopened');
        if (
          previous.consentPolicyVersion !== args.consentPolicyVersion ||
          previous.consent.isGranted !== args.consent.isGranted ||
          previous.consent.allowTraining !== args.consent.allowTraining ||
          previous.consent.allowResearch !== args.consent.allowResearch ||
          previous.consent.allowPublicAttribution !== args.consent.allowPublicAttribution
        ) {
          throw new Error('Start request key was already used with different consent');
        }
        return previous._id;
      }
    }

    if (claim.submissionId) {
      const previous = await ctx.db.get(claim.submissionId);
      if (
        !previous ||
        previous.userId !== user._id ||
        previous.taskId !== task._id ||
        (previous.taskClaimId !== undefined && previous.taskClaimId !== claim._id) ||
        previous.submissionType !== task.taskType ||
        previous.languageCode !== language
      ) {
        throw new Error('Task claim link is missing or ambiguous');
      }
      if (isWithdrawn(previous)) throw new Error('Withdrawn drafts cannot be reopened');
      if (previous.status !== 'draft')
        throw new Error('This task claim already has a submitted contribution');
      if (
        previous.consentPolicyVersion !== args.consentPolicyVersion ||
        previous.consent.isGranted !== args.consent.isGranted ||
        previous.consent.allowTraining !== args.consent.allowTraining ||
        previous.consent.allowResearch !== args.consent.allowResearch ||
        previous.consent.allowPublicAttribution !== args.consent.allowPublicAttribution
      ) {
        throw new Error('Task claim already has a draft with different consent');
      }
      if (previous.taskClaimId === undefined)
        await ctx.db.patch(previous._id, {
          taskClaimId: claim._id,
          draftVersion: previous.draftVersion ?? 0,
        });
      if (args.startRequestKey !== undefined) {
        if (
          previous.startRequestKey !== undefined &&
          previous.startRequestKey !== args.startRequestKey
        )
          throw new Error('This draft already has another start request key');
        await ctx.db.patch(previous._id, { startRequestKey: args.startRequestKey });
      }
      const expiresAt = now + TASK_CLAIM_DURATION_MS;
      if (claim.status !== 'active' || claim.expiresAt <= now) {
        await assertCanReacquireClaim(ctx, user._id, claim, now);
        await requireTaskCapacity(ctx, task, now, true);
        await ctx.db.patch(claim._id, { status: 'active', expiresAt });
      }
      return previous._id;
    }
    if (claim.status === 'expired' || (claim.status === 'active' && claim.expiresAt <= now)) {
      const capacity = await collectionCapacity(ctx, language);
      if (!capacity.canStartNew) throw new Error(capacity.message ?? 'Changa review is busy');
      await assertCanReacquireClaim(ctx, user._id, claim, now);
      await requireTaskCapacity(ctx, task, now, true);
      await ctx.db.patch(claim._id, {
        status: 'active',
        expiresAt: now + TASK_CLAIM_DURATION_MS,
      });
    } else if (claim.status !== 'active') {
      throw new Error('This task claim is no longer available.');
    }

    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId: task._id,
      userId: user._id,
      submissionType: task.taskType,
      languageCode: language,
      dialectCode: task.dialectCode,
      regionCode: task.regionCode,
      sourceText: task.promptSourceText,
      consent: args.consent,
      consentPolicyVersion: args.consentPolicyVersion,
      clientIdempotencyKey: args.clientIdempotencyKey,
      startRequestKey: args.startRequestKey,
      taskClaimId: claim._id,
      draftVersion: 0,
      license: 'internal',
      status: 'draft',
      updatedAt: now,
    });
    await insertConsentRecord(ctx.db, {
      userId: user._id,
      submissionId,
      policyVersion: args.consentPolicyVersion,
      scopes,
      attributionPreference: args.consent.allowPublicAttribution ? 'public' : 'private',
    });
    await ctx.db.patch(args.claimId, { submissionId });

    return submissionId;
  },
});

// Finalize a draft into a raw submission record. The submission is stored in
// "submitted", its required processing runs are enqueued, and the checks that
// can be decided from already-stored evidence run inline. A raw submission is
// never treated as training data: it only reaches "in_validation" (peer
// review) when no unresolved quality flag exists, and curation additionally
// requires the processing evidence produced by the worker.
const submitArgs = {
  submissionId: v.id('changaSubmissions'),
  sourceText: v.optional(v.string()),
  targetText: v.optional(v.string()),
  transcriptText: v.optional(v.string()),
  contextNote: v.optional(v.string()),
  gloss: v.optional(v.string()),
  partOfSpeech: v.optional(v.string()),
  clientIdempotencyKey: v.optional(v.string()),
  submitRequestKey: v.optional(v.string()),
  pilotSessionId: v.optional(v.string()),
  privateReviewPermission: v.optional(v.union(v.literal('explicit'), v.literal('remembered'))),
  consent: v.optional(changaConsentValidator),
  consentPolicyVersion: v.optional(v.string()),
  expectedDraftVersion: v.optional(v.number()),
  expectedClerkId: v.optional(v.string()),
};
const submitValidator = v.object(submitArgs);
type SubmitArgs = Infer<typeof submitValidator>;

async function submitContribution(
  ctx: MutationCtx,
  args: SubmitArgs,
  recording?: PrivateRecording
): Promise<Id<'changaSubmissions'>> {
  requireCapability('changaIntake');
  const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
  const user = access.account;
  const submission = await ctx.db.get(args.submissionId);
  if (!submission) throw new Error('Submission not found');
  if (submission.userId !== user._id) {
    throw new Error('Unauthorized: You can only update your own submissions');
  }
  if (isWithdrawn(submission)) throw new Error('Withdrawn drafts cannot be submitted');
  if (args.expectedDraftVersion !== undefined) {
    assertFiniteVersion(args.expectedDraftVersion);
    if ((submission.draftVersion ?? 0) !== args.expectedDraftVersion)
      throw new Error('Draft version conflict; reload before submitting');
  }
  if (args.submitRequestKey !== undefined) assertRequestKey(args.submitRequestKey);
  const task = await ctx.db.get(submission.taskId);
  if (!task) throw new Error('This task is no longer available');
  if (task.domain === AI_CORRECTION_DOMAIN)
    throw new Error('Feedback review tasks cannot be submitted as contributor work');
  const language = requireChangaPilotTask(access, task.languageCode, task.taskType);
  assertRecordingTaskContract(task);
  if (submission.submissionType !== task.taskType || submission.languageCode !== language) {
    throw new Error('Submission type or language does not match the task');
  }
  if (
    Boolean(task.recordingMode) !== Boolean(recording) ||
    submission.recordingMode !== task.recordingMode
  )
    throw new Error('Submit this task with its required contribution format');
  if (recording) {
    requireCapability('changaAudio');
    requirePrivateRecordingConsent(args.consent);
  }

  let claimId = submission.taskClaimId;
  if (!claimId) {
    const claims = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_task', (q) => q.eq('userId', user._id).eq('taskId', task._id))
      .take(101);
    const links = claims.filter((claim) => claim.submissionId === submission._id);
    if (claims.length > 100 || links.length !== 1)
      throw new Error('Submission claim link is missing or ambiguous');
    claimId = links[0]._id;
  }
  const claim = await ctx.db.get(claimId);
  if (
    !claim ||
    claim.userId !== user._id ||
    claim.taskId !== task._id ||
    claim.submissionId !== submission._id
  ) {
    throw new Error('Submission claim link is missing or ambiguous');
  }

  const now = Date.now();
  await requireEligibleTask(ctx, access, task, now, false);
  await requireTaskCapacity(ctx, task, now, false);
  const targetText =
    task.recordingMode === 'read_phrase' ? '' : (args.targetText ?? submission.targetText ?? '');
  const contextNote = args.contextNote ?? submission.contextNote;
  const gloss = args.gloss ?? submission.gloss;
  const partOfSpeech = args.partOfSpeech ?? submission.partOfSpeech;
  assertTextLengths({ targetText, contextNote, gloss, partOfSpeech });
  if (task.recordingMode !== 'read_phrase') ensureRequiredTaskAnswer(task.taskType, { targetText });

  const keyedRequest = args.submitRequestKey;
  if (keyedRequest) {
    const keyRows = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_submit_key', (q) =>
        q.eq('userId', user._id).eq('submitRequestKey', keyedRequest)
      )
      .take(2);
    if (keyRows.length > 1) throw new Error('Submit request key history is ambiguous');
    if (keyRows[0] && keyRows[0]._id !== submission._id)
      throw new Error('Submit request key is already bound to another target');
    if (
      keyRows[0] &&
      (submission.targetText !== targetText ||
        submission.contextNote !== contextNote ||
        submission.gloss !== gloss ||
        submission.partOfSpeech !== partOfSpeech)
    ) {
      throw new Error('Submit request key was already used with different content');
    }
  }
  if (submission.status !== 'draft') {
    if (
      submission.status === 'submitted' ||
      submission.status === 'in_validation' ||
      (recording && keyedRequest && submission.submitRequestKey === keyedRequest)
    ) {
      if (keyedRequest && submission.submitRequestKey !== keyedRequest)
        throw new Error('Submission was already completed with another request key');
      if (
        submission.targetText !== targetText ||
        submission.contextNote !== contextNote ||
        submission.gloss !== gloss ||
        submission.partOfSpeech !== partOfSpeech
      ) {
        throw new Error('Submission was already completed with different content');
      }
      if (
        args.consent &&
        (args.consent.isGranted !== submission.consent.isGranted ||
          args.consent.allowTraining !== submission.consent.allowTraining ||
          args.consent.allowResearch !== submission.consent.allowResearch ||
          args.consent.allowPublicAttribution !== submission.consent.allowPublicAttribution ||
          args.consentPolicyVersion !== submission.consentPolicyVersion)
      )
        throw new Error('Submit request was already used with different consent');
      if (recording) {
        const asset = await ctx.db
          .query('changaSubmissionAssets')
          .withIndex('by_submission', (q) => q.eq('submissionId', submission._id))
          .unique();
        if (asset?.sha256 !== recording.sha256 || asset.mimeType !== recording.mimeType)
          throw new Error('This request was already used for another recording');
      }
      return args.submissionId;
    }
    throw new Error('This submission is no longer editable');
  }

  const activePolicy = await getCurrentConsentPolicy(ctx.db);
  const activePolicyVersion = activePolicy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION;
  const template = task.templateId ? await ctx.db.get(task.templateId) : null;
  const requiredScopes = new Set<string>([
    ...(activePolicy?.requiredScopes ?? ['collection_storage']),
    ...(template?.requiredConsentScopes ?? []),
  ]);
  if ([...requiredScopes].some((scope) => !isPilotConsentScope(scope))) {
    throw new Error('This task requires consent scopes that the text pilot cannot record');
  }

  const rememberable = !recording && canRememberForTask(activePolicy, task, requiredScopes);
  if (args.privateReviewPermission) {
    if (!rememberable || !args.consent?.isGranted || args.consentPolicyVersion !== activePolicyVersion)
      throw new Error('Agree to the current private review permission before submitting.');
    if (args.privateReviewPermission === 'remembered') {
      const preference = await getPrivateReviewPreference(ctx.db, user._id);
      if (preference?.remember !== true || preference.acceptedPolicyVersion !== activePolicyVersion)
        throw new Error('Your remembered Changa permission changed. Confirm it again before submitting.');
    }
  }

  const records = await ctx.db
    .query('changaConsentRecords')
    .withIndex('by_user_submission', (q) =>
      q.eq('userId', user._id).eq('submissionId', submission._id)
    )
    .take(2);
  if (records.length > 1)
    throw new Error('Consent history is ambiguous; submission cannot proceed');
  const record = records[0];
  let consent = args.consent;
  let consentPolicyVersion = args.consentPolicyVersion;
  if (consent && !consent.isGranted)
    throw new Error('Explicit consent is required to submit this task');
  if (consentPolicyVersion !== undefined && consentPolicyVersion !== activePolicyVersion) {
    throw new Error('This task needs the latest consent policy. Please refresh and try again.');
  }
  if (record) {
    if (record.revokedAt !== undefined)
      throw new Error('Revoked consent cannot be used to submit this task');
    if (
      record.policyVersion !== activePolicyVersion ||
      submission.consentPolicyVersion !== activePolicyVersion
    ) {
      throw new Error('This task needs the latest consent policy. Please refresh and try again.');
    }
    if (consent && consentPolicyVersion !== activePolicyVersion)
      throw new Error('Consent policy version is required');
    consent = consent ?? submission.consent;
    consentPolicyVersion = consentPolicyVersion ?? submission.consentPolicyVersion;
    if (!consent.isGranted || consentPolicyVersion !== activePolicyVersion)
      throw new Error('Current explicit consent is required');
    const expectedScopes = [
      'collection_storage',
      ...(consent.allowTraining ? ['training'] : []),
      ...(consent.allowResearch ? ['research'] : []),
    ].sort();
    if (
      [...record.scopes].sort().join('|') !== expectedScopes.join('|') ||
      record.attributionPreference !== (consent.allowPublicAttribution ? 'public' : 'private') ||
      [...requiredScopes].some(
        (scope) => !record.scopes.includes(scope as (typeof record.scopes)[number])
      )
    ) {
      throw new Error('Consent grant does not match the current task and submission snapshot');
    }
    if (
      consent.isGranted !== submission.consent.isGranted ||
      consent.allowTraining !== submission.consent.allowTraining ||
      consent.allowResearch !== submission.consent.allowResearch ||
      consent.allowPublicAttribution !== submission.consent.allowPublicAttribution
    ) {
      throw new Error('Consent snapshot cannot be changed after it was recorded');
    }
  } else {
    if (!consent || !consent.isGranted || consentPolicyVersion !== activePolicyVersion) {
      throw new Error('Current explicit consent is required to submit this draft');
    }
    const scopes: Array<'collection_storage' | 'training' | 'research'> = ['collection_storage'];
    if (consent.allowTraining) scopes.push('training');
    if (consent.allowResearch) scopes.push('research');
    if (
      [...requiredScopes].some(
        (scope) => !scopes.includes(scope as 'collection_storage' | 'training' | 'research')
      )
    ) {
      throw new Error('Consent is missing a required scope for this task');
    }
    if (
      submission.consentPolicyVersion !== undefined &&
      submission.consentPolicyVersion !== activePolicyVersion &&
      args.consentPolicyVersion === undefined
    ) {
      throw new Error('This task needs the latest consent policy. Please refresh and try again.');
    }
  }

  assertPrivateReviewConsent(consent);

  const hourRows = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_user_submittedAt', (q) =>
      q.eq('userId', user._id).gt('submittedAt', now - VELOCITY_WINDOW_MS)
    )
    .take(MAX_SUBMISSIONS_PER_HOUR + 1);
  const dayRows = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_user_submittedAt', (q) =>
      q.eq('userId', user._id).gt('submittedAt', now - DAY_WINDOW_MS)
    )
    .take(MAX_SUBMISSIONS_PER_DAY + 1);
  if (hourRows.length >= MAX_SUBMISSIONS_PER_HOUR || dayRows.length >= MAX_SUBMISSIONS_PER_DAY) {
    throw new Error('You have reached the submission limit for now. Please come back later.');
  }
  await requireTaskCapacity(ctx, task, now, false);
  if (claim.status === 'released') throw new Error('Released claims cannot be reopened');
  if (claim.status === 'submitted' && submission.status === 'draft') {
    await assertCanReacquireClaim(ctx, user._id, claim, now);
    await requireTaskCapacity(ctx, task, now, true);
    await ctx.db.patch(claim._id, { status: 'active', expiresAt: now + TASK_CLAIM_DURATION_MS });
  } else if (claim.status !== 'active' || claim.expiresAt <= now) {
    if (claim.status === 'expired' || claim.status === 'active') {
      await assertCanReacquireClaim(ctx, user._id, claim, now);
      await requireTaskCapacity(ctx, task, now, true);
      await ctx.db.patch(claim._id, {
        status: 'active',
        expiresAt: now + TASK_CLAIM_DURATION_MS,
      });
    } else {
      throw new Error('Task claim is not available for submission');
    }
  }
  const qualityFlags: string[] = [];
  if (!record && consent && consentPolicyVersion) {
    const scopes: Array<'collection_storage' | 'training' | 'research'> = ['collection_storage'];
    if (consent.allowTraining) scopes.push('training');
    if (consent.allowResearch) scopes.push('research');
    await insertConsentRecord(ctx.db, {
      userId: user._id,
      submissionId: args.submissionId,
      policyVersion: consentPolicyVersion,
      scopes,
      attributionPreference: consent.allowPublicAttribution ? 'public' : 'private',
    });
  }
  if (rememberable && args.privateReviewPermission === 'explicit') {
    await recordExplicitPrivateReviewChoice(ctx.db, user._id, activePolicyVersion);
  }
  await recordPilotSubmission(ctx, user._id, now, args.pilotSessionId);
  await ctx.db.patch(args.submissionId, {
    targetText,
    contextNote,
    gloss,
    partOfSpeech,
    taskClaimId: claim._id,
    consent,
    consentPolicyVersion,
    submitRequestKey: keyedRequest,
    qualityFlags,
    revision: (submission.revision ?? 0) + 1,
    status: 'submitted',
    submittedAt: now,
    updatedAt: now,
  });
  await ctx.db.patch(claim._id, { status: 'submitted', submissionId: submission._id });
  if (recording) await attachPrivateRecording(ctx, submission._id, recording);

  // Enqueue the required processing runs, then run the deterministic
  // checks inline so the submission can route to review (or stay
  // submitted for human attention) with stored evidence.
  await enqueueSubmissionProcessing(ctx.db, args.submissionId, task.taskType, Boolean(recording));
  await runSubmissionChecks(ctx, args.submissionId);

  return args.submissionId;
}

export const submitSubmission = mutation({
  args: submitValidator,
  handler: (ctx, args) => submitContribution(ctx, args),
});

export const submitRecordedContribution = internalMutation({
  args: { ...submitArgs, recording: privateRecordingValidator },
  handler: (ctx, { recording, ...args }) => submitContribution(ctx, args, recording),
});

export const submitAudioContribution = action({
  args: { ...submitArgs, bytes: v.bytes(), mimeType: v.string() },
  handler: async (ctx, { bytes, mimeType, ...args }): Promise<Id<'changaSubmissions'>> => {
    if (!args.submitRequestKey || args.expectedDraftVersion === undefined)
      throw new Error('A saved draft and submission request are required');
    const { submissionId, expectedClerkId, consent, consentPolicyVersion } = args;
    return withPrivateRecording(
      ctx,
      { submissionId, expectedClerkId, consent, consentPolicyVersion },
      { bytes, mimeType },
      (recording) =>
        ctx.runMutation(internal.changa.submissions.submitRecordedContribution, {
          ...args,
          recording,
        })
    );
  },
});

export const authorizeRecordingUpload = internalMutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    expectedClerkId: v.optional(v.string()),
    consent: v.optional(changaConsentValidator),
    consentPolicyVersion: v.optional(v.string()),
    correction: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaAudio');
    requireCapability('changaIntake');
    requirePrivateRecordingConsent(args.consent);
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const submission = await ctx.db.get(args.submissionId);
    if (
      !submission ||
      submission.userId !== access.account._id ||
      !submission.recordingMode ||
      (isWithdrawn(submission) && !(args.correction && submission.correctionSuccessorId))
    )
      throw new Error('This recording draft is unavailable');
    const task = await ctx.db.get(submission.taskId);
    if (!task || task.recordingMode !== submission.recordingMode)
      throw new Error('This recording prompt is unavailable');
    requireChangaPilotTask(access, task.languageCode, task.taskType);
    assertRecordingTaskContract(task);
    const policy = await getCurrentConsentPolicy(ctx.db);
    if (
      args.consentPolicyVersion !== (policy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION) ||
      policy?.requiredScopes.some((scope) => scope !== 'collection_storage')
    )
      throw new Error('Review the current private recording consent before submitting');
    const limit = await checkRateLimit(
      ctx.db,
      `changa-recording:${access.account._id}`,
      15 * 60_000,
      20
    );
    if (!limit.allowed) throw new Error('Too many recording uploads. Please try again later.');
    return null;
  },
});

export const discardUnusedRecording = internalMutation({
  args: { storageId: v.id('_storage') },
  handler: async (ctx, { storageId }) => {
    const asset = await ctx.db
      .query('changaSubmissionAssets')
      .withIndex('by_storage', (q) => q.eq('storageId', storageId))
      .first();
    if (!asset && (await ctx.db.system.get(storageId))) await ctx.storage.delete(storageId);
    return null;
  },
});

export const withdrawDraftSubmission = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (
      !identity ||
      (args.expectedClerkId !== undefined && args.expectedClerkId !== identity.subject)
    )
      throw new Error('Unauthorized');
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error('Unauthorized');

    const submission = await ctx.db.get(args.submissionId);
    if (!submission) throw new Error('Submission not found');
    if (submission.userId !== user._id) {
      throw new Error('Unauthorized: You can only withdraw your own submissions');
    }
    if (submission.status !== 'draft') {
      throw new Error('Only draft submissions can be withdrawn');
    }

    const now = Date.now();
    await ctx.db.patch(args.submissionId, {
      status: 'withdrawn',
      withdrawnAt: now,
      updatedAt: now,
    });

    // Release any active claim tied to this submission so the task
    // becomes available to other contributors.
    if (submission.taskId) {
      const claims = await ctx.db
        .query('changaTaskClaims')
        .withIndex('by_user_task', (q) => q.eq('userId', user._id).eq('taskId', submission.taskId))
        .take(101);
      if (claims.length > 100) throw new Error('Task claim history exceeds the supported limit');
      const linkedClaims = claims.filter((claim) => claim.submissionId === args.submissionId);
      if (linkedClaims.length > 1) throw new Error('Draft claim history is ambiguous');
      let linkedClaim = linkedClaims[0];
      if (submission.taskClaimId !== undefined) {
        const forward = await ctx.db.get(submission.taskClaimId);
        if (
          !forward ||
          forward.userId !== user._id ||
          forward.taskId !== submission.taskId ||
          forward.submissionId !== args.submissionId ||
          (linkedClaim && linkedClaim._id !== forward._id)
        )
          throw new Error('Draft claim link is ambiguous');
        linkedClaim = forward;
      }
      if (linkedClaim && (linkedClaim.status === 'active' || linkedClaim.status === 'submitted')) {
        await ctx.db.patch(linkedClaim._id, { status: 'released' });
      }
    }

    return args.submissionId;
  },
});

export const attachSubmissionAsset = mutation({
  args: {
    submissionId: v.id('changaSubmissions'),
    storageId: v.id('_storage'),
    assetType: v.union(v.literal('audio'), v.literal('image')),
    mimeType: v.string(),
  },
  handler: async () => {
    requireCapability('changaIntake');
    throw new Error('Media attachments are outside the text contribution pilot');
  },
});
