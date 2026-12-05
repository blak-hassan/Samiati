'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useConvexAuth } from 'convex/react';
import type { Id } from '../../convex/_generated/dataModel';
import { correctionRefs, type TextSnapshot, type WriteContext } from '../lib/changaCorrectionApi';
import type { FunctionArgs } from 'convex/server';
import type { api } from '../../convex/_generated/api';
import type { ChangaRecordingDraft } from '../lib/changaRecordingDraft';

const key = () => globalThis.crypto?.randomUUID?.() ?? `correction-${Date.now()}-${Math.random()}`;
type Consent = { collection: boolean; training: boolean; research: boolean };
type Retry<T> = { signature: string; args: T };
export type ChangaAudioCorrection = {
  recording: ChangaRecordingDraft;
  send: (
    args: FunctionArgs<typeof api.changa.corrections.submitAudioCorrection>
  ) => Promise<{ submissionId: Id<'changaSubmissions'> }>;
  onConfirmed: () => void;
};
const genericError =
  'This correction action could not be completed. Your text is still here; retry or reload the current correction.';

export function useChangaCorrection(
  accountId: string,
  requestedId: string,
  context?: WriteContext
) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const id = requestedId as Id<'changaSubmissions'>;
  const enabled = Boolean(accountId && requestedId && isAuthenticated && !isLoading);
  const read = useQuery(
    correctionRefs.read,
    enabled ? { submissionId: id, expectedClerkId: accountId } : 'skip'
  );
  const saveCall = useMutation(correctionRefs.save);
  const submitCall = useMutation(correctionRefs.submit);
  const withdrawCall = useMutation(correctionRefs.withdraw);
  const [form, setForm] = useState<TextSnapshot>({ targetText: '' });
  const [version, setVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [consentState, setConsentState] = useState<{ signature: string; value: Consent }>({
    signature: '',
    value: { collection: false, training: false, research: false },
  });
  const [frozenSubmitConsent, setFrozenSubmitConsent] = useState<Consent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [withdrawalMessage, setWithdrawalMessage] = useState('');
  const [receipt, setReceipt] = useState<Id<'changaSubmissions'> | null>(null);
  const [submitUncertain, setSubmitUncertain] = useState(false);
  const [saveUncertain, setSaveUncertain] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [stale, setStale] = useState(false);
  const [policyEpoch, setPolicyEpoch] = useState(0);
  const lock = useRef(false);
  const operationToken = useRef(0);
  const mounted = useRef(false);
  const activeAuth = useRef(enabled);
  const saveRetry = useRef<Retry<Parameters<typeof saveCall>[0]> | null>(null);
  const submitRetry = useRef<
    (Retry<Parameters<typeof submitCall>[0]> & { audio?: ChangaAudioCorrection }) | null
  >(null);
  const operationCount = useRef(0);
  const pendingSubmit = useRef<number | null>(null);
  const pendingSave = useRef<number | null>(null);
  const pendingWithdrawal = useRef<number | null>(null);
  const frame = useRef('');
  const policyDefinition = context?.status === 'ready' ? JSON.stringify(context.policy) : '';
  const readinessDefinition = JSON.stringify(context ?? null);
  const sourceIdentity = JSON.stringify([
    accountId,
    requestedId,
    read?.currentSubmissionId,
    read?.task.taskId,
    read?.source.revision,
    read?.source.reviewRound,
  ]);
  const scope = JSON.stringify([sourceIdentity, readinessDefinition]);
  const matching = Boolean(
    read &&
    context?.status === 'ready' &&
    read.currentSubmissionId === context.currentSubmissionId &&
    read.task.taskId === context.taskId &&
    read.source.revision === context.revision &&
    read.source.reviewRound === context.reviewRound &&
    read.source.status === 'needs_fix'
  );
  const requestIdentity = JSON.stringify([accountId, requestedId]);
  const latest = useRef({
    scope,
    sourceIdentity,
    requestIdentity,
    enabled,
    readPresent: Boolean(read),
    matching,
  });
  useLayoutEffect(() => {
    latest.current = {
      scope,
      sourceIdentity,
      requestIdentity,
      enabled,
      readPresent: Boolean(read),
      matching,
    };
  }, [scope, sourceIdentity, requestIdentity, enabled, read, matching]);
  const invalidateOperations = useCallback(() => {
    operationToken.current += 1;
    operationCount.current += 1;
    lock.current = false;
    if (pendingSave.current !== null) {
      pendingSave.current = null;
      setSaveUncertain(true);
    }
    pendingWithdrawal.current = null;
    if (pendingSubmit.current !== null) {
      pendingSubmit.current = null;
      setSubmitUncertain(true);
    }
    if (mounted.current) setBusy(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    operationToken.current += 1;
    return () => {
      mounted.current = false;
      operationToken.current += 1;
      lock.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (!enabled) invalidateOperations();
    activeAuth.current = enabled;
  }, [enabled, invalidateOperations]);
  const identity = `${accountId}|${requestedId}`;
  const identityRef = useRef(identity);
  useLayoutEffect(() => {
    if (identityRef.current !== identity) {
      identityRef.current = identity;
      invalidateOperations();
      setForm({ targetText: '' });
      setVersion(0);
      setDirty(false);
      setConsentState({
        signature: '',
        value: { collection: false, training: false, research: false },
      });
      setReceipt(null);
      setSubmitUncertain(false);
      setFrozenSubmitConsent(null);
      setSaveUncertain(false);
      setHydrated(false);
      setStale(false);
      setError('');
      setWithdrawalMessage('');
      saveRetry.current = null;
      submitRetry.current = null;
      frame.current = '';
    }
  }, [identity, invalidateOperations]);
  const policySeen = useRef(policyDefinition);
  const readinessSeen = useRef(readinessDefinition);
  useLayoutEffect(() => {
    if (readinessSeen.current !== readinessDefinition) {
      readinessSeen.current = readinessDefinition;
      // Readiness invalidates queued writes, while already-sent submission
      // receipts and owner withdrawal remain independent from that projection.
      if (pendingSubmit.current === null && pendingWithdrawal.current === null)
        invalidateOperations();
    }
  }, [readinessDefinition, invalidateOperations]);
  useLayoutEffect(() => {
    if (policySeen.current !== policyDefinition) {
      policySeen.current = policyDefinition;
      setPolicyEpoch((v) => v + 1);
      if (pendingSubmit.current === null && !submitUncertain && !frozenSubmitConsent)
        setConsentState({
          signature: '',
          value: { collection: false, training: false, research: false },
        });
    }
  }, [policyDefinition, invalidateOperations, submitUncertain, frozenSubmitConsent]);
  useLayoutEffect(() => {
    if (!read) return;
    const saved = read.draft;
    if (
      saved &&
      (saved.sourceRevision !== read.source.revision ||
        saved.sourceReviewRound !== read.source.reviewRound)
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStale(true);
      return;
    }
    if (!hydrated) {
      setForm(
        saved
          ? {
              targetText: saved.targetText,
              contextNote: saved.contextNote,
              gloss: saved.gloss,
              partOfSpeech: saved.partOfSpeech,
            }
          : {
              targetText: read.source.targetText ?? '',
              contextNote: read.source.contextNote,
              gloss: read.source.gloss,
              partOfSpeech: read.source.partOfSpeech,
            }
      );
      setVersion(saved?.draftVersion ?? 0);
      setHydrated(true);
      frame.current = sourceIdentity;
    }
  }, [read, hydrated, sourceIdentity]);
  useLayoutEffect(() => {
    if (hydrated && frame.current !== sourceIdentity && read) {
      const ownLineageAdvanced =
        (pendingSubmit.current !== null && read.source.status !== 'needs_fix') ||
        pendingWithdrawal.current !== null;
      if (!ownLineageAdvanced) {
        invalidateOperations();
        setStale(true);
      }
    }
  }, [hydrated, sourceIdentity, read, busy, invalidateOperations]);

  const policySignature = JSON.stringify([policyDefinition, policyEpoch]);
  const consent = useMemo(() => {
    if (frozenSubmitConsent) return frozenSubmitConsent;
    return consentState.signature === policySignature
      ? consentState.value
      : { collection: false, training: false, research: false };
  }, [consentState, policySignature, frozenSubmitConsent]);
  const setConsent = useCallback(
    (update: Consent | ((old: Consent) => Consent)) => {
      if (lock.current || submitUncertain || saveUncertain) return;
      setConsentState((previous) => {
        const base =
          previous.signature === policySignature
            ? previous.value
            : { collection: false, training: false, research: false };
        return {
          signature: policySignature,
          value: typeof update === 'function' ? update(base) : update,
        };
      });
      submitRetry.current = null;
    },
    [policySignature, submitUncertain, saveUncertain]
  );
  const setField = useCallback(
    (field: keyof TextSnapshot, value: string) => {
      if (lock.current || submitUncertain || saveUncertain || stale || !activeAuth.current) return;
      setForm((old) => ({ ...old, [field]: value }));
      setDirty(true);
    },
    [submitUncertain, saveUncertain, stale]
  );

  const canUse = useCallback(
    (token: number, capturedSource: string, allowLineageMove = false) =>
      mounted.current &&
      operationToken.current === token &&
      activeAuth.current &&
      latest.current.enabled &&
      latest.current.requestIdentity === requestIdentity &&
      (latest.current.sourceIdentity === capturedSource || allowLineageMove) &&
      (allowLineageMove || latest.current.scope === scope),
    [requestIdentity, scope]
  );
  const available = useCallback(
    () =>
      mounted.current &&
      latest.current.enabled &&
      latest.current.requestIdentity === requestIdentity,
    [requestIdentity]
  );
  const startOperation = useCallback(() => {
    operationCount.current += 1;
    lock.current = true;
    return {
      token: operationToken.current,
      source: sourceIdentity,
      operation: operationCount.current,
    };
  }, [sourceIdentity]);
  const finishOperation = useCallback((op: { token: number; operation: number }) => {
    if (operationCount.current === op.operation) {
      lock.current = false;
      if (mounted.current && operationToken.current === op.token) setBusy(false);
    }
  }, []);

  const save = useCallback(async () => {
    const exactRetry = saveUncertain && saveRetry.current !== null;
    if (lock.current || !available() || !activeAuth.current || !enabled || submitUncertain)
      throw new Error('Correction is not ready to save.');
    if (
      !exactRetry &&
      (!read ||
        !matching ||
        !latest.current.matching ||
        latest.current.sourceIdentity !== sourceIdentity ||
        !hydrated ||
        stale ||
        saveUncertain)
    )
      throw new Error('Correction is not ready to save.');
    const snap = { ...form };
    if (
      snap.targetText.length > 5000 ||
      (snap.contextNote?.length ?? 0) > 1000 ||
      (snap.gloss?.length ?? 0) > 500 ||
      (snap.partOfSpeech?.length ?? 0) > 50
    )
      throw new Error('One or more correction fields exceed their character limits.');
    const capturedScope = scope;
    const capturedSource = sourceIdentity;
    const signature = JSON.stringify([capturedSource, read?.currentSubmissionId, version, snap]);
    let attempt = saveRetry.current;
    if (!exactRetry && (!attempt || attempt.signature !== signature)) {
      attempt = {
        signature,
        args: {
          parentSubmissionId: read!.currentSubmissionId,
          expectedClerkId: accountId,
          expectedRevision: read!.source.revision,
          expectedReviewRound: read!.source.reviewRound,
          expectedDraftVersion: version,
          requestKey: key(),
          ...snap,
        },
      };
      saveRetry.current = attempt;
    }
    if (!attempt)
      throw new Error('The captured save is unavailable. Reload the current correction.');
    const op = startOperation();
    pendingSave.current = op.operation;
    setBusy(true);
    setError('');
    try {
      const result = await saveCall(attempt.args);
      if (
        !canUse(op.token, capturedSource) ||
        latest.current.scope !== capturedScope ||
        attempt.signature !== signature
      )
        return version;
      setVersion(result.draftVersion);
      setDirty(false);
      saveRetry.current = null;
      setSaveUncertain(false);
      return result.draftVersion;
    } catch {
      if (canUse(op.token, capturedSource)) {
        setError(genericError);
        setSaveUncertain(true);
      }
      throw new Error(genericError);
    } finally {
      if (pendingSave.current === op.operation) pendingSave.current = null;
      finishOperation(op);
    }
  }, [
    enabled,
    available,
    read,
    matching,
    hydrated,
    stale,
    submitUncertain,
    saveUncertain,
    form,
    scope,
    sourceIdentity,
    version,
    accountId,
    saveCall,
    canUse,
    startOperation,
    finishOperation,
  ]);

  const sendCorrection = useCallback(
    async (args: Parameters<typeof submitCall>[0], audio?: ChangaAudioCorrection) => {
      if (!audio) return submitCall(args);
      return audio.send({
        ...args,
        bytes: await audio.recording.clip.arrayBuffer(),
        mimeType: audio.recording.clip.type,
      });
    },
    [submitCall]
  );

  const submit = useCallback(
    async (audio?: ChangaAudioCorrection) => {
      const existing = submitRetry.current;
      if (lock.current || !available() || !activeAuth.current || !enabled)
        throw new Error('Correction is not ready to submit.');
      if (existing && submitUncertain) {
        const op = startOperation();
        pendingSubmit.current = op.operation;
        setBusy(true);
        setError('');
        try {
          const result = await sendCorrection(existing.args, existing.audio);
          existing.audio?.onConfirmed();
          if (!canUse(op.token, op.source, true)) return;
          setReceipt(result.submissionId);
          submitRetry.current = null;
          setSubmitUncertain(false);
          setFrozenSubmitConsent(null);
        } catch {
          if (canUse(op.token, op.source, true)) setError(genericError);
          throw new Error(genericError);
        } finally {
          if (pendingSubmit.current === op.operation) pendingSubmit.current = null;
          finishOperation(op);
        }
        return;
      }
      if (saveUncertain) throw new Error('Retry or reload the uncertain save before submitting.');
      if (
        !matching ||
        !latest.current.matching ||
        latest.current.scope !== scope ||
        context?.status !== 'ready' ||
        !read ||
        !hydrated ||
        stale
      )
        throw new Error('Correction intake is unavailable.');
      if (
        !consent.collection ||
        (context.policy.requiredScopes.includes('training') && !consent.training) ||
        (context.policy.requiredScopes.includes('research') && !consent.research)
      )
        throw new Error('Review and accept the required collection choices before submitting.');
      if (read.task.recordingMode && !audio)
        throw new Error('Record the correction before submitting.');
      if (read.task.recordingMode !== 'read_phrase' && !form.targetText.trim())
        throw new Error('Add an answer before submitting.');
      const capturedSource = sourceIdentity;
      const continuationToken = operationToken.current;
      let savedVersion = version;
      if (dirty || version === 0) {
        savedVersion = await save();
        if (
          !mounted.current ||
          operationToken.current !== continuationToken ||
          !activeAuth.current ||
          !enabled ||
          latest.current.sourceIdentity !== capturedSource ||
          !latest.current.readPresent ||
          !read ||
          !latest.current.matching
        )
          return;
      }
      if (
        lock.current ||
        !activeAuth.current ||
        !enabled ||
        latest.current.sourceIdentity !== capturedSource ||
        !latest.current.matching
      )
        return;
      const snapshot = { ...form };
      const args: Parameters<typeof submitCall>[0] = {
        parentSubmissionId: read.currentSubmissionId,
        expectedClerkId: accountId,
        expectedRevision: read.source.revision,
        expectedReviewRound: read.source.reviewRound,
        expectedDraftVersion: savedVersion,
        requestKey: key(),
        consent: {
          isGranted: true,
          allowTraining: audio || context.policy.privateReviewOnly ? false : consent.training,
          allowResearch: audio || context.policy.privateReviewOnly ? false : consent.research,
          allowPublicAttribution: false,
          grantedAt: Date.now(),
        },
        consentPolicyVersion: context.policy.policyVersion,
      };
      const signature = JSON.stringify([scope, savedVersion, snapshot, args]);
      submitRetry.current = { signature, args, audio };
      setFrozenSubmitConsent({
        collection: true,
        training: consent.training,
        research: consent.research,
      });
      const op = startOperation();
      pendingSubmit.current = op.operation;
      setBusy(true);
      setError('');
      try {
        const result = await sendCorrection(args, audio);
        audio?.onConfirmed();
        if (!canUse(op.token, capturedSource, true)) return;
        setReceipt(result.submissionId);
        submitRetry.current = null;
        setSubmitUncertain(false);
        setFrozenSubmitConsent(null);
      } catch {
        if (canUse(op.token, capturedSource, true)) {
          setError(genericError);
          setSubmitUncertain(true);
        }
        throw new Error(genericError);
      } finally {
        if (pendingSubmit.current === op.operation) pendingSubmit.current = null;
        finishOperation(op);
      }
    },
    [
      enabled,
      available,
      matching,
      context,
      read,
      hydrated,
      stale,
      consent,
      form,
      sourceIdentity,
      version,
      dirty,
      save,
      accountId,
      scope,
      sendCorrection,
      submitUncertain,
      saveUncertain,
      canUse,
      startOperation,
      finishOperation,
    ]
  );

  const withdraw = useCallback(async () => {
    if (lock.current || !available() || !activeAuth.current || !enabled)
      throw new Error('Correction withdrawal is unavailable.');
    const op = startOperation();
    pendingWithdrawal.current = op.operation;
    const capturedSource = sourceIdentity;
    setBusy(true);
    setError('');
    setWithdrawalMessage('');
    try {
      await withdrawCall({ submissionId: id, expectedClerkId: accountId });
      if (canUse(op.token, capturedSource, true))
        setWithdrawalMessage(
          'Withdrawal request received. Cleanup of derived copies may continue.'
        );
    } catch {
      if (canUse(op.token, capturedSource, true))
        setWithdrawalMessage(
          'Withdrawal could not be confirmed. Please try again or reload this contribution.'
        );
      throw new Error('Withdrawal could not be completed.');
    } finally {
      if (pendingWithdrawal.current === op.operation) pendingWithdrawal.current = null;
      finishOperation(op);
    }
  }, [
    enabled,
    available,
    sourceIdentity,
    withdrawCall,
    id,
    accountId,
    canUse,
    startOperation,
    finishOperation,
  ]);
  const reload = useCallback(() => {
    if (typeof window !== 'undefined') window.location.reload();
  }, []);
  return {
    read,
    context,
    form,
    setField,
    version,
    dirty,
    consent,
    setConsent,
    busy,
    error,
    withdrawalMessage,
    receipt,
    submitUncertain,
    saveUncertain,
    hydrated,
    stale,
    matching,
    save,
    submit,
    withdraw,
    reload,
    authReady: enabled,
    authLoading: isLoading,
    authenticated: isAuthenticated,
  };
}
