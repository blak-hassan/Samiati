'use client';

import { Component, type ReactNode } from 'react';
import { useUser } from '@clerk/nextjs';
import { CheckCircle2, Flag, Languages, Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { changaTaskShortLabel } from '../../lib/changa';
import { isDemoMode } from '../../lib/appMode';
import { useChangaReview, type ChangaReviewMode } from '../../hooks/useChangaReview';
import { api } from '../../../convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';

interface ValidationRunnerProps {
  languageCode?: string;
  goBack: () => void;
  mode?: ChangaReviewMode;
}

export default function ValidationRunner({
  languageCode,
  goBack,
  mode = 'review',
}: ValidationRunnerProps) {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <main className="min-h-screen bg-background px-4 py-12">
        <Card className="mx-auto max-w-lg p-8 text-center">
          <h1 className="text-xl font-semibold">Review is unavailable in demo mode</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to the connected Changa workspace to review submissions.
          </p>
          <button className="mt-5 text-sm underline" onClick={goBack}>
            Back
          </button>
        </Card>
      </main>
    );
  }
  return <ConnectedReviewRunner mode={mode} languageCode={languageCode} goBack={goBack} />;
}

function ConnectedReviewRunner(props: ValidationRunnerProps) {
  const { user } = useUser();
  return (
    <ReviewQueryBoundary
      key={`${user?.id ?? 'guest'}|${props.languageCode ?? ''}|${props.mode ?? 'review'}`}
    >
      <AccountReviewWorkspace {...props} />
    </ReviewQueryBoundary>
  );
}

class ReviewQueryBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-screen bg-background px-4 py-12">
        <Card className="mx-auto max-w-lg space-y-3 p-8 text-center">
          <h1 className="text-xl font-semibold">Review information is unavailable</h1>
          <p className="text-sm text-muted-foreground">
            We could not load this account’s review information. Retry the current screen or reload
            to discard it.
          </p>
          <Button variant="outline" onClick={() => this.setState({ failed: false })}>
            Retry loading
          </Button>
          <Button variant="ghost" onClick={() => window.location.reload()}>
            Reload this screen
          </Button>
        </Card>
      </main>
    );
  }
}

