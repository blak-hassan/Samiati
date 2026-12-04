'use client';

import { Component, Suspense, use, type ReactNode } from 'react';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { useNavigation } from '../../../hooks/useNavigation';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import ChangaQuickTaskSession, {
  isPilotContributionTask,
} from '../../../components/changa/ChangaQuickTaskSession';
import { readChangaLanguage } from '../../../lib/changaLanguagePreference';
import { ChangaSectionNav } from '../../../components/changa/ChangaSectionNav';
import CorrectionContributionScreen from '../../../components/changa/CorrectionContributionScreen';
import { Screen } from '../../../types';
import { isDemoMode } from '../../../lib/appMode';

type AddContributionParams = {
  taskId?: string | string[];
  language?: string | string[];
  correctionSubmissionId?: string | string[];
};
type TaskId = Id<'changaTasks'>;
const LINK_PRIMARY_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';
const LINK_OUTLINE_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';
const LINK_GHOST_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

function OfflineState({ signIn = false }: { signIn?: boolean }) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
      <div className="mx-auto max-w-xl space-y-5">
        <ChangaSectionNav pathname="/dashboard/add-contribution" />
        <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
          <h1 className="text-xl font-semibold">Changa is unavailable here</h1>
          <p className="text-sm text-muted-foreground">
            This workspace needs a connected account and Changa service. No contribution was saved.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {signIn && (
              <Link
                href="/sign-in?redirect_url=%2Fdashboard%2Fadd-contribution"
                className={LINK_PRIMARY_CLASS}
              >
                Sign in
              </Link>
            )}
            <Link href="/dashboard/changa" className={LINK_OUTLINE_CLASS}>
              Back to Changa
            </Link>
            <Link href="/dashboard" className={LINK_GHOST_CLASS}>
              Back to Samiati
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}

function ConnectedRoute({ params }: { params: AddContributionParams }) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (!isLoaded || isLoading)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <p className="p-4" role="status">
            Connecting to your account…
          </p>
        </div>
      </main>
    );
  if (!user?.id || !isAuthenticated) return <OfflineState signIn />;
  const viewKey = JSON.stringify([user.id, params.taskId ?? null, params.language ?? null]);
  return (
    <TaskRouteBoundary resetKey={viewKey}>
      <AccountWorkspace key={viewKey} accountId={user.id} params={params} />
    </TaskRouteBoundary>
  );
}

class TaskRouteBoundary extends Component<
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
      <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
            <h1 className="text-xl font-semibold">This task is unavailable</h1>
            <p className="text-sm text-muted-foreground">
              The task could not be opened for this account. You can retry or choose another task.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => this.setState({ failed: false })}
              >
                Retry
              </Button>
              <Link href="/dashboard/changa" className={LINK_GHOST_CLASS}>
                Back to Changa
              </Link>
            </div>
          </Card>
        </div>
      </main>
    );
  }
}

function AccountWorkspace({
  accountId,
  params,
}: {
  accountId: string;
  params: AddContributionParams;
}) {
  const { navigate, goBack } = useNavigation();
  const requestedId = typeof params.taskId === 'string' ? params.taskId : undefined;
  const access = useQuery(api.changa.tasks.getPilotAccess, { expectedClerkId: accountId });
  const task = useQuery(
    api.changa.tasks.getTask,
    access?.status === 'ready' && requestedId
      ? { taskId: requestedId as TaskId, expectedClerkId: accountId }
      : 'skip'
  );
  if (access === undefined || (access.status === 'ready' && requestedId && task === undefined))
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <p className="p-4" role="status">
            Loading your Changa task…
          </p>
        </div>
      </main>
    );
  if (access.status !== 'ready')
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
            <h1 className="text-xl font-semibold">Changa is unavailable</h1>
            <p className="text-sm text-muted-foreground">
              This account cannot open a Changa contribution workspace.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="outline" className="min-h-11" onClick={goBack}>
                Go back
              </Button>
              <Link href="/dashboard/maktaba" className={LINK_GHOST_CLASS}>
                Explore Maktaba
              </Link>
            </div>
          </Card>
        </div>
      </main>
    );
  if (requestedId && !isPilotContributionTask(task))
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
            <h1 className="text-xl font-semibold">This task is unavailable</h1>
            <p className="text-sm text-muted-foreground">
              Your answer cannot be opened under this account or task.
            </p>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => navigate(Screen.CHANGA)}
            >
              Choose another task
            </Button>
          </Card>
        </div>
      </main>
    );
  const language =
    (isPilotContributionTask(task) && task.languageCode) ||
    access.languages.find((value) => value === params.language) ||
    access.languages.find((value) => value === readChangaLanguage(accountId)) ||
    access.languages[0];
  if (!language) return <OfflineState />;
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-xl px-4 pt-6">
        <ChangaSectionNav pathname="/dashboard/add-contribution" />
      </div>
      <ChangaQuickTaskSession
        accountId={accountId}
        languageCode={language}
        canWrite={access.canWrite}
        initialTask={isPilotContributionTask(task) ? task : undefined}
        recordingEnabled={access.audioEnabled}
        onActivity={() => navigate(Screen.CHANGA_ACTIVITY)}
      />
    </div>
  );
}

function AddContributionContent({
  searchParams,
}: {
  searchParams: Promise<AddContributionParams>;
}) {
  const params = use(searchParams);
  const correction = params.correctionSubmissionId;
  if (correction !== undefined) {
    if (
      Array.isArray(correction) ||
      !correction.trim() ||
      params.taskId !== undefined ||
      params.language !== undefined
    )
      return <OfflineState />;
    if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) return <OfflineState />;
    return <ConnectedCorrectionRoute submissionId={correction} />;
  }
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) return <OfflineState />;
  return <ConnectedRoute params={params} />;
}

function ConnectedCorrectionRoute({ submissionId }: { submissionId: string }) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (!isLoaded || isLoading)
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen px-4 py-6 sm:p-8">
        <div className="mx-auto max-w-xl space-y-5">
          <ChangaSectionNav pathname="/dashboard/add-contribution" />
          <p className="p-4" role="status">
            Connecting to your account…
          </p>
        </div>
      </main>
    );
  if (!user?.id || !isAuthenticated) return <OfflineState signIn />;
  const viewKey = JSON.stringify([user.id, 'correction', submissionId]);
  return (
    <TaskRouteBoundary resetKey={viewKey}>
      <CorrectionContributionScreen key={viewKey} submissionId={submissionId} />
    </TaskRouteBoundary>
  );
}

export default function AddContributionPage({
  searchParams,
}: {
  searchParams: Promise<AddContributionParams>;
}) {
  return (
    <Suspense fallback={<p className="p-8">Loading Changa…</p>}>
      <AddContributionContent searchParams={searchParams} />
    </Suspense>
  );
}
