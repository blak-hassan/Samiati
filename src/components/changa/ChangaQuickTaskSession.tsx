'use client';

import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Doc, Id } from '../../../convex/_generated/dataModel';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { CHANGA_INVITE_REF_KEY, changaTaskLabel } from '../../lib/changa';
import {
  getRecentChangaDraftRecoveryTaskIds,
  readChangaDraftRecovery,
} from '../../lib/changaDraftRecovery';
import TaskContributionScreen from './TaskContributionScreen';
import { recentRecordingTaskIds } from '../../lib/changaRecordingDraft';
import {
  isChangaRecordingMode,
  type ChangaContributionFormat,
} from '../../../convex/changa/recordingFormats';

export type PilotContributionTask = Doc<'changaTasks'> & {
  taskType: 'lexicon_entry' | 'phrase_translation' | 'sentence_translation' | 'audio_reading';
};

export function isPilotContributionTask(
  task: Doc<'changaTasks'> | null | undefined
): task is PilotContributionTask {
  return (
    !!task &&
    (task.taskType === 'audio_reading'
      ? isChangaRecordingMode(task.recordingMode)
      : ['lexicon_entry', 'phrase_translation', 'sentence_translation'].includes(task.taskType))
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
  initialTask?: PilotContributionTask;
  format?: ChangaContributionFormat;
  recordingEnabled?: boolean;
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
  format,
  recordingEnabled = false,
  embedded = false,
  onActivity,
}: Props) {
  const [selection, setSelection] = useState<PilotContributionTask | null>(initialTask ?? null);
  const [excluded, setExcluded] = useState<Id<'changaTasks'>[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [autoScans, setAutoScans] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  const [localIds, setLocalIds] = useState(() => getRecentChangaDraftRecoveryTaskIds(accountId));
  const [waitingForRecordings, setWaitingForRecordings] = useState(
    recordingEnabled && !initialTask
  );
  useEffect(() => {
    if (!recordingEnabled || initialTask) return;
    let current = true;
    void recentRecordingTaskIds(accountId)
      .then((ids) => {
        if (current) setLocalIds((previous) => [...new Set([...ids, ...previous])].slice(0, 20));
      })
      .catch(() => undefined)
      .finally(() => {
        if (current) setWaitingForRecordings(false);
      });
    return () => {
      current = false;
    };
  }, [accountId, initialTask, recordingEnabled]);
  const [localIndex, setLocalIndex] = useState(0);
  const [localTask, setLocalTask] = useState<PilotContributionTask | null>(null);
  const [unavailableLocalId, setUnavailableLocalId] = useState<string | null>(null);
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);
  const [sprintCount, setSprintCount] = useState(0);
  const [sprintAutoAdvance, setSprintAutoAdvance] = useState(false);
  const inviteConversionRef = (api.changa as { invites?: typeof api.changa.invites }).invites
    ?.recordInviteConversion;
  const recordInviteConversion = useMutation(inviteConversionRef ?? api.changa.tasks.skipTask);
  const SPRINT_GOAL = 5;
  const capacity = useQuery(api.changa.tasks.getCollectionCapacity, {
    expectedClerkId: accountId,
    languageCode,
  });
  const unfinished = useQuery(api.changa.tasks.getMyUnfinishedTask, {
    expectedClerkId: accountId,
    languageCode,
    dialectCode,
    campaignId,
    ...(format ? { format } : {}),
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
          ...(format ? { format } : {}),
          excludeCompleted: true,
          excludeTaskIds: excluded,
          paginationOpts: { cursor, numItems: 6 },
        }
      : 'skip'
  );
  const matches = (task: Doc<'changaTasks'> | null | undefined): task is PilotContributionTask =>
    isPilotContributionTask(task) &&
    (!format || (task.recordingMode ?? 'text') === format) &&
    task.languageCode === languageCode &&
    (!dialectCode || !task.dialectCode || task.dialectCode === dialectCode) &&
    (!campaignId || task.campaignId === campaignId) &&
    !excluded.includes(task._id);
  const resume = matches(localTask) ? localTask : matches(unfinished) ? unfinished : null;
  const choices = result?.page.filter(matches);
  const localPending = !waitingForRecordings && !localTask && localIndex < localIds.length;
  const resolveLocal = useCallback(
    (task: Doc<'changaTasks'> | null, unavailable = false) => {
      const inScope =
        isPilotContributionTask(task) &&
        (!format || (task.recordingMode ?? 'text') === format) &&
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
    [campaignId, dialectCode, format, languageCode, localIds, localIndex]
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
    !waitingForRecordings &&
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
  const handleSubmitted = () => {
    setSprintCount((count) => count + 1);
    try {
      const ref = window.sessionStorage?.getItem(CHANGA_INVITE_REF_KEY);
      if (ref && inviteConversionRef) {
        window.sessionStorage.removeItem(CHANGA_INVITE_REF_KEY);
        void (recordInviteConversion as (args: { inviteCode: string }) => Promise<unknown>)({
          inviteCode: ref,
        }).catch(() => undefined);
      }
    } catch {
      // Ignore storage access errors.
    }
    if (campaignId && sprintAutoAdvance && canOfferNew) {
      advance();
    }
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
        This pilot is read-only right now. You can still view your contributions in My activity.
      </Card>
    );

  if (selection && (!browsing || !canOfferNew))
    return (
      <>
        {recoveryLoader}
        {recoveryNotice}
        {campaignId && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-4 py-2.5 text-xs">
            <div className="space-y-1">
              <p className="font-medium text-foreground tabular-nums">
                {sprintCount >= SPRINT_GOAL
                  ? `Sprint goal hit! ${sprintCount} submitted this session`
                  : `Challenge sprint: ${sprintCount} / ${SPRINT_GOAL} this session`}
              </p>
              <div className="h-1.5 w-36 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((sprintCount / SPRINT_GOAL) * 100))}%`,
                  }}
                />
              </div>
            </div>
            {canOfferNew && (
              <label className="flex min-h-9 cursor-pointer items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={sprintAutoAdvance}
                  onChange={(event) => setSprintAutoAdvance(event.target.checked)}
                  className="size-4 accent-primary"
                />
                Auto-next after submit
              </label>
            )}
          </div>
        )}
        {(pausedMessage || capacity?.message) && (
          <p role="status" className="rounded-xl border p-4 text-sm">
            {pausedMessage || capacity?.message}
          </p>
        )}
        {resume?._id === selection._id && (
          <p className="text-sm text-muted-foreground">Continue your unfinished task.</p>
        )}
        {campaignId && canOfferNew && (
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
          showCaptureState={embedded && !campaignId}
          legacyCampaignLayout={Boolean(campaignId)}
          onComplete={onActivity}
          onNext={advance}
          onContinue={advance}
          onSubmitted={handleSubmitted}
          onChooseTask={canOfferNew ? () => setBrowsing(true) : undefined}
          showNextAfterReceipt={canOfferNew}
        />
      </>
    );

  if (
    capacity === undefined ||
    unfinished === undefined ||
    localPending ||
    waitingForRecordings ||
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