function AccountReviewWorkspace({ mode, languageCode, goBack }: ValidationRunnerProps) {
  const r = useChangaReview(mode!, languageCode);
  const picker = (
    <>
      <LanguageSelect languages={r.languages} value={r.language} onChange={r.chooseLanguage} />
      {r.canPrepareHeld && r.canWrite && (
        <div className="my-3 space-y-2">
          <Button
            variant="outline"
            disabled={r.pending || r.uncertain || r.preparingHeld || r.heldPreparationDone}
            onClick={r.prepareOlderHeld}
          >
            {r.preparingHeld ? 'Preparing held work...' : 'Prepare older held work'}
          </Button>
          {r.heldPreparationMessage && (
            <p role="status" className="text-sm text-muted-foreground">
              {r.heldPreparationMessage}
            </p>
          )}
        </div>
      )}
      {(r.pending || r.uncertain) && (
        <p className="mt-2 text-xs text-muted-foreground">
          Changing language discards these notes and retry state. An action already sent may still
          complete.
        </p>
      )}
    </>
  );
  if (r.authLoading || !r.isLoaded)
    return (
      <Shell title="Community review">
        <Loading text="Checking your signed-in account…" />
      </Shell>
    );
  if (!r.actor || !r.isAuthenticated)
    return (
      <Shell title="Community review">
        <Message
          title="Sign in required"
          text="Sign in with your account to access Changa review."
        />
      </Shell>
    );
  if (r.access === undefined)
    return (
      <Shell title="Community review">
        <Loading text="Checking Changa access…" />
      </Shell>
    );
  if (r.access.status !== 'ready')
    return (
      <Shell title="Community review">
        <Message
          title="Changa access unavailable"
          text="Your account does not have access to this Changa workspace."
        />
      </Shell>
    );
  if (!r.languages.length)
    return (
      <Shell title="Community review">
        <Message
          title="No review languages available"
          text="There are no permitted languages for this account."
        />
      </Shell>
    );
  if (!r.language) return <Shell title="Community review">{picker}</Shell>;
  if (r.role === undefined)
    return (
      <Shell title="Community review">
        {picker}
        <Loading text="Checking your review role…" />
      </Shell>
    );
  if (!r.qualified)
    return (
      <Shell title="Community review">
        <Message
          title="Review role required"
          text={
            mode === 'moderation'
              ? 'This workspace is available to language moderators only.'
              : 'An active reviewer or expert role is required for this language.'
          }
        />
        {picker}
        <Button variant="ghost" onClick={goBack}>
          Back
        </Button>
      </Shell>
    );
  if (r.queue === undefined)
    return (
      <Shell title={mode === 'moderation' ? 'Moderation review' : 'Community review'}>
        {picker}
        <Loading text="Loading eligible work…" />
      </Shell>
    );
  if ((r.queue.length === 0 || !r.selected) && !r.pending && !r.uncertain)
    return (
      <Shell title={mode === 'moderation' ? 'Moderation review' : 'Community review'}>
        {picker}
        <Message
          title={r.notice ?? 'No eligible work in this queue window'}
          text={
            r.notice
              ? 'The server acknowledged the action. This selected queue window has no eligible items right now.'
              : 'This selected queue window has no eligible items right now.'
          }
        />
        {r.hasMore && (
          <Button variant="outline" onClick={r.loadMore}>
            Look for more work
          </Button>
        )}
        <Button variant="ghost" onClick={goBack}>
          Back
        </Button>
      </Shell>
    );
  if (!r.selected)
    return (
      <Shell title={mode === 'moderation' ? 'Moderation review' : 'Community review'}>
        {picker}
        <Loading text="Restoring the captured review item…" />
      </Shell>
    );
  const item = r.selected;
  return (
    <Shell title={mode === 'moderation' ? 'Moderation review' : 'Community review'}>
      {picker}
      {r.hasMore && (
        <Button
          className="mb-4"
          variant="outline"
          disabled={r.pending || r.uncertain}
          onClick={r.loadMore}
        >
          Next queue page (discards notes)
        </Button>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-muted px-2.5 py-1">
          <Languages className="mr-1 inline size-3" />
          {item.languageCode}
          {item.dialectCode ? ` · ${item.dialectCode}` : ''}
        </span>
        <span className="rounded-full bg-muted px-2.5 py-1">
          {changaTaskShortLabel(item.submissionType)}
        </span>
        {item.requiresModerator && (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">
            Needs moderator attention
          </span>
        )}
      </div>
      <div className="mt-4">
        {r.bundle === undefined ? (
          <Loading text="Loading the submission…" />
        ) : r.bundle === null ? (
          <>
            <Message
              title="Submission unavailable"
              text="This item is no longer available. Reload the queue to continue."
            />
            <Button variant="outline" onClick={r.reload}>
              Reload queue (discards notes)
            </Button>
          </>
        ) : (
          <>
            {r.bundle.viewerRole === 'moderator' && item.requiresModerator && (
              <ModeratorContext bundle={r.bundle} />
            )}
            {r.bundle.sourceText && <TextBlock label="Prompt" text={r.bundle.sourceText} />}
            {r.bundle.targetText && (
              <TextBlock label="Submitted answer" text={r.bundle.targetText} />
            )}
            {r.bundle.contextNote && (
              <p className="mt-3 text-sm text-muted-foreground">Context: {r.bundle.contextNote}</p>
            )}
            <p className="mt-4 rounded border bg-muted/30 p-3 text-xs text-muted-foreground">
              Text review only. A recorded decision does not establish quality clearance, curation,
              training permission, or export rights.
            </p>
          </>
        )}
        {r.bundle && (
          <div className="mt-5 space-y-3">
            {!r.canWrite && (
              <p className="rounded border bg-muted/40 p-3 text-sm">
                Changa intake is closed. This item is read only and no review action can be
                recorded.
              </p>
            )}
            {mode === 'moderation' || item.requiresModerator ? (
              <>
                {r.bundle.canResolve ? (
                  <>
                    <Label htmlFor="moderation-reason">
                      Required moderation reason (1–1000 characters)
                    </Label>
                    <Textarea
                      id="moderation-reason"
                      disabled={r.pending || r.uncertain || !r.canWrite}
                      value={r.reason}
                      aria-describedby="moderation-reason-limit"
                      onChange={(e) => r.setReason(e.target.value)}
                    />
                    <NoteLimit id="moderation-reason-limit" length={r.reason.length} />
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['accepted', 'Accept'],
                          ['rejected', 'Reject'],
                          ['needs_fix', 'Needs fix'],
                          ['resume_peer_review', 'Resume peer review'],
                        ] as const
                      ).map(([v, label]) => (
                        <Button
                          key={v}
                          disabled={
                            r.pending ||
                            r.uncertain ||
                            !r.canWrite ||
                            !r.reason.trim() ||
                            r.reason.length > 1000
                          }
                          onClick={() => r.resolve(v)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </>
                ) : (
                  <Message
                    title="Moderator assignment unavailable"
                    text="This item cannot be resolved by this moderator account."
                  />
                )}
              </>
            ) : (
              <>
                <Label htmlFor="review-comment">
                  Review comment (optional, max 1000 characters)
                </Label>
                <Textarea
                  id="review-comment"
                  disabled={r.pending || r.uncertain || !r.canWrite}
                  value={r.comment}
                  aria-describedby="review-comment-limit"
                  onChange={(e) => r.setComment(e.target.value)}
                />
                <NoteLimit id="review-comment-limit" length={r.comment.length} />
                {['wrong_language', 'duplicate', 'unsafe'].includes(r.vote) && (
                  <p className="text-sm">Issue code: {r.vote}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['accept', 'Accept'],
                      ['minor_fix', 'Needs a small fix'],
                      ['wrong_language', 'Wrong language'],
                      ['duplicate', 'Duplicate'],
                      ['unsafe', 'Unsafe content'],
                    ] as const
                  ).map(([v, label]) => (
                    <Button
                      variant={r.vote === v ? 'default' : 'outline'}
                      aria-pressed={r.vote === v}
                      key={v}
                      disabled={r.pending || r.uncertain || !r.canWrite}
                      onClick={() => r.setVote(v)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                <Button
                  disabled={r.pending || r.uncertain || !r.canWrite || r.comment.length > 1000}
                  onClick={() => r.submitVote(r.vote)}
                >
                  <CheckCircle2 className="mr-2 size-4" />
                  Submit review
                </Button>
                <Label htmlFor="escalation-reason">Escalation reason (1–1000 characters)</Label>
                <Textarea
                  id="escalation-reason"
                  disabled={r.pending || r.uncertain || !r.canWrite}
                  value={r.reason}
                  aria-describedby="escalation-reason-limit"
                  onChange={(e) => r.setReason(e.target.value)}
                />
                <NoteLimit id="escalation-reason-limit" length={r.reason.length} />
                <Button
                  variant="outline"
                  disabled={
                    r.pending ||
                    r.uncertain ||
                    !r.canWrite ||
                    !r.reason.trim() ||
                    r.reason.length > 1000
                  }
                  onClick={r.escalate}
                >
                  <Flag className="mr-2 size-4" />
                  Escalate to moderator
                </Button>
              </>
            )}
          </div>
        )}
        {r.pending && (
          <p className="mt-3 text-sm" role="status">
            <Loader2 className="mr-2 inline size-4 animate-spin" />
            Sending this exact review snapshot…
          </p>
        )}
        {r.error && (
          <div className="mt-3 space-y-2">
            <p role="alert" className="rounded bg-destructive/10 p-3 text-sm text-destructive">
              {r.error}
            </p>
            {r.uncertain && (
              <Button variant="outline" disabled={r.pending || !r.canWrite} onClick={r.retry}>
                Retry exact same action
              </Button>
            )}
            <Button variant="ghost" onClick={r.reload}>
              Reload and discard this screen state
            </Button>
          </div>
        )}
        {r.notice && (
          <p role="status" className="mt-3 text-sm text-emerald-700">
            {r.notice}
          </p>
        )}
      </div>
      <footer className="mt-5 flex justify-start">
        <Button variant="ghost" onClick={goBack}>
          Back
        </Button>
      </footer>
    </Shell>
  );
}

function NoteLimit({ id, length }: { id: string; length: number }) {
  return (
    <p id={id} className="text-xs text-muted-foreground" role={length > 1000 ? 'alert' : undefined}>
      {length > 1000
        ? 'Use 1000 characters or fewer. Your full notes remain here.'
        : `${length}/1000 characters`}
    </p>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        </header>
        <Card className="space-y-4 p-5 sm:p-6">{children}</Card>
      </div>
    </main>
  );
}
function Loading({ text }: { text: string }) {
  return (
    <p className="py-5 text-center text-sm text-muted-foreground">
      <Loader2 className="mr-2 inline size-5 animate-spin" />
      {text}
    </p>
  );
}
function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="py-5 text-center">
      <ShieldAlert className="mx-auto size-7 text-muted-foreground" />
      <h2 className="mt-2 font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
function LanguageSelect({
  languages,
  value,
  onChange,
}: {
  languages: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Label htmlFor="review-language">Choose a permitted language</Label>
      <select
        id="review-language"
        className="mt-2 w-full rounded-md border bg-background p-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Select language</option>
        {languages.map((language) => (
          <option key={language} value={language}>
            {language}
          </option>
        ))}
      </select>
    </div>
  );
}
function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <section className="mt-4 rounded-xl border bg-muted/30 p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-base leading-relaxed">{text}</p>
    </section>
  );
}
function ModeratorContext({
  bundle,
}: {
  bundle: NonNullable<FunctionReturnType<typeof api.changa.validation.getValidationBundle>>;
}) {
  const context = bundle.moderationContext;
  return (
    <section className="mb-4 rounded border border-amber-400/50 bg-amber-50/40 p-3">
      <h2 className="font-semibold">Moderator review context</h2>
      <p className="mt-1 text-xs">
        Stored processing status evidence; completion does not mean a check passed.
      </p>
      {context?.qualityFlags?.length ? (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {context.qualityFlags.map((flag) => (
            <li key={flag}>{flag}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm">No quality flags were returned.</p>
      )}
      {context?.processingRuns?.map((run, i) => (
        <p className="text-sm" key={`${run.processor}-${i}`}>
          {run.processor}: {run.status}
        </p>
      ))}
      {context?.escalationReasons?.map((reason, i) => (
        <p className="mt-2 text-sm" key={i}>
          Escalation reason: {reason}
        </p>
      ))}
      {bundle.votes.map((entry, i) => (
        <div className="mt-2 border-t pt-2 text-sm" key={i}>
          <span>Vote: {entry.vote}</span>
          {entry.issueCodes?.map((code) => (
            <span className="ml-2" key={code}>
              {code}
            </span>
          ))}
          {entry.comment && <p>{entry.comment}</p>}
        </div>
      ))}
    </section>
  );
}

export type ValidationSubmissionId =
  import('../../../convex/_generated/dataModel').Id<'changaSubmissions'>;
