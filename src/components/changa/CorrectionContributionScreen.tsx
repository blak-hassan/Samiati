'use client';
import { Component, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import { correctionRefs, type WriteContext } from '../../lib/changaCorrectionApi';
import { useChangaCorrection } from '../../hooks/useChangaCorrection';

const STATUS_LABELS: Record<string, string> = {
  needs_fix: 'needs a fix',
  in_validation: 'awaiting review',
  validated: 'accepted after review',
  curated: 'in the curated collection',
};

function ReadinessQuery({
  accountId,
  submissionId,
  onValue,
}: {
  accountId: string;
  submissionId: string;
  onValue: (value: WriteContext | undefined) => void;
}) {
  const value = useQuery(correctionRefs.context, {
    submissionId: submissionId as never,
    expectedClerkId: accountId,
  });
  const last = useRef('');
  useLayoutEffect(() => {
    const signature = JSON.stringify(value);
    if (last.current !== signature) {
      last.current = signature;
      onValue(value);
    }
  }, [value, onValue]);
  useLayoutEffect(
    () => () => {
      last.current = '';
      onValue(undefined);
    },
    [onValue]
  );
  return null;
}
class ReadinessBoundary extends Component<
  { children: ReactNode; onFailure: () => void; resetKey: string },
  { failed: boolean; resetKey: string }
> {
  state = { failed: false, resetKey: this.props.resetKey };
  static getDerivedStateFromProps(props: { resetKey: string }, state: { resetKey: string }) {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

class OwnerReadBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { failed: boolean; resetKey: string }
> {
  state = { failed: false, resetKey: this.props.resetKey };
  static getDerivedStateFromProps(props: { resetKey: string }, state: { resetKey: string }) {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="m-8 rounded-lg border p-8" role="alert">
        <h1>Unable to load this private correction</h1>
        <p>
          Your local correction view could not be refreshed. You can retry or reload the current
          correction.
        </p>
        <button onClick={() => this.setState({ failed: false })}>Retry owner read</button>
      </section>
    );
  }
}

function ReadinessGate({
  enabled,
  accountId,
  submissionId,
  children,
}: {
  enabled: boolean;
  accountId: string;
  submissionId: string;
  children: (context: WriteContext | undefined, retry: () => void) => ReactNode;
}) {
  const [context, setContext] = useState<WriteContext>();
  const [retryKey, setRetryKey] = useState(0);
  const onValue = useCallback((value: WriteContext | undefined) => setContext(value), []);
  const onFailure = useCallback(() => setContext(undefined), []);
  useLayoutEffect(() => {
    if (!enabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setContext(undefined);
    }
  }, [enabled]);
  const retry = useCallback(() => {
    setContext(undefined);
    setRetryKey((value) => value + 1);
  }, []);
  return (
    <>
      {enabled && (
        <ReadinessBoundary
          key={`${accountId}:${submissionId}:${retryKey}`}
          resetKey={`${accountId}:${submissionId}:${retryKey}`}
          onFailure={onFailure}
        >
          <ReadinessQuery accountId={accountId} submissionId={submissionId} onValue={onValue} />
        </ReadinessBoundary>
      )}
      {children(enabled ? context : undefined, retry)}
    </>
  );
}

export default function CorrectionContributionScreen({ submissionId }: { submissionId: string }) {
  const { user, isLoaded } = useUser();
  if (!isLoaded)
    return (
      <p className="p-8" role="status">
        Connecting to your account…
      </p>
    );
  if (!user?.id)
    return (
      <section className="m-8 rounded-lg border p-8">
        Sign in to view this private correction.
      </section>
    );
  const viewKey = `${user.id}:${submissionId}`;
  return (
    <OwnerReadBoundary key={viewKey} resetKey={viewKey}>
      <CorrectionEditor accountId={user.id} submissionId={submissionId} />
    </OwnerReadBoundary>
  );
}

function CorrectionEditor({
  accountId,
  submissionId,
}: {
  accountId: string;
  submissionId: string;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const authReady = isAuthenticated && !isLoading;
  return (
    <ReadinessGate enabled={authReady} accountId={accountId} submissionId={submissionId}>
      {(context, retry) => (
        <CorrectionForm
          accountId={accountId}
          submissionId={submissionId}
          context={context}
          retryReadiness={retry}
          authLoading={isLoading}
          authenticated={isAuthenticated}
        />
      )}
    </ReadinessGate>
  );
}

function CorrectionForm({
  accountId,
  submissionId,
  context,
  retryReadiness,
  authLoading,
  authenticated,
}: {
  accountId: string;
  submissionId: string;
  context?: WriteContext;
  retryReadiness: () => void;
  authLoading: boolean;
  authenticated: boolean;
}) {
  const c = useChangaCorrection(accountId, submissionId, context);
  const read = c.read;
  if (authLoading)
    return (
      <p className="p-8" role="status">
        Connecting to your account…
      </p>
    );
  if (!authenticated)
    return (
      <section className="m-8 rounded-lg border p-8">
        Sign in to view this private correction.
      </section>
    );
  if (c.receipt)
    return (
      <main className="mx-auto max-w-2xl p-6">
        <section className="space-y-3 rounded-lg border p-6">
          <h1 className="text-xl font-semibold">Correction received; awaiting review.</h1>
          <p>Your correction has been sent for review. This does not mean it has been accepted.</p>
          <p className="text-xs text-muted-foreground">Receipt: {c.receipt}</p>
        </section>
      </main>
    );
  if (!read)
    return <section className="m-8 rounded-lg border p-8">Loading your correction…</section>;
  const { form } = c;
  const canonical = read.source.status;
  const editable = canonical === 'needs_fix' && !c.stale;
  const policy = context?.status === 'ready' ? context.policy : null;
  const limits: { field: keyof typeof form; label: string; max: number }[] = [
    { field: 'targetText', label: 'Your corrected answer', max: 5000 },
    { field: 'contextNote', label: 'Context note', max: 1000 },
    { field: 'gloss', label: 'Gloss', max: 500 },
    { field: 'partOfSpeech', label: 'Part of speech', max: 50 },
  ];
  const confirmWithdraw = () => {
    if (
      window.confirm(
        'Withdraw this contribution and all of its corrections? Prior copies shared outside Changa cannot be recalled. Withdrawal closes collection rights; cleanup of derived copies may continue.'
      )
    )
      void c.withdraw().catch(() => {});
  };
  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-5">
        <section className="space-y-4 rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">
            {read.task.languageCode} · Revision {read.source.revision}, review round{' '}
            {read.source.reviewRound}
          </p>
          <h1 className="text-2xl font-bold">
            {editable ? 'Correct your contribution' : 'Contribution status'}
          </h1>
          <p role="status" className="rounded bg-muted p-3">
            Current status: {STATUS_LABELS[canonical] ?? canonical}
          </p>
          {canonical === 'needs_fix' && (
            <>
              <div>
                <h2 className="font-semibold">Original text</h2>
                <p className="whitespace-pre-wrap">
                  {read.task.sourceText || 'No source text provided.'}
                </p>
              </div>
              {read.needsFixExplanation.decisionReasons
                .concat(read.needsFixExplanation.voteComments)
                .map((item, i) => (
                  <p key={i} className="rounded bg-muted p-3 text-sm">
                    {item}
                  </p>
                ))}
              {read.needsFixExplanation.decisionReasons.length === 0 &&
                read.needsFixExplanation.voteComments.length === 0 && (
                  <p>A correction was requested without additional details.</p>
                )}
              {c.stale && (
                <div role="alert" className="rounded border p-3">
                  The source or review round changed. Your text is preserved and blocked from
                  saving. Reload the current correction to continue.
                  <button onClick={c.reload}>Reload current correction</button>
                </div>
              )}
              {limits.map(({ field, label, max }) => (
                <label key={field} className="block space-y-1">
                  <span className="text-sm font-medium">
                    {label} ({String(form[field] ?? '').length}/{max})
                  </span>
                  <textarea
                    aria-label={label}
                    className="min-h-24 w-full rounded-md border bg-background p-3"
                    value={form[field] ?? ''}
                    disabled={c.busy || c.stale || c.submitUncertain || c.saveUncertain}
                    onChange={(e) => c.setField(field, e.target.value)}
                  />
                  {String(form[field] ?? '').length > max && (
                    <span className="text-sm text-destructive">Maximum {max} characters.</span>
                  )}
                </label>
              ))}
              {!policy && (
                <p role="status" className="rounded bg-muted p-3">
                  Correction writes are unavailable while current collection terms are loading. Your
                  text and withdrawal option remain available.
                  <button onClick={retryReadiness}>Retry policy check</button>
                </p>
              )}
              {context?.status === 'blocked' && (
                <p role="status" className="rounded bg-muted p-3">
                  New correction submissions are unavailable right now. Your correction and
                  withdrawal options remain available.
                </p>
              )}
              {policy && (
                <section className="space-y-3 rounded border p-4">
                  <h2 className="font-semibold">Collection consent · {policy.policyVersion}</h2>
                  {policy.summaryText && <p>{policy.summaryText}</p>}
                  {policy.fullText && (
                    <details>
                      <summary>Read full terms</summary>
                      <p className="whitespace-pre-wrap">{policy.fullText}</p>
                    </details>
                  )}
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={c.consent.collection}
                      disabled={c.busy || c.submitUncertain || c.saveUncertain}
                      onChange={(e) =>
                        c.setConsent((old) => ({ ...old, collection: e.target.checked }))
                      }
                    />
                    Allow collection of this correction under these terms
                  </label>
                  {(['training', 'research'] as const).map((scope) => (
                    <label key={scope} className="flex gap-2">
                      <input
                        type="checkbox"
                        checked={c.consent[scope]}
                        disabled={c.busy || c.submitUncertain || c.saveUncertain}
                        onChange={(e) =>
                          c.setConsent((old) => ({ ...old, [scope]: e.target.checked }))
                        }
                      />
                      {scope === 'training' ? 'Allow training use' : 'Allow research use'}
                      {policy.requiredScopes.includes(scope) && ' (required)'}
                    </label>
                  ))}
                  <p className="text-sm">
                    Public attribution is off. You can save without submitting.
                  </p>
                </section>
              )}
            </>
          )}
          {c.stale && (
            <div role="alert">
              The source or review round changed. Reload the current correction to continue.
              <button onClick={c.reload}>Reload current correction</button>
            </div>
          )}
          {c.error && (
            <p role="alert" className="text-sm text-destructive">
              {c.error}
            </p>
          )}
          {c.saveUncertain && (
            <p role="status">
              The save outcome is not confirmed. Retry the same captured save or reload the current
              correction before continuing.
              <button onClick={c.reload}>Reload current correction</button>
            </p>
          )}
          {c.withdrawalMessage && <p role="status">{c.withdrawalMessage}</p>}
          <div className="flex flex-wrap gap-3">
            {canonical === 'needs_fix' && (
              <>
                <button
                  className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
                  disabled={
                    c.busy ||
                    (!c.saveUncertain &&
                      (!editable ||
                        !c.matching ||
                        !policy ||
                        limits.some((x) => String(form[x.field] ?? '').length > x.max)))
                  }
                  onClick={() => void c.save().catch(() => {})}
                >
                  {c.saveUncertain ? 'Retry save' : 'Save draft'}
                </button>
                <button
                  className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
                  disabled={
                    c.busy ||
                    (!c.submitUncertain &&
                      (!editable ||
                        !c.matching ||
                        !policy ||
                        !c.consent.collection ||
                        (policy.requiredScopes.includes('training') && !c.consent.training) ||
                        (policy.requiredScopes.includes('research') && !c.consent.research) ||
                        limits.some((x) => String(form[x.field] ?? '').length > x.max)))
                  }
                  onClick={() => void c.submit().catch(() => {})}
                >
                  {c.submitUncertain ? 'Retry submission' : 'Submit correction'}
                </button>
              </>
            )}
            {canonical !== 'needs_fix' && c.submitUncertain && (
              <button
                className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"
                disabled={c.busy}
                onClick={() => void c.submit().catch(() => {})}
              >
                Retry submission
              </button>
            )}
            <button
              className="rounded border px-4 py-2 disabled:opacity-50"
              disabled={c.busy}
              onClick={confirmWithdraw}
            >
              Withdraw contribution and corrections
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
