'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

type Draft = {
  submissionId: Id<'changaSubmissions'>;
  taskId: Id<'changaTasks'>;
  claimId?: Id<'changaTaskClaims'>;
  targetText: string;
  contextNote?: string;
  gloss?: string;
  partOfSpeech?: string;
  draftVersion: number;
  updatedAt?: number;
};
type Snapshot = { targetText: string; contextNote?: string; gloss?: string; partOfSpeech?: string };
type ConsentPolicy = {
  policyVersion: string;
  summaryText?: string;
  fullText?: string;
  requiredScopes: Array<'collection_storage' | 'training' | 'research'>;
};

function opaqueKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `changa-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function useChangaDraft(
  accountId: string,
  taskId: Id<'changaTasks'>,
  consent: ConsentPolicy | null
) {
  const saved = useQuery(api.changa.submissions.getMyTaskDraft, {
    expectedClerkId: accountId,
    taskId,
  }) as Draft | null | undefined;
  const taskReceipt = useQuery(
    api.changa.submissions.getMyTaskReceipt,
    saved === null ? { expectedClerkId: accountId, taskId } : 'skip'
  );
  const activeClaim = useQuery(
    api.changa.tasks.getActiveTaskClaim,
    saved === null ? { expectedClerkId: accountId, taskId } : 'skip'
  );
  const claimTask = useMutation(api.changa.tasks.claimTask);
  const saveTaskDraft = useMutation(api.changa.submissions.saveTaskDraft);
  const submitSubmission = useMutation(api.changa.submissions.submitSubmission);
  const [answer, setAnswerState] = useState('');
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Id<'changaSubmissions'> | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | undefined>();
  const [learnedClaimId, setLearnedClaimId] = useState<Id<'changaTaskClaims'>>();
  const identityRef = useRef({ accountId, taskId, mounted: true });
  const hydrationRef = useRef(false);
  const draftRef = useRef<Draft | null>(null);
  const answerRef = useRef('');
  const versionRef = useRef(0);
  const lockRef = useRef(false);
  const submitLockRef = useRef(false);
  const retryRef = useRef<{ signature: string; key: string } | null>(null);
  const submitRetryRef = useRef<{ signature: string; key: string } | null>(null);
  const policyRef = useRef<ConsentPolicy | null>(consent);
  useLayoutEffect(() => {
    policyRef.current = consent;
  }, [consent]);

  useEffect(() => {
    identityRef.current = { accountId, taskId, mounted: true };
    return () => {
      identityRef.current.mounted = false;
    };
  }, [accountId, taskId]);

  useEffect(() => {
    if (
      saved === undefined ||
      (saved === null && taskReceipt === undefined) ||
      hydrationRef.current
    )
      return;
    hydrationRef.current = true;
    draftRef.current = saved;
    versionRef.current = saved?.draftVersion ?? 0;
    setLastSavedAt(saved?.updatedAt);
    answerRef.current = saved?.targetText ?? '';
    setAnswerState(answerRef.current);
    setReady(true);
  }, [accountId, saved, taskReceipt, taskId]);

  const current = useCallback((who: string, task: Id<'changaTasks'>) => {
    const value = identityRef.current;
    return value.mounted && value.accountId === who && value.taskId === task;
  }, []);

  const setAnswer = useCallback((value: string) => {
    answerRef.current = value;
    setAnswerState(value);
    setDirty(value !== (draftRef.current?.targetText ?? ''));
  }, []);

  const saveLatest = useCallback(async () => {
    if (!ready || lockRef.current) throw new Error('A save is already in progress');
    const who = accountId;
    const task = taskId;
    const snapshot: Snapshot = {
      targetText: answerRef.current,
      contextNote: draftRef.current?.contextNote,
      gloss: draftRef.current?.gloss,
      partOfSpeech: draftRef.current?.partOfSpeech,
    };
    const signature = JSON.stringify([who, task, snapshot]);
    const key = retryRef.current?.signature === signature ? retryRef.current.key : opaqueKey();
    retryRef.current = { signature, key };
    lockRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const draft = draftRef.current;
      let claimId = draft?.claimId;
      if (!claimId) {
        const claim = await claimTask({ taskId: task, expectedClerkId: who });
        if (!current(who, task)) throw new Error('Account or task changed; this save was stopped.');
        claimId = claim.claimId;
        setLearnedClaimId(claimId);
      }
      if (!claimId) throw new Error('The saved task link is unavailable.');
      const savedResult = await saveTaskDraft({
        claimId,
        expectedClerkId: who,
        expectedDraftVersion: versionRef.current,
        requestKey: key,
        ...snapshot,
      });
      if (!current(who, task)) throw new Error('Account or task changed; this save was stopped.');
      const acknowledged: Draft = {
        submissionId: savedResult.submissionId,
        taskId: task,
        claimId,
        ...snapshot,
        draftVersion: savedResult.draftVersion,
      };
      draftRef.current = acknowledged;
      versionRef.current = savedResult.draftVersion;
      setLastSavedAt(savedResult.savedAt);
      setDirty(answerRef.current !== snapshot.targetText);
      return acknowledged;
    } catch (problem) {
      if (current(who, task))
        setError(problem instanceof Error ? problem.message : 'Draft save failed.');
      throw problem;
    } finally {
      lockRef.current = false;
      if (current(who, task)) setSaving(false);
    }
  }, [accountId, claimTask, current, ready, saveTaskDraft, taskId]);

  const submit = useCallback(
    async (permissions: { allowTraining: boolean; allowResearch: boolean }) => {
      if (!ready || consent === undefined || lockRef.current || submitLockRef.current)
        throw new Error('The workspace is not ready.');
      const who = accountId;
      const task = taskId;
      submitLockRef.current = true;
      setSubmitting(true);
      setError(null);
      try {
        if (dirty || !draftRef.current) await saveLatest();
        if (!current(who, task))
          throw new Error('Account or task changed; submission was stopped.');
        if (!consent || JSON.stringify(consent) !== JSON.stringify(policyRef.current))
          throw new Error('Consent policy changed. Review the current policy and try again.');
        const draft = draftRef.current;
        if (!draft) throw new Error('Save the answer before submitting.');
        if (answerRef.current !== draft.targetText)
          throw new Error(
            'Your answer changed while saving. Save the latest text before submitting.'
          );
        const submitSignature = JSON.stringify([
          who,
          task,
          draft.submissionId,
          versionRef.current,
          answerRef.current,
          permissions,
          consent.policyVersion,
        ]);
        const submitRequestKey =
          submitRetryRef.current?.signature === submitSignature
            ? submitRetryRef.current.key
            : opaqueKey();
        submitRetryRef.current = { signature: submitSignature, key: submitRequestKey };
        const id = await submitSubmission({
          submissionId: draft.submissionId,
          targetText: answerRef.current,
          expectedDraftVersion: versionRef.current,
          expectedClerkId: who,
          submitRequestKey,
          consent: {
            isGranted: true,
            allowTraining: permissions.allowTraining,
            allowResearch: permissions.allowResearch,
            allowPublicAttribution: false,
            grantedAt: Date.now(),
          },
          consentPolicyVersion: consent.policyVersion,
        });
        if (!current(who, task))
          throw new Error('Account or task changed; submission result is not shown.');
        setReceipt(id);
        submitRetryRef.current = null;
        return id;
      } finally {
        submitLockRef.current = false;
        if (current(who, task)) setSubmitting(false);
      }
    },
    [accountId, consent, current, dirty, ready, saveLatest, submitSubmission, taskId]
  );

  const reload = useCallback(() => {
    if (typeof window !== 'undefined') window.location.reload();
  }, []);

  return {
    answer,
    setAnswer,
    ready,
    dirty,
    saving,
    submitting,
    error,
    setError,
    receipt: receipt ?? (saved === null ? (taskReceipt?.submissionId ?? null) : null),
    saveLatest,
    submit,
    reload,
    isCurrent: () => current(accountId, taskId),
    savedAt: lastSavedAt,
    claimId: learnedClaimId ?? saved?.claimId ?? activeClaim?._id,
    cleanupReady: Boolean(
      learnedClaimId || saved?.claimId || (saved === null && activeClaim !== undefined)
    ),
  };
}
