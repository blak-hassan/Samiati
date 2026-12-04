import { internalMutation, mutation, query } from '../_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { requireCapability } from '../lib/capabilities';
import {
  isChangaPilotSubjectAdmitted,
  isChangaPilotTextTaskType,
  listChangaManagedLanguages,
  normalizeChangaPilotLanguage,
  requireChangaLanguageManager,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  type ChangaPilotAccess,
  type ChangaPilotLanguage,
  type ChangaPilotTextTaskType,
} from '../lib/changaPilot';
import {
  changaCampaignStatusValidator,
  changaRewardProfileValidator,
  changaTaskTypeValidator,
} from './validators';
import {
  CAMPAIGN_ACCOUNTING_LIMITS,
  computeCampaignAccounting,
  validAccountingCampaign,
} from './campaignAccounting';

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

function validateDefaultValidationCount(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 1 || value > 100)
    throw new Error('Default review quorum must be an integer from 1 to 100');
  return value;
}

function validateSuggestedDurationDays(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 1 || value > 365)
    throw new Error('Suggested duration must be an integer from 1 to 365 days');
  return value;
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
    const now = Date.now();
    return rows
      .filter(
        (campaign) =>
          validCampaign(access, campaign) &&
          (campaign.endAt === undefined || campaign.endAt > now) &&
          (!language || campaign.languageCode === language)
      )
      .slice(0, limit);
  },
});

export const listCompletedCampaigns = query({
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
    const now = Date.now();
    const [completedRows, activeRows] = await Promise.all([
      language
        ? ctx.db
            .query('changaCampaigns')
            .withIndex('by_language_status', (q) =>
              q.eq('languageCode', language).eq('status', 'completed')
            )
            .order('desc')
            .take(WINDOW)
        : ctx.db
            .query('changaCampaigns')
            .withIndex('by_status', (q) => q.eq('status', 'completed'))
            .order('desc')
            .take(WINDOW),
      language
        ? ctx.db
            .query('changaCampaigns')
            .withIndex('by_language_status_endAt', (q) =>
              q
                .eq('languageCode', language)
                .eq('status', 'active')
                .gt('endAt', undefined)
                .lte('endAt', now)
            )
            .order('desc')
            .take(50)
        : ctx.db
            .query('changaCampaigns')
            .withIndex('by_status', (q) => q.eq('status', 'active'))
            .order('desc')
            .take(WINDOW),
    ]);
    const expiredActive = activeRows.filter(
      (campaign) => campaign.endAt !== undefined && campaign.endAt <= now
    );
    const merged = new Map<string, Doc<'changaCampaigns'>>();
    for (const campaign of [...completedRows, ...expiredActive]) {
      if (
        validCampaign(access, campaign) &&
        (!language || campaign.languageCode === language)
      ) {
        merged.set(String(campaign._id), campaign);
      }
    }
    return [...merged.values()]
      .sort((a, b) => (b.endAt ?? b.createdAt) - (a.endAt ?? a.createdAt))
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
    defaultValidationCount: v.optional(v.number()),
    rewardProfile: v.optional(changaRewardProfileValidator),
    startAt: v.optional(v.number()),
    endAt: v.optional(v.number()),
    status: v.optional(changaCampaignStatusValidator),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const managedLanguages = await listChangaManagedLanguages(ctx, access);
    if (managedLanguages.length === 0) throw new Error('Changa manager access denied');
    if (args.status !== undefined && args.status !== 'draft')
      throw new Error('New campaigns must be drafts');
    const title = requiredText(args.title, 'Title', 200);
    const description = requiredText(args.description, 'Description', 2000);
    const scope = validateScope(access, args.languageCode, args.taskTypes);
    if (!managedLanguages.includes(scope.languageCode))
      throw new Error('Changa manager access denied');
    validateGoal(args.goalCount);
    const defaultValidationCount = validateDefaultValidationCount(args.defaultValidationCount);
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
      defaultValidationCount,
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
    suggestedDurationDays: v.optional(v.number()),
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
    const suggestedDurationDays = validateSuggestedDurationDays(args.suggestedDurationDays);
    const rationale = optionalNote(args.rationale);
    const createdAt = Date.now();
    return ctx.db.insert('changaCampaignProposals', {
      title,
      description,
      ...scope,
      goalCount: args.goalCount,
      suggestedDurationDays,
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
    const managedLanguages = await listChangaManagedLanguages(ctx, access);
    const isGlobalManager = access.account.role === 'admin' || access.account.role === 'moderator';
    const manager = managedLanguages.length > 0;
    const limit = boundedLimit(args.limit, manager ? 50 : 20);
    const status = args.status ?? 'pending';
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
          validStoredScope(access, proposal) &&
          (isGlobalManager
            ? true
            : manager
              ? (proposal.languageCode !== undefined &&
                  managedLanguages.includes(proposal.languageCode as ChangaPilotLanguage)) ||
                proposal.proposedBy === access.account._id
              : proposal.proposedBy === access.account._id)
      )
      .slice(0, limit);
  },
});

