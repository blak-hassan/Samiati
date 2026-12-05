'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import {
  clearChangaDraftRecovery,
  readChangaDraftRecovery,
  writeChangaDraftRecovery,
  type ChangaDraftRecovery,
} from '../lib/changaDraftRecovery';
import { getChangaTelemetrySession } from './useChangaPilotTelemetry';
import type { FunctionArgs } from 'convex/server';
import type { ChangaRecordingDraft } from '../lib/changaRecordingDraft';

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

export type ChangaAudioSubmit = {
  recording: ChangaRecordingDraft;
  send: (
    args: FunctionArgs<typeof api.changa.submissions.submitAudioContribution>
  ) => Promise<Id<'changaSubmissions'>>;
};

function opaqueKey(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `changa-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export const AUTO_SAVE_DELAY_MS = 1200;

export function useChangaDraft(
  accountId: string,
  taskId: Id<'changaTasks'>,
  consent: ConsentPolicy | null,
  options?: { autoSave?: boolean; autoSaveDelayMs?: number }
) {
  const autoSave = options?.autoSave ?? true;
  const autoSaveDelayMs = options?.autoSaveDelayMs ?? AUTO_SAVE_DELAY_MS;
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
  const [recovery, setRecovery] = useState<ChangaDraftRecovery | null>(null);
  const [localBackupAvailable, setLocalBackupAvailable] = useState(true);
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [retryEpoch, setRetryEpoch] = useState(0);
  const identityRef = useRef({ accountId, taskId, mounted: true });
  const hydrationRef = useRef(false);
  const draftRef = useRef<Draft | null>(null);
  const answerRef = useRef('');
  const versionRef = useRef(0);
  const lockRef = useRef(false);
  const submitLockRef = useRef(false);
  const retryRef = useRef<{ signature: string; key: string } | null>(null);
  const submitRetryRef = useRef<{ signature: string; key: string } | null>(null);
  const autoSaveAttemptRef = useRef<string | null>(null);
  const policyRef = useRef<ConsentPolicy | null>(consent);
  const recoveryRef = useRef<ChangaDraftRecovery | null>(null);
  const latestSavedRef = useRef(saved);
  useLayoutEffect(() => {
    policyRef.current = consent;
    latestSavedRef.current = saved;
  }, [consent, saved]);

  const preserveLocal = useCallback(() => {
    const stored = writeChangaDraftRecovery(accountId, taskId, {
      targetText: answerRef.current,
      baseTargetText: draftRef.current?.targetText ?? '',
      draftVersion: versionRef.current,
      updatedAt: Date.now(),
      saveRetry: retryRef.current ?? undefined,
      submitRetry: submitRetryRef.current ?? undefined,
    });
    setLocalBackupAvailable(stored);
  }, [accountId, taskId]);

  useEffect(() => {
    identityRef.current = { accountId, taskId, mounted: true };
    return () => {
      identityRef.current.mounted = false;
    };
  }, [accountId, taskId]);

  // A hook reused for another account or task must never expose its predecessor's text.
  const scope = `${accountId}:${taskId}`;
  const scopeRef = useRef(scope);
  const generationRef = useRef(0);
  useLayoutEffect(() => {
    if (scopeRef.current === scope) return;
    scopeRef.current = scope;
    generationRef.current += 1;
    hydrationRef.current = false;
    draftRef.current = null;
    answerRef.current = '';
    versionRef.current = 0;
    lockRef.current = false;
    submitLockRef.current = false;
    retryRef.current = null;
    submitRetryRef.current = null;
    autoSaveAttemptRef.current = null;
    recoveryRef.current = null;
    setAnswerState('');
    setReady(false);
    setDirty(false);
    setSaving(false);
    setSubmitting(false);
    setReceipt(null);
    setRecovery(null);
    setError(null);
    setLastSavedAt(undefined);
    setLearnedClaimId(undefined);
  }, [scope]);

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
    const local = readChangaDraftRecovery(accountId, taskId);
    if (taskReceipt?.submissionId && saved === null) {
      clearChangaDraftRecovery(accountId, taskId);
    } else if (local) {
      retryRef.current = local.saveRetry ?? null;
      submitRetryRef.current = local.submitRetry ?? null;
      if (local.targetText !== answerRef.current) {
        // Wait for an explicit choice before a recovered answer can replace
        // a server draft, even when it appears to share the same base version.
        recoveryRef.current = local;
        setRecovery(local);
      } else if (!local.submitRetry) {
        clearChangaDraftRecovery(accountId, taskId);
      }
    }
    setAnswerState(answerRef.current);
    setReady(true);
  }, [accountId, saved, taskReceipt, taskId]);

  useEffect(() => {
    if (saved === null && taskReceipt?.submissionId) {
      // A server receipt can arrive after a lost mutation acknowledgement.
      // It is authoritative even when the editor was already hydrated.
      clearChangaDraftRecovery(accountId, taskId);
      submitRetryRef.current = null;
    }
  }, [accountId, saved, taskId, taskReceipt?.submissionId]);

  const current = useCallback((who: string, task: Id<'changaTasks'>) => {
    const value = identityRef.current;
    return value.mounted && value.accountId === who && value.taskId === task;
  }, []);

  const setAnswer = useCallback(
    (value: string) => {
      if (recoveryRef.current || !hydrationRef.current) return;
      autoSaveAttemptRef.current = null;
      submitRetryRef.current = null;
      answerRef.current = value;
      setAnswerState(value);
      setDirty(value !== (draftRef.current?.targetText ?? ''));
      // Write synchronously before the debounce/network boundary so a refresh
      // during a pending save can still recover the latest keystrokes.
      preserveLocal();
    },
    [preserveLocal]
  );

  const resolveRecovery = useCallback(
    (choice: 'local' | 'server') => {
      const local = recoveryRef.current;
      if (!local) return;
      const server = latestSavedRef.current;
      if (server === undefined) return;
      draftRef.current = server;
      versionRef.current = server?.draftVersion ?? 0;
      setLastSavedAt(server?.updatedAt);
      answerRef.current = choice === 'local' ? local.targetText : (server?.targetText ?? '');
      setAnswerState(answerRef.current);
      setDirty(answerRef.current !== (server?.targetText ?? ''));
      recoveryRef.current = null;
      setRecovery(null);
      setError(null);
      autoSaveAttemptRef.current = null;
      if (choice === 'server') {
        retryRef.current = null;
        submitRetryRef.current = null;
        clearChangaDraftRecovery(accountId, taskId);
      } else {
        // Reuse the original save key only while its original base is current.
        if (
          local.draftVersion !== versionRef.current ||
          local.baseTargetText !== (server?.targetText ?? '')
        )
          retryRef.current = null;
        preserveLocal();
      }
    },
    [accountId, preserveLocal, taskId]
  );

  const saveLatest = useCallback(async () => {
    if (!ready || lockRef.current || recoveryRef.current)
      throw new Error('Choose the draft to keep before saving, or wait for the current save.');
    const who = accountId;
    const task = taskId;
    const generation = generationRef.current;
    const operationCurrent = () => current(who, task) && generationRef.current === generation;
    const snapshot: Snapshot = {
      targetText: answerRef.current,
      contextNote: draftRef.current?.contextNote,
      gloss: draftRef.current?.gloss,
      partOfSpeech: draftRef.current?.partOfSpeech,
    };
    const signature = JSON.stringify([who, task, snapshot]);
    const key = retryRef.current?.signature === signature ? retryRef.current.key : opaqueKey();
    retryRef.current = { signature, key };
    preserveLocal();
    lockRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const draft = draftRef.current;
      let claimId = draft?.claimId;
      if (!claimId) {
        const claim = await claimTask({ taskId: task, expectedClerkId: who });
        if (!operationCurrent()) throw new Error('Account or task changed; this save was stopped.');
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
      if (!operationCurrent()) throw new Error('Account or task changed; this save was stopped.');
      const acknowledged: Draft = {
        submissionId: savedResult.submissionId,
        taskId: task,
        claimId,
        ...snapshot,
        draftVersion: savedResult.draftVersion,
      };
      draftRef.current = acknowledged;
      versionRef.current = savedResult.draftVersion;
      autoSaveAttemptRef.current = null;
      setLastSavedAt(savedResult.savedAt);
      setDirty(answerRef.current !== snapshot.targetText);
      retryRef.current = null;
      if (answerRef.current === snapshot.targetText) clearChangaDraftRecovery(who, task);
      else preserveLocal();
      return acknowledged;
    } catch (problem) {
      if (operationCurrent()) {
        preserveLocal();
        setError(problem instanceof Error ? problem.message : 'Draft save failed.');
      }
      throw problem;
    } finally {
      if (operationCurrent()) {
        lockRef.current = false;
        setSaving(false);
      }
    }
  }, [accountId, claimTask, current, preserveLocal, ready, saveTaskDraft, taskId]);

  // Keep the private draft current without asking the contributor to press
  // Save. A failed automatic save is not retried for the same snapshot; the
  // next edit (or an explicit save) starts a fresh attempt.
  useEffect(() => {
    if (
      !autoSave ||
      !ready ||
      !dirty ||
      saving ||
      submitting ||
      lockRef.current ||
      recovery ||
      offline
    )
      return;
    if (!answer.trim()) return;
    const attempt = JSON.stringify([taskId, answer]);
    if (autoSaveAttemptRef.current === attempt) return;
    const timer = setTimeout(() => {
      if (lockRef.current) return;
      autoSaveAttemptRef.current = attempt;
      void saveLatest().catch(() => undefined);
    }, autoSaveDelayMs);
    return () => clearTimeout(timer);
  }, [
    answer,
    autoSave,
    autoSaveDelayMs,
    dirty,
    ready,
    saveLatest,
    saving,
    submitting,
    taskId,
    recovery,
    offline,
    retryEpoch,
  ]);

  useEffect(() => {
    const disconnected = () => setOffline(true);
    const connected = () => {
      setOffline(false);
      autoSaveAttemptRef.current = null;
      setRetryEpoch((epoch) => epoch + 1);
    };
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', connected);
    return () => {
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', connected);
    };
  }, []);

  const submit = useCallback(
    async (
      permissions: {
        allowTraining: boolean;
        allowResearch: boolean;
        privateReviewPermission?: 'remembered' | 'explicit';
      },
      audio?: ChangaAudioSubmit
    ) => {
      if (
        !ready ||
        consent === undefined ||
        lockRef.current ||
        submitLockRef.current ||
        recoveryRef.current ||
        receipt
      )
        throw new Error('The workspace is not ready.');
      const who = accountId;
      const task = taskId;
      const generation = generationRef.current;
      const operationCurrent = () => current(who, task) && generationRef.current === generation;
      submitLockRef.current = true;
      setSubmitting(true);
      setError(null);
      try {
        if (dirty || !draftRef.current) await saveLatest();
        if (!operationCurrent())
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
          // The first submission may have committed before its response arrived, making its
          // explicit permission appear as remembered on retry. The grant itself is unchanged.
          { allowTraining: permissions.allowTraining, allowResearch: permissions.allowResearch },
          consent.policyVersion,
          ...(audio ? [audio.recording.captureId] : []),
        ]);
        const submitRequestKey =
          submitRetryRef.current?.signature === submitSignature
            ? submitRetryRef.current.key
            : opaqueKey();
        submitRetryRef.current = { signature: submitSignature, key: submitRequestKey };
        preserveLocal();
        const args = {
          submissionId: draft.submissionId,
          targetText: answerRef.current,
          expectedDraftVersion: versionRef.current,
          expectedClerkId: who,
          submitRequestKey,
          pilotSessionId: getChangaTelemetrySession(who),
          consent: {
            isGranted: true,
            allowTraining: permissions.allowTraining,
            allowResearch: permissions.allowResearch,
            allowPublicAttribution: false,
            grantedAt: Date.now(),
          },
          consentPolicyVersion: consent.policyVersion,
        };
        const id = audio
          ? await audio.send({
              ...args,
              bytes: await audio.recording.clip.arrayBuffer(),
              mimeType: audio.recording.clip.type,
            })
          : await submitSubmission({
              ...args,
              ...(permissions.privateReviewPermission && {
                privateReviewPermission: permissions.privateReviewPermission,
              }),
            });
        if (!operationCurrent())
          throw new Error('Account or task changed; submission result is not shown.');
        setReceipt(id);
        submitRetryRef.current = null;
        clearChangaDraftRecovery(who, task);
        return id;
      } finally {
        if (operationCurrent()) {
          submitLockRef.current = false;
          setSubmitting(false);
        }
      }
    },
    [
      accountId,
      consent,
      current,
      dirty,
      preserveLocal,
      ready,
      receipt,
      saveLatest,
      submitSubmission,
      taskId,
    ]
  );

  const reload = useCallback(() => {
    if (typeof window !== 'undefined') window.location.reload();
  }, []);

  const clearLocalRecovery = useCallback(() => {
    clearChangaDraftRecovery(accountId, taskId);
  }, [accountId, taskId]);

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
    recovery,
    resolveRecovery,
    clearLocalRecovery,
    localBackupAvailable,
    offline,
    isCurrent: () => current(accountId, taskId),
    savedAt: lastSavedAt,
    claimId: learnedClaimId ?? saved?.claimId ?? activeClaim?._id,
    cleanupReady: Boolean(
      learnedClaimId || saved?.claimId || (saved === null && activeClaim !== undefined)
    ),
  };
}
