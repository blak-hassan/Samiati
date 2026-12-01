import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { internalMutation, mutation, query, type MutationCtx } from '../_generated/server';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import {
  isChangaPilotTextTaskType,
  requireChangaPilotAccount,
  requireChangaPilotManager,
  requireChangaPilotTask,
} from '../lib/changaPilot';

const DAY_MS = 86_400_000;
const REPORT_DAYS = 28;
const RETAIN_DAYS = 35;
const MAX_SESSIONS_PER_DAY = 24;
const MAX_CLIENT_EVENTS_PER_DAY = 1_000;
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const utcDay = (time: number) => Math.floor(time / DAY_MS);

type Day = Omit<Doc<'changaPilotTelemetryDays'>, '_id' | '_creationTime'>;
type Totals = Pick<Day, 'starts' | 'skips' | 'submissions' | 'reviews' | 'reviewDurationMs'>;

function emptyTotals(): Totals {
  return { starts: 0, skips: 0, submissions: 0, reviews: 0, reviewDurationMs: 0 };
}

async function updateDay(
  ctx: MutationCtx,
  userId: Id<'users'>,
  time: number,
  update: (row: Day) => Partial<Day>
) {
  const day = utcDay(time);
  const existing = await ctx.db
    .query('changaPilotTelemetryDays')
    .withIndex('by_user_day', (q) => q.eq('userId', userId).eq('day', day))
    .first();
  const row = existing ?? { userId, day, ...emptyTotals(), firstSubmission: false, sessions: [] };
  const patch = update(row);
  if (!Object.keys(patch).length) return;
  if (existing) await ctx.db.patch(existing._id, patch);
  else await ctx.db.insert('changaPilotTelemetryDays', { ...row, ...patch });
}

function updateSession(
  sessions: Day['sessions'],
  id: string | undefined,
  action: 'open' | 'submit'
): Day['sessions'] {
  if (!id || !SESSION_ID.test(id)) return sessions;
  const current = sessions.find((session) => session.id === id);
  if (!current) {
    if (sessions.length >= MAX_SESSIONS_PER_DAY) return sessions;
    return [...sessions, { id, submissions: action === 'submit' ? 1 : 0 }];
  }
  if (action === 'open' || current.submissions >= 2) return sessions;
  return sessions.map((session) =>
    session.id === id ? { ...session, submissions: session.submissions + 1 } : session
  );
}

export const recordInteraction = mutation({
  args: {
    expectedClerkId: v.string(),
    sessionId: v.string(),
    event: v.union(
      v.literal('workspace_opened'),
      v.literal('task_started'),
      v.literal('task_skipped')
    ),
    taskId: v.optional(v.id('changaTasks')),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    if (!SESSION_ID.test(args.sessionId)) throw new Error('Invalid Changa session');
    if (args.event !== 'workspace_opened') {
      const task = args.taskId && (await ctx.db.get(args.taskId));
      if (
        !task ||
        task.domain === AI_CORRECTION_DOMAIN ||
        task.promptAudioAssetId ||
        task.promptFields?.some((field) => field.inputType === 'audio')
      )
        return;
      requireChangaPilotTask(access, task.languageCode, task.taskType);
    }
    await updateDay(ctx, access.account._id, Date.now(), (row) => {
      const sessions = updateSession(row.sessions, args.sessionId, 'open');
      if (!sessions.some((session) => session.id === args.sessionId)) return {};
      if (args.event === 'workspace_opened') {
        return sessions === row.sessions ? {} : { sessions };
      }
      if (row.starts + row.skips >= MAX_CLIENT_EVENTS_PER_DAY) return {};
      return args.event === 'task_started'
        ? { sessions, starts: row.starts + 1 }
        : { sessions, skips: row.skips + 1 };
    });
  },
});

/** Called in the transaction for a new quick-task submission, before its timestamp is set. */
export async function recordPilotSubmission(
  ctx: MutationCtx,
  userId: Id<'users'>,
  time: number,
  sessionId?: string
) {
  const previous = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_user_submittedAt', (q) => q.eq('userId', userId).gt('submittedAt', undefined))
    .first();
  await updateDay(ctx, userId, time, (row) => ({
    submissions: row.submissions + 1,
    firstSubmission: row.firstSubmission || !previous,
    sessions: updateSession(row.sessions, sessionId, 'submit'),
  }));
}

/** Called once per terminal review round, regardless of notification preference. */
export async function recordPilotReview(
  ctx: MutationCtx,
  submission: Doc<'changaSubmissions'>,
  time: number
) {
  const { userId, submittedAt, submissionType } = submission;
  if (
    !userId ||
    !isChangaPilotTextTaskType(submissionType) ||
    submittedAt === undefined ||
    !Number.isSafeInteger(submittedAt) ||
    submittedAt < 0 ||
    submittedAt > time
  )
    return;
  await updateDay(ctx, userId, time, (row) => ({
    reviews: row.reviews + 1,
    reviewDurationMs: row.reviewDurationMs + time - submittedAt,
  }));
}

export const getPilotReport = query({
  args: { expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotManager(access);
    const today = utcDay(Date.now());
    const firstDay = today - REPORT_DAYS + 1;
    const rows = await ctx.db
      .query('changaPilotTelemetryDays')
      .withIndex('by_day', (q) => q.gte('day', firstDay).lte('day', today))
      .take(6_001);
    if (rows.length > 6_000)
      throw new Error('Pilot telemetry exceeds the reporting window capacity');

    const returned = new Set(
      rows.filter((row) => row.submissions > 0).map((row) => `${row.userId}:${row.day}`)
    );
    const totals = emptyTotals();
    let openedSessions = 0;
    let submittingSessions = 0;
    let secondTaskSessions = 0;
    let firstContributors = 0;
    let daySevenEligible = 0;
    let daySevenReturned = 0;
    for (const row of rows) {
      totals.starts += row.starts;
      totals.skips += row.skips;
      totals.submissions += row.submissions;
      totals.reviews += row.reviews;
      totals.reviewDurationMs += row.reviewDurationMs;
      openedSessions += row.sessions.length;
      for (const session of row.sessions) {
        if (session.submissions > 0) submittingSessions++;
        if (session.submissions >= 2) secondTaskSessions++;
      }
      if (!row.firstSubmission) continue;
      firstContributors++;
      if (row.day + 7 >= today) continue;
      daySevenEligible++;
      for (let day = row.day + 1; day <= row.day + 7; day++) {
        if (returned.has(`${row.userId}:${day}`)) {
          daySevenReturned++;
          break;
        }
      }
    }
    return {
      windowDays: REPORT_DAYS,
      openedSessions,
      starts: totals.starts,
      skips: totals.skips,
      submissions: totals.submissions,
      firstContributors,
      submittingSessions,
      secondTaskSessions,
      reviewedRounds: totals.reviews,
      averageReviewMs: totals.reviews ? totals.reviewDurationMs / totals.reviews : null,
      daySevenEligible,
      daySevenReturned,
    };
  },
});

export const purgeExpiredTelemetry = internalMutation({
  args: {},
  handler: async (ctx) => {
    const expired = await ctx.db
      .query('changaPilotTelemetryDays')
      .withIndex('by_day', (q) => q.lt('day', utcDay(Date.now()) - RETAIN_DAYS))
      .take(500);
    for (const row of expired) await ctx.db.delete(row._id);
  },
});
