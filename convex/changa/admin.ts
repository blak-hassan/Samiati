import { paginationOptsValidator, type PaginationOptions } from 'convex/server';
import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { mutation, query, type QueryCtx } from '../_generated/server';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import { isCapabilityEnabled, requireCapability } from '../lib/capabilities';
import {
  isChangaPilotSubjectAdmitted,
  isChangaPilotTextTaskType,
  listChangaManagedLanguages,
  requireChangaLanguageManager,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  requireChangaPilotTask,
} from '../lib/changaPilot';
import {
  CAMPAIGN_ACCOUNTING_LIMITS,
  computeCampaignAccounting,
  validAccountingCampaign,
} from './campaignAccounting';
import {
  getCurrentSourceRights,
  matchesCurrentReleasePayload,
  transitionReleaseMembership,
} from './rights';
import { assertRecordingTaskContract, assertSafeCapacity, requireEligibleTask } from './taskLifecycle';
import {
  changaCampaignStatusValidator,
  changaPriorityValidator,
  changaTaskStatusValidator,
  changaTaskTypeValidator,
} from './validators';

const accountArgs = { expectedClerkId: v.string() };
const listArgs = {
  ...accountArgs,
  languageCode: v.string(),
  paginationOpts: paginationOptsValidator,
};

async function requireAnyManager(ctx: QueryCtx, expectedClerkId: string) {
  const access = await requireChangaPilotAccount(ctx, expectedClerkId);
  const managedLanguages = await listChangaManagedLanguages(ctx, access);
  if (managedLanguages.length === 0) throw new Error('Changa manager access denied');
  return { access, managedLanguages };
}

async function requireLanguageManager(
  ctx: QueryCtx,
  expectedClerkId: string,
  languageCode: unknown
) {
  const access = await requireChangaPilotAccount(ctx, expectedClerkId);
  const managedLanguages = await listChangaManagedLanguages(ctx, access);
  if (managedLanguages.length === 0) throw new Error('Changa manager access denied');
  const language = await requireChangaLanguageManager(ctx, access, languageCode);
  return { access, language, managedLanguages };
}

function boundedPage(options: PaginationOptions) {
  if (!Number.isSafeInteger(options.numItems) || options.numItems < 1 || options.numItems > 50) {
    throw new Error('Page size must be an integer from 1 to 50');
  }
  // A reactive page can request an end cursor and grow beyond its initial size.
  return { ...options, maximumRowsRead: 100, maximumBytesRead: 1_000_000 };
}

function campaignCard(campaign: Doc<'changaCampaigns'>, taskCount: number) {
  return {
    _id: campaign._id,
    title: campaign.title,
    description: campaign.description,
    languageCode: campaign.languageCode,
    taskTypes: campaign.taskTypes,
    goalCount: campaign.goalCount,
    defaultValidationCount: campaign.defaultValidationCount,
    publishedReleaseId: campaign.publishedReleaseId,
    startAt: campaign.startAt,
    endAt: campaign.endAt,
    status: campaign.status,
    createdAt: campaign.createdAt,
    taskCount,
  };
}

function isStaffManagedTask(task: Doc<'changaTasks'>): boolean {
  if (task.recordingMode) {
    try {
      assertRecordingTaskContract(task);
      return task.domain !== AI_CORRECTION_DOMAIN;
    } catch {
      return false;
    }
  }
  return (
    task.domain !== AI_CORRECTION_DOMAIN &&
    isChangaPilotTextTaskType(task.taskType) &&
    task.promptAudioAssetId === undefined &&
    !task.promptFields?.some((field) => field.inputType === 'audio')
  );
}

function taskCard(task: Doc<'changaTasks'>) {
  return {
    _id: task._id,
    taskType: task.taskType,
    ...(task.recordingMode ? { recordingMode: task.recordingMode } : {}),
    languageCode: task.languageCode,
    campaignId: task.campaignId,
    promptSourceText: task.promptSourceText,
    promptTargetText: task.promptTargetText,
    targetSubmissionCount: task.targetSubmissionCount,
    targetValidationCount: task.targetValidationCount,
    priority: task.priority,
    status: task.status,
    createdAt: task.createdAt,
    expiresAt: task.expiresAt,
  };
}