export const reviewCampaignProposal = mutation({
  args: {
    proposalId: v.id('changaCampaignProposals'),
    decision: v.union(v.literal('approved'), v.literal('adapted'), v.literal('rejected')),
    reviewNote: v.optional(v.string()),
    adaptedDraft: v.optional(
      v.object({
        title: v.optional(v.string()),
        description: v.optional(v.string()),
        goalCount: v.optional(v.number()),
        defaultValidationCount: v.optional(v.number()),
        durationDays: v.optional(v.number()),
      })
    ),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const managedLanguages = await listChangaManagedLanguages(ctx, access);
    if (managedLanguages.length === 0) throw new Error('Changa manager access denied');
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
    if (
      !proposal.languageCode ||
      !managedLanguages.includes(proposal.languageCode as ChangaPilotLanguage)
    )
      throw new Error('Changa manager access denied');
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
    let createdCampaignId: Id<'changaCampaigns'> | undefined;
    if (args.decision === 'approved' || (args.decision === 'adapted' && args.adaptedDraft)) {
      const draftTitle =
        args.adaptedDraft?.title !== undefined
          ? requiredText(args.adaptedDraft.title, 'Title', 200)
          : proposal.title;
      const draftDescription =
        args.adaptedDraft?.description !== undefined
          ? requiredText(args.adaptedDraft.description, 'Description', 2000)
          : proposal.description;
      const draftGoal = args.adaptedDraft?.goalCount ?? proposal.goalCount;
      validateGoal(draftGoal);
      const draftQuorum = validateDefaultValidationCount(
        args.adaptedDraft?.defaultValidationCount
      );
      const durationDays = validateSuggestedDurationDays(
        args.adaptedDraft?.durationDays ?? proposal.suggestedDurationDays
      );
      const endAt =
        durationDays !== undefined ? reviewedAt + durationDays * 24 * 60 * 60 * 1000 : undefined;
      validateTimes(reviewedAt, endAt);
      createdCampaignId = await ctx.db.insert('changaCampaigns', {
        title: draftTitle,
        description: draftDescription,
        languageCode: proposal.languageCode,
        taskTypes: proposal.taskTypes as ChangaPilotTextTaskType[],
        goalCount: draftGoal,
        currentCount: 0,
        defaultValidationCount: draftQuorum,
        startAt: reviewedAt,
        endAt,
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
      ...(createdCampaignId ? { createdCampaignId } : {}),
    });

    // Notify proposer if they have not paused Changa notifications.
    const proposer = await ctx.db.get(proposal.proposedBy);
    if (
      proposer &&
      proposer._id !== access.account._id &&
      !proposer.notificationPreferences?.pauseAll &&
      proposer.notificationPreferences?.changa !== false
    ) {
      const decisionLabel =
        args.decision === 'approved'
          ? 'approved as a draft challenge'
          : args.decision === 'adapted'
            ? createdCampaignId
              ? 'adapted into a draft challenge'
              : 'adapted by moderators'
            : 'not selected for now';
      await ctx.db.insert('notifications', {
        userId: proposer._id,
        type: 'challenge',
        title: `Challenge proposal ${args.decision === 'rejected' ? 'reviewed' : args.decision}`,
        message: `Your challenge idea "${proposal.title}" was ${decisionLabel}.${note ? ` Note: ${note}` : ''}`,
        time: reviewedAt,
        isRead: false,
        targetScreen: 'CHANGA_CAMPAIGNS',
        metadata: {
          proposalId: args.proposalId,
          decision: args.decision,
          campaignId: createdCampaignId,
        },
      });
    }
    return args.proposalId;
  },
});

function requiredStoredText(value: string, maximum: number): boolean {
  return value.trim().length > 0 && value.trim() === value && value.length <= maximum;
}

export const activateCampaign = mutation({
  args: {
    campaignId: v.id('changaCampaigns'),
    notifySpeakers: v.optional(v.boolean()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const managedLanguages = await listChangaManagedLanguages(ctx, access);
    if (managedLanguages.length === 0) throw new Error('Changa manager access denied');
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign))
      throw new Error('Campaign activation unavailable');
    if (
      !campaign.languageCode ||
      !managedLanguages.includes(campaign.languageCode as ChangaPilotLanguage)
    )
      throw new Error('Changa manager access denied');
    const now = Date.now();
    if (campaign.status === 'active') return args.campaignId;
    if (campaign.status !== 'draft') throw new Error('Only draft campaigns can be activated');
    if (campaign.startAt > now)
      throw new Error('Campaign cannot be activated before its start time');
    if (campaign.endAt !== undefined && campaign.endAt <= now)
      throw new Error('Campaign cannot be activated after its end time');
    await ctx.db.patch(args.campaignId, { status: 'active' });

    if (args.notifySpeakers) {
      const targetLang = campaign.languageCode;
      const users = await ctx.db.query('users').take(200);
      let sent = 0;
      for (const user of users) {
        if (sent >= 100) break;
        if (
          user._id === access.account._id ||
          user.isGuest ||
          !user.clerkId ||
          !isChangaPilotSubjectAdmitted(access.policy, user.clerkId) ||
          user.notificationPreferences?.pauseAll ||
          user.notificationPreferences?.changa === false
        ) {
          continue;
        }
        const speaksLanguage = (user.languages ?? []).some((entry) => {
          const normalized = normalizeChangaPilotLanguage(entry.id);
          return normalized === targetLang;
        });
        if (!speaksLanguage) continue;
        await ctx.db.insert('notifications', {
          userId: user._id,
          type: 'challenge',
          title: `New challenge: ${campaign.title}`,
          message: `Help reach ${campaign.goalCount} accepted contributions in "${campaign.title}".`,
          time: now,
          isRead: false,
          targetScreen: 'CHANGA_CAMPAIGNS',
          metadata: {
            campaignId: campaign._id,
            languageCode: targetLang,
          },
        });
        sent += 1;
      }
    }
    return args.campaignId;
  },
});

