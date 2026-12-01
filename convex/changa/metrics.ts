import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import {
  isChangaPilotTextTaskType,
  normalizeChangaPilotLanguage,
  type ChangaPilotAccess,
  type ChangaPilotLanguage,
} from '../lib/changaPilot';
import { currentRevision, currentRound, isWithdrawn, voteFamily } from './reviewPolicy';
import { buildTrustScore, computeStreakDays } from './statsUtils';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import { isTextOnlyTaskTemplate } from './taskLifecycle';

export const METRIC_BASIS = 'changa-pilot-current-v1';
export const TRUST_SCORE_FORMULA_VERSION = 'pilot-heuristic-v1';
export const OWNER_LIMIT = 1000;
export const REVIEWER_LIMIT = 200;
export const SOURCE_LOOKUP_LIMIT = 200;
export const DECISION_PER_SOURCE_LIMIT = 200;
export const DECISION_TOTAL_LIMIT = 2000;
export const LANGUAGE_CATEGORY_LIMIT = 1000;

type MetricsCtx = QueryCtx | MutationCtx;
type Submission = Doc<'changaSubmissions'>;

function overflow(name: string): never {
  throw new Error(`Changa metrics ${name} exceeds the supported limit`);
}

function finiteTimestamp(value: number | undefined, now: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= now;
}

export function textSubmission(row: Submission, access: ChangaPilotAccess): boolean {
  const normalizedLanguage = normalizeChangaPilotLanguage(row.languageCode);
  return (
    isChangaPilotTextTaskType(row.submissionType) &&
    normalizedLanguage !== null &&
    normalizedLanguage === row.languageCode &&
    access.policy.languages.has(normalizedLanguage as ChangaPilotLanguage) &&
    row.transcriptText === undefined
  );
}

export function currentMetricSource(row: Submission): boolean {
  return (
    !isWithdrawn(row) &&
    row.status !== 'draft' &&
    row.correctionSuccessorId === undefined &&
    (row.correctionCurrentId === undefined || row.correctionCurrentId === row._id)
  );
}

export async function metricTextTask(
  ctx: MetricsCtx,
  access: ChangaPilotAccess,
  task: Doc<'changaTasks'> | null,
  templates: Map<string, Doc<'changaTaskTemplates'> | null>,
  templateLimit: number
): Promise<boolean> {
  if (
    !task ||
    !isChangaPilotTextTaskType(task.taskType) ||
    normalizeChangaPilotLanguage(task.languageCode) !== task.languageCode ||
    !access.policy.languages.has(task.languageCode as ChangaPilotLanguage) ||
    task.domain === AI_CORRECTION_DOMAIN ||
    task.promptAudioAssetId ||
    task.promptFields?.some((field) => field.inputType === 'audio')
  )
    return false;
  if (!task.templateId) return true;
  if (!templates.has(task.templateId)) {
    if (templates.size >= templateLimit) overflow('template lookups');
    templates.set(task.templateId, await ctx.db.get(task.templateId));
  }
  const template = templates.get(task.templateId);
  // Pausing new intake does not erase historical text activity. Compatibility
  // and version, rather than current isActive, define this record metric.
  return (
    !!template &&
    template.taskType === task.taskType &&
    (task.templateVersion === undefined || task.templateVersion === template.templateVersion) &&
    isTextOnlyTaskTemplate(template)
  );
}