function editableText(text: string, field: string, maximum: number): string {
  const trimmed = text.trim();
  if (!trimmed || text.length > maximum) {
    throw new Error(`${field} must be nonblank and at most ${maximum} characters`);
  }
  return trimmed;
}

function futureTimestamp(timestamp: number, now: number, field: string): number {
  if (!Number.isSafeInteger(timestamp) || timestamp > 8.64e15 || timestamp <= now) {
    throw new Error(`${field} must be a valid future timestamp`);
  }
  return timestamp;
}

export const getAccess = query({
  args: accountArgs,
  handler: async (ctx, { expectedClerkId }) => {
    try {
      const { managedLanguages } = await requireAnyManager(ctx, expectedClerkId);
      return {
        status: 'ready' as const,
        languages: managedLanguages,
        canWrite: isCapabilityEnabled('changaIntake'),
        ...(isCapabilityEnabled('changaAudio') ? { audioEnabled: true } : {}),
      };
    } catch (error) {
      if (
        error instanceof Error &&
        /^(Changa pilot (unavailable|access denied)|Changa manager access denied)$/.test(
          error.message
        )
      ) {
        return { status: 'unavailable' as const };
      }
      throw error;
    }
  },
});

export const listCampaigns = query({
  args: { ...listArgs, status: changaCampaignStatusValidator },
  handler: async (ctx, args) => {
    const { access, language } = await requireLanguageManager(
      ctx,
      args.expectedClerkId,
      args.languageCode
    );
    const result = await ctx.db
      .query('changaCampaigns')
      .withIndex('by_language_status', (q) =>
        q.eq('languageCode', language).eq('status', args.status)
      )
      .order('desc')
      .paginate(boundedPage(args.paginationOpts));
    const validRows = result.page.filter((row) => validAccountingCampaign(access, row));
    const page = await Promise.all(
      validRows.map(async (row) => {
        const linkedTasks = await ctx.db
          .query('changaTasks')
          .withIndex('by_campaign_status', (q) => q.eq('campaignId', row._id))
          .take(CAMPAIGN_ACCOUNTING_LIMITS.tasks);
        return campaignCard(row, linkedTasks.length);
      })
    );
    return {
      ...result,
      page,
    };
  },
});

export const listTasks = query({
  args: { ...listArgs, status: changaTaskStatusValidator },
  handler: async (ctx, args) => {
    const { language } = await requireLanguageManager(ctx, args.expectedClerkId, args.languageCode);
    const result = await ctx.db
      .query('changaTasks')
      .withIndex('by_language_status', (q) =>
        q.eq('languageCode', language).eq('status', args.status)
      )
      .order('desc')
      .paginate(boundedPage(args.paginationOpts));
    return { ...result, page: result.page.filter(isStaffManagedTask).map(taskCard) };
  },
});

