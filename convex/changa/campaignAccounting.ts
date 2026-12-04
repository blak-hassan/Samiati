import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import {
  isChangaPilotTextTaskType,
  normalizeChangaPilotLanguage,
  type ChangaPilotAccess,
  type ChangaPilotLanguage,
} from '../lib/changaPilot';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import { isTextOnlyTaskTemplate } from './taskLifecycle';
import { currentRevision, currentRound } from './reviewPolicy';

export const CAMPAIGN_ACCOUNTING_BASIS = 'changa-campaign-current-v1' as const;
export const CAMPAIGN_ACCOUNTING_LIMITS = {
  tasks: 100,
  submissions: 2000,
  claims: 2000,
  templates: 100,
  correctionEdges: 50,
} as const;

type AccountingCtx = QueryCtx | MutationCtx;
type Task = Doc<'changaTasks'>;
type Submission = Doc<'changaSubmissions'>;
type Claim = Doc<'changaTaskClaims'>;

function fail(detail: string): never {
  throw new Error(`Campaign accounting history is ${detail}`);
}

function safeTimestamp(value: number): boolean {
  return (
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 8.64e15 &&
    Number.isFinite(value) &&
    !Number.isNaN(new Date(value).getTime())
  );
}

function validateLineages(rows: Submission[]): Map<string, Submission> {
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  const groups = new Map<string, Submission[]>();
  for (const row of rows) {
    const rootKey = String(row.correctionRootId ?? row._id);
    const group = groups.get(rootKey) ?? [];
    group.push(row);
    groups.set(rootKey, group);
  }
  const leaves = new Map<string, Submission>();
  for (const [rootKey, group] of groups) {
    if (group.length - 1 > CAMPAIGN_ACCOUNTING_LIMITS.correctionEdges)
      fail('over the correction lineage limit');
    const root = byId.get(rootKey);
    if (
      !root ||
      !root.userId ||
      root.correctionPredecessorId !== undefined ||
      (root.correctionDepth !== undefined && root.correctionDepth !== 0)
    )
      fail('ambiguous');
    const children = new Map<string, Submission[]>();
    for (const row of group) {
      if (
        !row.userId ||
        row.userId !== root.userId ||
        row.taskId !== root.taskId ||
        (row !== root && row.correctionRootId !== root._id) ||
        (row === root && row.correctionRootId !== undefined && row.correctionRootId !== root._id)
      )
        fail('ambiguous');
      currentRevision(row);
      currentRound(row);
      if (row.correctionPredecessorId !== undefined) {
        const parent = byId.get(String(row.correctionPredecessorId));
        if (
          !parent ||
          parent.correctionSuccessorId !== row._id ||
          currentRevision(row) !== currentRevision(parent) + 1 ||
          !sourceIsWithdrawn(parent) ||
          row.status === 'draft' ||
          row.correctionDepth !== (parent.correctionDepth ?? 0) + 1
        )
          fail('ambiguous');
        const linked = children.get(String(parent._id)) ?? [];
        linked.push(row);
        children.set(String(parent._id), linked);
      } else if (row !== root) fail('ambiguous');
    }
    let leaf = root;
    const seen = new Set<string>();
    while (true) {
      const key = String(leaf._id);
      if (seen.has(key)) fail('ambiguous');
      seen.add(key);
      const next = children.get(key) ?? [];
      if (
        next.length > 1 ||
        (leaf.correctionSuccessorId !== undefined && next.length !== 1) ||
        (leaf.correctionSuccessorId === undefined && next.length !== 0)
      )
        fail('ambiguous');
      if (!next.length) break;
      if (leaf.correctionSuccessorId !== next[0]._id) fail('ambiguous');
      leaf = next[0];
    }
    if (
      seen.size !== group.length ||
      (group.length > 1 && root.correctionCurrentId !== leaf._id) ||
      (group.length === 1 &&
        root.correctionCurrentId !== undefined &&
        root.correctionCurrentId !== root._id)
    )
      fail('ambiguous');
    leaves.set(rootKey, leaf);
  }
  return leaves;
}

