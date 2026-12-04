import { mutation, query } from '../_generated/server';
import { v } from 'convex/values';
import { requireCapability, isCapabilityEnabled } from '../lib/capabilities';
import {
  requireChangaPilotAccount,
  isChangaPilotTextTaskType,
  listChangaManagedLanguages,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
  requireChangaPilotReviewer,
  requireChangaPilotTask,
} from '../lib/changaPilot';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import {
  changaConsentScopeValidator,
  changaInputFieldValidator,
  changaPriorityValidator,
  changaRecordingModeValidator,
  changaRewardProfileValidator,
  changaSchemaFieldValidator,
  changaSourceModeValidator,
  changaTaskClaimStatusValidator,
  changaTaskStatusValidator,
  changaTaskTypeValidator,
} from './validators';
import {
  assertSafeCapacity,
  assertRecordingTaskContract,
  assertCanReacquireClaim,
  MAX_CONCURRENT_CLAIMS,
  isTextOnlyTaskTemplate,
  requireEligibleTask,
  requireTaskCapacity,
  TASK_CLAIM_DURATION_MS,
} from './taskLifecycle';
import { requireCampaignClaimCapacity } from './campaignAccounting';
import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { paginationOptsValidator } from 'convex/server';
import { collectionCapacity } from './collectionCapacity';
import { readQueueCursor, writeQueueCursor } from './queuePagination';
import { CHANGA_RECORDING_MODES, type ChangaContributionFormat } from './recordingFormats';

const MAX_LIST_LIMIT = 100;

export const getPilotAccess = query({
  args: { expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    try {
      const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
      const managedLanguages = await listChangaManagedLanguages(ctx, access);
      return {
        status: 'ready' as const,
        languages: [...access.policy.languages],
        taskTypes: ['lexicon_entry', 'phrase_translation', 'sentence_translation'] as const,
        canWrite: isCapabilityEnabled('changaIntake'),
        canManage: managedLanguages.length > 0,
        ...(isCapabilityEnabled('changaAudio') ? { audioEnabled: true } : {}),
      };
    } catch (error) {
      if (
        error instanceof Error &&
        /Changa pilot (unavailable|access denied)/.test(error.message)
      ) {
        return { status: 'unavailable' as const };
      }
      throw error;
    }
  },
});

function boundedLimit(limit: number | undefined, fallback: number): number {
  const result = limit ?? fallback;
  if (!Number.isSafeInteger(result) || result < 1 || result > MAX_LIST_LIMIT) {
    throw new Error('Limit must be an integer from 1 to 100');
  }
  return result;
}

export const listTaskTemplates = query({
  args: { activeOnly: v.optional(v.boolean()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx);
    requireChangaPilotManager(access);
    const limit = boundedLimit(args.limit, 50);
    const templates = await (
      args.activeOnly === false
        ? ctx.db.query('changaTaskTemplates')
        : ctx.db
            .query('changaTaskTemplates')
            .withIndex('by_isActive', (q) => q.eq('isActive', true))
    ).take(limit + 1);
    if (templates.length > limit)
      throw new Error('Task template history exceeds the supported limit');
    return templates.filter(
      (template) => isChangaPilotTextTaskType(template.taskType) && isTextOnlyTaskTemplate(template)
    );
  },
});

