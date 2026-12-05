'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import { isDemoMode } from '../lib/appMode';
import { readChangaLanguage, rememberChangaLanguage } from '../lib/changaLanguagePreference';
import {
  hasRequiredReviewFeedback,
  type PeerReviewVerdict,
  verdictRequiresFeedback,
} from '../lib/changaReview';

export type ChangaReviewMode = 'review' | 'moderation';
type Queue = FunctionReturnType<typeof api.changa.validation.listValidationQueue>;
type QueueItem = Queue[number];
type Bundle = NonNullable<FunctionReturnType<typeof api.changa.validation.getValidationBundle>>;
type QueueSummary = FunctionReturnType<typeof api.changa.validation.getReviewQueueSummary>;
type ReviewerStatus = FunctionReturnType<typeof api.changa.reputation.getMyReviewerStatus>;
type Role = 'community_reviewer' | 'verified_expert' | 'language_moderator' | null;
type Action = 'vote' | 'escalate' | 'resolve';
type Snapshot = { signature: string; key: string };
type Verdict = PeerReviewVerdict;
type PriorityFilter = 'default' | 'resubmissions';
type Form = {
  comment: string;
  reason: string;
  vote: Verdict | null;
  issueCodes: string[];
  suggestedFix: string;
  finalizeImmediately: boolean | undefined;
};
const emptyForm = (): Form => ({
  comment: '',
  reason: '',
  vote: null,
  issueCodes: [],
  suggestedFix: '',
  finalizeImmediately: undefined,
});
type Session = {
  scope: string;
  activeKey: string;
  formKey: string;
  form: Form;
  reviewed: Set<string>;
  skipped: Set<string>;
  sessionReviewedCount: number;
  fastSubmitStreak: number;
  cardShownAt: number;
  pending: boolean;
  uncertain: boolean;
  pinned: QueueItem | null;
  bundle: Bundle | null;
  error: string | null;
  notice: string | null;
  intent: { kind: Action; value: string } | null;
  retries: Partial<Record<Action, Snapshot>>;
};

const EMPTY_LANGUAGES: readonly string[] = [];
export const reviewItemKey = (
  item: Pick<QueueItem, '_id' | 'revision' | 'reviewRound' | 'requiresModerator'>
) =>
  `${item._id}|${item.revision}|${item.reviewRound}|${item.requiresModerator ? 'moderation' : 'peer'}`;
const keyFor = reviewItemKey;
const opaqueKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `review-${Date.now()}-${Math.random()}`;
function emptySession(scope: string): Session {
  return {
    scope,
    activeKey: '',
    formKey: '',
    form: emptyForm(),
    reviewed: new Set(),
    skipped: new Set(),
    sessionReviewedCount: 0,
    fastSubmitStreak: 0,
    cardShownAt: Date.now(),
    pending: false,
    uncertain: false,
    pinned: null,
    bundle: null,
    error: null,
    notice: null,
    intent: null,
    retries: {},
  };
}

