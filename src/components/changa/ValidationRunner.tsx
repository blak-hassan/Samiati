'use client';

import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { CheckCircle2, Flag, Languages, Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { changaTaskShortLabel } from '../../lib/changa';
import {
  formatProcessorLabel,
  AUDIO_REVIEW_ISSUE_CHIPS,
  formatQualityFlagLabel,
  formatReviewIssueCode,
  formatReviewVoteLabel,
  formatTriageReasonLabel,
  getReviewerBadge,
  getReviewRubric,
  hasRequiredReviewFeedback,
  MODERATION_REASON_TEMPLATES,
  PEER_REVIEW_VERDICTS,
  REVIEW_ISSUE_CHIPS,
  REVIEW_SESSION_GOAL,
  verdictRequiresFeedback,
} from '../../lib/changaReview';
import { isDemoMode } from '../../lib/appMode';
import { getProductLanguage } from '../../lib/productLanguages';
import { reviewItemKey, useChangaReview, type ChangaReviewMode } from '../../hooks/useChangaReview';
import { api } from '../../../convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import { ChangaSectionNav } from './ChangaSectionNav';
import { ReviewLanguageMenu } from './ReviewLanguageMenu';
import { PrivateRecordingPlayback } from './PrivateRecordingPlayback';

const FALLBACK_LANGUAGE_LABELS: Record<string, string> = {
  sheng: 'Sheng',
  sw: 'Kiswahili',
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
  yo: 'Yorùbá',
};

function reviewLanguageName(code: string) {
  return getProductLanguage(code)?.name ?? FALLBACK_LANGUAGE_LABELS[code] ?? code;
}

const LINK_PRIMARY_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';
const LINK_OUTLINE_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

const TASK_TYPE_FILTER_OPTIONS = [
  ['', 'All types'],
  ['lexicon_entry', 'Words'],
  ['phrase_translation', 'Phrases'],
  ['sentence_translation', 'Sentences'],
  ['audio_reading', 'Audio and pronunciation'],
] as const;

const TRIAGE_FILTER_OPTIONS = [
  ['all', 'All'],
  ['vote_split', 'Vote split'],
  ['peer_escalation', 'Peer escalation'],
  ['flagged', 'Flagged'],
  ['held', 'Held'],
  ['mine', 'Claimed by me'],
] as const;

interface ValidationRunnerProps {
  languageCode?: string;
  campaignId?: string;
  submissionId?: string;
  goBack: () => void;
  mode?: ChangaReviewMode;
}

export default function ValidationRunner({
  languageCode,
  campaignId,
  submissionId,
  goBack,
  mode = 'review',
}: ValidationRunnerProps) {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-12">
        <div className="mx-auto max-w-xl space-y-4">
          <ChangaSectionNav
            pathname={
              mode === 'moderation' ? '/dashboard/moderation-dashboard' : '/dashboard/validate'
            }
          />
          <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
            <h1 className="text-xl font-semibold">Review is unavailable in demo mode</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to the connected Changa workspace to review submissions.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                className="inline-flex min-h-11 items-center px-3 text-sm underline"
                onClick={goBack}
              >
                Back
              </button>
              <Link href="/dashboard/maktaba" className={LINK_OUTLINE_CLASS}>
                Explore Maktaba
              </Link>
            </div>
          </Card>
        </div>
      </main>
    );
  }
  return (
    <ConnectedReviewRunner
      mode={mode}
      languageCode={languageCode}
      campaignId={campaignId}
      submissionId={submissionId}
      goBack={goBack}
    />
  );
}

function ConnectedReviewRunner(props: ValidationRunnerProps) {
  const { user } = useUser();
  return (
    <ReviewQueryBoundary
      key={`${user?.id ?? 'guest'}|${props.languageCode ?? ''}|${props.campaignId ?? ''}|${props.submissionId ?? ''}|${props.mode ?? 'review'}`}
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
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-12">
        <div className="mx-auto max-w-xl space-y-4">
          <ChangaSectionNav pathname="/dashboard/validate" />
          <Card className="mx-auto max-w-lg space-y-3 p-8 text-center">
            <h1 className="text-xl font-semibold">Review information is unavailable</h1>
            <p className="text-sm text-muted-foreground">
              We could not load this account’s review information. Retry the current screen or
              reload to discard it.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => this.setState({ failed: false })}
              >
                Retry loading
              </Button>
              <Button variant="ghost" className="min-h-11" onClick={() => window.location.reload()}>
                Reload this screen
              </Button>
            </div>
          </Card>
        </div>
      </main>
    );
  }
}