export const createTaskTemplate = mutation({
  args: {
    name: v.string(),
    taskType: changaTaskTypeValidator,
    instructions: v.string(),
    sourceMode: changaSourceModeValidator,
    inputSchema: v.array(changaSchemaFieldValidator),
    outputSchema: v.array(changaSchemaFieldValidator),
    requiresAudio: v.boolean(),
    requiresTranslation: v.boolean(),
    requiresValidationCount: v.number(),
    templateVersion: v.optional(v.number()),
    rubricVersion: v.optional(v.string()),
    riskTier: v.optional(v.union(v.literal('low'), v.literal('medium'), v.literal('high'))),
    destinationDataProduct: v.optional(v.string()),
    requiredConsentScopes: v.optional(v.array(changaConsentScopeValidator)),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx);
    requireChangaPilotManager(access);
    if (
      ![...access.policy.languages].some((language) => {
        try {
          requireChangaPilotTask(access, language, args.taskType);
          return true;
        } catch {
          return false;
        }
      })
    )
      throw new Error('Changa task type unavailable');
    const version = args.templateVersion ?? 1;
    if (!Number.isSafeInteger(version) || version < 1)
      throw new Error('Template version must be a positive integer');
    if (
      args.requiresAudio ||
      [...args.inputSchema, ...args.outputSchema].some((field) => field.inputType === 'audio') ||
      (args.requiredConsentScopes ?? []).some(
        (scope) => !['collection_storage', 'training', 'research'].includes(scope)
      )
    )
      throw new Error('Changa pilot templates must stay within the text consent scope');
    return ctx.db.insert('changaTaskTemplates', {
      ...args,
      templateVersion: version,
      isActive: args.isActive ?? true,
      createdBy: access.account._id,
      createdAt: Date.now(),
    });
  },
});

const availableTaskArgs = {
  languageCode: v.optional(v.string()),
  dialectCode: v.optional(v.string()),
  campaignId: v.optional(v.id('changaCampaigns')),
  taskType: v.optional(changaTaskTypeValidator),
  format: v.optional(v.union(v.literal('text'), changaRecordingModeValidator)),
  expectedClerkId: v.optional(v.string()),
  excludeCompleted: v.optional(v.boolean()),
  excludeTaskIds: v.optional(v.array(v.id('changaTasks'))),
};
type TaskSelection = {
  languageCode?: string;
  dialectCode?: string;
  campaignId?: Id<'changaCampaigns'>;
  taskType?: string;
  format?: ChangaContributionFormat;
  excludeCompleted?: boolean;
  excludeTaskIds?: Id<'changaTasks'>[];
};
type PilotAccess = Awaited<ReturnType<typeof requireChangaPilotAccount>>;
const TASK_PRIORITIES = ['critical', 'high', 'normal', 'low'] as const;

function taskSegments(access: PilotAccess, args: TaskSelection) {
  if ((args.excludeTaskIds?.length ?? 0) > 100)
    throw new Error('At most 100 task exclusions are supported');
  const languages = args.languageCode
    ? [requireChangaPilotLanguage(access, args.languageCode)]
    : [...access.policy.languages].sort();
  return TASK_PRIORITIES.flatMap((priority) =>
    languages.map((language) => ({ priority, language }))
  );
}

async function offeredTask(
  ctx: QueryCtx,
  access: PilotAccess,
  task: Doc<'changaTasks'>,
  args: TaskSelection,
  now: number,
  resuming = false
): Promise<boolean> {
  if (args.excludeTaskIds?.includes(task._id)) return false;
  if (args.campaignId && task.campaignId !== args.campaignId) return false;
  if (args.taskType && task.taskType !== args.taskType) return false;
  if (args.format && (task.recordingMode ?? 'text') !== args.format) return false;
  if (
    task.domain === AI_CORRECTION_DOMAIN ||
    task.promptAudioAssetId ||
    task.promptFields?.some((field) => field.inputType === 'audio')
  )
    return false;
  if (args.dialectCode && task.dialectCode !== undefined && task.dialectCode !== args.dialectCode)
    return false;
  if (task.expiresAt !== undefined && task.expiresAt <= now) return false;
  try {
    requireChangaPilotTask(access, task.languageCode, task.taskType);
    assertRecordingTaskContract(task);
  } catch {
    return false;
  }
  if (task.templateId) {
    const template = await ctx.db.get(task.templateId);
    if (
      !template?.isActive ||
      template.taskType !== task.taskType ||
      !isTextOnlyTaskTemplate(template) ||
      (task.templateVersion !== undefined && task.templateVersion !== template.templateVersion)
    )
      return false;
  }
  if (task.campaignId) {
    const campaign = await ctx.db.get(task.campaignId);
    if (
      !campaign ||
      campaign.status !== 'active' ||
      campaign.startAt > now ||
      (campaign.endAt !== undefined && campaign.endAt <= now) ||
      (campaign.languageCode !== undefined && campaign.languageCode !== task.languageCode) ||
      !campaign.taskTypes.includes(task.taskType) ||
      !Number.isSafeInteger(campaign.goalCount) ||
      !Number.isSafeInteger(campaign.currentCount) ||
      campaign.currentCount < 0 ||
      (!resuming && campaign.currentCount >= campaign.goalCount)
    )
      return false;
  }
  if (args.excludeCompleted) {
    const completed = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_task', (q) => q.eq('userId', access.account._id).eq('taskId', task._id))
      .filter((q) => q.eq(q.field('status'), 'submitted'))
      .first();
    if (completed) return false;
  }
  return true;
}