export function useChangaReview(
  mode: ChangaReviewMode,
  initialLanguage?: string,
  campaignId?: string,
  initialSubmissionId?: string
) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const actor = user?.id;
  const access = useQuery(
    api.changa.tasks.getPilotAccess,
    actor && isLoaded && isAuthenticated && !isDemoMode ? { expectedClerkId: actor } : 'skip'
  );
  const languages = access?.status === 'ready' ? access.languages : EMPTY_LANGUAGES;
  const rememberedLanguage = actor ? readChangaLanguage(actor) : undefined;
  const [languageChoice, setLanguageChoice] = useState(() => ({
    actor,
    initialLanguage,
    value: initialLanguage ?? rememberedLanguage ?? '',
  }));
  if (languageChoice.initialLanguage !== initialLanguage || languageChoice.actor !== actor) {
    setLanguageChoice({
      actor,
      initialLanguage,
      value: initialLanguage ?? rememberedLanguage ?? '',
    });
  }
  const language = languages.some((item) => item === languageChoice.value)
    ? languageChoice.value
    : '';
  const [taskTypeFilter, setTaskTypeFilter] = useState<string>('');
  const [triageFilter, setTriageFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('default');
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(campaignId ?? '');
  const [prevCampaignProp, setPrevCampaignProp] = useState(campaignId);
  if (prevCampaignProp !== campaignId) {
    setPrevCampaignProp(campaignId);
    setSelectedCampaignId(campaignId ?? '');
  }
  const effectiveCampaignId = selectedCampaignId || undefined;

  const role = useQuery(
    api.changa.reputation.getMyChangaRole,
    actor && isAuthenticated && language && access?.status === 'ready'
      ? { expectedClerkId: actor, languageCode: language as (typeof languages)[number] }
      : 'skip'
  ) as Role | undefined;

  const summaryRef = api.changa.validation?.getReviewQueueSummary;
  const queueSummary = useQuery(
    summaryRef ?? api.changa.validation.listValidationQueuePage,
    summaryRef && actor && isAuthenticated && access?.status === 'ready'
      ? { expectedClerkId: actor, moderationOnly: mode === 'moderation' }
      : 'skip'
  ) as QueueSummary | undefined;

  const statusRef = api.changa.reputation?.getMyReviewerStatus;
  const reviewerStatus = useQuery(
    statusRef ?? api.changa.reputation.getMyChangaRole,
    statusRef && actor && isAuthenticated && access?.status === 'ready'
      ? {
          expectedClerkId: actor,
          ...(language ? { languageCode: language } : {}),
        }
      : 'skip'
  ) as ReviewerStatus | undefined;

  const qualified =
    role === 'community_reviewer' || role === 'verified_expert' || role === 'language_moderator';
  const allowedHere = qualified && (mode !== 'moderation' || role === 'language_moderator');
  const canWrite = access?.status === 'ready' && access.canWrite;
  const filterKey = `${taskTypeFilter}|${triageFilter}|${priorityFilter}|${effectiveCampaignId ?? ''}`;
  const queueScope = `${actor ?? ''}|${language}|${mode}|${role ?? ''}|${filterKey}`;
  const [queuePosition, setQueuePosition] = useState<{ scope: string; cursor: string | null }>(
    () => ({
      scope: queueScope,
      cursor: null,
    })
  );
  const cursor = queuePosition.scope === queueScope ? queuePosition.cursor : null;
  const queuePage = useQuery(
    api.changa.validation.listValidationQueuePage,
    actor && allowedHere && language
      ? {
          expectedClerkId: actor,
          languageCode: language as (typeof languages)[number],
          moderationOnly: mode === 'moderation',
          ...(effectiveCampaignId
            ? { campaignId: effectiveCampaignId as Id<'changaCampaigns'> }
            : {}),
          ...(taskTypeFilter ? { taskType: taskTypeFilter } : {}),
          ...(mode === 'moderation' && triageFilter && triageFilter !== 'all'
            ? { triageFilter }
            : {}),
          ...(priorityFilter !== 'default' ? { priority: priorityFilter } : {}),
          paginationOpts: { cursor, numItems: 20 },
        }
      : 'skip'
  );
  const queue = queuePage?.page as Queue | undefined;
  const visibleQueue = queue?.filter(
    (item) =>
      item.languageCode === language &&
      (role === 'language_moderator' || !item.requiresModerator) &&
      (mode !== 'moderation' || item.requiresModerator)
  );
  const context = `${actor ?? ''}|${language}|${mode}|${role ?? ''}|${effectiveCampaignId ?? ''}`;
  const [session, setSession] = useState(() => emptySession(context));
  if (session.scope !== context) setSession(emptySession(context));
  const current = session.scope === context ? session : emptySession(context);
  const activeScopeRef = useRef(context);
  const operationRef = useRef<string | null>(null);
  const [heldPreparation, setHeldPreparation] = useState<{
    scope: string;
    cursor: string | null;
    done: boolean;
    pending: boolean;
    message: string | null;
  }>(() => ({ scope: context, cursor: null, done: false, pending: false, message: null }));
  const held =
    heldPreparation.scope === context
      ? heldPreparation
      : { scope: context, cursor: null, done: false, pending: false, message: null };
  const prepareHeldMutation = useMutation(api.changa.validation.prepareHeldReviewPage);
  const claimModerationRef = api.changa.validation?.claimModerationItem;
  const claimModerationMutation = useMutation(
    claimModerationRef ?? api.changa.validation.escalateSubmission
  );
  const [claimPending, setClaimPending] = useState(false);

  const canPrepareHeld =
    role === 'language_moderator' && access?.status === 'ready' && access.canManage;
  const prepareOlderHeld = async () => {
    if (
      !actor ||
      !language ||
      !canPrepareHeld ||
      !canWrite ||
      current.pending ||
      current.uncertain ||
      held.pending ||
      held.done
    )
      return;
    const captured = context;
    setHeldPreparation({ ...held, scope: captured, pending: true, message: null });
    try {
      const result = await prepareHeldMutation({
        expectedClerkId: actor,
        languageCode: language,
        paginationOpts: { cursor: held.cursor, numItems: 20 },
      });
      if (activeScopeRef.current === captured)
        setHeldPreparation({
          scope: captured,
          cursor: result.continueCursor,
          done: result.isDone,
          pending: false,
          message: result.preparedCount
            ? 'Older held contributions are ready for moderator review.'
            : result.isDone
              ? 'Older held work has been checked.'
              : 'This page was checked. Continue to the next page.',
        });
    } catch {
      if (activeScopeRef.current === captured)
        setHeldPreparation({
          ...held,
          scope: captured,
          pending: false,
          message: 'Could not prepare this page. Retry to continue safely.',
        });
    }
  };

  const lock = useRef(false);
  useLayoutEffect(() => {
    activeScopeRef.current = context;
    operationRef.current = null;
    lock.current = false;
    return () => {
      if (activeScopeRef.current === context) {
        activeScopeRef.current = '';
        operationRef.current = null;
        lock.current = false;
      }
    };
  }, [context]);
  const available = (visibleQueue ?? []).filter(
    (item) => !current.reviewed.has(keyFor(item)) && !current.skipped.has(keyFor(item))
  );
  const deepLinked =
    !current.activeKey && initialSubmissionId
      ? available.find((item) => String(item._id) === initialSubmissionId)
      : undefined;
  const selected =
    current.pending || current.uncertain
      ? current.pinned
      : (available.find((item) => keyFor(item) === current.activeKey) ??
        deepLinked ??
        available[0] ??
        null);
  const targetKey = selected ? keyFor(selected) : '';
  if (!current.pending && !current.uncertain && targetKey && current.activeKey !== targetKey) {
    setSession((prior) => (prior.scope === context ? { ...prior, activeKey: targetKey } : prior));
  }
  if (!current.pending && !current.uncertain && targetKey && current.formKey !== targetKey) {
    setSession((prior) =>
      prior.scope === context
        ? {
            ...prior,
            formKey: targetKey,
            form: emptyForm(),
            cardShownAt: Date.now(),
            error: null,
            notice: null,
            retries: {},
          }
        : prior
    );
  }
  const form = useMemo(
    () => (current.formKey === targetKey ? current.form : emptyForm()),
    [current.form, current.formKey, targetKey]
  );
  const liveBundle = useQuery(
    api.changa.validation.getValidationBundle,
    actor && selected && allowedHere && !current.pending && !current.uncertain
      ? { submissionId: selected._id, expectedClerkId: actor }
      : 'skip'
  ) as Bundle | null | undefined;
  const candidate = current.pending || current.uncertain ? current.bundle : liveBundle;
  const expectedRole =
    role === 'language_moderator'
      ? 'moderator'
      : role === 'verified_expert'
        ? 'expert'
        : role === 'community_reviewer'
          ? 'peer'
          : undefined;
  // Independent query updates may briefly describe different source versions,
  // authority or review lanes. Never render or act on a mixed snapshot.
  const bundle =
    candidate === null
      ? null
      : candidate &&
          selected &&
          keyFor(candidate) === targetKey &&
          candidate.languageCode === language &&
          candidate.viewerRole === expectedRole
        ? candidate
        : undefined;
  const submitVote = useMutation(api.changa.validation.submitValidationVote);
  const escalate = useMutation(api.changa.validation.escalateSubmission);
  const resolve = useMutation(api.changa.validation.resolveModeration);

  const canDirectFinalize = role === 'verified_expert' || role === 'language_moderator';
  const finalizeImmediately = canDirectFinalize && (form.finalizeImmediately ?? true);

  const setComment = useCallback(
    (comment: string) =>
      setSession((prior) =>
        prior.scope === context && prior.formKey === targetKey && !prior.pending && !prior.uncertain
          ? { ...prior, form: { ...prior.form, comment } }
          : prior
      ),
    [context, setSession, targetKey]
  );
  const setReason = useCallback(
    (reason: string) =>
      setSession((prior) =>
        prior.scope === context && prior.formKey === targetKey && !prior.pending && !prior.uncertain
          ? { ...prior, form: { ...prior.form, reason } }
          : prior
      ),
    [context, setSession, targetKey]
  );
  const setVote = useCallback(
    (vote: Verdict) =>
      setSession((prior) =>
        prior.scope === context && prior.formKey === targetKey && !prior.pending && !prior.uncertain
          ? { ...prior, form: { ...prior.form, vote } }
          : prior
      ),
    [context, setSession, targetKey]
  );
  const toggleIssueCode = useCallback(
    (code: string) =>
      setSession((prior) => {
        if (
          prior.scope !== context ||
          prior.formKey !== targetKey ||
          prior.pending ||
          prior.uncertain
        )
          return prior;
        const has = prior.form.issueCodes.includes(code);
        const nextCodes = has
          ? prior.form.issueCodes.filter((item) => item !== code)
          : prior.form.issueCodes.length < 6
            ? [...prior.form.issueCodes, code]
            : prior.form.issueCodes;
        return { ...prior, form: { ...prior.form, issueCodes: nextCodes } };
      }),
    [context, setSession, targetKey]
  );
  const setSuggestedFix = useCallback(
    (suggestedFix: string) =>
      setSession((prior) =>
        prior.scope === context && prior.formKey === targetKey && !prior.pending && !prior.uncertain
          ? { ...prior, form: { ...prior.form, suggestedFix } }
          : prior
      ),
    [context, setSession, targetKey]
  );
  const setFinalizeImmediately = useCallback(
    (value: boolean) =>
      setSession((prior) =>
        prior.scope === context && prior.formKey === targetKey && !prior.pending && !prior.uncertain
          ? { ...prior, form: { ...prior.form, finalizeImmediately: value } }
          : prior
      ),
    [context, setSession, targetKey]
  );

  const selectItem = useCallback(
    (itemKey: string) => {
      if (current.pending || current.uncertain || !itemKey) return;
      setSession((prior) =>
        prior.scope === context
          ? {
              ...prior,
              activeKey: itemKey,
              formKey: itemKey,
              form: emptyForm(),
              cardShownAt: Date.now(),
              error: null,
              notice: null,
              retries: {},
            }
          : prior
      );
    },
    [context, current.pending, current.uncertain, setSession]
  );

  const claimCurrent = useCallback(
    async (assignToMe: boolean) => {
      if (
        !claimModerationRef ||
        !actor ||
        !selected ||
        !bundle ||
        !canWrite ||
        role !== 'language_moderator' ||
        current.pending ||
        current.uncertain ||
        claimPending
      ) {
        return;
      }
      setClaimPending(true);
      try {
        await claimModerationMutation({
          submissionId: selected._id,
          expectedClerkId: actor,
          expectedRevision: selected.revision,
          expectedReviewRound: selected.reviewRound,
          assignToMe,
        } as never);
        setSession((prior) =>
          prior.scope === context
            ? {
                ...prior,
                notice: assignToMe
                  ? 'Item claimed for your moderation queue.'
                  : 'Item released back to the open moderation queue.',
                error: null,
              }
            : prior
        );
      } catch {
        setSession((prior) =>
          prior.scope === context
            ? { ...prior, error: 'Could not update moderation assignment. Please try again.' }
            : prior
        );
      } finally {
        setClaimPending(false);
      }
    },
    [
      actor,
      bundle,
      canWrite,
      claimModerationMutation,
      claimModerationRef,
      claimPending,
      context,
      current.pending,
      current.uncertain,
      role,
      selected,
      setClaimPending,
      setSession,
    ]
  );

  const execute = useCallback(
    async (kind: Action, value: string) => {
      if (!actor || !selected || !bundle || lock.current || !allowedHere || !canWrite) return;
      if (
        (kind === 'vote' && (form.comment.length > 1000 || form.suggestedFix.length > 1000)) ||
        (kind !== 'vote' && (!form.reason.trim() || form.reason.length > 1000))
      ) {
        setSession((prior) =>
          prior.scope === context
            ? {
                ...prior,
                error:
                  'Use 1–1000 characters for the required reason, and at most 1000 for a comment or suggestion. Your notes remain here.',
              }
            : prior
        );
        return;
      }
      if (
        kind === 'vote' &&
        verdictRequiresFeedback(value as Verdict) &&
        !hasRequiredReviewFeedback(value as Verdict, form.issueCodes, form.comment)
      ) {
        setSession((prior) =>
          prior.scope === context
            ? {
                ...prior,
                error:
                  'Pick at least one issue tag or add a short note so the contributor knows what to improve.',
              }
            : prior
        );
        return;
      }
      if (
        (kind === 'resolve' && !bundle.canResolve) ||
        (kind === 'vote' && selected.requiresModerator)
      )
        return;
      const capturedContext = context;
      const capturedKey = targetKey;
      const capturedActor = actor;
      const capturedLanguage = language;
      const capturedItem = selected;
      const capturedForm = form;
      const capturedDirectFinalize =
        canDirectFinalize && (capturedForm.finalizeImmediately ?? true);
      const mergedIssueCodes = Array.from(
        new Set([
          ...(['wrong_language', 'duplicate', 'unsafe'].includes(value) ? [value] : []),
          ...capturedForm.issueCodes,
        ])
      );
      const trimmedSuggestion = value === 'minor_fix' ? capturedForm.suggestedFix.trim() : '';
      const signature = JSON.stringify([
        kind,
        capturedActor,
        capturedLanguage,
        keyFor(capturedItem),
        value,
        capturedForm.comment.trim(),
        capturedForm.reason.trim(),
        mergedIssueCodes,
        trimmedSuggestion,
        capturedDirectFinalize,
      ]);
      const previous = current.retries[kind];
      const requestKey = previous?.signature === signature ? previous.key : opaqueKey();
      const token = opaqueKey();
      const dwellMs = Date.now() - current.cardShownAt;
      lock.current = true;
      operationRef.current = token;
      setSession((prior) =>
        prior.scope === capturedContext
          ? {
              ...prior,
              pending: true,
              uncertain: false,
              pinned: capturedItem,
              bundle,
              error: null,
              notice: null,
              intent: { kind, value },
              retries: { ...prior.retries, [kind]: { signature, key: requestKey } },
            }
          : prior
      );
      try {
        let voteOutcome: { finalizedDirectly?: boolean; escalated?: boolean } | undefined;
        if (kind === 'vote') {
          voteOutcome = await submitVote({
            submissionId: capturedItem._id,
            expectedClerkId: capturedActor,
            expectedRevision: capturedItem.revision,
            expectedReviewRound: capturedItem.reviewRound,
            requestKey,
            vote: value as Verdict,
            issueCodes: mergedIssueCodes.length ? mergedIssueCodes : undefined,
            comment: capturedForm.comment.trim() || undefined,
            ...(trimmedSuggestion ? { suggestedFix: trimmedSuggestion } : {}),
            ...(capturedDirectFinalize ? { finalizeImmediately: true } : {}),
          });
        } else if (kind === 'escalate') {
          // Escalation is state-idempotent server side but has no requestKey argument.
          // Keep the identical semantic signature locally so retry cannot edit its reason.
          await escalate({
            submissionId: capturedItem._id,
            expectedClerkId: capturedActor,
            expectedRevision: capturedItem.revision,
            expectedReviewRound: capturedItem.reviewRound,
            reason: capturedForm.reason.trim(),
          });
        } else {
          await resolve({
            submissionId: capturedItem._id,
            expectedClerkId: capturedActor,
            expectedRevision: capturedItem.revision,
            expectedReviewRound: capturedItem.reviewRound,
            requestKey,
            resolution: value as 'accepted' | 'rejected' | 'needs_fix' | 'resume_peer_review',
            reason: capturedForm.reason.trim(),
          });
        }
        if (activeScopeRef.current === capturedContext && operationRef.current === token) {
          setSession((prior) =>
            prior.scope === capturedContext
              ? {
                  ...prior,
                  reviewed: new Set(prior.reviewed).add(capturedKey),
                  sessionReviewedCount:
                    kind === 'escalate'
                      ? prior.sessionReviewedCount
                      : prior.sessionReviewedCount + 1,
                  fastSubmitStreak:
                    kind === 'vote' && dwellMs < 1500 ? prior.fastSubmitStreak + 1 : 0,
                  activeKey: '',
                  formKey: '',
                  form: emptyForm(),
                  cardShownAt: Date.now(),
                  pending: false,
                  uncertain: false,
                  pinned: null,
                  bundle: null,
                  error: null,
                  notice:
                    kind === 'resolve'
                      ? 'Moderation decision recorded.'
                      : kind === 'escalate'
                        ? 'Item sent for moderator review.'
                        : voteOutcome?.finalizedDirectly
                          ? 'Review recorded and finalized directly.'
                          : voteOutcome?.escalated
                            ? 'Review recorded. Split votes sent to a language moderator.'
                            : 'Review recorded.',
                  intent: null,
                  retries: { ...prior.retries, [kind]: undefined },
                }
              : prior
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        const isRateLimited = /rate limit/i.test(message);
        if (activeScopeRef.current === capturedContext && operationRef.current === token)
          setSession((prior) =>
            prior.scope === capturedContext
              ? {
                  ...prior,
                  pending: false,
                  uncertain: !isRateLimited,
                  error: isRateLimited
                    ? message
                    : 'We could not confirm this action. Your notes and retry key are retained on this screen. Retry the exact action or reload to discard it.',
                }
              : prior
          );
      } finally {
        if (activeScopeRef.current === capturedContext && operationRef.current === token) {
          lock.current = false;
          operationRef.current = null;
          setSession((prior) =>
            prior.scope === capturedContext ? { ...prior, pending: false } : prior
          );
        }
      }
    },
    [
      actor,
      allowedHere,
      bundle,
      canDirectFinalize,
      canWrite,
      context,
      current.cardShownAt,
      current.retries,
      escalate,
      form,
      language,
      resolve,
      selected,
      setSession,
      submitVote,
      targetKey,
    ]
  );
  const chooseLanguage = useCallback(
    (value: string) => {
      if (languages.some((item) => item === value)) {
        setLanguageChoice({ actor, initialLanguage, value });
        if (actor) rememberChangaLanguage(actor, value);
      }
    },
    [actor, initialLanguage, languages]
  );
  const skipCurrent = useCallback(() => {
    if (!targetKey || current.pending || current.uncertain) return;
    setSession((prior) =>
      prior.scope === context
        ? {
            ...prior,
            skipped: new Set(prior.skipped).add(targetKey),
            activeKey: '',
            formKey: '',
            form: emptyForm(),
            cardShownAt: Date.now(),
            error: null,
            notice: 'Item deferred for later in this session.',
            retries: {},
          }
        : prior
    );
  }, [context, current.pending, current.uncertain, setSession, targetKey]);

  const resetSkipped = useCallback(() => {
    if (current.pending || current.uncertain) return;
    setSession((prior) =>
      prior.scope === context
        ? {
            ...prior,
            skipped: new Set(),
            activeKey: '',
            formKey: '',
            form: emptyForm(),
            cardShownAt: Date.now(),
            error: null,
            notice: null,
            retries: {},
          }
        : prior
    );
  }, [context, current.pending, current.uncertain, setSession]);

  const reload = useCallback(() => window.location.reload(), []);
  const retryIntent = current.intent;
  return {
    actor,
    isLoaded,
    authLoading,
    isAuthenticated,
    demo: isDemoMode,
    access,
    languages,
    language,
    chooseLanguage,
    role,
    qualified: allowedHere,
    canWrite,
    mode,
    queue: visibleQueue,
    availableQueue: available,
    queueSummary,
    reviewerStatus,
    taskTypeFilter,
    setTaskTypeFilter,
    triageFilter,
    setTriageFilter,
    priorityFilter,
    setPriorityFilter,
    selectedCampaignId,
    setSelectedCampaignId,
    selectItem,
    claimCurrent,
    claimPending,
    hasMore: !!queuePage && !queuePage.isDone,
    canPrepareHeld,
    preparingHeld: held.pending,
    heldPreparationDone: held.done,
    heldPreparationMessage: held.message,
    prepareOlderHeld,
    loadMore: () => {
      if (current.pending || current.uncertain || !queuePage || queuePage.isDone) return;
      setQueuePosition({ scope: queueScope, cursor: queuePage.continueCursor });
      setSession(emptySession(context));
    },
    selected,
    bundle,
    pending: current.pending,
    uncertain: current.uncertain,
    error: current.error,
    notice: current.notice,
    comment: form.comment,
    setComment,
    reason: form.reason,
    setReason,
    vote: form.vote,
    setVote,
    issueCodes: form.issueCodes,
    toggleIssueCode,
    suggestedFix: form.suggestedFix,
    setSuggestedFix,
    canDirectFinalize,
    finalizeImmediately,
    setFinalizeImmediately,
    sessionReviewedCount: current.sessionReviewedCount,
    fastClickWarning: current.fastSubmitStreak >= 3,
    submitVote: (value: Verdict | null) => (value ? execute('vote', value) : Promise.resolve()),
    escalate: () => execute('escalate', 'escalate'),
    resolve: (value: string) => execute('resolve', value),
    skipCurrent,
    skippedCount: current.skipped.size,
    resetSkipped,
    reload,
    retry: () => (retryIntent ? execute(retryIntent.kind, retryIntent.value) : Promise.resolve()),
  };
}
