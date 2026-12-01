'use client';

import { Component, type ReactNode, useState } from 'react';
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
      <p className="p-8" role="status">
        Connecting to your account…
      </p>
    );
  if (!user?.id || !isAuthenticated)
    return <Card className="m-8 p-8">Sign in to view your private Changa activity.</Card>;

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
            <h1 className="text-2xl font-bold">My Changa activity</h1>
            <Card className="space-y-3 p-6" role="alert">
              <p>We couldn’t load your private activity. Your account data is still protected.</p>
              <Button onClick={this.props.onRetry}>Retry activity</Button>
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
  const { results, status, loadMore } = usePaginatedQuery(
    correctionRefs.history,
    { expectedClerkId: accountId },
    { initialNumItems: 100 }
  );

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <button onClick={goBack} className="text-sm text-muted-foreground" aria-label="Go back">
            ← Back
          </button>
          <Button variant="ghost" size="sm" onClick={() => navigate(Screen.CHANGA)}>
            Start a task <ArrowRight className="ml-2 size-4" />
          </Button>
        </div>
        <div>
          <h1 className="text-2xl font-bold">My Changa activity</h1>
          <p className="text-sm text-muted-foreground">
            {results.length} loaded contribution{results.length === 1 ? '' : 's'}. Counts describe
            rows loaded so far.
          </p>
        </div>
        <ChangaReviewUpdates accountId={accountId} />
        {status === 'LoadingFirstPage' ? (
          <Card className="p-8 text-center">
            <Loader2 className="mx-auto size-6 animate-spin" />
            <p role="status">Loading your activity…</p>
          </Card>
        ) : results.length === 0 ? (
          <Card className="space-y-3 p-8 text-center">
            <h2 className="text-lg font-semibold">No contributions yet</h2>
            <Button onClick={() => navigate(Screen.CHANGA)}>Start your first task</Button>
          </Card>
        ) : (
          <ul aria-label="Your contributions" className="space-y-3">
            {results.map((item) => (
              <li key={item._id}>
                <Card className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold">
                      {changaTaskShortLabel(item.submissionType)} · {item.languageCode}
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
                  <div className="flex flex-wrap gap-4 text-sm">
                    <button
                      className="underline"
                      onClick={() =>
                        router.push(
                          `/dashboard/add-contribution?correctionSubmissionId=${encodeURIComponent(item._id)}`
                        )
                      }
                    >
                      {item.status === 'needs_fix'
                        ? 'Correct this contribution'
                        : 'View contribution details'}
                    </button>
                    {item.correctionSuccessorId && (
                      <button
                        className="underline"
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