// Compatibility callers retain an array. The paginated API below exposes all
// remaining work instead of turning a large queue into an unavailable queue.
export const listAvailableTasks = query({
  args: { ...availableTaskArgs, limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const limit = boundedLimit(args.limit, 25);
    const result: Doc<'changaTasks'>[] = [];
    let remainingScan = 100;
    for (const segment of taskSegments(access, args)) {
      const rows = await ctx.db
        .query('changaTasks')
        .withIndex('by_language_status_priority_createdAt', (q) =>
          q
            .eq('languageCode', segment.language)
            .eq('status', 'open')
            .eq('priority', segment.priority)
        )
        .order('desc')
        .take(remainingScan);
      remainingScan -= rows.length;
      for (const task of rows) {
        if (await offeredTask(ctx, access, task, args, Date.now())) result.push(task);
        if (result.length >= limit) return result;
      }
      if (remainingScan <= 0) break;
    }
    return result;
  },
});

export const listAvailableTasksPage = query({
  args: { ...availableTaskArgs, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const size = boundedLimit(args.paginationOpts.numItems, 25);
    const segments = taskSegments(access, args);
    const scope = JSON.stringify([
      access.account._id,
      segments,
      args.languageCode,
      args.dialectCode,
      args.campaignId,
      args.taskType,
      args.format,
      !!args.excludeCompleted,
      [...(args.excludeTaskIds ?? [])].sort(),
    ]);
    let state = readQueueCursor(args.paginationOpts.cursor, scope, segments.length);
    while (state.segment < segments.length) {
      const segment = segments[state.segment];
      const queue = () =>
        ctx.db
          .query('changaTasks')
          .withIndex('by_language_status_priority_createdAt', (q) =>
            q
              .eq('languageCode', segment.language)
              .eq('status', 'open')
              .eq('priority', segment.priority)
          )
          .order('desc');
      if (state.cursor === null && !(await queue().first())) {
        state = { segment: state.segment + 1, cursor: null };
        continue;
      }
      const batch = await queue().paginate({ numItems: size, cursor: state.cursor });
      const page: Doc<'changaTasks'>[] = [];
      for (const task of batch.page)
        if (await offeredTask(ctx, access, task, args, Date.now())) page.push(task);
      const next = batch.isDone ? state.segment + 1 : state.segment;
      return {
        page,
        isDone: next >= segments.length,
        continueCursor:
          next >= segments.length
            ? ''
            : writeQueueCursor(scope, next, batch.isDone ? null : batch.continueCursor),
      };
    }
    return { page: [] as Doc<'changaTasks'>[], isDone: true, continueCursor: '' };
  },
});

export const listRecordingModes = query({
  args: { languageCode: v.string(), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const language = requireChangaPilotLanguage(access, args.languageCode);
    if (!isCapabilityEnabled('changaAudio')) return [];
    const available = await Promise.all(CHANGA_RECORDING_MODES.map(async (mode) => {
      const tasks = await ctx.db.query('changaTasks').withIndex('by_language_status_recording', (q) =>
        q.eq('languageCode', language).eq('status', 'open').eq('recordingMode', mode)
      ).take(50);
      for (const task of tasks) {
        if (await offeredTask(ctx, access, task, { excludeCompleted: true }, Date.now())) return mode;
      }
      return null;
    }));
    return available.filter((mode) => mode !== null);
  },
});

