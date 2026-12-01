import type { MutationCtx, QueryCtx } from '../_generated/server';

// A conservative, language-scoped pilot budget. Read only enough rows to
// decide pressure; never scan the complete queue or disclose its contents.
export const REVIEW_BACKLOG_LIMIT = 100;

export async function collectionCapacity(ctx: QueryCtx | MutationCtx, languageCode: string) {
  let pending = 0;
  for (const status of ['in_validation', 'submitted'] as const) {
    for (const type of ['lexicon_entry', 'phrase_translation', 'sentence_translation'] as const) {
      // Index exclusions happen before the read budget: 100 stale records
      // cannot mask a real backlog later in the same language queue.
      const rows = await ctx.db
        .query('changaSubmissions')
        .withIndex('by_language_status_type_withdrawn_successor', (q) => {
          const scope = q
            .eq('languageCode', languageCode)
            .eq('status', status)
            .eq('submissionType', type)
            .eq('withdrawnAt', undefined)
            .eq('correctionSuccessorId', undefined);
          // Held legacy rows consume budget only after their current explicit
          // assignment and consent have been verified by a trusted writer.
          return status === 'submitted' ? scope.eq('moderationReady', true) : scope;
        })
        .take(REVIEW_BACKLOG_LIMIT - pending);
      pending += rows.length;
      if (pending >= REVIEW_BACKLOG_LIMIT) break;
    }
    if (pending >= REVIEW_BACKLOG_LIMIT) break;
  }
  const busy = pending >= REVIEW_BACKLOG_LIMIT;
  return {
    status: busy ? ('review_backlog' as const) : ('open' as const),
    canStartNew: !busy,
    canResume: true as const,
    message: busy
      ? 'We’re reviewing contributions in this language. You can finish saved work while the queue catches up.'
      : null,
  };
}
