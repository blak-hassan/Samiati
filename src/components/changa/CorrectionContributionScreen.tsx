'use client';
import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { useAction, useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { correctionRefs, type WriteContext } from '../../lib/changaCorrectionApi';
import { useChangaCorrection, type ChangaAudioCorrection } from '../../hooks/useChangaCorrection';
import { useChangaRecordingDraft } from '../../hooks/useChangaRecordingDraft';
import { ChangaRecorder } from './ChangaRecorder';
import { PrivateRecordingPlayback } from './PrivateRecordingPlayback';
import { ChangaSectionNav } from './ChangaSectionNav';
import { changaLanguageName } from './ChangaPilotView';
import { formatReviewIssueCode } from '../../lib/changaReview';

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
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <section className="space-y-4 rounded-lg border bg-card p-6" role="alert">
            <h1 className="text-xl font-semibold">Unable to load this private correction</h1>
            <p className="text-sm text-muted-foreground">
              Your local correction view could not be refreshed. You can retry or reload the current
              correction.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => this.setState({ failed: false })}
              >
                Retry owner read
              </Button>
              <Button asChild variant="ghost" className="min-h-11">
                <Link href="/dashboard/changa-activity">Back to My activity</Link>
              </Button>
            </div>
          </section>
        </div>
      </main>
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
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <p className="p-4" role="status">
            Connecting to your account…
          </p>
        </div>
      </main>
    );
  if (!user?.id)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <section className="space-y-4 rounded-lg border bg-card p-6">
            <h1 className="text-xl font-semibold">Sign in required</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to view this private correction.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="min-h-11">
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(`/dashboard/add-contribution?correctionSubmissionId=${submissionId}`)}`}
                >
                  Sign in
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/dashboard/changa">Back to Changa</Link>
              </Button>
            </div>
          </section>
        </div>
      </main>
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
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  const [audio, setAudio] = useState<ChangaAudioCorrection>();
  const read = c.read;
  const canonicalStatus = read?.source.status;
  const activePolicy = context?.status === 'ready' ? context.policy : null;
  const hasEditableDraft = Boolean(
    canonicalStatus === 'needs_fix' && !c.receipt && !c.stale && c.form.targetText.trim()
  );
  useEffect(() => {
    if (!hasEditableDraft) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasEditableDraft]);
  if (authLoading)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <p className="p-4" role="status">
            Connecting to your account…
          </p>
        </div>
      </main>
    );
  if (!authenticated)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <section className="space-y-4 rounded-lg border bg-card p-6">
            <h1 className="text-xl font-semibold">Sign in required</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to view this private correction.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="min-h-11">
                <Link
                  href={`/sign-in?redirect_url=${encodeURIComponent(`/dashboard/add-contribution?correctionSubmissionId=${submissionId}`)}`}
                >
                  Sign in
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/dashboard/changa">Back to Changa</Link>
              </Button>
            </div>
          </section>
        </div>
      </main>
    );
  if (c.receipt)
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl space-y-5 px-4 py-8">
        <ChangaSectionNav pathname="/dashboard/add-contribution" />
        <section className="space-y-4 rounded-lg border bg-card p-6">
          <h1 className="text-xl font-semibold">Correction received; awaiting review.</h1>
          <p className="text-sm text-muted-foreground">
            Your correction has been sent for review. This does not mean it has been accepted.
          </p>
          <p className="text-xs text-muted-foreground">Receipt: {c.receipt}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild className="min-h-11">
              <Link href="/dashboard/changa-activity">View my activity</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/changa">Back to Changa</Link>
            </Button>
          </div>
        </section>
      </main>
    );
  if (!read)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <section className="rounded-lg border bg-card p-6" role="status">
            Loading your correction…
          </section>
        </div>
      </main>
    );
  const { form } = c;
  const canonical = read.source.status;
  const editable = canonical === 'needs_fix' && !c.stale;
  const policy = activePolicy;
  const limits: { field: keyof typeof form; label: string; max: number }[] = [
    { field: 'targetText', label: 'Your corrected answer', max: 5000 },
    { field: 'contextNote', label: 'Context note', max: 1000 },
    { field: 'gloss', label: 'Gloss', max: 500 },
    { field: 'partOfSpeech', label: 'Part of speech', max: 50 },
  ];
  const canSubmitCorrection =
    !c.busy &&
    (c.submitUncertain ||
      Boolean(
        editable &&
        c.matching &&
        policy &&
        c.consent.collection &&
        (!read.task.recordingMode || Boolean(audio)) &&
        (!policy.requiredScopes.includes('training') || c.consent.training) &&
        (!policy.requiredScopes.includes('research') || c.consent.research) &&
        !limits.some((x) => String(form[x.field] ?? '').length > x.max)
      ));
  const executeWithdraw = () => {
    setWithdrawDialogOpen(false);
    void c.withdraw().catch(() => {});
  };
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-5">
        <ChangaSectionNav pathname="/dashboard/add-contribution" />
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/dashboard/changa-activity"
            className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            ← Back to My activity
          </Link>
        </div>
        <section className="space-y-4 rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">
            {changaLanguageName(read.task.languageCode)} · Revision {read.source.revision}, review
            round {read.source.reviewRound}
          </p>
          <h1 className="text-2xl font-bold">
            {editable ? 'Correct your contribution' : 'Contribution status'}
          </h1>
          <p role="status" className="rounded bg-muted p-3">
            Current status: {STATUS_LABELS[canonical] ?? canonical}
          </p>
          {read.task.recordingMode && canonical !== 'withdrawn' && canonical !== 'draft' && (
            <PrivateRecordingPlayback
              key={`${accountId}:${read.currentSubmissionId}:${read.source.revision}:${read.source.reviewRound}`}
              expectedClerkId={accountId}
              submissionId={read.currentSubmissionId}
              revision={read.source.revision}
              reviewRound={read.source.reviewRound}
              owner
            />
          )}
          {canonical !== 'needs_fix' && (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Original text
                </h2>
                <p className="mt-1 whitespace-pre-wrap text-sm">
                  {read.task.sourceText || 'No source text provided.'}
                </p>
              </div>
              {read.source.targetText && (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Your submitted answer
                  </h2>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{read.source.targetText}</p>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button asChild variant="outline" className="min-h-11">
                  <Link href="/dashboard/changa">Start another task</Link>
                </Button>
                <Button asChild variant="ghost" className="min-h-11">
                  <Link href="/dashboard/changa-activity">View all activity</Link>
                </Button>
              </div>
            </div>
          )}
          {canonical === 'needs_fix' && (
            <>
              <div>
                <h2 className="font-semibold">Original text</h2>
                <p className="whitespace-pre-wrap">
                  {read.task.sourceText || 'No source text provided.'}
                </p>
              </div>
              {read.needsFixExplanation.issueCodes &&
                read.needsFixExplanation.issueCodes.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Reviewer issue tags
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {read.needsFixExplanation.issueCodes.map((code) => (
                        <span
                          key={code}
                          className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:text-amber-200"
                        >
                          {formatReviewIssueCode(code)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              {read.needsFixExplanation.decisionReasons
                .concat(read.needsFixExplanation.voteComments)
                .map((item, i) => (
                  <p key={i} className="rounded bg-muted p-3 text-sm">
                    {item}
                  </p>
                ))}
              {read.needsFixExplanation.suggestedFixes &&
                read.needsFixExplanation.suggestedFixes.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      Suggested correction from reviewer
                    </p>
                    {read.needsFixExplanation.suggestedFixes.map((suggestion, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded bg-background/80 p-2.5 text-sm"
                      >
                        <p className="flex-1 whitespace-pre-wrap">{suggestion}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-9"
                          disabled={c.busy || c.stale || c.submitUncertain || c.saveUncertain}
                          onClick={() => c.setField('targetText', suggestion)}
                        >
                          Apply suggestion
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              {read.needsFixExplanation.decisionReasons.length === 0 &&
                read.needsFixExplanation.voteComments.length === 0 &&
                !read.needsFixExplanation.issueCodes?.length &&
                !read.needsFixExplanation.suggestedFixes?.length && (
                  <p>A correction was requested without additional details.</p>
                )}
              {read.task.recordingMode && (
                <CorrectionRecordingInput
                  key={`${accountId}:${read.currentSubmissionId}:${read.source.revision}:${read.source.reviewRound}`}
                  owner={accountId}
                  item={`correction:${read.currentSubmissionId}:${read.source.revision}:${read.source.reviewRound}`}
                  disabled={c.busy || c.stale || c.submitUncertain || c.saveUncertain}
                  onReady={setAudio}
                />
              )}
              {limits
                .filter(
                  ({ field }) => read.task.recordingMode !== 'read_phrase' || field !== 'targetText'
                )
                .map(({ field, label, max }) => (
                  <label key={field} className="block space-y-1">
                    <span className="text-sm font-medium">
                      {label} ({String(form[field] ?? '').length}/{max})
                    </span>
                    <textarea
                      aria-label={label}
                      className="min-h-24 w-full rounded-md border bg-background p-3"
                      value={form[field] ?? ''}
                      disabled={c.busy || c.stale || c.submitUncertain || c.saveUncertain}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canSubmitCorrection) {
                          e.preventDefault();
                          void c.submit(audio).catch(() => {});
                        }
                      }}
                      onChange={(e) => c.setField(field, e.target.value)}
                    />
                    {String(form[field] ?? '').length > max && (
                      <span className="text-sm text-destructive">Maximum {max} characters.</span>
                    )}
                  </label>
                ))}
              {!policy && (
                <div role="status" className="space-y-2 rounded bg-muted p-3 text-sm">
                  <p>
                    Correction writes are unavailable while current collection terms are loading.
                    Your text and withdrawal option remain available.
                  </p>
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center rounded border px-3 text-sm font-medium"
                    onClick={retryReadiness}
                  >
                    Retry policy check
                  </button>
                </div>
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
                      <summary className="min-h-11 cursor-pointer py-2 text-sm underline">
                        Read full terms
                      </summary>
                      <p className="whitespace-pre-wrap">{policy.fullText}</p>
                    </details>
                  )}
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      checked={c.consent.collection}
                      disabled={c.busy || c.submitUncertain || c.saveUncertain}
                      onChange={(e) =>
                        c.setConsent((old) => ({ ...old, collection: e.target.checked }))
                      }
                    />
                    <span>
                      {read.task.recordingMode
                        ? 'Allow Samiati to store this new recording and let authorized reviewers listen to it.'
                        : 'Allow collection of this correction under these terms'}
                    </span>
                  </label>
                  {!read.task.recordingMode &&
                    !policy.privateReviewOnly &&
                    (['training', 'research'] as const).map((scope) => (
                      <label
                        key={scope}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-primary"
                          checked={c.consent[scope]}
                          disabled={c.busy || c.submitUncertain || c.saveUncertain}
                          onChange={(e) =>
                            c.setConsent((old) => ({ ...old, [scope]: e.target.checked }))
                          }
                        />
                        <span>
                          {scope === 'training' ? 'Allow training use' : 'Allow research use'}
                          {policy.requiredScopes.includes(scope) && ' (required)'}
                        </span>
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
            <div role="alert" className="space-y-2 rounded border p-3 text-sm">
              <p>
                {canonical === 'needs_fix'
                  ? 'The source or review round changed. Your text is preserved and blocked from saving. Reload the current correction to continue.'
                  : 'The source or review round changed. Reload the current correction to continue.'}
              </p>
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded border px-3 text-sm font-medium"
                onClick={c.reload}
              >
                Reload current correction
              </button>
            </div>
          )}
          {c.error && (
            <p role="alert" className="text-sm text-destructive">
              {c.error}
            </p>
          )}
          {c.saveUncertain && (
            <div role="status" className="space-y-2 rounded bg-muted p-3 text-sm">
              <p>
                The save outcome is not confirmed. Retry the same captured save or reload the
                current correction before continuing.
              </p>
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded border px-3 text-sm font-medium"
                onClick={c.reload}
              >
                Reload current correction
              </button>
            </div>
          )}
          {c.withdrawalMessage && <p role="status">{c.withdrawalMessage}</p>}
          <div className="flex flex-wrap gap-3">
            {canonical === 'needs_fix' && (
              <>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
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
                  type="button"
                  className="inline-flex min-h-11 items-center rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                  disabled={!canSubmitCorrection}
                  onClick={() => void c.submit(audio).catch(() => {})}
                >
                  {c.submitUncertain ? 'Retry submission' : 'Submit correction'}
                </button>
              </>
            )}
            {canonical !== 'needs_fix' && c.submitUncertain && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                disabled={c.busy}
                onClick={() => void c.submit(audio).catch(() => {})}
              >
                Retry submission
              </button>
            )}
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded border px-4 py-2 text-sm font-medium disabled:opacity-50"
              disabled={c.busy}
              onClick={() => setWithdrawDialogOpen(true)}
            >
              Withdraw contribution and corrections
            </button>
          </div>
          <AlertDialog open={withdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Withdraw contribution and corrections?</AlertDialogTitle>
                <AlertDialogDescription>
                  Prior copies shared outside Changa cannot be recalled. Withdrawal closes
                  collection rights; cleanup of derived copies may continue.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
                <AlertDialogAction className="min-h-11" onClick={executeWithdraw}>
                  Confirm withdrawal
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </div>
    </main>
  );
}

function CorrectionRecordingInput({
  owner,
  item,
  disabled,
  onReady,
}: {
  owner: string;
  item: string;
  disabled: boolean;
  onReady: (value: ChangaAudioCorrection | undefined) => void;
}) {
  const { recording, status, capture, clear } = useChangaRecordingDraft(owner, item);
  const [active, setActive] = useState(false);
  const send = useAction(api.changa.corrections.submitAudioCorrection);
  useEffect(() => {
    onReady(
      recording && !active && status !== 'saving'
        ? {
            recording,
            send,
            onConfirmed: () => {
              void clear();
            },
          }
        : undefined
    );
    return () => onReady(undefined);
  }, [active, clear, onReady, recording, send, status]);
  return (
    <div className="space-y-2">
      <ChangaRecorder
        clip={recording?.clip}
        disabled={disabled || status === 'loading' || status === 'saving'}
        onCapture={(clip) => void capture(clip)}
        onRecordingChange={setActive}
      />
      {status === 'saved' && (
        <p role="status" className="text-sm">
          Replacement recording saved on this device.
        </p>
      )}
      {status === 'memory' && (
        <p role="alert" className="text-sm">
          Keep this page open until you submit. The new recording could not be saved on this device.
        </p>
      )}
    </div>
  );
}
