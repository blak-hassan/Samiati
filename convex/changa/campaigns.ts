import { mutation, query } from '../_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { requireCapability } from '../lib/capabilities';
import {
  isChangaPilotTextTaskType,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
  type ChangaPilotAccess,
  type ChangaPilotLanguage,
  type ChangaPilotTextTaskType,
} from '../lib/changaPilot';
import {
  changaCampaignStatusValidator,
  changaRewardProfileValidator,
  changaTaskTypeValidator,
} from './validators';
import { computeCampaignAccounting, validAccountingCampaign } from './campaignAccounting';

const WINDOW = 200;
const MAX_DATE = 8.64e15;

function boundedLimit(value: number | undefined, fallback: number): number {
  const limit = value ?? fallback;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new Error('Campaign limit must be an integer from 1 to 100');
  return limit;
}

function requiredText(value: string, field: string, maximum: number): string {
  const trimmed = value.trim();
  if (!trimmed || value.length > maximum)
    throw new Error(`${field} must be nonblank and at most ${maximum} characters`);
  return trimmed;
}

function optionalNote(value: string | undefined): string | undefined {
  if (value !== undefined && value.length > 2000)
    throw new Error('Note must be at most 2000 characters');
  if (value === undefined || !value.trim()) return undefined;
  return requiredText(value, 'Note', 2000);
}

function safeTimestamp(value: number, field: string): number {
  if (
    !Number.isFinite(value) ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_DATE ||
    Number.isNaN(new Date(value).getTime())
  ) {
    throw new Error(`${field} must be a valid JavaScript date timestamp`);
  }
  return value;
}

function validateScope(
  access: ChangaPilotAccess,
  languageCode: unknown,
  taskTypes: readonly unknown[]
): {
  languageCode: ChangaPilotLanguage;
  taskTypes: ChangaPilotTextTaskType[];
} {
  const language = requireChangaPilotLanguage(access, languageCode);
  if (
    !Array.isArray(taskTypes) ||
    taskTypes.length < 1 ||
    taskTypes.length > 3 ||
    new Set(taskTypes).size !== taskTypes.length ||
    taskTypes.some((type) => !isChangaPilotTextTaskType(type))
  ) {
    throw new Error('Campaign task types must be one to three unique supported text types');
  }
  return { languageCode: language, taskTypes: taskTypes as ChangaPilotTextTaskType[] };
}

function validateGoal(goalCount: number): void {
  if (!Number.isSafeInteger(goalCount) || goalCount < 1 || goalCount > 1000)
    throw new Error('Campaign goal must be an integer from 1 to 1000');
}

function validReward(reward: Doc<'changaCampaigns'>['rewardProfile']): boolean {
  if (!reward) return true;
  return (
    [reward.baseXp, reward.bonusXp, reward.validationXp].every(
      (value) =>
        value === undefined || (Number.isSafeInteger(value) && value >= 0 && value <= 10000)
    ) &&
    [reward.scarceLanguageMultiplier, reward.streakMultiplier].every(
      (value) => value === undefined || (Number.isFinite(value) && value >= 1 && value <= 10)
    )
  );
}

function validateReward(reward: Doc<'changaCampaigns'>['rewardProfile']): void {
  if (!validReward(reward))
    throw new Error(
      'Campaign rewards require integer XP from 0 to 10000 and multipliers from 1 to 10'
    );
}

function validateTimes(startAt: number, endAt: number | undefined): void {
  safeTimestamp(startAt, 'Campaign start');
  if (endAt !== undefined) {
    safeTimestamp(endAt, 'Campaign end');
    if (endAt <= startAt) throw new Error('Campaign end must be after start');
  }
}

function validStoredScope(
  access: ChangaPilotAccess,
  row: { languageCode?: string; taskTypes: readonly unknown[] }
): boolean {
  if (
    typeof row.languageCode !== 'string' ||
    !access.policy.languages.has(row.languageCode as ChangaPilotLanguage)
  )
    return false;
  return (
    row.taskTypes.length >= 1 &&
    row.taskTypes.length <= 3 &&
    new Set(row.taskTypes).size === row.taskTypes.length &&
    row.taskTypes.every(isChangaPilotTextTaskType)
  );
}

function validCampaign(access: ChangaPilotAccess, campaign: Doc<'changaCampaigns'>): boolean {
  return (
    validStoredScope(access, campaign) &&
    requiredStoredText(campaign.title, 200) &&
    requiredStoredText(campaign.description, 2000) &&
    validReward(campaign.rewardProfile) &&
    Number.isSafeInteger(campaign.goalCount) &&
    campaign.goalCount >= 1 &&
    campaign.goalCount <= 1000 &&
    Number.isSafeInteger(campaign.currentCount) &&
    campaign.currentCount >= 0 &&
    safeStoredTime(campaign.startAt) &&
    (campaign.endAt === undefined ||
      (safeStoredTime(campaign.endAt) && campaign.endAt > campaign.startAt))
  );
}