export const inviteUserToChallenge = mutation({
  args: {
    campaignId: v.id('changaCampaigns'),
    targetUserId: v.id('users'),
    role: v.optional(v.union(v.literal('contributor'), v.literal('reviewer'))),
    message: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign) || !campaign.languageCode) {
      throw new Error('Challenge unavailable');
    }
    const language = campaign.languageCode as ChangaPilotLanguage;
    if (campaign.status !== 'active' || args.role === 'reviewer') {
      await requireChangaLanguageManager(ctx, access, language);
    }
    if (args.targetUserId === access.account._id) {
      throw new Error('You cannot invite yourself to a challenge');
    }
    const target = await ctx.db.get(args.targetUserId);
    if (
      !target ||
      target.isGuest ||
      !target.clerkId ||
      !isChangaPilotSubjectAdmitted(access.policy, target.clerkId)
    ) {
      throw new Error('Invited member is unavailable');
    }
    const note = optionalNote(args.message);
    const now = Date.now();
    let grantedReviewer = false;

    if (args.role === 'reviewer') {
      const existing = await ctx.db
        .query('changaRoleGrants')
        .withIndex('by_user_language', (q) =>
          q.eq('userId', target._id).eq('languageCode', language)
        )
        .take(51);
      const alreadyReviewer = existing.some(
        (grant) =>
          grant.status === 'active' &&
          (grant.expiresAt === undefined || grant.expiresAt > now) &&
          ['community_reviewer', 'verified_expert', 'language_moderator'].includes(grant.role)
      );
      if (!alreadyReviewer && existing.length < 50) {
        await Promise.all(
          existing
            .filter((grant) => grant.status === 'active')
            .map((grant) => ctx.db.patch(grant._id, { status: 'revoked' }))
        );
        await ctx.db.insert('changaRoleGrants', {
          userId: target._id,
          languageCode: language,
          role: 'community_reviewer',
          grantedBy: access.account._id,
          status: 'active',
          grantedAt: now,
        });
        grantedReviewer = true;
      }
    }

    const canNotify =
      !target.notificationPreferences?.pauseAll && target.notificationPreferences?.changa !== false;
    if (canNotify) {
      const inviter = await ctx.db.get(access.account._id);
      const inviterName = inviter?.name ?? 'A Samiati member';
      const roleCopy = args.role === 'reviewer' ? 'as a reviewer' : 'to contribute';
      await ctx.db.insert('notifications', {
        userId: target._id,
        type: 'challenge',
        title: `Challenge invite: ${campaign.title}`,
        message: `${inviterName} invited you ${roleCopy} in "${campaign.title}".${note ? ` "${note}"` : ''}`,
        time: now,
        isRead: false,
        targetScreen: 'CHANGA_CAMPAIGNS',
        metadata: {
          campaignId: campaign._id,
          languageCode: language,
          inviterId: access.account._id,
          role: args.role ?? 'contributor',
        },
      });
    }

    return {
      invited: true as const,
      notified: canNotify,
      grantedReviewer,
    };
  },
});

