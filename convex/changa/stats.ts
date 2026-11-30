import { mutation, query } from '../_generated/server';
import { v } from 'convex/values';
import type { Doc } from '../_generated/dataModel';
import { requireCapability } from '../lib/capabilities';
import {
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
  isChangaPilotTextTaskType,
} from '../lib/changaPilot';
import {
  cacheFields,
  computeOwnerMetrics,
  LANGUAGE_CATEGORY_LIMIT,
  METRIC_BASIS,
  OWNER_LIMIT,
  metricTextTask,
  currentMetricSource,
  textSubmission,
} from './metrics';

type StatsDoc = Doc<'changaUserStats'>;

export const getUserContributionStats = query({
  args: { userId: v.optional(v.id('users')), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    if (args.userId !== undefined && args.userId !== access.account._id)
      throw new Error('Changa metrics only expose the authenticated owner');
    const metrics = await computeOwnerMetrics(ctx, access, access.account._id);
    return { userId: access.account._id, ...metrics };
  },
});

export const getLanguageProgressStats = query({
  args: { languageCode: v.string(), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const languageCode = requireChangaPilotLanguage(access, args.languageCode);
    const [tasks, submissions, examples, campaigns] = await Promise.all([
      ctx.db
        .query('changaTasks')
        .withIndex('by_language_status', (q) =>
          q.eq('languageCode', languageCode).eq('status', 'open')
        )
        .take(LANGUAGE_CATEGORY_LIMIT + 1),
      ctx.db
        .query('changaSubmissions')
        .withIndex('by_language_status', (q) => q.eq('languageCode', languageCode))
        .take(LANGUAGE_CATEGORY_LIMIT + 1),
      ctx.db
        .query('changaCuratedExamples')
        .withIndex('by_language_releaseStatus', (q) => q.eq('languageCode', languageCode))
        .take(LANGUAGE_CATEGORY_LIMIT + 1),
      ctx.db
        .query('changaCampaigns')
        .withIndex('by_language_status', (q) =>
          q.eq('languageCode', languageCode).eq('status', 'active')
        )
        .take(LANGUAGE_CATEGORY_LIMIT + 1),
    ]);
    if (
      [tasks.length, submissions.length, examples.length, campaigns.length].some(
        (length) => length > LANGUAGE_CATEGORY_LIMIT
      )
    )
      throw new Error('Changa language metric category exceeds the supported limit');
    const taskById = new Map<string, Doc<'changaTasks'> | null>(
      tasks.map((task) => [String(task._id), task])
    );
    const checkedTasks = new Map<string, Doc<'changaTasks'> | null>();
    const templates = new Map<string, Doc<'changaTaskTemplates'> | null>();
    let taskLookups = 0;
    async function getTextTask(taskId: Doc<'changaTasks'>['_id']) {
      const key = String(taskId);
      if (!checkedTasks.has(key)) {
        if (!taskById.has(key)) {
          if (++taskLookups > OWNER_LIMIT)
            throw new Error('Changa language task lookups exceed the supported limit');
          taskById.set(key, await ctx.db.get(taskId));
        }
        const task = taskById.get(key) ?? null;
        checkedTasks.set(
          key,
          (await metricTextTask(
            ctx,
            access,
            task,
            templates,
            OWNER_LIMIT + LANGUAGE_CATEGORY_LIMIT
          ))
            ? task
            : null
        );
      }
      return checkedTasks.get(key) ?? null;
    }
    let openTasks = 0;
    for (const task of tasks) if (await getTextTask(task._id)) openTasks++;
    let validSubmissions = 0;
    for (const row of submissions) {
      if (
        row.languageCode !== languageCode ||
        !currentMetricSource(row) ||
        !textSubmission(row, access)
      )
        continue;
      const task = await getTextTask(row.taskId);
      if (task && task.languageCode === languageCode && task.taskType === row.submissionType) {
        validSubmissions++;
      }
    }
    const sourceIds = [...new Set(examples.map((row) => String(row.sourceSubmissionId)))];
    if (sourceIds.length > OWNER_LIMIT)
      throw new Error('Changa language source lookups exceed the supported limit');
    const sourceById = new Map<string, Doc<'changaSubmissions'> | null>(
      submissions.map((source) => [String(source._id), source])
    );
    for (const id of sourceIds)
      if (!sourceById.has(id))
        sourceById.set(id, await ctx.db.get(id as Doc<'changaSubmissions'>['_id']));
    let curatedExamples = 0;
    for (const example of examples) {
      if (
        example.languageCode !== languageCode ||
        !['approved', 'exported'].includes(example.releaseStatus)
      )
        continue;
      const source = sourceById.get(String(example.sourceSubmissionId));
      if (
        !source ||
        source.languageCode !== languageCode ||
        !currentMetricSource(source) ||
        !textSubmission(source, access) ||
        !['validated', 'curated'].includes(source.status)
      )
        continue;
      const task = await getTextTask(source.taskId);
      if (task && task.languageCode === languageCode && task.taskType === source.submissionType)
        curatedExamples++;
    }
    const activeCampaigns = campaigns.filter(
      (campaign) =>
        campaign.status === 'active' &&
        campaign.languageCode === languageCode &&
        campaign.taskTypes.length > 0 &&
        campaign.taskTypes.every(isChangaPilotTextTaskType)
    ).length;
    return {
      languageCode,
      openTasks,
      submissions: validSubmissions,
      curatedExamples,
      activeCampaigns,
      complete: true as const,
      metricBasis: METRIC_BASIS,
      definitions: {
        openTasks:
          'open canonical-language supported text tasks excluding private feedback, audio prompts/fields and incompatible template contracts; not available allocation',
        submissions:
          'nonwithdrawn text sources in submitted, in_validation, validated, curated, rejected, or needs_fix status with a matching current text task',
        curatedExamples:
          'approved or exported examples whose current nonwithdrawn text source is validated or curated',
        activeCampaigns:
          'active language-scoped campaign records with nonempty exclusively supported text task types; not goal enforcement or available allocation',
      },
      limits: {
        perCategory: LANGUAGE_CATEGORY_LIMIT,
        taskLookupsTotal: OWNER_LIMIT,
        taskRecordsFromCategory: LANGUAGE_CATEGORY_LIMIT,
        templateLookups: OWNER_LIMIT + LANGUAGE_CATEGORY_LIMIT,
        sourceLookups: OWNER_LIMIT,
        accountLookupRows: 2,
      },
    };
  },
});

export const recomputeTrustScore = mutation({
  args: { userId: v.id('users'), expectedClerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    if (args.userId !== access.account._id) {
      requireChangaPilotManager(access);
      const target = await ctx.db.get(args.userId);
      if (
        !target ||
        target.isGuest ||
        !target.clerkId ||
        !access.policy.subjects.has(target.clerkId)
      )
        throw new Error('Changa metrics target must be a nonguest pilot cohort member');
    }
    const metrics = await computeOwnerMetrics(ctx, access, args.userId);
    const existing = await ctx.db
      .query('changaUserStats')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))
      .take(2);
    if (existing.length > 1) throw new Error('Changa stats cache is ambiguous');
    if (existing[0]) {
      await ctx.db.patch(existing[0]._id, cacheFields(metrics));
      return existing[0]._id;
    }
    return ctx.db.insert('changaUserStats', {
      userId: args.userId,
      ...cacheFields(metrics),
      badges: [],
    });
  },
});

export type UserStatsForDisplay = StatsDoc;