function sourceIsWithdrawn(row: Submission): boolean {
  return row.status === 'withdrawn' || row.withdrawnAt !== undefined;
}

function goalStatus(row: Submission): boolean {
  return ['submitted', 'in_validation', 'needs_fix', 'validated', 'curated'].includes(row.status);
}

async function readRows<T>(
  query: { take(count: number): Promise<T[]> },
  remaining: number,
  label: string
): Promise<T[]> {
  const rows = await query.take(remaining + 1);
  if (rows.length > remaining) fail(`over the ${label} budget`);
  return rows;
}

export async function computeCampaignAccounting(
  ctx: AccountingCtx,
  access: ChangaPilotAccess,
  campaign: Doc<'changaCampaigns'>,
  asOf: number
) {
  const tasks = await ctx.db
    .query('changaTasks')
    .withIndex('by_campaign_status', (q) => q.eq('campaignId', campaign._id))
    .take(CAMPAIGN_ACCOUNTING_LIMITS.tasks + 1);
  if (tasks.length > CAMPAIGN_ACCOUNTING_LIMITS.tasks) fail('over the task budget');

  const templates = new Map<string, Doc<'changaTaskTemplates'> | null>();
  const histories: Array<{ task: Task; sources: Submission[]; claims: Claim[] }> = [];
  let submissionRowsRemaining = CAMPAIGN_ACCOUNTING_LIMITS.submissions;
  let claimRowsRemaining = CAMPAIGN_ACCOUNTING_LIMITS.claims;
  for (const task of tasks) {
    if (
      !isChangaPilotTextTaskType(task.taskType) ||
      normalizeChangaPilotLanguage(task.languageCode) !== task.languageCode ||
      !access.policy.languages.has(task.languageCode as ChangaPilotLanguage) ||
      !campaign.taskTypes.includes(task.taskType) ||
      campaign.languageCode !== task.languageCode ||
      task.domain === AI_CORRECTION_DOMAIN ||
      task.promptAudioAssetId !== undefined ||
      task.promptFields?.some((field) => field.inputType === 'audio') ||
      !Number.isSafeInteger(task.targetSubmissionCount) ||
      task.targetSubmissionCount < 1 ||
      task.targetSubmissionCount > 100 ||
      !Number.isSafeInteger(task.targetValidationCount) ||
      task.targetValidationCount < 0 ||
      task.targetValidationCount > 100 ||
      (task.expiresAt !== undefined && (!Number.isFinite(task.expiresAt) || task.expiresAt < 0))
    )
      fail('incompatible with the campaign scope');
    if (task.templateId !== undefined) {
      const templateId = String(task.templateId);
      if (!templates.has(templateId)) {
        if (templates.size >= CAMPAIGN_ACCOUNTING_LIMITS.templates)
          fail('over the template lookup budget');
        templates.set(task.templateId, await ctx.db.get(task.templateId));
      }
      const template = templates.get(templateId);
      if (
        !template ||
        template.taskType !== task.taskType ||
        (task.templateVersion !== undefined && task.templateVersion !== template.templateVersion) ||
        !isTextOnlyTaskTemplate(template)
      )
        fail('incompatible with the text task contract');
    } else if (task.templateVersion !== undefined) fail('missing a task template');

    const sources = await readRows(
      ctx.db
        .query('changaSubmissions')
        .withIndex('by_task_status', (q) => q.eq('taskId', task._id)),
      submissionRowsRemaining,
      'campaign submission'
    );
    submissionRowsRemaining -= sources.length;
    const claims = await readRows(
      ctx.db.query('changaTaskClaims').withIndex('by_task_status', (q) => q.eq('taskId', task._id)),
      claimRowsRemaining,
      'campaign claim'
    );
    claimRowsRemaining -= claims.length;
    histories.push({ task, sources, claims });
  }

  const counts = {
    contributionCount: 0,
    acceptedCount: 0,
    myAcceptedCount: 0,
    inReviewCount: 0,
    needsFixCount: 0,
    rejectedCount: 0,
    draftCount: 0,
    goalContributionCount: 0,
    liveReservationCount: 0,
  };
  for (const { task, sources, claims } of histories) {
    const sourceById = new Map(sources.map((row) => [String(row._id), row]));
    const claimById = new Map(claims.map((row) => [String(row._id), row]));
    const leaves = validateLineages(sources);
    const reverseClaims = new Map<string, Claim[]>();
    const seenLiveClaims = new Set<string>();
    for (const claim of claims) {
      if (claim.taskId !== task._id || !safeTimestamp(claim.claimedAt)) fail('ambiguous');
      if (
        claim.status === 'active' &&
        (!safeTimestamp(claim.expiresAt) ||
          (claim.expiresAt > asOf &&
            (claim.claimedAt > asOf || claim.expiresAt <= claim.claimedAt)))
      )
        fail('ambiguous');
      if (claim.submissionId !== undefined) {
        const sourceId = String(claim.submissionId);
        const linked = reverseClaims.get(sourceId) ?? [];
        linked.push(claim);
        reverseClaims.set(sourceId, linked);
      }
      if (claim.status === 'active' && claim.expiresAt > asOf) {
        const uniqueKey = `${String(claim.userId)}:${String(claim.taskId)}`;
        if (seenLiveClaims.has(uniqueKey)) fail('ambiguous');
        seenLiveClaims.add(uniqueKey);
      }
    }
    for (const source of sources) {
      if (source.taskClaimId === undefined) continue;
      const claimKey = String(source.taskClaimId);
      const claim = claimById.get(claimKey);
      if (!claim || claim.taskId !== task._id || claim.userId !== source.userId) fail('ambiguous');
      if (claim.submissionId === source._id) {
        const reverse = reverseClaims.get(String(source._id)) ?? [];
        if (reverse.length !== 1 || reverse[0]._id !== claim._id) fail('ambiguous');
        continue;
      }
      // The accepted correction flow transfers the one submitted claim to the
      // current successor and leaves predecessor taskClaimId fields intact.
      const lineageLeaf = leaves.get(String(source.correctionRootId ?? source._id));
      const leafReverse = lineageLeaf ? (reverseClaims.get(String(lineageLeaf._id)) ?? []) : [];
      if (
        !sourceIsWithdrawn(source) ||
        !lineageLeaf ||
        claim.submissionId !== lineageLeaf._id ||
        lineageLeaf.taskClaimId !== claim._id ||
        leafReverse.length !== 1 ||
        leafReverse[0]._id !== claim._id
      )
        fail('ambiguous');
    }
    const linkedClaims = new Set<string>();
    const countedGoalSources = new Set<string>();
    const currentRows = [...leaves.values()];
    for (const row of sources) {
      if (
        row.taskId !== task._id ||
        row.submissionType !== task.taskType ||
        row.languageCode !== task.languageCode ||
        row.transcriptText !== undefined
      )
        fail('incompatible with the task scope');
      if (!sourceIsWithdrawn(row) && !row.correctionPredecessorId && row.status === 'draft') {
        counts.draftCount++;
      }
    }
    for (const row of currentRows) {
      if (sourceIsWithdrawn(row) || row.status === 'draft') continue;
      counts.contributionCount++;
      if (row.status === 'validated' || row.status === 'curated') {
        counts.acceptedCount++;
        if (row.userId === access.account._id) counts.myAcceptedCount++;
      }
      if (row.status === 'submitted' || row.status === 'in_validation') counts.inReviewCount++;
      if (row.status === 'needs_fix') counts.needsFixCount++;
      if (row.status === 'rejected') counts.rejectedCount++;
      if (goalStatus(row)) {
        counts.goalContributionCount++;
        countedGoalSources.add(String(row._id));
      }
      const reverse = reverseClaims.get(String(row._id)) ?? [];
      if (row.taskClaimId !== undefined) {
        const claimKey = String(row.taskClaimId);
        const claim = claimById.get(claimKey);
        if (
          !claim ||
          claim.taskId !== task._id ||
          claim.userId !== row.userId ||
          claim.submissionId !== row._id ||
          reverse.length !== 1 ||
          reverse[0]._id !== claim._id
        )
          fail('ambiguous');
        linkedClaims.add(claimKey);
      } else if (reverse.length > 1 || (reverse.length === 1 && reverse[0].userId !== row.userId))
        fail('ambiguous');
      else if (reverse.length === 1) linkedClaims.add(String(reverse[0]._id));
    }
    for (const row of sources.filter(
      (candidate) => candidate.status === 'draft' && !sourceIsWithdrawn(candidate)
    )) {
      const reverse = reverseClaims.get(String(row._id)) ?? [];
      if (row.taskClaimId !== undefined) {
        const claimKey = String(row.taskClaimId);
        const claim = claimById.get(claimKey);
        if (
          !claim ||
          claim.taskId !== task._id ||
          claim.userId !== row.userId ||
          claim.submissionId !== row._id ||
          reverse.length !== 1 ||
          reverse[0]._id !== claim._id
        )
          fail('ambiguous');
        linkedClaims.add(claimKey);
      } else if (reverse.length === 1 && reverse[0].userId === row.userId) {
        linkedClaims.add(String(reverse[0]._id));
      } else fail('ambiguous');
    }
    for (const claim of claims) {
      if (claim.submissionId === undefined) continue;
      const source = sourceById.get(String(claim.submissionId));
      if (!source) fail('ambiguous');
      if (source.taskId !== task._id || source.userId !== claim.userId) fail('ambiguous');
      const reverse = reverseClaims.get(String(source._id)) ?? [];
      if (reverse.length !== 1) fail('ambiguous');
      if (source.taskClaimId !== undefined && source.taskClaimId !== claim._id) fail('ambiguous');
      if (sourceIsWithdrawn(source) || source.status === 'rejected') continue;
      if (claim.status === 'submitted' && source.status === 'draft') fail('ambiguous');
      if ((source.status === 'draft' || goalStatus(source)) && !linkedClaims.has(String(claim._id)))
        fail('ambiguous');
      if (
        ![
          'draft',
          'submitted',
          'in_validation',
          'needs_fix',
          'validated',
          'curated',
          'rejected',
          'withdrawn',
        ].includes(source.status)
      )
        fail('ambiguous');
    }
    for (const claim of claims) {
      if (claim.status === 'active' && claim.expiresAt > asOf) {
        if (claim.submissionId === undefined) counts.liveReservationCount++;
        else if (countedGoalSources.has(String(claim.submissionId))) {
          // The live lease is already represented by submitted goal work.
        } else {
          const source = sourceById.get(String(claim.submissionId));
          if (!source || sourceIsWithdrawn(source) || source.status === 'rejected') continue;
          counts.liveReservationCount++;
        }
      } else if (claim.status === 'submitted' && claim.submissionId === undefined)
        fail('ambiguous');
    }
  }
  const occupiedSlots = counts.goalContributionCount + counts.liveReservationCount;
  return {
    metricBasis: CAMPAIGN_ACCOUNTING_BASIS,
    complete: true as const,
    asOf,
    definitions: {
      contributionCount:
        'current nonwithdrawn nondraft logical contribution leaves, including rejected leaves, counted once per correction lineage',
      goalContributionCount:
        'current submitted, in_validation, needs_fix, validated, or curated logical leaves; rejected and withdrawn work do not occupy goal slots',
      liveReservationCount:
        'distinct unexpired active claims not already represented by goal-counted submitted work; live linked drafts consume their claim only',
      occupiedSlots:
        'goalContributionCount plus liveReservationCount; a collection-capacity measure, not quality, reward, consent, rights, or release eligibility',
      draftCount:
        'ordinary nonwithdrawn task drafts, excluding correction drafts and not counted as contributions',
    },
    limits: CAMPAIGN_ACCOUNTING_LIMITS,
    taskCount: tasks.length,
    ...counts,
    occupiedSlots,
    remainingGoalSlots: Math.max(0, campaign.goalCount - occupiedSlots),
    acceptedPercent: Math.min(100, Math.round((counts.acceptedCount / campaign.goalCount) * 100)),
    remainingAcceptedCount: Math.max(0, campaign.goalCount - counts.acceptedCount),
    acceptedGoalReached: counts.acceptedCount >= campaign.goalCount,
    defaultValidationCount: campaign.defaultValidationCount ?? null,
    publishedReleaseId: campaign.publishedReleaseId ?? null,
    overGoal: occupiedSlots > campaign.goalCount,
    ...campaignAllocationState(campaign, occupiedSlots, asOf),
  };
}

