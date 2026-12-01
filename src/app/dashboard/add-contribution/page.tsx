'use client';

import { Component, Suspense, use, type ReactNode } from 'react';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { useNavigation } from '../../../hooks/useNavigation';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import ChangaQuickTaskSession, {
  isPilotTextTask,
} from '../../../components/changa/ChangaQuickTaskSession';
import { readChangaLanguage } from '../../../lib/changaLanguagePreference';
import CorrectionContributionScreen from '../../../components/changa/CorrectionContributionScreen';
import { Screen } from '../../../types';
import { isDemoMode } from '../../../lib/appMode';

type AddContributionParams = {
  taskId?: string | string[];
  language?: string | string[];
  correctionSubmissionId?: string | string[];
};
type TaskId = Id<'changaTasks'>;
function OfflineState() {
  return (
    <main className="min-h-screen p-8">
      <Card className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">Changa is unavailable here</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This workspace needs a connected account and Changa service. No contribution was saved.
        </p>
      </Card>
    </main>
  );
}

function ConnectedRoute({ params }: { params: AddContributionParams }) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (!isLoaded || isLoading)
    return (
      <p className="p-8" role="status">
        Connecting to your account…
      </p>
    );
  if (!user?.id || !isAuthenticated) return <OfflineState />;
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
      <main className="min-h-screen p-8">
        <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
          <h1 className="text-xl font-semibold">This task is unavailable</h1>
          <p className="text-sm text-muted-foreground">
            The task could not be opened for this account. You can retry or choose another task.
          </p>
          <Button variant="outline" onClick={() => this.setState({ failed: false })}>
            Retry
          </Button>
        </Card>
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
      <p className="p-8" role="status">
        Loading a Changa task?
      </p>
    );
  if (access.status !== 'ready')
    return (
      <main className="min-h-screen p-8">
        <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
          <h1 className="text-xl font-semibold">Changa is unavailable</h1>
          <p className="text-sm text-muted-foreground">
            This account cannot open a Changa contribution workspace.
          </p>
          <Button variant="outline" onClick={goBack}>
            Go back
          </Button>
        </Card>
      </main>
    );
  if (requestedId && !isPilotTextTask(task))
    return (
      <main className="min-h-screen p-8">
        <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
          <h1 className="text-xl font-semibold">This task is unavailable</h1>
          <p className="text-sm text-muted-foreground">
            Your answer cannot be opened under this account or task.
          </p>
          <Button variant="outline" onClick={() => navigate(Screen.CHANGA)}>
            Choose another task
          </Button>
        </Card>
      </main>
    );
  const language =
    (isPilotTextTask(task) && task.languageCode) ||
    access.languages.find((value) => value === params.language) ||
    access.languages.find((value) => value === readChangaLanguage(accountId)) ||
    access.languages[0];
  if (!language) return <OfflineState />;
  return (
    <ChangaQuickTaskSession
      accountId={accountId}
      languageCode={language}
      canWrite={access.canWrite}
      initialTask={isPilotTextTask(task) ? task : undefined}
      onActivity={() => navigate(Screen.CHANGA_ACTIVITY)}
    />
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
      <p className="p-8" role="status">
        Connecting to your account…
      </p>
    );
  if (!user?.id || !isAuthenticated) return <OfflineState />;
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