function AccountReviewWorkspace({
  mode,
  languageCode,
  campaignId,
  submissionId,
  goBack,
}: ValidationRunnerProps) {
  const r = useChangaReview(mode!, languageCode, campaignId, submissionId);
  const [pendingContextChange, setPendingContextChange] = useState<
    | { kind: 'language'; value: string }
    | { kind: 'next-page' }
    | { kind: 'skip' }
    | { kind: 'select'; value: string }
    | null
  >(null);
  const navPathname =
    mode === 'moderation' ? '/dashboard/moderation-dashboard' : '/dashboard/validate';
  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(navPathname)}`;
  const issueCodes = useMemo(() => r.issueCodes ?? [], [r.issueCodes]);
  const suggestedFix = r.suggestedFix ?? '';
  const hasUnsavedNotes = Boolean(
    r.comment.trim() || r.reason.trim() || suggestedFix.trim() || issueCodes.length > 0
  );
  const feedbackSatisfied = hasRequiredReviewFeedback(r.vote, issueCodes, r.comment);
  const canKeyboardPeerReview = Boolean(
    mode !== 'moderation' &&
    r.selected &&
    !r.selected.requiresModerator &&
    r.bundle &&
    r.canWrite &&
    !r.pending &&
    !r.uncertain
  );

  useEffect(() => {
    if (!canKeyboardPeerReview || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        if (
          r.vote &&
          r.comment.length <= 1000 &&
          suggestedFix.length <= 1000 &&
          hasRequiredReviewFeedback(r.vote, issueCodes, r.comment)
        ) {
          event.preventDefault();
          void r.submitVote(r.vote);
        }
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((event.key === 's' || event.key === 'S') && typeof r.skipCurrent === 'function') {
        event.preventDefault();
        if (hasUnsavedNotes) {
          setPendingContextChange({ kind: 'skip' });
        } else {
          r.skipCurrent();
        }
        return;
      }
      const matched = PEER_REVIEW_VERDICTS.find((entry) => entry.shortcut === event.key);
      if (matched) {
        event.preventDefault();
        r.setVote(matched.value);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canKeyboardPeerReview, hasUnsavedNotes, issueCodes, r, suggestedFix]);

  const handleLanguageChange = (nextValue: string) => {
    if (!nextValue || nextValue === r.language || r.pending || r.uncertain) return;
    if (hasUnsavedNotes) {
      setPendingContextChange({ kind: 'language', value: nextValue });
      return;
    }
    setPendingContextChange(null);
    r.chooseLanguage(nextValue);
  };

  const handleLoadMore = () => {
    if (hasUnsavedNotes && !r.pending && !r.uncertain) {
      setPendingContextChange({ kind: 'next-page' });
      return;
    }
    setPendingContextChange(null);
    r.loadMore();
  };

  const handleSkipCurrent = () => {
    if (typeof r.skipCurrent !== 'function') return;
    if (hasUnsavedNotes && !r.pending && !r.uncertain) {
      setPendingContextChange({ kind: 'skip' });
      return;
    }
    setPendingContextChange(null);
    r.skipCurrent();
  };

  const handleSelectTriageItem = (itemKey: string) => {
    if (typeof r.selectItem !== 'function') return;
    if (hasUnsavedNotes && !r.pending && !r.uncertain) {
      setPendingContextChange({ kind: 'select', value: itemKey });
      return;
    }
    setPendingContextChange(null);
    r.selectItem(itemKey);
  };

  const confirmContextChange = () => {
    if (r.pending || r.uncertain) return;
    const action = pendingContextChange;
    setPendingContextChange(null);
    if (!action) return;
    if (action.kind === 'language') r.chooseLanguage(action.value);
    else if (action.kind === 'skip') {
      if (typeof r.skipCurrent === 'function') r.skipCurrent();
    } else if (action.kind === 'select') {
      if (typeof r.selectItem === 'function') r.selectItem(action.value);
    } else r.loadMore();
  };

  const summaryByLanguage = new Map<string, NonNullable<typeof r.queueSummary>[number]>(
    (r.queueSummary ?? []).map((entry) => [entry.languageCode, entry])
  );
  const currentLangSummary = r.language ? summaryByLanguage.get(r.language) : undefined;
  const activeCampaignId = r.selectedCampaignId || campaignId || '';
  const languageQuery = r.language ? `?language=${encodeURIComponent(r.language)}` : '';
  const scopedQuery = (() => {
    const params = new URLSearchParams();
    if (r.language) params.set('language', r.language);
    if (activeCampaignId) params.set('campaignId', activeCampaignId);
    const s = params.toString();
    return s ? `?${s}` : '';
  })();

  const modeSwitcher =
    r.role === 'language_moderator' ? (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Review queues" className="flex flex-wrap gap-2">
          <Link
            href={`/dashboard/validate${scopedQuery}`}
            aria-current={mode === 'review' ? 'page' : undefined}
            className={mode === 'review' ? LINK_PRIMARY_CLASS : LINK_OUTLINE_CLASS}
          >
            Community review
          </Link>
          <Link
            href={`/dashboard/moderation-dashboard${scopedQuery}`}
            aria-current={mode === 'moderation' ? 'page' : undefined}
            className={mode === 'moderation' ? LINK_PRIMARY_CLASS : LINK_OUTLINE_CLASS}
          >
            Moderation queue
            {currentLangSummary && currentLangSummary.moderationCount > 0
              ? ` (${currentLangSummary.moderationCount})`
              : ''}
          </Link>
        </nav>
        <Link href={`/dashboard/moderation-log${languageQuery}`} className={LINK_OUTLINE_CLASS}>
          Audit log
        </Link>
      </div>
    ) : null;

  const sessionReviewedCount = r.sessionReviewedCount ?? 0;
  const reviewerStatsBar =
    r.qualified && (r.reviewerStatus || sessionReviewedCount > 0) ? (
      <section
        aria-label="Reviewer session progress"
        className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">
              Session: {sessionReviewedCount}/{REVIEW_SESSION_GOAL} reviewed
            </span>
            {r.reviewerStatus && (
              <>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                  {getReviewerBadge(
                    r.reviewerStatus.totalReviews + sessionReviewedCount,
                    r.reviewerStatus.agreementRate
                  )}
                </span>
                {r.reviewerStatus.agreementRate !== null && (
                  <span className="text-muted-foreground">
                    {r.reviewerStatus.agreementRate}% agreement ({r.reviewerStatus.resolvedCount}{' '}
                    settled)
                  </span>
                )}
              </>
            )}
          </div>
          <span
            className="text-muted-foreground"
            title="Peer review is blind so reviewers do not anchor on each other. Two matching votes finalize an entry; disagreements go to a language moderator."
          >
            Blind consensus · 2 matching votes finalize
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{
              width: `${Math.min(100, Math.round((sessionReviewedCount / REVIEW_SESSION_GOAL) * 100))}%`,
            }}
          />
        </div>
      </section>
    ) : null;

  const queueFilters =
    r.qualified && r.language && typeof r.setTaskTypeFilter === 'function' ? (
      <div className="space-y-2 rounded-xl border border-border/60 bg-muted/15 p-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by task type"
        >
          {TASK_TYPE_FILTER_OPTIONS.filter(
            ([value]) =>
              value !== 'audio_reading' || (r.access?.status === 'ready' && r.access.audioEnabled)
          ).map(([value, label]) => (
            <button
              key={value || 'all'}
              type="button"
              aria-pressed={(r.taskTypeFilter ?? '') === value}
              disabled={r.pending || r.uncertain}
              onClick={() => r.setTaskTypeFilter(value)}
              className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                (r.taskTypeFilter ?? '') === value
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
          {typeof r.setPriorityFilter === 'function' && (
            <button
              type="button"
              aria-pressed={r.priorityFilter === 'resubmissions'}
              disabled={r.pending || r.uncertain}
              onClick={() =>
                r.setPriorityFilter(
                  r.priorityFilter === 'resubmissions' ? 'default' : 'resubmissions'
                )
              }
              className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                r.priorityFilter === 'resubmissions'
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              Resubmissions first
            </button>
          )}
        </div>
        {currentLangSummary &&
          currentLangSummary.campaigns.length > 0 &&
          typeof r.setSelectedCampaignId === 'function' && (
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="review-campaign-filter" className="text-xs text-muted-foreground">
                Challenge
              </Label>
              <select
                id="review-campaign-filter"
                disabled={r.pending || r.uncertain}
                value={r.selectedCampaignId ?? ''}
                onChange={(e) => r.setSelectedCampaignId(e.target.value)}
                className="min-h-9 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <option value="">All challenges in {reviewLanguageName(r.language)}</option>
                {currentLangSummary.campaigns.map((camp) => (
                  <option key={camp._id} value={camp._id}>
                    {camp.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        {mode === 'moderation' && typeof r.setTriageFilter === 'function' && (
          <div
            className="flex flex-wrap items-center gap-1.5 pt-1"
            role="group"
            aria-label="Filter moderation triage"
          >
            {TRIAGE_FILTER_OPTIONS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={(r.triageFilter ?? 'all') === value}
                disabled={r.pending || r.uncertain}
                onClick={() => r.setTriageFilter(value)}
                className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                  (r.triageFilter ?? 'all') === value
                    ? 'border-amber-700 bg-amber-700 text-white'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    ) : null;

  const picker = (
    <>
      {modeSwitcher}
      {reviewerStatsBar}
      {activeCampaignId && (
        <div
          role="status"
          className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm"
        >
          <span>Showing submissions from one challenge.</span>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/dashboard/changa-campaigns?campaignId=${encodeURIComponent(activeCampaignId)}`}
              className={LINK_OUTLINE_CLASS}
            >
              Open challenge
            </Link>
            <Link href={`${navPathname}${languageQuery}`} className={LINK_OUTLINE_CLASS}>
              Show all reviews
            </Link>
          </div>
        </div>
      )}
      <ReviewLanguageMenu
        id="review-language"
        languages={r.languages.map((language) => {
          const summary = summaryByLanguage.get(language);
          return {
            value: language,
            label: reviewLanguageName(language),
            count: mode === 'moderation' ? summary?.moderationCount : summary?.pendingCount,
          };
        })}
        value={r.language}
        defaultOption={{ value: '', label: 'Choose a permitted language', disabled: true }}
        disabled={r.pending || r.uncertain}
        onChange={handleLanguageChange}
      />
      {queueFilters}
      {pendingContextChange && (
        <div
          role="alert"
          className="my-3 space-y-2 rounded-lg border border-amber-400/50 bg-amber-50/40 p-3 text-sm dark:bg-amber-950/20"
        >
          <p className="font-medium">
            {pendingContextChange.kind === 'language'
              ? `Switch to ${reviewLanguageName(pendingContextChange.value)} and discard your unsaved notes?`
              : pendingContextChange.kind === 'skip'
                ? 'Skip this item for now and discard your unsaved notes?'
                : pendingContextChange.kind === 'select'
                  ? 'Switch to another triage item and discard your unsaved notes?'
                  : 'Move to the next queue page and discard your unsaved notes?'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setPendingContextChange(null)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              className="min-h-11"
              disabled={r.pending || r.uncertain}
              onClick={confirmContextChange}
            >
              Discard notes and continue
            </Button>
          </div>
        </div>
      )}
      {r.canPrepareHeld && r.canWrite && (
        <div className="my-3 space-y-2">
          <Button
            variant="outline"
            className="min-h-11"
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
      <Shell title="Community review" pathname={navPathname}>
        <Loading text="Checking your signed-in account…" />
      </Shell>
    );
  if (!r.actor || !r.isAuthenticated)
    return (
      <Shell title="Community review" pathname={navPathname}>
        <Message
          title="Sign in required"
          text="Sign in with your account to access Changa review."
        />
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={signInHref} className={LINK_PRIMARY_CLASS}>
            Sign in
          </Link>
          <Link href="/dashboard/changa" className={LINK_OUTLINE_CLASS}>
            Back to Changa
          </Link>
        </div>
      </Shell>
    );
  if (r.access === undefined)
    return (
      <Shell title="Community review" pathname={navPathname}>
        <Loading text="Checking Changa access…" />
      </Shell>
    );
  if (r.access.status !== 'ready')
    return (
      <Shell title="Community review" pathname={navPathname}>
        <Message
          title="Changa access unavailable"
          text="Your account does not have access to this Changa workspace."
        />
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/dashboard/maktaba" className={LINK_OUTLINE_CLASS}>
            Explore Maktaba
          </Link>
          <Button variant="ghost" className="min-h-11" onClick={goBack}>
            Back
          </Button>
        </div>
      </Shell>
    );
  if (!r.languages.length)
    return (
      <Shell title="Community review" pathname={navPathname}>
        <Message
          title="No review languages available"
          text="There are no permitted languages for this account."
        />
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/dashboard/changa" className={LINK_OUTLINE_CLASS}>
            Back to Changa
          </Link>
          <Button variant="ghost" className="min-h-11" onClick={goBack}>
            Back
          </Button>
        </div>
      </Shell>
    );
  if (!r.language)
    return (
      <Shell title="Community review" pathname={navPathname}>
        {picker}
        <p className="text-sm text-muted-foreground">
          Select one of your permitted languages above to load eligible submissions for review.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" className="min-h-11" onClick={goBack}>
            Back
          </Button>
        </div>
      </Shell>
    );
  if (r.role === undefined)
    return (
      <Shell title="Community review" pathname={navPathname}>
        {picker}
        <Loading text="Checking your review role…" />
      </Shell>
    );
  if (!r.qualified) {
    const acceptedCount = r.reviewerStatus?.acceptedCount ?? 0;
    const requiredAccepted = r.reviewerStatus?.requiredAcceptedCount ?? 3;
    const isRevoked = Boolean(r.reviewerStatus?.isRevoked);
    return (
      <Shell title="Community review" pathname={navPathname}>
        <Message
          title="Review role required"
          text={
            mode === 'moderation'
              ? 'This workspace is available to language moderators only.'
              : 'An active reviewer or expert role is required for this language.'
          }
        />
        {mode !== 'moderation' && (
          <section className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-4 text-sm">
            {isRevoked ? (
              <p className="text-muted-foreground">
                Reviewer access for {reviewLanguageName(r.language)} is currently paused for this
                account. Contact a language moderator to review your access.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">Unlock Peer Review automatically</p>
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                    {Math.min(acceptedCount, requiredAccepted)} / {requiredAccepted} accepted
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Peer Review unlocks automatically for any signed-in member after{' '}
                  {requiredAccepted} accepted contributions (or immediately when invited by a
                  challenge moderator).
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((acceptedCount / requiredAccepted) * 100))}%`,
                    }}
                  />
                </div>
              </>
            )}
          </section>
        )}
        {picker}
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard/changa" className={LINK_PRIMARY_CLASS}>
            Contribute in Changa
          </Link>
          <Link href="/dashboard/changa-campaigns" className={LINK_OUTLINE_CLASS}>
            Browse challenges
          </Link>
          <Button variant="ghost" className="min-h-11" onClick={goBack}>
            Back
          </Button>
        </div>
      </Shell>
    );
  }
  if (r.queue === undefined)
    return (
      <Shell
        title={mode === 'moderation' ? 'Moderation review' : 'Community review'}
        pathname={navPathname}
      >
        {picker}
        <Loading text="Loading eligible work…" />
      </Shell>
    );
  if ((r.queue.length === 0 || !r.selected) && !r.pending && !r.uncertain)
    return (
      <Shell
        title={mode === 'moderation' ? 'Moderation review' : 'Community review'}
        pathname={navPathname}
      >
        {picker}
        <Message
          title={r.notice ?? 'No eligible work in this queue window'}
          text={
            r.notice
              ? 'The server acknowledged the action. This selected queue window has no eligible items right now.'
              : 'This selected queue window has no eligible items right now.'
          }
        />
        <div className="flex flex-wrap gap-2">
          {(r.skippedCount ?? 0) > 0 && typeof r.resetSkipped === 'function' && (
            <Button variant="outline" className="min-h-11" onClick={r.resetSkipped}>
              Show {r.skippedCount} skipped {r.skippedCount === 1 ? 'item' : 'items'} again
            </Button>
          )}
          {r.hasMore && (
            <Button variant="outline" className="min-h-11" onClick={r.loadMore}>
              Look for more work
            </Button>
          )}
          <Button variant="ghost" className="min-h-11" onClick={goBack}>
            Back
          </Button>
        </div>
      </Shell>
    );
  if (!r.selected)
    return (
      <Shell
        title={mode === 'moderation' ? 'Moderation review' : 'Community review'}
        pathname={navPathname}
      >
        {picker}
        <Loading text="Restoring the captured review item…" />
      </Shell>
    );
  const item = r.selected;
  const availableQueue = r.availableQueue ?? r.queue ?? [];
  const activeItemKey = reviewItemKey(item);
  const showIssueChips =
    r.vote !== null &&
    ['minor_fix', 'reject', 'wrong_language', 'duplicate', 'unsafe'].includes(r.vote);
  const showSuggestedFix = r.vote === 'minor_fix';
  const needsFeedbackWarning =
    r.vote !== null && verdictRequiresFeedback(r.vote) && !feedbackSatisfied;
  const showDirectFinalizeOption =
    r.bundle !== undefined &&
    r.bundle !== null &&
    (r.bundle.viewerRole === 'expert' || r.bundle.viewerRole === 'moderator') &&
    !item.requiresModerator &&
    mode !== 'moderation';
  const rubricItems = getReviewRubric(item.submissionType, reviewLanguageName(item.languageCode));

  return (
    <Shell
      title={mode === 'moderation' ? 'Moderation review' : 'Community review'}
      pathname={navPathname}
      wide={mode === 'moderation'}
    >
      {picker}
      {r.hasMore && (
        <Button
          className="mb-2 min-h-11"
          variant="outline"
          disabled={r.pending || r.uncertain}
          onClick={handleLoadMore}
        >
          Next queue page{hasUnsavedNotes ? ' (asks before discarding notes)' : ''}
        </Button>
      )}
      {mode === 'moderation' && availableQueue.length > 0 && (
        <section
          aria-label="Moderation triage queue"
          className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              Triage queue ({availableQueue.length} {availableQueue.length === 1 ? 'item' : 'items'}
              )
            </span>
            <span className="text-muted-foreground">Select any item to inspect and resolve</span>
          </div>
          <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {availableQueue.map((entry) => {
              const entryKey = reviewItemKey(entry);
              const isSelected = entryKey === activeItemKey;
              return (
                <button
                  key={entryKey}
                  type="button"
                  disabled={r.pending || r.uncertain}
                  onClick={() => handleSelectTriageItem(entryKey)}
                  className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                    isSelected
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background hover:border-primary/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                      {formatTriageReasonLabel(entry.triageReason)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {entry.assignedToMe
                        ? 'Claimed by you'
                        : entry.assignmentStatus === 'assigned'
                          ? 'Assigned'
                          : 'Open'}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 font-medium text-foreground">
                    {entry.sourceText || entry.targetText || 'Untitled submission'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {changaTaskShortLabel(entry.submissionType)} · Rev {entry.revision}
                    {entry.campaignTitle ? ` · ${entry.campaignTitle}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-muted px-2.5 py-1">
          <Languages className="mr-1 inline size-3" aria-hidden="true" />
          {reviewLanguageName(item.languageCode)}
          {item.dialectCode ? ` · ${item.dialectCode}` : ''}
        </span>
        <span className="rounded-full bg-muted px-2.5 py-1">
          {changaTaskShortLabel(item.submissionType)}
        </span>
        {(r.bundle?.campaignTitle || item.campaignTitle) && (
          <span className="rounded-full bg-primary/10 px-2.5 py-1 font-medium text-primary">
            Challenge: {r.bundle?.campaignTitle ?? item.campaignTitle}
          </span>
        )}
        {item.revision > 1 && (
          <span className="rounded-full bg-blue-100 px-2.5 py-1 font-medium text-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
            Resubmitted (Rev {item.revision})
          </span>
        )}
        <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
          {r.queue.length} {r.queue.length === 1 ? 'item' : 'items'} in window
          {r.hasMore ? '+' : ''}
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
              <ModeratorContext
                bundle={r.bundle}
                canClaim={
                  r.canWrite && !r.pending && !r.uncertain && typeof r.claimCurrent === 'function'
                }
                claimPending={Boolean(r.claimPending)}
                onClaim={r.claimCurrent}
              />
            )}
            {r.bundle.previousRevisionFeedback && (
              <section
                aria-label="Previous revision feedback"
                className="mb-4 rounded-xl border border-blue-400/40 bg-blue-50/40 p-3 text-xs dark:bg-blue-950/20"
              >
                <p className="font-semibold text-foreground">
                  Previous fix requested on Rev {r.bundle.previousRevisionFeedback.revision}
                </p>
                {r.bundle.previousRevisionFeedback.issueCodes.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {r.bundle.previousRevisionFeedback.issueCodes.map((code) => (
                      <span
                        key={code}
                        className="rounded-full bg-blue-500/15 px-2 py-0.5 font-medium text-blue-900 dark:text-blue-200"
                      >
                        {formatReviewIssueCode(code)}
                      </span>
                    ))}
                  </div>
                )}
                {r.bundle.previousRevisionFeedback.comments.map((note, idx) => (
                  <p key={idx} className="mt-1 text-muted-foreground">
                    “{note}”
                  </p>
                ))}
                {r.bundle.previousRevisionFeedback.suggestedFixes.map((fix, idx) => (
                  <p key={idx} className="mt-1 font-medium text-foreground">
                    Suggested fix: {fix}
                  </p>
                ))}
              </section>
            )}
            {r.bundle.taskInstructions && (
              <p className="mb-3 rounded-lg bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                Task guide: {r.bundle.taskInstructions}
              </p>
            )}
            {r.bundle.sourceText && <TextBlock label="Prompt" text={r.bundle.sourceText} />}
            {r.bundle.recordingMode && r.actor && (
              <PrivateRecordingPlayback
                key={`${r.actor}:${r.bundle._id}:${r.bundle.revision}:${r.bundle.reviewRound}`}
                expectedClerkId={r.actor}
                submissionId={r.bundle._id}
                revision={r.bundle.revision}
                reviewRound={r.bundle.reviewRound}
              />
            )}
            {r.bundle.targetText && (
              <TextBlock label="Submitted answer" text={r.bundle.targetText} />
            )}
            {(r.bundle.gloss || r.bundle.partOfSpeech || r.bundle.contextNote) && (
              <dl className="mt-3 grid gap-2 rounded-xl border border-border/60 bg-muted/15 p-3 text-sm sm:grid-cols-2">
                {r.bundle.partOfSpeech && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Part of speech
                    </dt>
                    <dd className="mt-0.5 text-foreground">{r.bundle.partOfSpeech}</dd>
                  </div>
                )}
                {r.bundle.gloss && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Gloss / literal meaning
                    </dt>
                    <dd className="mt-0.5 text-foreground">{r.bundle.gloss}</dd>
                  </div>
                )}
                {r.bundle.contextNote && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Context
                    </dt>
                    <dd className="mt-0.5 text-muted-foreground">
                      Context: {r.bundle.contextNote}
                    </dd>
                  </div>
                )}
              </dl>
            )}
            <p className="mt-4 rounded border bg-muted/30 p-3 text-xs text-muted-foreground">
              {r.bundle.recordingMode ? 'Private recording for human review.' : 'Text review only.'}{' '}
              A recorded decision does not establish quality clearance, curation, training
              permission, or export rights.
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
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">
                        Quick reason templates (editable)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {MODERATION_REASON_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            disabled={r.pending || r.uncertain || !r.canWrite}
                            onClick={() => r.setReason(tpl.text)}
                            className="inline-flex min-h-9 items-center rounded-full border border-border bg-muted/30 px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-muted/60"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>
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
                <section
                  aria-label="Review rubric"
                  className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground"
                >
                  <p className="font-semibold text-foreground">
                    Quick review check ({changaTaskShortLabel(item.submissionType)})
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {rubricItems.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
                {r.fastClickWarning && (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-400/50 bg-amber-50/50 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
                  >
                    You are moving quickly — please take a moment to verify meaning, spelling, and
                    natural phrasing on each entry.
                  </p>
                )}
                <div role="group" aria-label="Review verdict" className="flex flex-wrap gap-2">
                  {PEER_REVIEW_VERDICTS.map((option) => (
                    <Button
                      variant={r.vote === option.value ? 'default' : 'outline'}
                      className="min-h-11"
                      aria-pressed={r.vote === option.value}
                      aria-keyshortcuts={option.shortcut}
                      title={`${option.description} (Shortcut: ${option.shortcut})`}
                      key={option.value}
                      disabled={r.pending || r.uncertain || !r.canWrite}
                      onClick={() => r.setVote(option.value)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                {showIssueChips && typeof r.toggleIssueCode === 'function' && (
                  <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/15 p-3">
                    <p className="text-xs font-medium text-foreground">
                      What should be improved?{' '}
                      {verdictRequiresFeedback(r.vote)
                        ? '(Pick at least 1 tag or write a short note below)'
                        : '(Optional issue tags)'}
                    </p>
                    <div role="group" aria-label="Issue tags" className="flex flex-wrap gap-1.5">
                      {(r.bundle.recordingMode ? AUDIO_REVIEW_ISSUE_CHIPS : REVIEW_ISSUE_CHIPS).map(
                        (chip) => {
                          const active = issueCodes.includes(chip.code);
                          return (
                            <button
                              key={chip.code}
                              type="button"
                              aria-pressed={active}
                              disabled={r.pending || r.uncertain || !r.canWrite}
                              onClick={() => r.toggleIssueCode(chip.code)}
                              className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                                active
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
                <Label htmlFor="review-comment">
                  Review comment (
                  {verdictRequiresFeedback(r.vote) && issueCodes.length === 0
                    ? 'required if no tag picked'
                    : 'optional'}
                  , max 1000 characters)
                </Label>
                <Textarea
                  id="review-comment"
                  disabled={r.pending || r.uncertain || !r.canWrite}
                  value={r.comment}
                  aria-describedby="review-comment-limit"
                  placeholder={
                    r.vote === 'minor_fix'
                      ? 'Share respectful, concrete coaching for the contributor…'
                      : r.vote === 'reject'
                        ? 'Briefly explain why the meaning does not match…'
                        : 'Optional note for contributors or moderators…'
                  }
                  onChange={(e) => r.setComment(e.target.value)}
                />
                <NoteLimit id="review-comment-limit" length={r.comment.length} />
                {showSuggestedFix && typeof r.setSuggestedFix === 'function' && (
                  <div className="space-y-1">
                    <Label htmlFor="review-suggested-fix">
                      Suggested correction (optional, max 1000 characters)
                    </Label>
                    <input
                      id="review-suggested-fix"
                      type="text"
                      disabled={r.pending || r.uncertain || !r.canWrite}
                      value={suggestedFix}
                      onChange={(e) => r.setSuggestedFix(e.target.value)}
                      placeholder="Write a clearer or more natural phrasing the contributor can apply…"
                      className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    />
                    <NoteLimit id="review-suggested-fix-limit" length={suggestedFix.length} />
                  </div>
                )}
                {r.vote && ['wrong_language', 'duplicate', 'unsafe'].includes(r.vote) && (
                  <p className="text-xs text-muted-foreground">
                    Issue code: {r.vote} ({formatReviewIssueCode(r.vote)})
                  </p>
                )}
                {showDirectFinalizeOption && typeof r.setFinalizeImmediately === 'function' && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      checked={Boolean(r.finalizeImmediately)}
                      disabled={r.pending || r.uncertain || !r.canWrite}
                      onChange={(e) => r.setFinalizeImmediately(e.target.checked)}
                    />
                    <span>
                      <strong className="text-foreground">
                        Finalize immediately (
                        {r.bundle.viewerRole === 'expert'
                          ? 'Verified Expert'
                          : 'Language Moderator'}{' '}
                        authority)
                      </strong>{' '}
                      — settle uncontested items in 1 review (splits still go to moderation).
                    </span>
                  </label>
                )}
                {needsFeedbackWarning && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                    Pick at least 1 issue tag or add a brief note above before submitting.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {!r.vote && r.canWrite
                    ? 'Choose a verdict above (keys 1–6), S to skip, then submit (Ctrl/⌘ + Enter).'
                    : 'Shortcuts: 1–6 choose verdict · S skip · Ctrl/⌘ + Enter submit.'}
                </p>
                <div className="sticky bottom-3 z-10 flex flex-wrap gap-2 rounded-xl border border-border/70 bg-background/95 p-2 shadow-sm backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
                  <Button
                    className="min-h-11 flex-1 sm:flex-none"
                    disabled={
                      !r.vote ||
                      r.pending ||
                      r.uncertain ||
                      !r.canWrite ||
                      r.comment.length > 1000 ||
                      suggestedFix.length > 1000 ||
                      !feedbackSatisfied
                    }
                    onClick={() => r.submitVote(r.vote)}
                  >
                    <CheckCircle2 className="mr-2 size-4" aria-hidden="true" />
                    Submit review
                  </Button>
                  {typeof r.skipCurrent === 'function' && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11"
                      disabled={r.pending || r.uncertain}
                      onClick={handleSkipCurrent}
                    >
                      Skip for now
                    </Button>
                  )}
                </div>
                <details className="rounded-xl border border-border/70 bg-muted/15 p-3">
                  <summary className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground">
                    <Flag className="size-3.5" aria-hidden="true" />
                    <span>Unsure or needs special review? Escalate to a language moderator</span>
                  </summary>
                  <div className="mt-3 space-y-2">
                    <Label htmlFor="escalation-reason">Escalation reason (1–1000 characters)</Label>
                    <Textarea
                      id="escalation-reason"
                      disabled={r.pending || r.uncertain || !r.canWrite}
                      value={r.reason}
                      aria-describedby="escalation-reason-limit"
                      placeholder="Explain why a language moderator should review this entry…"
                      onChange={(e) => r.setReason(e.target.value)}
                    />
                    <NoteLimit id="escalation-reason-limit" length={r.reason.length} />
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={
                        r.pending ||
                        r.uncertain ||
                        !r.canWrite ||
                        !r.reason.trim() ||
                        r.reason.length > 1000
                      }
                      onClick={r.escalate}
                    >
                      <Flag className="mr-2 size-4" aria-hidden="true" />
                      Escalate to moderator
                    </Button>
                  </div>
                </details>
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
          <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">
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

function Shell({
  title,
  pathname,
  wide = false,
  children,
}: {
  title: string;
  pathname: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-6 sm:py-10">
      <div className={`mx-auto ${wide ? 'max-w-3xl' : 'max-w-xl'} space-y-4`}>
        <ChangaSectionNav pathname={pathname} />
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
  canClaim,
  claimPending,
  onClaim,
}: {
  bundle: NonNullable<FunctionReturnType<typeof api.changa.validation.getValidationBundle>>;
  canClaim?: boolean;
  claimPending?: boolean;
  onClaim?: (assignToMe: boolean) => Promise<void>;
}) {
  const context = bundle.moderationContext;
  const assignedToMe = Boolean(bundle.assignedToMe);
  return (
    <section className="mb-4 space-y-3 rounded-xl border border-amber-400/50 bg-amber-50/40 p-4 dark:bg-amber-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Moderator review context</h2>
          {bundle.triageReason && (
            <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-xs font-medium text-amber-950 dark:bg-amber-900/60 dark:text-amber-100">
              {formatTriageReasonLabel(bundle.triageReason)}
            </span>
          )}
        </div>
        {canClaim && onClaim && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-9 text-xs"
            disabled={claimPending}
            onClick={() => void onClaim(!assignedToMe)}
          >
            {claimPending ? 'Updating…' : assignedToMe ? 'Release to open queue' : 'Claim for me'}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Stored processing status evidence; completion does not mean a check passed.
      </p>
      {context?.qualityFlags?.length ? (
        <ul className="list-disc pl-5 text-sm">
          {context.qualityFlags.map((flag) => (
            <li key={flag}>
              <span>{formatQualityFlagLabel(flag)}</span>{' '}
              <span className="text-xs text-muted-foreground">({flag})</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No quality flags were returned.</p>
      )}
      {context?.processingRuns && context.processingRuns.length > 0 && (
        <div className="space-y-1">
          {context.processingRuns.map((run, i) => (
            <p className="text-sm" key={`${run.processor}-${i}`}>
              {formatProcessorLabel(run.processor)}: <strong>{run.status}</strong>
            </p>
          ))}
        </div>
      )}
      {context?.escalationReasons?.map((reason, i) => (
        <p className="rounded-lg bg-background/70 p-2.5 text-sm" key={i}>
          <strong>Escalation reason:</strong> {reason}
        </p>
      ))}
      {bundle.votes.length > 0 && (
        <div className="space-y-2 border-t border-amber-400/30 pt-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Peer & Expert Votes ({bundle.votes.length})
          </p>
          {bundle.votes.map((entry, i) => (
            <div
              className="rounded-lg border border-border/60 bg-background/80 p-2.5 text-sm"
              key={i}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Vote: {formatReviewVoteLabel(entry.vote)}</span>
                {'validatorRole' in entry && entry.validatorRole && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize text-muted-foreground">
                    {entry.validatorRole}
                  </span>
                )}
              </div>
              {entry.issueCodes && entry.issueCodes.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {entry.issueCodes.map((code) => (
                    <span
                      className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-950 dark:text-amber-200"
                      key={code}
                    >
                      {formatReviewIssueCode(code)}
                    </span>
                  ))}
                </div>
              )}
              {entry.comment && <p className="mt-1.5 text-muted-foreground">{entry.comment}</p>}
              {'suggestedFix' in entry && entry.suggestedFix && (
                <p className="mt-1 text-xs font-medium text-foreground">
                  Suggested fix: {entry.suggestedFix}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export type ValidationSubmissionId =
  import('../../../convex/_generated/dataModel').Id<'changaSubmissions'>;