export type CampaignAllocationReason = 'open' | 'campaign_not_active' | 'goal_reached';

export function campaignAllocationState(
  campaign: Doc<'changaCampaigns'>,
  occupiedSlots: number,
  asOf: number
): { allocationOpen: boolean; allocationReason: CampaignAllocationReason } {
  const active = campaign.status === 'active';
  const withinWindow =
    campaign.startAt <= asOf && (campaign.endAt === undefined || campaign.endAt > asOf);
  if (!active || !withinWindow)
    return { allocationOpen: false, allocationReason: 'campaign_not_active' };
  if (occupiedSlots >= campaign.goalCount)
    return { allocationOpen: false, allocationReason: 'goal_reached' };
  return { allocationOpen: true, allocationReason: 'open' };
}

export function validAccountingCampaign(
  access: ChangaPilotAccess,
  campaign: Doc<'changaCampaigns'>
): boolean {
  const language = normalizeChangaPilotLanguage(campaign.languageCode);
  const reward = campaign.rewardProfile;
  const validReward =
    !reward ||
    ([reward.baseXp, reward.bonusXp, reward.validationXp].every(
      (value) =>
        value === undefined || (Number.isSafeInteger(value) && value >= 0 && value <= 10000)
    ) &&
      [reward.scarceLanguageMultiplier, reward.streakMultiplier].every(
        (value) => value === undefined || (Number.isFinite(value) && value >= 1 && value <= 10)
      ));
  const validTime = (value: number) =>
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 8.64e15 &&
    !Number.isNaN(new Date(value).getTime());
  return (
    language !== null &&
    campaign.languageCode === language &&
    access.policy.languages.has(language) &&
    campaign.taskTypes.length >= 1 &&
    campaign.taskTypes.length <= 3 &&
    new Set(campaign.taskTypes).size === campaign.taskTypes.length &&
    campaign.taskTypes.every(isChangaPilotTextTaskType) &&
    campaign.title.trim().length > 0 &&
    campaign.title.trim() === campaign.title &&
    campaign.title.length <= 200 &&
    campaign.description.trim().length > 0 &&
    campaign.description.trim() === campaign.description &&
    campaign.description.length <= 2000 &&
    validReward &&
    Number.isSafeInteger(campaign.goalCount) &&
    campaign.goalCount >= 1 &&
    campaign.goalCount <= 1000 &&
    validTime(campaign.startAt) &&
    (campaign.endAt === undefined ||
      (validTime(campaign.endAt) && campaign.endAt > campaign.startAt))
  );
}

export async function requireCampaignClaimCapacity(
  ctx: MutationCtx,
  access: ChangaPilotAccess,
  task: Doc<'changaTasks'>,
  now: number
): Promise<void> {
  if (!task.campaignId) return;
  const campaign = await ctx.db.get(task.campaignId);
  if (!campaign || !validAccountingCampaign(access, campaign))
    throw new Error("This task's campaign is no longer available");
  if (
    campaign.status !== 'active' ||
    campaign.startAt > now ||
    (campaign.endAt !== undefined && campaign.endAt <= now)
  )
    throw new Error("This task's campaign is not accepting new work");
  const accounting = await computeCampaignAccounting(ctx, access, campaign, now);
  if (accounting.occupiedSlots >= campaign.goalCount)
    throw new Error('This campaign has reached its collection goal');
}

export type CampaignAccountingId = Id<'changaCampaigns'>;