export const getCampaignLeaderboard = query({
  args: { campaignId: v.id('changaCampaigns'), limit: v.optional(v.number()) },
  handler: async () => {
    throw new Error('Campaign leaderboard unavailable: private attribution is not approved');
  },
});

export const listChallengeContributors = query({
  args: {
    campaignId: v.id('changaCampaigns'),
    limit: v.optional(v.number()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const limit = boundedLimit(args.limit, 20);
    const campaign = await ctx.db.get(args.campaignId);
    if (!campaign || !validAccountingCampaign(access, campaign))
      throw new Error('Challenge contributors unavailable');
    if (campaign.status !== 'active' && campaign.status !== 'completed') {
      await requireChangaLanguageManager(ctx, access, campaign.languageCode);
    }

    const tasks = await ctx.db
      .query('changaTasks')
      .withIndex('by_campaign_status', (q) => q.eq('campaignId', campaign._id))
      .take(CAMPAIGN_ACCOUNTING_LIMITS.tasks + 1);
    if (tasks.length > CAMPAIGN_ACCOUNTING_LIMITS.tasks) {
      throw new Error('Challenge task budget exceeded');
    }

    const totals = new Map<
      Id<'users'>,
      { acceptedCount: number; submittedCount: number }
    >();
    let remainingSubmissions = CAMPAIGN_ACCOUNTING_LIMITS.submissions;
    for (const task of tasks) {
      if (remainingSubmissions <= 0) break;
      const rows = await ctx.db
        .query('changaSubmissions')
        .withIndex('by_task_status', (q) => q.eq('taskId', task._id))
        .take(remainingSubmissions);
      remainingSubmissions -= rows.length;
      for (const row of rows) {
        if (
          !row.userId ||
          row.status === 'draft' ||
          row.status === 'withdrawn' ||
          row.withdrawnAt !== undefined ||
          row.correctionSuccessorId !== undefined
        ) {
          continue;
        }
        const entry = totals.get(row.userId) ?? { acceptedCount: 0, submittedCount: 0 };
        entry.submittedCount += 1;
        if (row.status === 'validated' || row.status === 'curated') {
          entry.acceptedCount += 1;
        }
        totals.set(row.userId, entry);
      }
    }

    const rankedIds = [...totals.entries()].sort(
      ([, a], [, b]) =>
        b.acceptedCount - a.acceptedCount || b.submittedCount - a.submittedCount
    );
    const myIndex = rankedIds.findIndex(([userId]) => userId === access.account._id);
    const publicRows: Array<{
      rank: number;
      userId: Id<'users'>;
      name: string;
      handle: string;
      avatar: string;
      acceptedCount: number;
      submittedCount: number;
      isCurrentUser: boolean;
    }> = [];

    for (let index = 0; index < rankedIds.length && publicRows.length < limit; index++) {
      const [userId, counts] = rankedIds[index];
      const user = await ctx.db.get(userId);
      if (!user || user.isGuest) continue;
      if (user.profileVisible === false || user.showChanga === false) continue;
      publicRows.push({
        rank: index + 1,
        userId,
        name: user.name,
        handle: user.handle,
        avatar: user.avatar,
        acceptedCount: counts.acceptedCount,
        submittedCount: counts.submittedCount,
        isCurrentUser: userId === access.account._id,
      });
    }

    return {
      totalContributors: rankedIds.length,
      myRank: myIndex >= 0 ? myIndex + 1 : null,
      contributors: publicRows,
    };
  },
});

export const completeExpiredCampaigns = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const active = await ctx.db
      .query('changaCampaigns')
      .withIndex('by_status', (q) => q.eq('status', 'active'))
      .take(WINDOW);
    let completed = 0;
    for (const campaign of active) {
      if (campaign.endAt !== undefined && campaign.endAt <= now) {
        await ctx.db.patch(campaign._id, { status: 'completed' });
        completed += 1;
      }
    }
    return completed;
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
    if (campaign.status !== 'active') {
      await requireChangaLanguageManager(ctx, access, campaign.languageCode);
    }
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
      goalCount: campaign.goalCount,
      awaitingReview: progress.inReviewCount + progress.needsFixCount,
      myAcceptedCount: progress.myAcceptedCount,
      endAt: campaign.endAt ?? null,
      publishedReleaseId: campaign.publishedReleaseId ?? null,
    };
  },
});

export type CampaignId = Id<'changaCampaigns'>;