function safeStoredTime(value: number): boolean {
  return (
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_DATE &&
    !Number.isNaN(new Date(value).getTime())
  );
}

function tooMany(rows: readonly unknown[]): void {
  if (rows.length > WINDOW) throw new Error('Campaign result window exceeds 200 rows');
}

export const listActiveCampaigns = query({
  args: {
    languageCode: v.optional(v.string()),
    limit: v.optional(v.number()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const limit = boundedLimit(args.limit, 20);
    const language =
      args.languageCode === undefined
        ? undefined
        : requireChangaPilotLanguage(access, args.languageCode);
    const rows = language
      ? await ctx.db
          .query('changaCampaigns')
          .withIndex('by_language_status', (q) =>
            q.eq('languageCode', language).eq('status', 'active')
          )
          .order('desc')
          .take(WINDOW + 1)
      : await ctx.db
          .query('changaCampaigns')
          .withIndex('by_status', (q) => q.eq('status', 'active'))
          .order('desc')
          .take(WINDOW + 1);
    tooMany(rows);
    return rows
      .filter(
        (campaign) =>
          validCampaign(access, campaign) && (!language || campaign.languageCode === language)
      )
      .slice(0, limit);
  },
});

export const createCampaign = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    languageCode: v.optional(v.string()),
    taskTypes: v.array(changaTaskTypeValidator),
    goalCount: v.number(),
    rewardProfile: v.optional(changaRewardProfileValidator),
    startAt: v.optional(v.number()),
    endAt: v.optional(v.number()),
    status: v.optional(changaCampaignStatusValidator),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotManager(access);
    if (args.status !== undefined && args.status !== 'draft')
      throw new Error('New campaigns must be drafts');
    const title = requiredText(args.title, 'Title', 200);
    const description = requiredText(args.description, 'Description', 2000);
    const scope = validateScope(access, args.languageCode, args.taskTypes);
    validateGoal(args.goalCount);
    validateReward(args.rewardProfile);
    const createdAt = Date.now();
    const startAt =
      args.startAt === undefined ? createdAt : safeTimestamp(args.startAt, 'Campaign start');
    validateTimes(startAt, args.endAt);
    return ctx.db.insert('changaCampaigns', {
      title,
      description,
      ...scope,
      goalCount: args.goalCount,
      currentCount: 0,
      rewardProfile: args.rewardProfile,
      startAt,
      endAt: args.endAt,
      status: 'draft',
      createdBy: access.account._id,
      createdAt,
    });
  },
});

export const submitCampaignProposal = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    languageCode: v.optional(v.string()),
    taskTypes: v.array(changaTaskTypeValidator),
    goalCount: v.number(),
    rationale: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const title = requiredText(args.title, 'Title', 200);
    const description = requiredText(args.description, 'Description', 2000);
    const scope = validateScope(access, args.languageCode, args.taskTypes);
    validateGoal(args.goalCount);
    const rationale = optionalNote(args.rationale);
    const createdAt = Date.now();
    return ctx.db.insert('changaCampaignProposals', {
      title,
      description,
      ...scope,
      goalCount: args.goalCount,
      rationale,
      status: 'pending',
      proposedBy: access.account._id,
      createdAt,
    });
  },
});