export const getCollectionCapacity = query({
  args: { languageCode: v.string(), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    return collectionCapacity(ctx, requireChangaPilotLanguage(access, args.languageCode));
  },
});

export const getMyUnfinishedTask = query({
  args: {
    languageCode: v.string(),
    dialectCode: v.optional(v.string()),
    campaignId: v.optional(v.id('changaCampaigns')),
    format: availableTaskArgs.format,
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotLanguage(access, args.languageCode);
    const drafts = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_status', (q) => q.eq('userId', access.account._id).eq('status', 'draft'))
      .order('desc')
      .take(100);
    const claims = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_status', (q) => q.eq('userId', access.account._id).eq('status', 'active'))
      .order('desc')
      .take(100);
    const ids = [
      ...new Set([
        ...drafts.filter((row) => row.withdrawnAt === undefined).map((row) => row.taskId),
        ...claims.filter((claim) => claim.expiresAt > Date.now()).map((claim) => claim.taskId),
      ]),
    ];
    for (const id of ids) {
      const task = await ctx.db.get(id);
      if (
        task?.languageCode === args.languageCode &&
        task.status === 'open' &&
        (await offeredTask(ctx, access, task, args, Date.now(), true))
      )
        return task;
    }
    return null;
  },
});

export const getTask = query({
  args: { taskId: v.id('changaTasks'), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (!task) return null;
    requireChangaPilotTask(access, task.languageCode, task.taskType);
    assertRecordingTaskContract(task);
    if (task.domain === AI_CORRECTION_DOMAIN) {
      const statuses = [
        'draft',
        'submitted',
        'needs_fix',
        'in_validation',
        'validated',
        'curated',
      ] as const;
      const batches = await Promise.all(
        statuses.map((status) =>
          ctx.db
            .query('changaSubmissions')
            .withIndex('by_user_task_status', (q) =>
              q.eq('userId', access.account._id).eq('taskId', task._id).eq('status', status)
            )
            .take(101)
        )
      );
      if (batches.some((rows) => rows.length > 100))
        throw new Error('Task submission history exceeds the supported limit');
      const owner = batches.some((rows) => rows.length > 0);
      if (!owner) await requireChangaPilotReviewer(ctx, access, task.languageCode);
    }
    return task;
  },
});

export const getActiveTaskClaim = query({
  args: { taskId: v.id('changaTasks'), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (!task) return null;
    requireChangaPilotTask(access, task.languageCode, task.taskType);
    const claims = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_task', (q) =>
        q.eq('userId', access.account._id).eq('taskId', args.taskId)
      )
      .take(101);
    if (claims.length > 100) throw new Error('Task claim history exceeds the supported limit');
    const now = Date.now();
    const active = claims.filter((claim) => claim.status === 'active');
    if (active.length > 1) throw new Error('Task claim history is ambiguous');
    return active.find((claim) => claim.expiresAt > now) ?? null;
  },
});

