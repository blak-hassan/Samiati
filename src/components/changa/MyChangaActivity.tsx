'use client';

import { CHANGA_FORMAT_LABELS } from '../../../convex/changa/recordingFormats';

import { Component, type ReactNode, useState } from 'react';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, usePaginatedQuery } from 'convex/react';
import { useRouter } from 'next/navigation';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { isDemoMode } from '@/lib/appMode';
import { changaTaskShortLabel } from '@/lib/changa';
import { correctionRefs } from '@/lib/changaCorrectionApi';
import { Screen, type NavigateFn } from '@/types';
import { ArrowRight, Loader2 } from 'lucide-react';
import { ChangaReviewUpdates } from './ChangaRecognition';
import { ChangaSectionNav } from './ChangaSectionNav';
import { changaLanguageName } from './ChangaPilotView';
import { cn } from '@/lib/utils';
import { ChangaContributionTabs } from './ChangaContributionTabs';
import ConnectedActivityWorkspace from './ConnectedActivityWorkspace';

const EDITOR_ACTIVITY_ENABLED = process.env.NEXT_PUBLIC_SAMIATI_CHANGA_ACTIVITY_BOARD === '1';

type ActivityFilter = 'all' | 'needs_fix' | 'in_validation' | 'accepted';

interface MyChangaActivityProps {
  navigate: NavigateFn;
  goBack: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft saved',
  submitted: 'Submitted',
  needs_fix: 'Needs a fix',
  in_validation: 'Awaiting review',
  validated: 'Accepted after review',
  rejected: 'Not accepted',
  curated: 'In the curated collection',
  withdrawn: 'Withdrawn',
};

export default function MyChangaActivity(props: MyChangaActivityProps) {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL)
    return (
      <ServiceUnavailable
        feature="Changa"
        active="changa"
        description="Your contribution workspace will appear when Changa is connected. No tasks or recordings are being simulated."
      />
    );

  return <ConnectedActivity {...props} />;
}

function ConnectedActivity({ navigate, goBack }: MyChangaActivityProps) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading } = useConvexAuth();

  if (!isLoaded || isLoading)
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-background px-4 py-6 sm:py-10"
      >
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/changa-activity" />
          <p className="p-4" role="status">
            Connecting to your account…
          </p>
        </div>
      </main>
    );
  if (!user?.id || !isAuthenticated)
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-background px-4 py-6 sm:py-10"
      >
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/changa-activity" />
          <Card className="space-y-4 p-8">
            <h1 className="text-xl font-semibold">My Changa activity</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to view your private Changa activity.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="min-h-11">
                <Link href="/sign-in?redirect_url=%2Fdashboard%2Fchanga-activity">Sign in</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/dashboard/changa">Back to Changa</Link>
              </Button>
            </div>
          </Card>
        </div>
      </main>
    );

  return <AccountActivity key={user.id} accountId={user.id} navigate={navigate} goBack={goBack} />;
}

class ActivityQueryBoundary extends Component<
  { children: ReactNode; onRetry: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Provider errors can contain private request details. Keep them out of UI and logs.
  }

  render() {
    if (this.state.failed)
      return (
        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-screen bg-background px-4 py-6 sm:py-10"
        >
          <div className="mx-auto max-w-xl space-y-5">
            <ChangaSectionNav pathname="/dashboard/changa-activity" />
            <h1 className="text-2xl font-bold">My Changa activity</h1>
            <Card className="space-y-3 p-6" role="alert">
              <p>We couldn’t load your private activity. Your account data is still protected.</p>
              <div className="flex flex-wrap gap-3">
                <Button className="min-h-11" onClick={this.props.onRetry}>
                  Retry activity
                </Button>
                <Button asChild variant="outline" className="min-h-11">
                  <Link href="/dashboard/changa">Back to Changa</Link>
                </Button>
              </div>
            </Card>
          </div>
        </main>
      );
    return this.props.children;
  }
}

function AccountActivity({
  accountId,
  navigate,
  goBack,
}: {
  accountId: string;
  navigate: NavigateFn;
  goBack: () => void;
}) {
  const [queryAttempt, setQueryAttempt] = useState(0);

  return (
    <ActivityQueryBoundary
      key={`${accountId}:${queryAttempt}`}
      onRetry={() => setQueryAttempt((attempt) => attempt + 1)}
    >
      <ActivityQuery
        key={`${accountId}:${queryAttempt}`}
        accountId={accountId}
        navigate={navigate}
        goBack={goBack}
      />
    </ActivityQueryBoundary>
  );
}

