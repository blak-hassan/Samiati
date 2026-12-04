import { v } from 'convex/values';
import { query, type MutationCtx } from '../_generated/server';
import type { Doc } from '../_generated/dataModel';
import { requireChangaPilotAccount } from '../lib/changaPilot';

const TASK_NOUNS: Record<string, string> = {
  lexicon_entry: 'word',
  phrase_translation: 'phrase',
  sentence_translation: 'sentence',
  transcription: 'transcription',
  audio_reading: 'recording',
  validation: 'review',
  cultural_context: 'cultural note',
  dialect_mapping: 'dialect note',
};

const LANGUAGE_NAMES: Record<string, string> = {
  sw: 'Kiswahili',
  sheng: 'Sheng',
  en: 'English',
  ki: 'Kikuyu',
  luo: 'Dholuo',
  luy: 'Luhya',
  kam: 'Kamba',
  kln: 'Kalenjin',
  mer: 'Meru',
  mas: 'Maasai',
  guz: 'Gusii',
  so: 'Somali',
};

type ReviewOutcome = 'validated' | 'rejected' | 'needs_fix';

/**
 * Tell a contributor when review has reached a decision. Notifications are
 * opt-out through the account's existing Changa switch and never include the
 * contributed text — only the task type, language and outcome.
 */
export async function notifySubmissionOutcome(
  ctx: MutationCtx,
  submission: Doc<'changaSubmissions'>,
  outcome: ReviewOutcome
): Promise<void> {
  if (!submission.userId) return;
  const contributor = await ctx.db.get(submission.userId);
  if (!contributor) return;
  const preferences = contributor.notificationPreferences;
  if (preferences?.pauseAll || preferences?.changa === false) return;

  const noun = TASK_NOUNS[submission.submissionType] ?? 'contribution';
  const language = LANGUAGE_NAMES[submission.languageCode] ?? submission.languageCode;
  const title =
    outcome === 'validated'
      ? 'Changa contribution accepted'
      : outcome === 'needs_fix'
        ? 'Changa contribution needs a small fix'
        : 'Changa contribution reviewed';
  const message =
    outcome === 'validated'
      ? `Your ${noun} in ${language} was accepted after review. Thank you for helping document ${language}.`
      : outcome === 'needs_fix'
        ? `A reviewer asked for a small fix to your ${noun} in ${language}. Open Changa to review it and resubmit.`
        : `Your ${noun} in ${language} was reviewed and not accepted. Open Changa to see the decision.`;

  await ctx.db.insert('notifications', {
    userId: contributor._id,
    type: 'changa',
    title,
    message,
    time: Date.now(),
    isRead: false,
    targetScreen: 'CHANGA_ACTIVITY',
    metadata: {
      submissionId: submission._id,
      taskType: submission.submissionType,
      languageCode: submission.languageCode,
      status: outcome,
    },
  });
}

export const listMyReviewUpdates = query({
  args: { expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const { account, policy } = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const recent = await ctx.db
      .query('notifications')
      .withIndex('by_user_type_isRead', (q) =>
        q.eq('userId', account._id).eq('type', 'changa').eq('isRead', false)
      )
      .order('desc')
      .take(12);
    const updates = await Promise.all(
      recent.map(async (row) => {
        const id =
          typeof row.metadata?.submissionId === 'string'
            ? ctx.db.normalizeId('changaSubmissions', row.metadata.submissionId)
            : null;
        const source = id && (await ctx.db.get(id));
        if (
          !source ||
          source.withdrawnAt !== undefined ||
          source.status === 'withdrawn' ||
          source.userId !== account._id ||
          ![...policy.languages].some((language) => language === source.languageCode)
        )
          return null;
        return {
          id: row._id,
          title: row.title,
          message: row.message,
          correctionSubmissionId:
            row.metadata.status === 'needs_fix' &&
            source.status === 'needs_fix' &&
            !source.correctionSuccessorId
              ? source._id
              : null,
        };
      })
    );
    return updates.filter((update) => update !== null).slice(0, 4);
  },
});
