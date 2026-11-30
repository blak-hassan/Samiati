'use client';

import { Component, Suspense, use, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import type { Doc } from '../../../../convex/_generated/dataModel';
import { useNavigation } from '../../../hooks/useNavigation';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import TaskContributionScreen from '../../../components/changa/TaskContributionScreen';
import CorrectionContributionScreen from '../../../components/changa/CorrectionContributionScreen';
import { Screen } from '../../../types';
import { isDemoMode } from '../../../lib/appMode';

type AddContributionParams = {
  taskId?: string | string[];
  language?: string | string[];
  correctionSubmissionId?: string | string[];
};
type TaskId = Id<'changaTasks'>;
type PilotTextTask = Doc<'changaTasks'> & {
  taskType: 'lexicon_entry' | 'phrase_translation' | 'sentence_translation';
};
function isPilotTextTask(task: Doc<'changaTasks'> | null | undefined): task is PilotTextTask {
  return (
    !!task &&
    ['lexicon_entry', 'phrase_translation', 'sentence_translation'].includes(task.taskType)
  );
}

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
  const router = useRouter();
  const requestedId = typeof params.taskId === 'string' ? params.taskId : undefined;
  const access = useQuery(api.changa.tasks.getPilotAccess, { expectedClerkId: accountId });
  const task = useQuery(
    api.changa.tasks.getTask,
    access?.status === 'ready' && requestedId
      ? { taskId: requestedId as TaskId, expectedClerkId: accountId }
      : 'skip'
  );
  const tasks = useQuery(
    api.changa.tasks.listAvailableTasks,
    access?.status === 'ready' && !requestedId
      ? {
          languageCode: typeof params.language === 'string' ? params.language : undefined,
          limit: 50,
          expectedClerkId: accountId,
        }
      : 'skip'
  );
  const [selection, setSelection] = useState<PilotTextTask | null>(null);
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<TaskId>>(new Set());
  const [choosingNext, setChoosingNext] = useState(false);
  // Capture the offered document once. Queue refreshes must not remove the editor.
  if (!requestedId && selection === null && tasks) {
    const offered = tasks.find(
      (candidate) => isPilotTextTask(candidate) && !dismissedIds.has(candidate._id)
    );
    if (offered && isPilotTextTask(offered)) setSelection(offered);
  }
  const selectedTask = requestedId ? task : selection;

  if (access === undefined) {
    return (
      <p className="p-8" role="status">
        Loading a Changa task…
      </p>
    );
  }
  if (access.status !== 'ready') {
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
  }
  if (choosingNext)
    return (
      <NextTaskPicker
        accountId={accountId}
        languageCode={selectedTask?.languageCode}
        excludedIds={dismissedIds}
        onBack={goBack}
        onPick={(candidate) => {
          const query = new URLSearchParams({
            taskId: candidate._id,
            language: candidate.languageCode,
          });
          router.replace(`/dashboard/add-contribution?${query.toString()}`);
        }}
      />
    );
  if (requestedId ? task === undefined : selection === null && tasks === undefined)
    return (
      <p className="p-8" role="status">
        Loading a Changa task…
      </p>
    );
  if (!isPilotTextTask(selectedTask)) {
    return (
      <main className="min-h-screen p-8">
        <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
          <h1 className="text-xl font-semibold">
            {requestedId ? 'This task is unavailable' : 'No text tasks are open'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Your answer cannot be opened under this account or task.
          </p>
          <Button variant="outline" onClick={goBack}>
            Go back
          </Button>
        </Card>
      </main>
    );
  }
  return (
    <TaskContributionScreen
      key={`${accountId}:${selectedTask._id}`}
      task={selectedTask}
      accountId={accountId}
      canWrite={access.canWrite}
      onComplete={() => navigate(Screen.CHANGA_ACTIVITY)}
      onNext={() => {
        const dismissed = new Set(dismissedIds).add(selectedTask._id);
        setDismissedIds(dismissed);
        setChoosingNext(true);
      }}
    />
  );
}

function NextTaskPicker({
  accountId,
  languageCode,
  excludedIds,
  onBack,
  onPick,
}: {
  accountId: string;
  languageCode?: string;
  excludedIds: ReadonlySet<TaskId>;
  onBack: () => void;
  onPick: (task: PilotTextTask) => void;
}) {
  const offered = useQuery(api.changa.tasks.listAvailableTasks, {
    expectedClerkId: accountId,
    languageCode,
    limit: 50,
  });
  const choices = offered
    ?.filter(isPilotTextTask)
    .filter((candidate) => !excludedIds.has(candidate._id));
  return (
    <main className="min-h-screen p-8">
      <Card className="mx-auto max-w-lg space-y-4 p-8">
        <h1 className="text-xl font-semibold">Choose another task</h1>
        {choices === undefined ? (
          <p role="status">Loading other tasks…</p>
        ) : choices.length === 0 ? (
          <p role="status">No other text tasks are open right now.</p>
        ) : (
          choices.map((candidate) => (
            <Button
              key={candidate._id}
              variant="outline"
              className="h-auto min-h-11 w-full whitespace-normal"
              onClick={() => onPick(candidate)}
            >
              {candidate.promptSourceText ||
                candidate.promptTargetText ||
                `Open a ${candidate.languageCode} task`}
            </Button>
          ))
        )}
        <Button variant="ghost" onClick={onBack}>
          Go back
        </Button>
      </Card>
    </main>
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
