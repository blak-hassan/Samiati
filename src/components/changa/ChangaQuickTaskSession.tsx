'use client';

import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Doc, Id } from '../../../convex/_generated/dataModel';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { changaTaskLabel } from '../../lib/changa';
import {
  getRecentChangaDraftRecoveryTaskIds,
  readChangaDraftRecovery,
} from '../../lib/changaDraftRecovery';
import TaskContributionScreen from './TaskContributionScreen';

export type PilotTextTask = Doc<'changaTasks'> & {
  taskType: 'lexicon_entry' | 'phrase_translation' | 'sentence_translation';
};

export function isPilotTextTask(
  task: Doc<'changaTasks'> | null | undefined
): task is PilotTextTask {
  return (
    !!task &&
    ['lexicon_entry', 'phrase_translation', 'sentence_translation'].includes(task.taskType)
  );
}

interface Props {
  accountId: string;
  languageCode: string;
  dialectCode?: string;
  campaignId?: Id<'changaCampaigns'>;
  canWrite: boolean;
  allowNew?: boolean;
  pausedMessage?: string;
  initialTask?: PilotTextTask;
  embedded?: boolean;
  onActivity: () => void;
}

/** Keeps the current answer mounted while the live allocation queue changes. */
export default function ChangaQuickTaskSession({
  accountId,
  languageCode,
  dialectCode,
  campaignId,
  canWrite,
  allowNew = true,
  pausedMessage,
  initialTask,
  embedded = false,
  onActivity,
}: Props) {
  const [selection, setSelection] = useState<PilotTextTask | null>(initialTask ?? null);
  const [excluded, setExcluded] = useState<Id<'changaTasks'>[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [autoScans, setAutoScans] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  const [localIds] = useState(() => getRecentChangaDraftRecoveryTaskIds(accountId));
  const [localIndex, setLocalIndex] = useState(0);
  const [localTask, setLocalTask] = useState<PilotTextTask | null>(null);
  const [unavailableLocalId, setUnavailableLocalId] = useState<string | null>(null);
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);
  const capacity = useQuery(api.changa.tasks.getCollectionCapacity, {
    expectedClerkId: accountId,
    languageCode,
  });
  const unfinished = useQuery(api.changa.tasks.getMyUnfinishedTask, {
    expectedClerkId: accountId,
    languageCode,
    dialectCode,
    campaignId,
  });
  const canOfferNew = canWrite && allowNew && capacity?.canStartNew === true;
  const result = useQuery(
    api.changa.tasks.listAvailableTasksPage,
    canOfferNew
      ? {
          expectedClerkId: accountId,
          languageCode,
          dialectCode,
          campaignId,
          excludeCompleted: true,
          excludeTaskIds: excluded,
          paginationOpts: { cursor, numItems: 6 },
        }
      : 'skip'
  );
  const matches = (task: Doc<'changaTasks'> | null | undefined): task is PilotTextTask =>
    isPilotTextTask(task) &&
    task.languageCode === languageCode &&
    (!dialectCode || !task.dialectCode || task.dialectCode === dialectCode) &&
    (!campaignId || task.campaignId === campaignId) &&
    !excluded.includes(task._id);
  const resume = matches(localTask) ? localTask : matches(unfinished) ? unfinished : null;
  const choices = result?.page.filter(matches);
  const localPending = !localTask && localIndex < localIds.length;
  const resolveLocal = useCallback(
    (task: Doc<'changaTasks'> | null, unavailable = false) => {
      const inScope =
        isPilotTextTask(task) &&
        task.languageCode === languageCode &&
        (!campaignId || task.campaignId === campaignId) &&
        (!dialectCode || !task.dialectCode || task.dialectCode === dialectCode) &&
        !task.promptAudioAssetId &&
        !task.promptFields?.some((field) => field.inputType === 'audio');
      if (
        inScope &&
        task.status === 'open' &&
        (task.expiresAt === undefined || task.expiresAt > Date.now())
      ) {
        setLocalTask(task);
      } else {
        if (inScope || unavailable)
          setUnavailableLocalId((current) => current ?? localIds[localIndex]);
        setLocalIndex((current) => current + 1);
      }
    },
    [campaignId, dialectCode, languageCode, localIds, localIndex]
  );
  const recoveryLoader = localPending ? (
    <LocalRecoveryBoundary
      key={`${localIds[localIndex]}:${recoveryAttempt}`}
      onUnavailable={() => resolveLocal(null, true)}
    >
      <LocalRecoveryTask
        accountId={accountId}
        taskId={localIds[localIndex]}
        onResolved={resolveLocal}
      />
    </LocalRecoveryBoundary>
  ) : null;
  const unavailableText = unavailableLocalId
    ? readChangaDraftRecovery(accountId, unavailableLocalId)?.targetText
    : null;
  const recoveryNotice =
    unavailableText && !localTask ? (
      <Card className="gap-3 p-4">
        <p role="status" className="text-sm">
          An answer is saved in this tab, but its task could not be reopened. Your text is still
          here.
        </p>
        <details className="text-sm">
          <summary>View saved answer</summary>
          <p className="mt-2 whitespace-pre-wrap">{unavailableText}</p>
        </details>
        <Button
          variant="outline"
          onClick={() => {
            setLocalIndex(0);
            setUnavailableLocalId(null);
            setRecoveryAttempt((current) => current + 1);
          }}
        >
          Retry saved task
        </Button>
      </Card>
    ) : null;
  // Snapshot only once: reviews, claims and submissions can reorder the live query.
  if (
    !selection &&
    !browsing &&
    !localPending &&
    canWrite &&
    unfinished !== undefined &&
    capacity !== undefined
  ) {
    const next = resume ?? (allowNew && capacity.canStartNew ? choices?.[0] : undefined);
    if (next) setSelection(next);
    else if (
      allowNew &&
      capacity.canStartNew &&
      result &&
      !result.isDone &&
      choices?.length === 0 &&
      autoScans < 3 &&
      result.continueCursor !== cursor
    ) {
      setCursor(result.continueCursor);
      setAutoScans((current) => current + 1);
    }
  }

  const advance = () => {
    if (selection) setExcluded((current) => [...current, selection._id].slice(-100));
    // Allocation cursors include the exclusion set in their scope.
    setCursor(null);
    setAutoScans(0);
    setSelection(null);
    setBrowsing(false);
  };
  const more = () => {
    if (result) {
      setCursor(result.continueCursor);
      setAutoScans(0);
    }
  };
  const wrap = (children: ReactNode) =>
    embedded ? (
      <>
        {recoveryLoader}
        {recoveryNotice}
        {children}
      </>
    ) : (
      <main className="min-h-screen p-4 sm:p-8">
        <div className="mx-auto max-w-xl space-y-4">
          {recoveryLoader}
          {recoveryNotice}
          {children}
        </div>
      </main>
    );

  if (!canWrite)
    return wrap(
      <Card className="p-5 text-sm">
        New contributions are paused. You can still view My activity.
      </Card>
    );

  if (selection && (!browsing || !canOfferNew))
    return (
      <>
        {recoveryLoader}
        {recoveryNotice}
        {(pausedMessage || capacity?.message) && (
          <p role="status" className="rounded-xl border p-4 text-sm">
            {pausedMessage || capacity?.message}
          </p>
        )}
        {resume?._id === selection._id && (
          <p className="text-sm text-muted-foreground">Continue your unfinished task.</p>
        )}
        {canOfferNew && (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setBrowsing(true)}>
              Browse other prompts
            </Button>
          </div>
        )}
        <TaskContributionScreen
          key={`${accountId}:${selection._id}`}
          task={selection}
          accountId={accountId}
          canWrite={canWrite}
          embedded={embedded}
          onComplete={onActivity}
          onNext={advance}
          onContinue={advance}
          onChooseTask={canOfferNew ? () => setBrowsing(true) : undefined}
          showNextAfterReceipt={canOfferNew}
        />
      </>
    );

  if (
    capacity === undefined ||
    unfinished === undefined ||
    localPending ||
    (allowNew && capacity.canStartNew && result === undefined)
  )
    return wrap(
      <p role="status" className="p-4 text-sm text-muted-foreground">
        Finding your next task…
      </p>
    );

  if ((!allowNew || !capacity.canStartNew) && !resume)
    return wrap(
      <Card className="gap-3 p-5">
        <p role="status" className="text-sm">
          {pausedMessage ??
            capacity.message ??
            'New tasks are paused while contributions are reviewed.'}
        </p>
        <Button variant="outline" onClick={onActivity}>
          View my activity
        </Button>
      </Card>
    );

  return wrap(
    <Card className="gap-3 p-5">
      <h3 className="font-display text-lg font-semibold">
        {browsing
          ? 'Choose a task'
          : result?.isDone
            ? 'You’re all caught up'
            : 'Find your next task'}
      </h3>
      {choices?.length ? (
        choices.map((task) => (
          <Button
            key={task._id}
            variant="outline"
            className="h-auto min-h-11 justify-start whitespace-normal text-left"
            onClick={() => {
              setSelection(task);
              setBrowsing(false);
            }}
          >
            {task.promptSourceText || task.promptTargetText || changaTaskLabel(task.taskType)}
          </Button>
        ))
      ) : (
        <p className="text-sm text-muted-foreground">
          {result?.isDone
            ? 'No more tasks for this selection. Try another language or check back later.'
            : 'There are no suitable tasks in this batch. Keep looking for another prompt.'}
        </p>
      )}
      {result && !result.isDone && (
        <Button variant="outline" onClick={more}>
          Find more tasks
        </Button>
      )}
      {browsing && selection && (
        <Button variant="ghost" onClick={() => setBrowsing(false)}>
          Back to my task
        </Button>
      )}
      <Button variant="ghost" onClick={onActivity}>
        View my activity
      </Button>
    </Card>
  );
}

function LocalRecoveryTask({
  accountId,
  taskId,
  onResolved,
}: {
  accountId: string;
  taskId: string;
  onResolved: (task: Doc<'changaTasks'> | null, unavailable?: boolean) => void;
}) {
  const task = useQuery(api.changa.tasks.getTask, {
    expectedClerkId: accountId,
    taskId: taskId as Id<'changaTasks'>,
  });
  useEffect(() => {
    if (task !== undefined) onResolved(task, task === null);
  }, [task, onResolved]);
  return null;
}

class LocalRecoveryBoundary extends Component<
  { children: ReactNode; onUnavailable: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onUnavailable();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