function ActivityQuery({
  accountId,
  navigate,
  goBack,
}: {
  accountId: string;
  navigate: NavigateFn;
  goBack: () => void;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [language, setLanguage] = useState<string>();
  const { results, status, loadMore } = usePaginatedQuery(
    correctionRefs.history,
    { expectedClerkId: accountId },
    { initialNumItems: 100 }
  );
  const scopedResults = language
    ? results.filter((item) => item.languageCode === language)
    : results;
  const needsFixCount = scopedResults.filter((item) => item.status === 'needs_fix').length;
  const awaitingCount = scopedResults.filter(
    (item) => item.status === 'in_validation' || item.status === 'submitted'
  ).length;
  const acceptedCount = scopedResults.filter(
    (item) => item.status === 'validated' || item.status === 'curated'
  ).length;
  const visibleResults = scopedResults.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'needs_fix') return item.status === 'needs_fix';
    if (filter === 'in_validation')
      return item.status === 'in_validation' || item.status === 'submitted';
    return item.status === 'validated' || item.status === 'curated';
  });

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <ChangaSectionNav pathname="/dashboard/changa-activity" />
        {EDITOR_ACTIVITY_ENABLED && (
          <ChangaContributionTabs active="activity" language={language} />
        )}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label="Go back"
          >
            ← Back
          </button>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11"
            onClick={() => navigate(Screen.CHANGA, language ? { language } : undefined)}
          >
            Start a task <ArrowRight className="ml-2 size-4" aria-hidden="true" />
          </Button>
        </div>
        <div>
          <h1 className="text-2xl font-bold">My Changa activity</h1>
          <p className="text-sm text-muted-foreground">
            {scopedResults.length} loaded contribution{scopedResults.length === 1 ? '' : 's'}.
            Counts describe rows loaded so far.
          </p>
        </div>
        {EDITOR_ACTIVITY_ENABLED && (
          <ConnectedActivityWorkspace
            accountId={accountId}
            rows={results}
            loading={status === 'LoadingFirstPage'}
            hasMore={status === 'CanLoadMore' || status === 'LoadingMore'}
            onLanguage={setLanguage}
          />
        )}
        <ChangaReviewUpdates accountId={accountId} />
        {scopedResults.length > 0 && (
          <div role="group" aria-label="Filter your contributions" className="flex flex-wrap gap-2">
            {(
              [
                ['all', `All (${scopedResults.length})`],
                ['needs_fix', `Needs a fix (${needsFixCount})`],
                ['in_validation', `Awaiting review (${awaitingCount})`],
                ['accepted', `Accepted (${acceptedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  filter === key
                    ? 'border-foreground bg-foreground text-background'
                    : key === 'needs_fix' && needsFixCount > 0
                      ? 'border-amber-500/50 bg-amber-500/10 text-foreground hover:border-amber-500'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {status === 'LoadingFirstPage' ? (
          <Card className="p-8 text-center">
            <Loader2 className="mx-auto size-6 animate-spin" />
            <p role="status">Loading your activity…</p>
          </Card>
        ) : scopedResults.length === 0 ? (
          <Card className="space-y-3 p-8 text-center">
            <h2 className="text-lg font-semibold">
              {status === 'CanLoadMore' || status === 'LoadingMore'
                ? 'No contributions in the loaded history'
                : 'No contributions yet'}
            </h2>
            <Button onClick={() => navigate(Screen.CHANGA, language ? { language } : undefined)}>
              Start your first task
            </Button>
          </Card>
        ) : visibleResults.length === 0 ? (
          <Card className="space-y-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              No loaded contributions match this filter.
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setFilter('all')}
            >
              Show all loaded contributions
            </Button>
          </Card>
        ) : (
          <ul aria-label="Your contributions" className="space-y-3">
            {visibleResults.map((item) => (
              <li key={item._id}>
                <Card className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">
                      {CHANGA_FORMAT_LABELS[item.recordingMode ?? 'text']} ·{' '}
                      {!item.recordingMode && `${changaTaskShortLabel(item.submissionType)} · `}
                      {changaLanguageName(item.languageCode)}
                    </p>
                    <span className="text-xs">
                      {STATUS_LABELS[item.status] ?? 'Status unavailable'}
                      {item.correctionSuccessorId ? ' · Replaced' : ''}
                    </span>
                  </div>
                  {item.previewText && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      Preview: {item.previewText}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Revision {item.revision} · Round {item.reviewRound}
                  </p>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium underline hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      onClick={() =>
                        router.push(
                          item.status === 'draft'
                            ? `/dashboard/add-contribution?taskId=${encodeURIComponent(item.taskId)}`
                            : `/dashboard/add-contribution?correctionSubmissionId=${encodeURIComponent(item._id)}`
                        )
                      }
                    >
                      {item.status === 'needs_fix'
                        ? 'Correct this contribution'
                        : item.status === 'draft'
                          ? 'Resume draft'
                          : 'View contribution details'}
                    </button>
                    {item.correctionSuccessorId && (
                      <button
                        type="button"
                        className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium underline hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        onClick={() =>
                          router.push(
                            `/dashboard/add-contribution?correctionSubmissionId=${encodeURIComponent(item.correctionSuccessorId!)}`
                          )
                        }
                      >
                        View replacement
                      </button>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
        {status === 'LoadingMore' && (
          <p role="status" className="text-center">
            Loading more activity…
          </p>
        )}
        {status === 'CanLoadMore' && (
          <Button variant="outline" className="w-full" onClick={() => loadMore(100)}>
            Load more
          </Button>
        )}
        {status === 'Exhausted' && results.length > 0 && (
          <p className="text-center text-xs text-muted-foreground">All activity loaded.</p>
        )}
      </div>
    </main>
  );
}
