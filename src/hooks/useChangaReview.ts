'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { isDemoMode } from '../lib/appMode';

export type ChangaReviewMode = 'review' | 'moderation';
type Queue = FunctionReturnType<typeof api.changa.validation.listValidationQueue>;
type QueueItem = Queue[number];
type Bundle = NonNullable<FunctionReturnType<typeof api.changa.validation.getValidationBundle>>;
type Role = 'community_reviewer' | 'verified_expert' | 'language_moderator' | null;
type Action = 'vote' | 'escalate' | 'resolve';
type Snapshot = { signature: string; key: string };
type Verdict = 'accept' | 'minor_fix' | 'duplicate' | 'unsafe' | 'wrong_language';
type Form = { comment: string; reason: string; vote: Verdict };
const emptyForm = (): Form => ({ comment: '', reason: '', vote: 'accept' });
type Session = {
  scope: string;
  activeKey: string;
  formKey: string;
  form: Form;
  reviewed: Set<string>;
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
const keyFor = (item: QueueItem) =>
  `${item._id}|${item.revision}|${item.reviewRound}|${item.requiresModerator ? 'moderation' : 'peer'}`;
const opaqueKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `review-${Date.now()}-${Math.random()}`;
function emptySession(scope: string): Session {
  return {
    scope,
    activeKey: '',
    formKey: '',
    form: emptyForm(),
    reviewed: new Set(),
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

export function useChangaReview(mode: ChangaReviewMode, initialLanguage?: string) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const actor = user?.id;
  const access = useQuery(
    api.changa.tasks.getPilotAccess,
    actor && isLoaded && isAuthenticated && !isDemoMode ? { expectedClerkId: actor } : 'skip'
  );
  const languages = access?.status === 'ready' ? access.languages : EMPTY_LANGUAGES;
  const [languageChoice, setLanguageChoice] = useState(() => ({
    initialLanguage,
    value: initialLanguage ?? '',
  }));
  if (languageChoice.initialLanguage !== initialLanguage)
    setLanguageChoice({ initialLanguage, value: initialLanguage ?? '' });
  const language = languages.some((item) => item === languageChoice.value)
    ? languageChoice.value
    : '';
  const role = useQuery(
    api.changa.reputation.getMyChangaRole,
    actor && isAuthenticated && language && access?.status === 'ready'
      ? { expectedClerkId: actor, languageCode: language as (typeof languages)[number] }
      : 'skip'
  ) as Role | undefined;
  const qualified =
    role === 'community_reviewer' || role === 'verified_expert' || role === 'language_moderator';
  const allowedHere = qualified && (mode !== 'moderation' || role === 'language_moderator');
  const canWrite = access?.status === 'ready' && access.canWrite;
  const queueScope = `${actor ?? ''}|${language}|${mode}|${role ?? ''}`;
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
  const context = `${actor ?? ''}|${language}|${mode}|${role ?? ''}`;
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
  const available = (visibleQueue ?? []).filter((item) => !current.reviewed.has(keyFor(item)));
  const selected =
    current.pending || current.uncertain
      ? current.pinned
      : (available.find((item) => keyFor(item) === current.activeKey) ?? available[0] ?? null);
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
  const execute = useCallback(
    async (kind: Action, value: string) => {
      if (!actor || !selected || !bundle || lock.current || !allowedHere || !canWrite) return;
      if (
        (kind === 'vote' && form.comment.length > 1000) ||
        (kind !== 'vote' && (!form.reason.trim() || form.reason.length > 1000))
      ) {
        setSession((prior) =>
          prior.scope === context
            ? {
                ...prior,
                error:
                  'Use 1–1000 characters for the required reason, and at most 1000 for a comment. Your notes remain here.',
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
      const signature = JSON.stringify([
        kind,
        capturedActor,
        capturedLanguage,
        keyFor(capturedItem),
        value,
        capturedForm.comment.trim(),
        capturedForm.reason.trim(),
      ]);
      const previous = current.retries[kind];
      const requestKey = previous?.signature === signature ? previous.key : opaqueKey();
      const token = opaqueKey();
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
        if (kind === 'vote') {
          await submitVote({
            submissionId: capturedItem._id,
            expectedClerkId: capturedActor,
            expectedRevision: capturedItem.revision,
            expectedReviewRound: capturedItem.reviewRound,
            requestKey,
            vote: value as 'accept' | 'minor_fix' | 'duplicate' | 'unsafe' | 'wrong_language',
            issueCodes: ['wrong_language', 'duplicate', 'unsafe'].includes(value)
              ? [value]
              : undefined,
            comment: capturedForm.comment.trim() || undefined,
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
                  activeKey: '',
                  formKey: '',
                  form: emptyForm(),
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
                        : 'Review recorded.',
                  intent: null,
                  retries: { ...prior.retries, [kind]: undefined },
                }
              : prior
          );
        }
      } catch {
        if (activeScopeRef.current === capturedContext && operationRef.current === token)
          setSession((prior) =>
            prior.scope === capturedContext
              ? {
                  ...prior,
                  pending: false,
                  uncertain: true,
                  error:
                    'We could not confirm this action. Your notes and retry key are retained on this screen. Retry the exact action or reload to discard it.',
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
      canWrite,
      context,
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
      if (languages.some((item) => item === value)) setLanguageChoice({ initialLanguage, value });
    },
    [initialLanguage, languages]
  );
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
    submitVote: (value: string) => execute('vote', value),
    escalate: () => execute('escalate', 'escalate'),
    resolve: (value: string) => execute('resolve', value),
    reload,
    retry: () => (retryIntent ? execute(retryIntent.kind, retryIntent.value) : Promise.resolve()),
  };
}
