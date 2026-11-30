import { paginationOptsValidator, type PaginationOptions } from 'convex/server';
import { v } from 'convex/values';
import type { Doc } from '../_generated/dataModel';
import { mutation, query, type QueryCtx } from '../_generated/server';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import { isCapabilityEnabled, requireCapability } from '../lib/capabilities';
import {
  isChangaPilotTextTaskType,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
} from '../lib/changaPilot';
import { computeCampaignAccounting, validAccountingCampaign } from './campaignAccounting';
import { requireEligibleTask } from './taskLifecycle';
import {
  changaCampaignStatusValidator,
  changaPriorityValidator,
  changaTaskStatusValidator,
} from './validators';

const accountArgs = { expectedClerkId: v.string() };
const listArgs = {
  ...accountArgs,
  languageCode: v.string(),
  paginationOpts: paginationOptsValidator,
};

async function requireManager(ctx: QueryCtx, expectedClerkId: string) {
  const access = await requireChangaPilotAccount(ctx, expectedClerkId);
  requireChangaPilotManager(access);
  return access;
}

function boundedPage(options: PaginationOptions) {
  if (!Number.isSafeInteger(options.numItems) || options.numItems < 1 || options.numItems > 50) {
    throw new Error('Page size must be an integer from 1 to 50');
  }
  // A reactive page can request an end cursor and grow beyond its initial size.
  return { ...options, maximumRowsRead: 100, maximumBytesRead: 1_000_000 };
}

function campaignCard(campaign: Doc<'changaCampaigns'>) {
  return {
    _id: campaign._id,
    title: campaign.title,
    description: campaign.description,
    languageCode: campaign.languageCode,
    taskTypes: campaign.taskTypes,
    goalCount: campaign.goalCount,
    startAt: campaign.startAt,
    endAt: campaign.endAt,
    status: campaign.status,
    createdAt: campaign.createdAt,
  };
}

function isStaffManagedTask(task: Doc<'changaTasks'>): boolean {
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
      const access = await requireManager(ctx, expectedClerkId);
      return {
        status: 'ready' as const,
        languages: [...access.policy.languages],
        canWrite: isCapabilityEnabled('changaIntake'),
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
    const access = await requireManager(ctx, args.expectedClerkId);
    const language = requireChangaPilotLanguage(access, args.languageCode);
    const result = await ctx.db
      .query('changaCampaigns')
      .withIndex('by_language_status', (q) =>
        q.eq('languageCode', language).eq('status', args.status)
      )
      .order('desc')
      .paginate(boundedPage(args.paginationOpts));
    return {
      ...result,
      page: result.page.filter((row) => validAccountingCampaign(access, row)).map(campaignCard),
    };
  },
});

export const listTasks = query({
  args: { ...listArgs, status: changaTaskStatusValidator },
  handler: async (ctx, args) => {
    const access = await requireManager(ctx, args.expectedClerkId);
    const language = requireChangaPilotLanguage(access, args.languageCode);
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
    endAt: v.optional(v.union(v.number(), v.null())),
    status: v.optional(v.union(v.literal('active'), v.literal('paused'))),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireManager(ctx, args.expectedClerkId);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign)) {
      throw new Error('Campaign unavailable');
    }
    if (campaign.status === 'archived' || campaign.status === 'completed') {
      throw new Error('Completed or archived campaigns cannot be edited');
    }
    if (campaign.status === 'draft' && args.status !== undefined) {
      throw new Error('Activate a draft campaign before changing its availability');
    }

    const now = Date.now();
    const patch: Partial<Doc<'changaCampaigns'>> = {};
    if (args.title !== undefined) patch.title = editableText(args.title, 'Title', 200);
    if (args.description !== undefined) {
      patch.description = editableText(args.description, 'Description', 2000);
    }
    if (args.endAt !== undefined) {
      patch.endAt =
        args.endAt === null ? undefined : futureTimestamp(args.endAt, now, 'Campaign end');
      if (patch.endAt !== undefined && patch.endAt <= campaign.startAt) {
        throw new Error('Campaign end must be after start');
      }
    }
    if (args.status !== undefined && campaign.status !== args.status) {
      const endAt = args.endAt === undefined ? campaign.endAt : patch.endAt;
      if (
        args.status === 'active' &&
        (campaign.startAt > now || (endAt !== undefined && endAt <= now))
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
    const access = await requireManager(ctx, args.expectedClerkId);
    const task = await ctx.db.get(args.taskId);
    if (
      !task ||
      !isStaffManagedTask(task) ||
      task.languageCode !== requireChangaPilotLanguage(access, task.languageCode)
    ) {
      throw new Error('Task unavailable');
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