export const claimTask = mutation({
  args: { taskId: v.id('changaTasks'), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const now = Date.now();
    const task = await requireEligibleTask(ctx, access, await ctx.db.get(args.taskId), now, false);
    if (task.domain === AI_CORRECTION_DOMAIN)
      throw new Error('Feedback review tasks are not available for contributor claims');
    const existingClaims = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_task', (q) =>
        q.eq('userId', access.account._id).eq('taskId', args.taskId)
      )
      .take(101);
    if (existingClaims.length > 100)
      throw new Error('Task claim history exceeds the supported limit');
    if (existingClaims.filter((claim) => claim.status === 'active').length > 1)
      throw new Error('Task claim history is ambiguous');
    const linkedDrafts = [];
    for (const claim of existingClaims.filter((row) => row.submissionId)) {
      const linked = await ctx.db.get(claim.submissionId!);
      if (linked?.userId !== access.account._id || linked.taskId !== args.taskId) {
        throw new Error('Task claim history is ambiguous');
      }
      if (linked.status === 'draft' && linked.withdrawnAt === undefined) {
        if (claim.status === 'released') throw new Error('Released claims cannot be reopened');
        linkedDrafts.push(claim);
      }
    }
    if (linkedDrafts.length > 1) throw new Error('Task draft history is ambiguous');
    if (linkedDrafts.length === 1) {
      const linkedClaim = linkedDrafts[0];
      await assertCanReacquireClaim(ctx, access.account._id, linkedClaim, now);
      await requireTaskCapacity(
        ctx,
        task,
        now,
        linkedClaim.status !== 'active' || linkedClaim.expiresAt <= now
      );
      const expiresAt =
        linkedClaim.status === 'active' && linkedClaim.expiresAt > now
          ? linkedClaim.expiresAt
          : now + TASK_CLAIM_DURATION_MS;
      if (expiresAt !== linkedClaim.expiresAt || linkedClaim.status !== 'active') {
        await ctx.db.patch(linkedClaim._id, { status: 'active', expiresAt });
      }
      return { claimId: linkedClaim._id, expiresAt };
    }
    const active = existingClaims.find(
      (claim) => claim.status === 'active' && claim.expiresAt > now
    );
    if (active) {
      await requireTaskCapacity(ctx, task, now, false);
      return { claimId: active._id, expiresAt: active.expiresAt };
    }
    if (existingClaims.some((claim) => claim.status === 'submitted'))
      throw new Error('You have already submitted this task');

    const capacity = await collectionCapacity(ctx, task.languageCode);
    if (!capacity.canStartNew)
      throw new Error(
        'New contributions are paused while the review queue for this language catches up. Your saved work is still available.'
      );

    const concurrent = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_user_status', (q) => q.eq('userId', access.account._id).eq('status', 'active'))
      .take(101);
    if (concurrent.length > 100)
      throw new Error('Active claim history exceeds the supported limit');
    const activeCount = concurrent.filter((claim) => claim.expiresAt > now).length;
    if (activeCount >= MAX_CONCURRENT_CLAIMS)
      throw new Error('You have too many active task claims. Finish or release one first.');
    await requireCampaignClaimCapacity(ctx, access, task, now);
    await requireEligibleTask(ctx, access, task, now, true);
    const expiresAt = now + TASK_CLAIM_DURATION_MS;
    const claimId = await ctx.db.insert('changaTaskClaims', {
      taskId: task._id,
      userId: access.account._id,
      status: 'active',
      claimedAt: now,
      expiresAt,
    });
    return { claimId, expiresAt };
  },
});

export const releaseTaskClaim = mutation({
  args: {
    claimId: v.id('changaTaskClaims'),
    status: v.optional(changaTaskClaimStatusValidator),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (
      !identity ||
      (args.expectedClerkId !== undefined && args.expectedClerkId !== identity.subject)
    )
      throw new Error('Unauthorized');
    const claim = await ctx.db.get(args.claimId);
    if (
      !claim ||
      claim.userId !==
        (
          await ctx.db
            .query('users')
            .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
            .unique()
        )?._id
    ) {
      throw new Error('Task claim not found');
    }
    if (args.status !== undefined && args.status !== 'released')
      throw new Error('Only the released status is allowed');
    if (claim.status !== 'active') return args.claimId;
    await ctx.db.patch(args.claimId, { status: 'released' });
    return args.claimId;
  },
});

export const skipTask = mutation({
  args: {
    claimId: v.id('changaTaskClaims'),
    reason: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (
      !identity ||
      (args.expectedClerkId !== undefined && args.expectedClerkId !== identity.subject)
    )
      throw new Error('Unauthorized');
    const account = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
      .unique();
    const claim = await ctx.db.get(args.claimId);
    if (!claim || claim.userId !== account?._id) throw new Error('Task claim not found');
    if (claim.status !== 'active') return args.claimId;
    await ctx.db.patch(args.claimId, {
      status: 'released',
      skipReason: args.reason?.slice(0, 300) ?? 'user_skipped',
    });
    return args.claimId;
  },
});