export const updateCampaign = mutation({
  args: {
    ...accountArgs,
    campaignId: v.id('changaCampaigns'),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    goalCount: v.optional(v.number()),
    defaultValidationCount: v.optional(v.union(v.number(), v.null())),
    startAt: v.optional(v.number()),
    endAt: v.optional(v.union(v.number(), v.null())),
    status: v.optional(
      v.union(
        v.literal('active'),
        v.literal('paused'),
        v.literal('completed'),
        v.literal('archived')
      )
    ),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const { access, managedLanguages } = await requireAnyManager(ctx, args.expectedClerkId);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign)) {
      throw new Error('Campaign unavailable');
    }
    if (
      !campaign.languageCode ||
      !managedLanguages.includes(campaign.languageCode as (typeof managedLanguages)[number])
    ) {
      throw new Error('Changa manager access denied');
    }
    if (campaign.status === 'archived') {
      throw new Error('Completed or archived campaigns cannot be edited');
    }
    if (campaign.status === 'completed' && args.status !== 'archived') {
      throw new Error('Completed or archived campaigns cannot be edited');
    }
    if (
      campaign.status === 'draft' &&
      args.status !== undefined &&
      args.status !== 'archived'
    ) {
      throw new Error('Activate a draft campaign before changing its availability');
    }

    const now = Date.now();
    const patch: Partial<Doc<'changaCampaigns'>> = {};
    if (args.title !== undefined) patch.title = editableText(args.title, 'Title', 200);
    if (args.description !== undefined) {
      patch.description = editableText(args.description, 'Description', 2000);
    }
    if (args.defaultValidationCount !== undefined) {
      if (args.defaultValidationCount === null) {
        patch.defaultValidationCount = undefined;
      } else {
        if (
          !Number.isSafeInteger(args.defaultValidationCount) ||
          args.defaultValidationCount < 1 ||
          args.defaultValidationCount > 100
        ) {
          throw new Error('Default review quorum must be an integer from 1 to 100');
        }
        patch.defaultValidationCount = args.defaultValidationCount;
      }
    }
    if (args.startAt !== undefined) {
      if (campaign.status !== 'draft') {
        throw new Error('Only draft campaigns can change their start time');
      }
      if (!Number.isSafeInteger(args.startAt) || args.startAt < 0 || args.startAt > 8.64e15) {
        throw new Error('Campaign start must be a valid timestamp');
      }
      patch.startAt = args.startAt;
    }
    const effectiveStartAt = patch.startAt ?? campaign.startAt;
    if (args.endAt !== undefined) {
      patch.endAt =
        args.endAt === null ? undefined : futureTimestamp(args.endAt, now, 'Campaign end');
      if (patch.endAt !== undefined && patch.endAt <= effectiveStartAt) {
        throw new Error('Campaign end must be after start');
      }
    } else if (patch.startAt !== undefined && campaign.endAt !== undefined && campaign.endAt <= effectiveStartAt) {
      throw new Error('Campaign end must be after start');
    }
    if (args.status !== undefined && campaign.status !== args.status) {
      const endAt = args.endAt === undefined ? campaign.endAt : patch.endAt;
      if (
        args.status === 'active' &&
        (effectiveStartAt > now || (endAt !== undefined && endAt <= now))
      ) {
        throw new Error('Campaign cannot resume outside its schedule');
      }
      patch.status = args.status;
    }
    if (args.goalCount !== undefined && args.goalCount !== campaign.goalCount) {
      const goal = args.goalCount;
      if (!Number.isSafeInteger(goal) || goal < 1 || goal > 1000) {
        throw new Error('Campaign goal must be an integer from 1 to 1000');
      }
      if (goal < campaign.goalCount) {
        const { occupiedSlots } = await computeCampaignAccounting(ctx, access, campaign, now);
        if (goal < occupiedSlots) {
          throw new Error(
            'Campaign goal cannot be lower than contributions and active reservations'
          );
        }
      }
      patch.goalCount = goal;
    }

    if (Object.keys(patch).length > 0) await ctx.db.patch(campaign._id, patch);
    return campaign._id;
  },
});