export const listCampaignProposals = query({
  args: {
    status: v.optional(
      v.union(
        v.literal('pending'),
        v.literal('approved'),
        v.literal('adapted'),
        v.literal('rejected')
      )
    ),
    limit: v.optional(v.number()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const limit = boundedLimit(
      args.limit,
      access.account.role === 'admin' || access.account.role === 'moderator' ? 50 : 20
    );
    const status = args.status ?? 'pending';
    const manager = access.account.role === 'admin' || access.account.role === 'moderator';
    const rows = manager
      ? await ctx.db
          .query('changaCampaignProposals')
          .withIndex('by_status', (q) => q.eq('status', status))
          .order('desc')
          .take(WINDOW + 1)
      : await ctx.db
          .query('changaCampaignProposals')
          .withIndex('by_proposedBy', (q) => q.eq('proposedBy', access.account._id))
          .order('desc')
          .take(WINDOW + 1);
    tooMany(rows);
    return rows
      .filter(
        (proposal) =>
          proposal.status === status &&
          (manager
            ? validStoredScope(access, proposal)
            : proposal.proposedBy === access.account._id && validStoredScope(access, proposal))
      )
      .slice(0, limit);
  },
});

export const reviewCampaignProposal = mutation({
  args: {
    proposalId: v.id('changaCampaignProposals'),
    decision: v.union(v.literal('approved'), v.literal('adapted'), v.literal('rejected')),
    reviewNote: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotManager(access);
    const note = optionalNote(args.reviewNote);
    const proposal = await ctx.db.get(args.proposalId);
    if (!proposal) throw new Error('Campaign proposal not found');
    if (
      !validStoredScope(access, proposal) ||
      !Number.isSafeInteger(proposal.goalCount) ||
      proposal.goalCount < 1 ||
      proposal.goalCount > 1000 ||
      !requiredStoredText(proposal.title, 200) ||
      !requiredStoredText(proposal.description, 2000) ||
      (proposal.rationale !== undefined && !requiredStoredText(proposal.rationale, 2000))
    )
      throw new Error('Campaign proposal scope or fields are unavailable');
    if (proposal.status !== 'pending') {
      if (
        proposal.status === args.decision &&
        proposal.reviewedBy === access.account._id &&
        proposal.reviewNote === note
      )
        return args.proposalId;
      throw new Error('This proposal has already been reviewed');
    }
    const reviewedAt = Date.now();
    if (args.decision === 'approved') {
      await ctx.db.insert('changaCampaigns', {
        title: proposal.title,
        description: proposal.description,
        languageCode: proposal.languageCode,
        taskTypes: proposal.taskTypes as ChangaPilotTextTaskType[],
        goalCount: proposal.goalCount,
        currentCount: 0,
        startAt: reviewedAt,
        status: 'draft',
        createdBy: access.account._id,
        createdAt: reviewedAt,
      });
    }
    await ctx.db.patch(args.proposalId, {
      status: args.decision,
      reviewedBy: access.account._id,
      reviewedAt,
      reviewNote: note,
    });
    return args.proposalId;
  },
});

function requiredStoredText(value: string, maximum: number): boolean {
  return value.trim().length > 0 && value.trim() === value && value.length <= maximum;
}

export const activateCampaign = mutation({
  args: {
    campaignId: v.id('changaCampaigns'),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotManager(access);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign))
      throw new Error('Campaign activation unavailable');
    const now = Date.now();
    if (campaign.status === 'active') return args.campaignId;
    if (campaign.status !== 'draft') throw new Error('Only draft campaigns can be activated');
    if (campaign.startAt > now)
      throw new Error('Campaign cannot be activated before its start time');
    if (campaign.endAt !== undefined && campaign.endAt <= now)
      throw new Error('Campaign cannot be activated after its end time');
    await ctx.db.patch(args.campaignId, { status: 'active' });
    return args.campaignId;
  },
});

export const getCampaignLeaderboard = query({
  args: { campaignId: v.id('changaCampaigns'), limit: v.optional(v.number()) },
  handler: async () => {
    throw new Error('Campaign leaderboard unavailable: private attribution is not approved');
  },
});

export const getCampaignProgress = query({
  args: {
    campaignId: v.id('changaCampaigns'),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign))
      throw new Error('Campaign progress unavailable');
    if (campaign.status !== 'active') requireChangaPilotManager(access);
    const asOf = Date.now();
    return {
      campaignId: campaign._id,
      goalCount: campaign.goalCount,
      languageCode: campaign.languageCode,
      taskTypes: campaign.taskTypes,
      status: campaign.status,
      startAt: campaign.startAt,
      endAt: campaign.endAt ?? null,
      ...(await computeCampaignAccounting(ctx, access, campaign, asOf)),
    };
  },
});

export const listRecentCampaignOutcomes = query({
  args: { expectedClerkId: v.string(), languageCode: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const language = requireChangaPilotLanguage(access, args.languageCode);
    const now = Date.now();
    const [completed, expired] = await Promise.all([
      ctx.db
        .query('changaCampaigns')
        .withIndex('by_language_status', (q) =>
          q.eq('languageCode', language).eq('status', 'completed')
        )
        .order('desc')
        .take(8),
      ctx.db
        .query('changaCampaigns')
        .withIndex('by_language_status_endAt', (q) =>
          q
            .eq('languageCode', language)
            .eq('status', 'active')
            .gt('endAt', undefined)
            .lte('endAt', now)
        )
        .order('desc')
        .take(8),
    ]);
    return [...completed, ...expired]
      .filter((campaign) => validAccountingCampaign(access, campaign) && campaign.startAt <= now)
      .sort((a, b) => (b.endAt ?? b.createdAt) - (a.endAt ?? a.createdAt))
      .slice(0, 4)
      .map(({ _id, title }) => ({ _id, title }));
  },
});

export const getCampaignOutcome = query({
  args: { expectedClerkId: v.string(), campaignId: v.id('changaCampaigns') },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const campaign = await ctx.db.get(args.campaignId);
    const now = Date.now();
    if (
      !campaign ||
      !validAccountingCampaign(access, campaign) ||
      campaign.startAt > now ||
      (campaign.status !== 'completed' &&
        !(campaign.status === 'active' && campaign.endAt !== undefined && campaign.endAt <= now))
    )
      return null;
    const progress = await computeCampaignAccounting(ctx, access, campaign, now);
    return {
      acceptedCount: progress.acceptedCount,
      contributionCount: progress.contributionCount,
      awaitingReview: progress.inReviewCount + progress.needsFixCount,
      myAcceptedCount: progress.myAcceptedCount,
    };
  },
});

export type CampaignId = Id<'changaCampaigns'>;