function validateLineages(rows: Submission[], ownerId: Id<'users'>): Map<string, Submission> {
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  const roots = new Map<string, Submission[]>();
  for (const row of rows) {
    const rootKey = String(row.correctionRootId ?? row._id);
    const group = roots.get(rootKey) ?? [];
    group.push(row);
    roots.set(rootKey, group);
  }
  const current = new Map<string, Submission>();
  for (const [rootKey, group] of roots) {
    if (group.length - 1 > 50) overflow('correction lineage');
    const root = byId.get(rootKey);
    if (
      !root ||
      root.userId !== ownerId ||
      root.taskId !== group[0].taskId ||
      root.correctionPredecessorId !== undefined ||
      (root.correctionDepth !== undefined && root.correctionDepth !== 0)
    )
      throw new Error('Changa metrics correction lineage is ambiguous');
    const children = new Map<string, Submission[]>();
    for (const row of group) {
      if (
        row.userId !== ownerId ||
        row.taskId !== root.taskId ||
        (row !== root && row.correctionRootId !== root._id) ||
        (row === root && row.correctionRootId !== undefined && row.correctionRootId !== root._id)
      )
        throw new Error('Changa metrics correction lineage is ambiguous');
      if (row.correctionPredecessorId) {
        const parent = byId.get(String(row.correctionPredecessorId));
        if (
          !parent ||
          parent.correctionSuccessorId !== row._id ||
          currentRevision(row) !== currentRevision(parent) + 1 ||
          row.correctionDepth !== (parent.correctionDepth ?? 0) + 1
        )
          throw new Error('Changa metrics correction lineage is ambiguous');
        const list = children.get(String(parent._id)) ?? [];
        list.push(row);
        children.set(String(parent._id), list);
      }
    }
    let leaf = root;
    const seen = new Set<string>();
    while (true) {
      if (seen.has(String(leaf._id)))
        throw new Error('Changa metrics correction lineage is ambiguous');
      seen.add(String(leaf._id));
      const next = children.get(String(leaf._id)) ?? [];
      if (
        next.length > 1 ||
        (leaf.correctionSuccessorId && next.length !== 1) ||
        (!leaf.correctionSuccessorId && next.length)
      )
        throw new Error('Changa metrics correction lineage is ambiguous');
      if (!next.length) break;
      if (leaf.correctionSuccessorId !== next[0]._id)
        throw new Error('Changa metrics correction lineage is ambiguous');
      leaf = next[0];
    }
    if (
      seen.size !== group.length ||
      (group.length > 1 && root.correctionCurrentId !== leaf._id) ||
      (group.length === 1 &&
        root.correctionCurrentId !== undefined &&
        root.correctionCurrentId !== root._id)
    )
      throw new Error('Changa metrics correction lineage is ambiguous');
    current.set(String(leaf._id), leaf);
  }
  return current;
}

async function boundedRows<T>(
  query: { take(count: number): Promise<T[]> },
  limit: number,
  label: string
): Promise<T[]> {
  const rows = await query.take(limit + 1);
  if (rows.length > limit) overflow(label);
  return rows;
}