export const updateTask = mutation({
  args: {
    ...accountArgs,
    taskId: v.id('changaTasks'),
    priority: v.optional(changaPriorityValidator),
    expiresAt: v.optional(v.union(v.number(), v.null())),
    status: v.optional(v.union(v.literal('open'), v.literal('paused'))),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const { access, managedLanguages } = await requireAnyManager(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (
      !task ||
      !isStaffManagedTask(task) ||
      task.languageCode !== requireChangaPilotLanguage(access, task.languageCode)
    ) {
      throw new Error('Task unavailable');
    }
    if (!managedLanguages.includes(task.languageCode as (typeof managedLanguages)[number])) {
      throw new Error('Changa manager access denied');
    }
    if (task.status !== 'open' && task.status !== 'paused') {
      throw new Error('Only open and paused tasks can be edited');
    }

    const now = Date.now();
    const patch: Partial<Doc<'changaTasks'>> = {};
    if (args.priority !== undefined) patch.priority = args.priority;
    if (args.expiresAt !== undefined) {
      patch.expiresAt =
        args.expiresAt === null ? undefined : futureTimestamp(args.expiresAt, now, 'Task expiry');
    }
    if (args.status !== undefined && args.status !== task.status) {
      patch.status = args.status;
      if (args.status === 'open') {
        await requireEligibleTask(ctx, access, { ...task, ...patch }, now, false);
      }
    }

    if (Object.keys(patch).length > 0) await ctx.db.patch(task._id, patch);
    return task._id;
  },
});

export const bulkCreateTasks = mutation({
  args: {
    ...accountArgs,
    languageCode: v.string(),
    campaignId: v.optional(v.id('changaCampaigns')),
    taskType: changaTaskTypeValidator,
    prompts: v.array(v.string()),
    dialectCode: v.optional(v.string()),
    priority: v.optional(changaPriorityValidator),
    targetSubmissionCount: v.number(),
    targetValidationCount: v.number(),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const { access, language } = await requireLanguageManager(
      ctx,
      args.expectedClerkId,
      args.languageCode
    );
    requireChangaPilotTask(access, language, args.taskType);
    if (!isChangaPilotTextTaskType(args.taskType))
      throw new Error('Create guided recording prompts individually');
    assertSafeCapacity(args.targetSubmissionCount);
    if (
      !Number.isSafeInteger(args.targetValidationCount) ||
      args.targetValidationCount < 0 ||
      args.targetValidationCount > 100
    ) {
      throw new Error('Validation target must be an integer from 0 to 100');
    }
    const cleaned = args.prompts.map((item) => item.trim()).filter(Boolean);
    if (cleaned.length < 1 || cleaned.length > 50) {
      throw new Error('Provide between 1 and 50 non-empty prompts per batch');
    }
    if (cleaned.some((item) => item.length > 2000)) {
      throw new Error('Each prompt must be 2000 characters or fewer');
    }

    const now = Date.now();
    if (args.campaignId) {
      const campaign = await ctx.db.get(args.campaignId);
      const isAttachable = campaign?.status === 'active' || campaign?.status === 'draft';
      if (
        !campaign ||
        !isAttachable ||
        !validAccountingCampaign(access, campaign) ||
        (campaign.status === 'active' && campaign.startAt > now) ||
        (campaign.endAt !== undefined && campaign.endAt <= now) ||
        campaign.languageCode !== language ||
        !campaign.taskTypes.includes(args.taskType)
      ) {
        throw new Error('Task campaign does not match the configured task scope');
      }
    }

    const taskIds: Id<'changaTasks'>[] = [];
    for (const prompt of cleaned) {
      const id = await ctx.db.insert('changaTasks', {
        campaignId: args.campaignId,
        taskType: args.taskType,
        languageCode: language,
        dialectCode: args.dialectCode?.trim() || undefined,
        promptSourceText: prompt,
        priority: args.priority ?? 'normal',
        status: 'open',
        targetSubmissionCount: args.targetSubmissionCount,
        targetValidationCount: args.targetValidationCount,
        createdBy: access.account._id,
        createdAt: now,
      });
      taskIds.push(id);
    }

    return { createdCount: taskIds.length, taskIds };
  },
});

export const listCohortReviewers = query({
  args: {
    ...accountArgs,
    languageCode: v.string(),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { access, language } = await requireLanguageManager(
      ctx,
      args.expectedClerkId,
      args.languageCode
    );
    const isGlobalManager =
      access.account.role === 'admin' || access.account.role === 'moderator';
    const now = Date.now();
    const rolesToRead = [
      'language_moderator',
      'verified_expert',
      'community_reviewer',
      'trusted_contributor',
    ] as const;

    const grantRows: Doc<'changaRoleGrants'>[] = [];
    for (const role of rolesToRead) {
      const rows = await ctx.db
        .query('changaRoleGrants')
        .withIndex('by_role_status', (q) => q.eq('role', role).eq('status', 'active'))
        .take(50);
      for (const row of rows) {
        if (
          row.languageCode === language &&
          (row.expiresAt === undefined || (Number.isFinite(row.expiresAt) && row.expiresAt > now))
        ) {
          grantRows.push(row);
        }
      }
    }

    const activeGrants = (
      await Promise.all(
        grantRows.map(async (grant) => {
          const user = await ctx.db.get(grant.userId);
          if (!user || user.isGuest || !isChangaPilotSubjectAdmitted(access.policy, user.clerkId)) {
            return null;
          }
          return {
            grantId: grant._id,
            userId: user._id,
            name: user.name,
            handle: user.handle,
            role: grant.role,
            grantedAt: grant.grantedAt,
          };
        })
      )
    ).filter((item): item is NonNullable<typeof item> => item !== null);

    const searchText = args.search?.trim().toLowerCase() ?? '';
    const candidates: Array<{ userId: Id<'users'>; name: string; handle: string; role: string }> =
      [];
    if (searchText.length >= 1) {
      const users = await ctx.db.query('users').take(200);
      for (const user of users) {
        if (candidates.length >= 20) break;
        if (user.isGuest || !user.clerkId || !isChangaPilotSubjectAdmitted(access.policy, user.clerkId))
          continue;
        if (
          user.name.toLowerCase().includes(searchText) ||
          user.handle.toLowerCase().includes(searchText)
        ) {
          const existing = activeGrants.find((g) => g.userId === user._id);
          candidates.push({
            userId: user._id,
            name: user.name,
            handle: user.handle,
            role: existing?.role ?? (user.role === 'admin' || user.role === 'moderator' ? 'language_moderator' : 'contributor'),
          });
        }
      }
    }

    return {
      isGlobalManager,
      activeGrants,
      candidates,
    };
  },
});

export const listEscalatedReviews = query({
  args: {
    ...accountArgs,
    languageCode: v.string(),
    campaignId: v.optional(v.id('changaCampaigns')),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { access, language } = await requireLanguageManager(
      ctx,
      args.expectedClerkId,
      args.languageCode
    );
    const limit = Math.min(Math.max(args.limit ?? 25, 1), 50);
    const items: Array<{
      submissionId: Id<'changaSubmissions'>;
      assignmentId: Id<'changaValidationAssignments'>;
      taskId: Id<'changaTasks'>;
      campaignId?: Id<'changaCampaigns'>;
      submissionType: string;
      sourceText?: string;
      targetText?: string;
      revision: number;
      reviewRound: number;
      status: string;
      assignedTo?: Id<'users'>;
      assignedToName?: string;
      assignedAt: number;
    }> = [];

    for (const subStatus of ['submitted', 'in_validation'] as const) {
      const subs = await ctx.db
        .query('changaSubmissions')
        .withIndex('by_language_status', (q) => q.eq('languageCode', language).eq('status', subStatus))
        .order('asc')
        .take(50);
      for (const sub of subs) {
        if (items.length >= limit) break;
        if (sub.withdrawnAt !== undefined || sub.correctionSuccessorId !== undefined) continue;
        const task = await ctx.db.get(sub.taskId);
        if (!task || !isStaffManagedTask(task)) continue;
        if (args.campaignId && task.campaignId !== args.campaignId) continue;
        const revision = sub.revision ?? 1;
        const round = sub.reviewRound ?? 0;
        const assignments = await ctx.db
          .query('changaValidationAssignments')
          .withIndex('by_submission_revision_round_status', (q) =>
            q
              .eq('submissionId', sub._id)
              .eq('sourceRevision', revision)
              .eq('reviewRound', round)
          )
          .take(10);
        const active = assignments.find((a) => a.status === 'open' || a.status === 'assigned');
        if (!active) continue;
        const assignee = active.assignedTo ? await ctx.db.get(active.assignedTo) : null;
        items.push({
          submissionId: sub._id,
          assignmentId: active._id,
          taskId: task._id,
          campaignId: task.campaignId,
          submissionType: sub.submissionType,
          sourceText: sub.sourceText,
          targetText: sub.targetText,
          revision,
          reviewRound: round,
          status: active.status,
          assignedTo: active.assignedTo,
          assignedToName: assignee?.name,
          assignedAt: active.assignedAt,
        });
      }
    }

    const now = Date.now();
    const moderatorsMap = new Map<string, { userId: Id<'users'>; name: string; handle: string }>();
    const [admins, mods, langModGrants] = await Promise.all([
      ctx.db
        .query('users')
        .withIndex('by_role', (q) => q.eq('role', 'admin'))
        .take(50),
      ctx.db
        .query('users')
        .withIndex('by_role', (q) => q.eq('role', 'moderator'))
        .take(50),
      ctx.db
        .query('changaRoleGrants')
        .withIndex('by_role_status', (q) =>
          q.eq('role', 'language_moderator').eq('status', 'active')
        )
        .take(50),
    ]);
    for (const user of [...admins, ...mods]) {
      if (!user.isGuest && isChangaPilotSubjectAdmitted(access.policy, user.clerkId)) {
        moderatorsMap.set(String(user._id), {
          userId: user._id,
          name: user.name,
          handle: user.handle,
        });
      }
    }
    for (const grant of langModGrants) {
      if (
        grant.languageCode === language &&
        (grant.expiresAt === undefined || (Number.isFinite(grant.expiresAt) && grant.expiresAt > now))
      ) {
        const user = await ctx.db.get(grant.userId);
        if (user && !user.isGuest && isChangaPilotSubjectAdmitted(access.policy, user.clerkId)) {
          moderatorsMap.set(String(user._id), {
            userId: user._id,
            name: user.name,
            handle: user.handle,
          });
        }
      }
    }

    return {
      items,
      moderators: [...moderatorsMap.values()],
    };
  },
});

function submissionToExampleType(
  submissionType: Doc<'changaSubmissions'>['submissionType']
): Doc<'changaCuratedExamples'>['exampleType'] {
  switch (submissionType) {
    case 'lexicon_entry':
      return 'lexicon_entry';
    case 'phrase_translation':
    case 'sentence_translation':
      return 'parallel_text';
    default:
      return 'parallel_text';
  }
}

export const publishChallengeToMaktaba = mutation({
  args: {
    ...accountArgs,
    campaignId: v.id('changaCampaigns'),
    releaseName: v.string(),
    version: v.string(),
    releaseNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('datasetRelease');
    const { access, managedLanguages } = await requireAnyManager(ctx, args.expectedClerkId);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign)) {
      throw new Error('Challenge unavailable');
    }
    if (
      !campaign.languageCode ||
      !managedLanguages.includes(campaign.languageCode as (typeof managedLanguages)[number])
    ) {
      throw new Error('Changa manager access denied');
    }
    if (campaign.status !== 'completed') {
      throw new Error('Only completed challenges can be published to Maktaba');
    }
    if (campaign.publishedReleaseId) {
      throw new Error('This challenge already has a Maktaba dataset');
    }

    const name = editableText(args.releaseName, 'Release name', 200);
    const version = editableText(args.version, 'Version', 100);
    const existingVersion = await ctx.db
      .query('changaDatasetReleases')
      .withIndex('by_version', (q) => q.eq('version', version))
      .first();
    if (existingVersion) {
      throw new Error('A dataset release with this version already exists');
    }

    const now = Date.now();
    const releaseId = await ctx.db.insert('changaDatasetReleases', {
      name,
      version,
      languageScope: [campaign.languageCode],
      criteria: `Challenge "${campaign.title}" (${campaign._id}) accepted submissions`,
      exampleCount: 0,
      releaseNotes: args.releaseNotes?.trim().slice(0, 4000) || undefined,
      createdAt: now,
      createdBy: access.account._id,
    });

    const tasks = await ctx.db
      .query('changaTasks')
      .withIndex('by_campaign_status', (q) => q.eq('campaignId', campaign._id))
      .take(CAMPAIGN_ACCOUNTING_LIMITS.tasks + 1);
    if (tasks.length > CAMPAIGN_ACCOUNTING_LIMITS.tasks) {
      throw new Error('Challenge task budget exceeded');
    }

    let exportedCount = 0;
    let candidateCount = 0;
    let skippedCount = 0;
    let remaining = CAMPAIGN_ACCOUNTING_LIMITS.submissions;

    for (const task of tasks) {
      const [validated, curated] = await Promise.all([
        ctx.db
          .query('changaSubmissions')
          .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', 'validated'))
          .take(remaining + 1),
        ctx.db
          .query('changaSubmissions')
          .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', 'curated'))
          .take(remaining + 1),
      ]);
      const submissions = [...validated, ...curated];
      remaining -= submissions.length;
      if (remaining < 0) throw new Error('Challenge submission budget exceeded');

      for (const sub of submissions) {
        if (
          sub.withdrawnAt !== undefined ||
          sub.correctionSuccessorId !== undefined ||
          (sub.correctionCurrentId && sub.correctionCurrentId !== sub._id)
        ) {
          continue;
        }
        const rights = await getCurrentSourceRights(ctx.db, sub._id);
        if (!rights) {
          skippedCount += 1;
          continue;
        }
        const processingRun = await ctx.db
          .query('changaProcessingRuns')
          .withIndex('by_submission_status', (q) =>
            q.eq('submissionId', sub._id).eq('status', 'completed')
          )
          .first();
        if (!processingRun) {
          skippedCount += 1;
          continue;
        }

        const existingExamples = await ctx.db
          .query('changaCuratedExamples')
          .withIndex('by_sourceSubmission', (q) => q.eq('sourceSubmissionId', sub._id))
          .take(2);
        if (existingExamples.length > 1) {
          skippedCount += 1;
          continue;
        }

        let example: Doc<'changaCuratedExamples'> | null = existingExamples[0] ?? null;
        if (!example) {
          const exampleId = await ctx.db.insert('changaCuratedExamples', {
            sourceSubmissionId: sub._id,
            exampleType: submissionToExampleType(sub.submissionType),
            languageCode: sub.languageCode,
            dialectCode: sub.dialectCode,
            regionCode: sub.regionCode,
            sourceText: sub.sourceText,
            targetText: sub.targetText,
            transcriptText: sub.transcriptText,
            contextText: sub.contextNote,
            splitRecommendation: 'train',
            releaseStatus: 'candidate',
            createdAt: now,
          });
          await ctx.db.patch(sub._id, {
            status: 'curated',
            curatedExampleId: exampleId,
            updatedAt: now,
          });
          example = await ctx.db.get(exampleId);
        } else if (sub.status !== 'curated' || sub.curatedExampleId !== example._id) {
          await ctx.db.patch(sub._id, {
            status: 'curated',
            curatedExampleId: example._id,
            updatedAt: now,
          });
        }

        if (
          !example ||
          example.releaseStatus === 'retired' ||
          !matchesCurrentReleasePayload(sub, example)
        ) {
          skippedCount += 1;
          continue;
        }

        const canExportPublic =
          !rights.source.recordingMode &&
          rights.grant.scopes.includes('public_release') &&
          rights.grant.scopes.includes('commercial_use') &&
          rights.source.license !== 'internal';

        if (canExportPublic) {
          await transitionReleaseMembership(ctx.db, example, 'exported', releaseId);
          await ctx.db.patch(example._id, {
            releaseStatus: 'exported',
            datasetReleaseId: releaseId,
          });
          exportedCount += 1;
        } else {
          candidateCount += 1;
        }
      }
    }

    if (exportedCount === 0) {
      throw new Error('This challenge has no records eligible for public release');
    }
    await ctx.db.patch(campaign._id, { publishedReleaseId: releaseId });

    return {
      releaseId,
      exportedCount,
      candidateCount,
      skippedCount,
    };
  },
});