export const createTask = mutation({
  args: {
    expectedClerkId: v.optional(v.string()),
    templateId: v.optional(v.id('changaTaskTemplates')),
    campaignId: v.optional(v.id('changaCampaigns')),
    challengeId: v.optional(v.id('challenges')),
    taskType: changaTaskTypeValidator,
    recordingMode: v.optional(changaRecordingModeValidator),
    languageCode: v.string(),
    dialectCode: v.optional(v.string()),
    regionCode: v.optional(v.string()),
    domain: v.optional(v.string()),
    difficulty: v.optional(
      v.union(v.literal('beginner'), v.literal('intermediate'), v.literal('advanced'))
    ),
    promptSourceText: v.optional(v.string()),
    promptTargetText: v.optional(v.string()),
    promptAudioAssetId: v.optional(v.id('_storage')),
    promptFields: v.optional(v.array(changaInputFieldValidator)),
    priority: v.optional(changaPriorityValidator),
    rewardProfile: v.optional(changaRewardProfileValidator),
    status: v.optional(changaTaskStatusValidator),
    targetSubmissionCount: v.number(),
    targetValidationCount: v.number(),
    expiresAt: v.optional(v.number()),
  },
  handler: async (ctx, { expectedClerkId, ...args }) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, expectedClerkId);
    const managedLanguages = await listChangaManagedLanguages(ctx, access);
    if (managedLanguages.length === 0) throw new Error('Changa manager access denied');
    const languageCode = requireChangaPilotTask(access, args.languageCode, args.taskType);
    if (!managedLanguages.includes(languageCode)) throw new Error('Changa manager access denied');
    if (args.status !== undefined && args.status !== 'open')
      throw new Error('New pilot tasks must be open');
    assertSafeCapacity(args.targetSubmissionCount);
    if (
      !Number.isSafeInteger(args.targetValidationCount) ||
      args.targetValidationCount < 0 ||
      args.targetValidationCount > 100
    ) {
      throw new Error('Validation target must be an integer from 0 to 100');
    }
    if (args.promptAudioAssetId || args.promptFields?.some((field) => field.inputType === 'audio'))
      throw new Error('Changa pilot tasks cannot require audio');
    assertRecordingTaskContract(args);
    let templateVersion: number | undefined;
    if (args.templateId) {
      const template = await ctx.db.get(args.templateId);
      if (
        !template?.isActive ||
        template.taskType !== args.taskType ||
        !isTextOnlyTaskTemplate(template)
      )
        throw new Error('Task template is unavailable');
      templateVersion = template.templateVersion;
    }
    const now = Date.now();
    if (args.campaignId) {
      const campaign = await ctx.db.get(args.campaignId);
      const isAttachableStatus = campaign?.status === 'active' || campaign?.status === 'draft';
      if (
        !campaign ||
        !isAttachableStatus ||
        !Number.isFinite(campaign.startAt) ||
        (campaign.status === 'active' && campaign.startAt > now) ||
        (campaign.endAt !== undefined && (!Number.isFinite(campaign.endAt) || campaign.endAt <= now)) ||
        !campaign.taskTypes.includes(args.taskType) ||
        (campaign.languageCode !== undefined && campaign.languageCode !== languageCode) ||
        !Number.isSafeInteger(campaign.goalCount) ||
        campaign.goalCount < 1 ||
        !Number.isSafeInteger(campaign.currentCount) ||
        campaign.currentCount < 0 ||
        campaign.currentCount >= campaign.goalCount
      ) {
        throw new Error('Task campaign does not match the configured task scope');
      }
    }
    if (args.expiresAt !== undefined && (!Number.isFinite(args.expiresAt) || args.expiresAt <= now))
      throw new Error('Task expiry must be in the future');
    return ctx.db.insert('changaTasks', {
      ...args,
      languageCode,
      templateVersion,
      priority: args.priority ?? 'normal',
      status: 'open',
      createdBy: access.account._id,
      createdAt: now,
    });
  },
});