export async function computeOwnerMetrics(
  ctx: MetricsCtx,
  access: ChangaPilotAccess,
  ownerId: Id<'users'>
) {
  const now = Date.now();
  const [history, reviewerVotes] = await Promise.all([
    boundedRows(
      ctx.db.query('changaSubmissions').withIndex('by_user_status', (q) => q.eq('userId', ownerId)),
      OWNER_LIMIT,
      'owned source rows'
    ),
    boundedRows(
      ctx.db
        .query('changaValidationVotes')
        .withIndex('by_validator', (q) => q.eq('validatorId', ownerId)),
      REVIEWER_LIMIT,
      'reviewer votes'
    ),
  ]);
  const currentById = validateLineages(history, ownerId);
  const taskIds = [...new Set(history.map((row) => String(row.taskId)))];
  if (taskIds.length > OWNER_LIMIT) overflow('task lookups');
  const tasks = new Map<string, Doc<'changaTasks'> | null>();
  const ownerTemplates = new Map<string, Doc<'changaTaskTemplates'> | null>();
  for (const id of taskIds) {
    const task = await ctx.db.get(id as Id<'changaTasks'>);
    tasks.set(
      id,
      (await metricTextTask(ctx, access, task, ownerTemplates, OWNER_LIMIT)) ? task : null
    );
  }
  const eligibleCurrent = [...currentById.values()].filter((row) => {
    if (!currentMetricSource(row) || !textSubmission(row, access)) return false;
    const task = tasks.get(String(row.taskId));
    return (
      !!task &&
      task.languageCode === row.languageCode &&
      task.taskType === row.submissionType &&
      isChangaPilotTextTaskType(task.taskType)
    );
  });
  const counts = {
    contributionCount: eligibleCurrent.length,
    acceptedCount: 0,
    draftCount: 0,
    inReviewCount: 0,
    needsFixCount: 0,
    rejectedCount: 0,
    reviewedContributionCount: 0,
  };
  const timestamps: number[] = [];
  const languageCounts: Record<string, number> = {};
  const acceptedByLanguage: Record<string, number> = {};
  let timingComplete = true;
  for (const row of history) {
    if (isWithdrawn(row) || !textSubmission(row, access)) continue;
    const task = tasks.get(String(row.taskId));
    if (!task || task.languageCode !== row.languageCode || task.taskType !== row.submissionType)
      continue;
    if (row.status === 'draft' && !row.correctionPredecessorId) counts.draftCount++;
  }
  for (const row of eligibleCurrent) {
    if (row.status === 'validated' || row.status === 'curated') {
      counts.acceptedCount++;
      acceptedByLanguage[row.languageCode] = (acceptedByLanguage[row.languageCode] ?? 0) + 1;
    }
    if (row.status === 'needs_fix') counts.needsFixCount++;
    if (row.status === 'rejected') counts.rejectedCount++;
    if (['submitted', 'in_validation'].includes(row.status)) counts.inReviewCount++;
    if (['validated', 'curated', 'rejected', 'needs_fix'].includes(row.status))
      counts.reviewedContributionCount++;
    languageCounts[row.languageCode] = (languageCounts[row.languageCode] ?? 0) + 1;
    const stamp = finiteTimestamp(row.submittedAt, now) ? row.submittedAt : undefined;
    if (stamp !== undefined) {
      timestamps.push(stamp);
    } else timingComplete = false;
  }

  let sourceLookups = 0;
  let decisionRowsTotal = 0;
  const decisionCache = new Map<string, Doc<'changaDecisions'>[]>();
  const sourceCache = new Map<string, Submission | null>();
  const reviewerTaskCache = new Map<string, Doc<'changaTasks'> | null>();
  const reviewerTemplates = new Map<string, Doc<'changaTaskTemplates'> | null>();
  const reviewGroups = new Map<
    string,
    {
      vote: (typeof reviewerVotes)[number];
      source: Submission;
      family: NonNullable<ReturnType<typeof voteFamily>>;
    }
  >();
  const duplicateKeys = new Set<string>();
  for (const vote of reviewerVotes) {
    if (
      vote.validatorId !== ownerId ||
      vote.sourceRevision === undefined ||
      vote.reviewRound === undefined
    )
      continue;
    const sourceKey = String(vote.submissionId);
    if (!sourceCache.has(sourceKey)) {
      if (++sourceLookups > SOURCE_LOOKUP_LIMIT) overflow('reviewed source lookups');
      sourceCache.set(sourceKey, await ctx.db.get(vote.submissionId));
    }
    const source = sourceCache.get(sourceKey);
    if (
      !source ||
      !source.userId ||
      !currentMetricSource(source) ||
      !textSubmission(source, access) ||
      currentRevision(source) !== vote.sourceRevision ||
      currentRound(source) !== vote.reviewRound ||
      source.userId === ownerId
    )
      continue;
    const taskKey = String(source.taskId);
    if (!reviewerTaskCache.has(taskKey)) {
      const task = await ctx.db.get(source.taskId);
      reviewerTaskCache.set(
        taskKey,
        (await metricTextTask(ctx, access, task, reviewerTemplates, SOURCE_LOOKUP_LIMIT))
          ? task
          : null
      );
    }
    const sourceTask = reviewerTaskCache.get(taskKey);
    if (
      !sourceTask ||
      sourceTask.languageCode !== source.languageCode ||
      sourceTask.taskType !== source.submissionType
    )
      continue;
    const family = voteFamily(vote.vote);
    if (!family) continue;
    const key = `${vote.submissionId}:${vote.sourceRevision}:${vote.reviewRound}`;
    if (reviewGroups.has(key)) {
      duplicateKeys.add(key);
      continue;
    }
    reviewGroups.set(key, { vote, source, family });
  }
  let reviewAgreementSampleSize = 0;
  let agreement = 0;
  let acceptedVotes = 0;
  let eligibleVoteCount = 0;
  for (const [key, entry] of reviewGroups) {
    if (duplicateKeys.has(key)) continue;
    eligibleVoteCount++;
    if (entry.family === 'accept') acceptedVotes++;
    if (!decisionCache.has(String(entry.source._id))) {
      const remaining = DECISION_TOTAL_LIMIT - decisionRowsTotal;
      const readLimit = Math.min(DECISION_PER_SOURCE_LIMIT, remaining);
      const docs = await ctx.db
        .query('changaDecisions')
        .withIndex('by_submission_revision_round', (q) =>
          q
            .eq('submissionId', entry.source._id)
            .eq('sourceRevision', entry.vote.sourceRevision!)
            .eq('reviewRound', entry.vote.reviewRound!)
        )
        .take(readLimit + 1);
      decisionRowsTotal += docs.length;
      if (docs.length > readLimit)
        overflow(
          remaining < DECISION_PER_SOURCE_LIMIT
            ? 'total decision evidence'
            : 'current decision evidence'
        );
      if (docs.length > DECISION_PER_SOURCE_LIMIT) overflow('current decision evidence');
      decisionCache.set(String(entry.source._id), docs);
    }
    const finals = decisionCache
      .get(String(entry.source._id))!
      .filter(
        (row) =>
          row.sourceRevision === entry.vote.sourceRevision &&
          row.reviewRound === entry.vote.reviewRound &&
          ['accepted', 'rejected', 'needs_fix'].includes(row.decision) &&
          (row.resolution === undefined || row.resolution === row.decision)
      );
    const finalKinds = new Set(finals.map((row) => row.decision));
    if (finals.length !== 1 || finalKinds.size !== 1) continue;
    const terminal = [...finalKinds][0];
    const sourceMatchesDecision =
      (terminal === 'accepted' && ['validated', 'curated'].includes(entry.source.status)) ||
      (terminal === 'rejected' && entry.source.status === 'rejected') ||
      (terminal === 'needs_fix' && entry.source.status === 'needs_fix');
    if (!sourceMatchesDecision) continue;
    if (terminal === 'accepted' || terminal === 'rejected' || terminal === 'needs_fix') {
      reviewAgreementSampleSize++;
      if (
        (terminal === 'accepted' && entry.family === 'accept') ||
        (terminal === 'rejected' && entry.family === 'reject') ||
        (terminal === 'needs_fix' && entry.family === 'minor_fix')
      )
        agreement++;
    }
  }
  const acceptRate = counts.reviewedContributionCount
    ? counts.acceptedCount / counts.reviewedContributionCount
    : 0;
  const reviewAgreementRate = reviewAgreementSampleSize ? agreement / reviewAgreementSampleSize : 0;
  const reviewAcceptVoteRate = eligibleVoteCount ? acceptedVotes / eligibleVoteCount : 0;
  const timingAvailable = eligibleCurrent.length > 0 && timingComplete;
  const lastActiveAt = timingAvailable && timestamps.length ? Math.max(...timestamps) : null;
  const topLanguages = Object.entries(languageCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([language]) => language);
  const validationCount = eligibleVoteCount;
  return {
    ...counts,
    acceptedByLanguage,
    validationCount,
    acceptRate,
    reviewAgreementRate,
    reviewAcceptVoteRate,
    reviewAgreementSampleSize,
    trustScore: buildTrustScore({
      contributionCount: counts.contributionCount,
      validationCount,
      acceptRate,
      reviewAgreementRate,
    }),
    streakDays: timingAvailable ? computeStreakDays(timestamps, now) : 0,
    lastActiveAt,
    lastActiveDate: lastActiveAt === null ? null : new Date(lastActiveAt).toISOString(),
    topLanguages,
    complete: true as const,
    metricBasis: METRIC_BASIS,
    denominators: {
      validationCount: {
        numerator: eligibleVoteCount,
        denominator: 1,
        definition:
          'eligible current tagged reviewer vote rows after actor/source/revision/round, supported text scope, self-review, and duplicate exclusions',
      },
      acceptRate: {
        numerator: counts.acceptedCount,
        denominator: counts.reviewedContributionCount,
        definition:
          'current validated or curated logical contributions / current accepted, rejected, or needs_fix logical contributions',
      },
      reviewAcceptVoteRate: {
        numerator: acceptedVotes,
        denominator: eligibleVoteCount,
        definition:
          'eligible current tagged reviewer votes in accept family / eligible current tagged reviewer votes',
      },
      reviewAgreementRate: {
        numerator: agreement,
        denominator: reviewAgreementSampleSize,
        definition:
          'eligible votes matching one immutable current terminal outcome / eligible votes with an unambiguous terminal outcome',
      },
    },
    trustScoreFormulaVersion: TRUST_SCORE_FORMULA_VERSION,
    definitions: {
      contributionCount:
        'submitted supported text contributions counted once at the current nonwithdrawn correction lineage leaf; drafts and withdrawn/superseded records excluded',
      acceptedCount: 'current logical contributions in validated or curated status',
      draftCount:
        'ordinary nonwithdrawn supported text task drafts; correction drafts are not separate contribution records',
      inReviewCount: 'current logical contributions in submitted or in_validation status',
      needsFixCount: 'current logical contributions in needs_fix status',
      rejectedCount: 'current logical contributions in rejected status',
      reviewedContributionCount:
        'current logical contributions in validated, curated, rejected, or needs_fix status',
      validationCount:
        'eligible current tagged reviewer votes after duplicate and unsupported evidence exclusions',
      lastActiveAt:
        'maximum finite nonnegative submittedAt timestamp no later than the query time among counted current logical contributions; null unless every counted contribution has valid timing',
      streakDays:
        'consecutive UTC activity days from those same valid submittedAt timestamps, ending today or yesterday; zero unless every counted contribution has valid timing',
      topLanguages:
        'up to five language codes ranked by those same counted current logical contributions',
      badges: 'empty because this backend has no award provenance source',
    },
    limits: {
      ownedRows: OWNER_LIMIT,
      ownerTaskLookups: OWNER_LIMIT,
      reviewerVotes: REVIEWER_LIMIT,
      reviewedSourceLookups: SOURCE_LOOKUP_LIMIT,
      reviewerTaskLookups: SOURCE_LOOKUP_LIMIT,
      ownerTemplateLookups: OWNER_LIMIT,
      reviewerTemplateLookups: SOURCE_LOOKUP_LIMIT,
      decisionsPerSource: DECISION_PER_SOURCE_LIMIT,
      decisionRowsTotal: DECISION_TOTAL_LIMIT,
      correctionEdges: 50,
      accountLookupRows: 2,
    },
    timingAvailable,
    badges: [] as string[],
  };
}

export function cacheFields(metrics: Awaited<ReturnType<typeof computeOwnerMetrics>>) {
  return {
    contributionCount: metrics.contributionCount,
    validationCount: metrics.validationCount,
    acceptRate: metrics.acceptRate,
    reviewAgreementRate: metrics.reviewAgreementRate,
    trustScore: metrics.trustScore,
    streakDays: metrics.streakDays,
    lastActiveDate: metrics.lastActiveDate ?? undefined,
    topLanguages: metrics.topLanguages,
  };
}
