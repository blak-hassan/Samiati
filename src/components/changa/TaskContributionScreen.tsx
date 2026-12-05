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
import { useAction, useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Textarea } from '../ui/textarea';
import { Label } from '../ui/label';
import { useChangaDraft, type ChangaAudioSubmit } from '../../hooks/useChangaDraft';
import { useChangaRecordingDraft } from '../../hooks/useChangaRecordingDraft';
import { useChangaPilotTelemetry } from '../../hooks/useChangaPilotTelemetry';
import {
  forgetPermissions,
  readRememberedPermissions,
  rememberPermissions,
} from '../../lib/changaConsentPreference';
import type { ChangaQuickTaskType } from '../../../convex/changa/constants';
import { CheckCircle2, Clock3, Languages, Loader2, Sparkles } from 'lucide-react';
import {
  CHANGA_FORMAT_LABELS,
  type ChangaRecordingMode,
} from '../../../convex/changa/recordingFormats';
import { ChangaRecorder } from './ChangaRecorder';

type ContributionTask = {
  _id: Id<'changaTasks'>;
  taskType: ChangaQuickTaskType;
  recordingMode?: ChangaRecordingMode;
  languageCode: string;
  dialectCode?: string;
  promptSourceText?: string;
  promptTargetText?: string;
};

interface Props {
  task: ContributionTask;
  accountId: string;
  canWrite: boolean;
  onComplete: () => void;
  onNext: () => void;
  /** Opens another task immediately, without a picker. Falls back to onNext. */
  onContinue?: () => void;
  /** Called immediately after a submission is confirmed by the server. */
  onSubmitted?: () => void;
  /** Opens the explicit task picker. */
  onChooseTask?: () => void;
  showNextAfterReceipt?: boolean;
  /** Render within the Changa home rather than as a second page landmark. */
  embedded?: boolean;
  showCaptureState?: boolean;
  legacyCampaignLayout?: boolean;
}
type ConsentPolicy = {
  policyVersion: string;
  summaryText?: string;
  fullText?: string;
  requiredScopes: Array<'collection_storage' | 'training' | 'research'>;
  privateReviewOnly?: true;
  rememberPrivateReview?: boolean;
  rememberedPrivateReview?: boolean;
};
const COPY: Record<
  ContributionTask['taskType'],
  { title: string; instruction: string; placeholder: string }
> = {
  lexicon_entry: {
    title: 'Add the word you would actually use',
    instruction: 'Give the natural local-language equivalent.',
    placeholder: 'Type the natural word…',
  },
  phrase_translation: {
    title: 'Translate this naturally',
    instruction: 'Use the phrasing a fluent speaker would normally say.',
    placeholder: 'Type the natural translation…',
  },
  sentence_translation: {
    title: 'How would you actually say this?',
    instruction: 'Translate the full meaning in natural language.',
    placeholder: 'Type the natural translation…',
  },
  audio_reading: {
    title: 'Record the phrase',
    instruction: 'Read the prompt aloud in your natural accent.',
    placeholder: 'Type the word you are pronouncing',
  },
};
const CONTRIBUTION_NOUN: Record<ContributionTask['taskType'], string> = {
  lexicon_entry: 'word',
  phrase_translation: 'phrase',
  sentence_translation: 'sentence',
  audio_reading: 'recording',
};
const LANGUAGE_NAMES: Record<string, string> = {
  sw: 'Kiswahili',
  sheng: 'Sheng',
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
};

type AudioEditor = ReturnType<typeof useChangaRecordingDraft> & { send: ChangaAudioSubmit['send'] };

export default function TaskContributionScreen(props: Props) {
  return props.task.recordingMode ? (
    <RecordingTaskEditor {...props} />
  ) : (
    <TaskEditor key={JSON.stringify([props.accountId, props.task._id])} {...props} />
  );
}

function RecordingTaskEditor(props: Props) {
  const recording = useChangaRecordingDraft(props.accountId, `task:${props.task._id}`);
  const send = useAction(api.changa.submissions.submitAudioContribution);
  return <TaskEditor {...props} audio={{ ...recording, send }} />;
}

function TaskEditor({
  task,
  accountId,
  canWrite,
  onComplete,
  onNext,
  onContinue,
  onSubmitted,
  onChooseTask,
  showNextAfterReceipt = true,
  embedded = false,
  showCaptureState = false,
  legacyCampaignLayout = false,
  audio,
}: Props & { audio?: AudioEditor }) {
  const [policy, setPolicy] = useState<ConsentPolicy | null>(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [qualityHint, setQualityHint] = useState<string>();
  const workspace = useChangaDraft(accountId, task._id, policy, { autoSave: canWrite });
  const skipTask = useMutation(api.changa.tasks.skipTask);
  const track = useChangaPilotTelemetry(accountId);
  const started = useRef('');
  const markStarted = () => {
    const scope = `${accountId}:${task._id}`;
    if (started.current === scope) return;
    started.current = scope;
    track('task_started', task._id);
  };
  const Container = embedded ? 'div' : 'main';
  const [permissionChoice, setPermissionChoice] = useState<{
    version: string;
    collect: boolean;
    training: boolean;
    research: boolean;
    declinedCollection?: boolean;
  }>({ version: '', collect: false, training: false, research: false });
  const [rememberChoice, setRememberChoice] = useState(false);
  const [submittedPermissions, setSubmittedPermissions] = useState<{
    policyVersion: string;
    training: boolean;
    research: boolean;
  } | null>(null);
  const policyDefinition = useRef('');
  const onPolicy = useCallback(
    (value: ConsentPolicy | null) => {
      const definition = JSON.stringify(
        value && [
          value.policyVersion,
          [...value.requiredScopes].sort(),
          value.privateReviewOnly,
          value.summaryText,
          value.fullText,
        ]
      );
      if (definition !== policyDefinition.current) {
        policyDefinition.current = definition;
        const remembered =
          value && !task.recordingMode && !value.privateReviewOnly
            ? readRememberedPermissions(accountId, value)
            : null;
        setPermissionChoice(
          remembered ?? {
            version: value?.policyVersion ?? '',
            collect: false,
            training: false,
            research: false,
          }
        );
        setRememberChoice(Boolean(remembered));
      }
      setPolicy(value);
    },
    [accountId, task.recordingMode]
  );
  const actionLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const privateReviewPreference =
    !audio &&
    policy?.privateReviewOnly === true &&
    policy.requiredScopes.length === 1 &&
    policy.requiredScopes[0] === 'collection_storage' &&
    typeof policy.rememberPrivateReview === 'boolean';
  const samePolicy = permissionChoice.version === policy?.policyVersion;
  const rememberedPrivateReview =
    privateReviewPreference &&
    policy.rememberPrivateReview === true &&
    policy.rememberedPrivateReview === true &&
    !(samePolicy && permissionChoice.declinedCollection);
  const collect = rememberedPrivateReview || (samePolicy && permissionChoice.collect);
  const training =
    !policy?.privateReviewOnly &&
    permissionChoice.version === policy?.policyVersion &&
    permissionChoice.training;
  const research =
    !policy?.privateReviewOnly &&
    permissionChoice.version === policy?.policyVersion &&
    permissionChoice.research;
  const choosePermission = (field: 'collect' | 'training' | 'research', value: boolean) => {
    if (policy)
      setPermissionChoice((current) => ({
        version: policy.policyVersion,
        collect: current.version === policy.policyVersion ? current.collect : false,
        training: current.version === policy.policyVersion ? current.training : false,
        research: current.version === policy.policyVersion ? current.research : false,
        declinedCollection:
          field === 'collect'
            ? !value
            : current.version === policy.policyVersion && current.declinedCollection,
        [field]: value,
      }));
  };
  const required = new Set(policy?.requiredScopes ?? []);
  const needsTraining = required.has('training');
  const needsResearch = required.has('research');
  const copy =
    task.recordingMode === 'pronunciation'
      ? {
          title: 'Share a word and its pronunciation',
          instruction: 'Type your local word, then say that same word aloud.',
          placeholder: 'Type the local word',
        }
      : COPY[task.taskType];
  const needsText = task.recordingMode !== 'read_phrase';
  const answerReady =
    (!needsText || Boolean(workspace.answer.trim())) && workspace.answer.length <= 5000;
  const mediaReady =
    !audio || Boolean(audio.recording && !recordingActive && audio.status !== 'saving');
  const savedAudioDraft = useRef('');
  const { saveLatest, receipt, ready, offline, saving, submitting, recovery, savedAt } = workspace;
  const captureId = audio?.recording?.captureId;
  const clearRecording = audio?.clear;

  useEffect(() => {
    if (
      !captureId ||
      savedAudioDraft.current === captureId ||
      !canWrite ||
      !ready ||
      offline ||
      saving ||
      submitting ||
      recovery ||
      receipt ||
      savedAt
    )
      return;
    savedAudioDraft.current = captureId;
    void saveLatest().catch(() => undefined);
  }, [
    canWrite,
    captureId,
    offline,
    ready,
    receipt,
    recovery,
    saveLatest,
    savedAt,
    saving,
    submitting,
  ]);

  useEffect(() => {
    if (receipt && captureId) void clearRecording?.();
  }, [captureId, clearRecording, receipt]);
  const language = LANGUAGE_NAMES[task.languageCode] ?? task.languageCode;
  const readAloud = !legacyCampaignLayout && task.recordingMode === 'read_phrase';
  const prompt =
    (readAloud
      ? task.promptTargetText || task.promptSourceText
      : task.promptSourceText || task.promptTargetText) ?? 'This task has no prompt yet.';
  const promptCard = (
    <section
      className="rounded-xl border bg-muted/40 p-4"
      aria-label={readAloud ? 'Read aloud' : 'Prompt'}
    >
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {readAloud ? 'Read aloud' : 'Prompt'}
      </p>
      <p className="text-lg font-medium leading-relaxed">{prompt}</p>
    </section>
  );

  const submit = async () => {
    if (
      !workspace.ready ||
      !policy ||
      !collect ||
      (needsTraining && !training) ||
      (needsResearch && !research) ||
      !answerReady ||
      !mediaReady ||
      busy ||
      actionLock.current
    )
      return;
    actionLock.current = true;
    setBusy(true);
    setLocalError(null);
    try {
      await workspace.submit(
        {
          allowTraining: audio ? false : training,
          allowResearch: audio ? false : research,
          ...(privateReviewPreference && {
            privateReviewPermission: rememberedPrivateReview ? 'remembered' : 'explicit',
          }),
        },
        audio?.recording ? { recording: audio.recording, send: audio.send } : undefined
      );
      onSubmitted?.();
      if (policy) {
        if (rememberChoice)
          rememberPermissions(accountId, policy, {
            version: policy.policyVersion,
            collect,
            training,
            research,
          });
        else if (!audio) forgetPermissions(accountId);
        setSubmittedPermissions({
          policyVersion: policy.policyVersion,
          training,
          research,
        });
      }
    } catch (error) {
      if (workspace.isCurrent())
        setLocalError(
          error instanceof Error
            ? error.message
            : 'Submission could not be confirmed. Your draft is still here.'
        );
    } finally {
      actionLock.current = false;
      if (workspace.isCurrent()) setBusy(false);
    }
  };
  const save = async () => {
    setLocalError(null);
    try {
      await workspace.saveLatest();
    } catch (error) {
      if (workspace.isCurrent())
        setLocalError(
          error instanceof Error ? error.message : 'Draft was not saved. Your text remains here.'
        );
    }
  };
  const skip = async () => {
    if (busy || actionLock.current || !workspace.cleanupReady) return;
    actionLock.current = true;
    setBusy(true);
    setLocalError(null);
    try {
      if (workspace.claimId)
        await skipTask({
          claimId: workspace.claimId,
          expectedClerkId: accountId,
          reason: 'user_skipped',
        });
      if (!workspace.isCurrent()) return;
      workspace.clearLocalRecovery();
      if (audio) await audio.clear();
      track('task_skipped', task._id);
      onNext();
    } catch {
      if (workspace.isCurrent())
        setLocalError('This task could not be released. Your draft remains available.');
    } finally {
      actionLock.current = false;
      if (workspace.isCurrent()) setBusy(false);
    }
  };

  const canSubmitContribution = Boolean(
    workspace.ready &&
    canWrite &&
    policy &&
    collect &&
    (!needsTraining || training) &&
    (!needsResearch || research) &&
    answerReady &&
    mediaReady &&
    !busy &&
    !workspace.saving &&
    !workspace.submitting &&
    !workspace.recovery &&
    !workspace.offline
  );

  useEffect(() => {
    if (!workspace.dirty || workspace.receipt) return;
    const warnUnsaved = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnUnsaved);
    return () => window.removeEventListener('beforeunload', warnUnsaved);
  }, [workspace.dirty, workspace.receipt]);

  const Heading = embedded ? 'h2' : 'h1';
  if (workspace.receipt) {
    const noun = CONTRIBUTION_NOUN[task.taskType];
    const permissionSummary = submittedPermissions
      ? [
          'collection and storage',
          ...(submittedPermissions.training ? ['internal model training'] : []),
          ...(submittedPermissions.research ? ['research use'] : []),
        ].join(', ')
      : null;
    return (
      <Container
        id={embedded ? undefined : 'main-content'}
        tabIndex={embedded ? undefined : -1}
        className={embedded ? 'py-2' : 'min-h-screen px-4 py-12'}
      >
        <Card className="mx-auto max-w-lg space-y-5 p-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-700" aria-hidden="true" />
          <div className="space-y-2">
            <Heading className="text-2xl font-bold">Contribution received</Heading>
            <p className="text-sm text-muted-foreground">
              {legacyCampaignLayout
                ? `Asante for contributing a ${noun} in ${language}. Community reviewers will check it next.`
                : `Your ${noun} in ${language} was submitted to Changa. It is no longer just a draft and now awaits human review.`}
            </p>
          </div>
          <section className="space-y-2 rounded-xl bg-muted/50 p-4 text-left text-sm">
            <h2 className="font-semibold">What happens next</h2>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>Community reviewers check your answer.</li>
              <li>Track review updates or make a requested fix anytime in My activity.</li>
              <li>
                If Changa notifications are on, you will get a message when there is a decision.
              </li>
              <li>
                {audio
                  ? 'The recording stays private to you and authorized reviewers.'
                  : legacyCampaignLayout
                    ? 'Reviewed work can appear in the collection; this receipt is not a training grant.'
                    : 'This receipt confirms submission, not review approval.'}
              </li>
            </ul>
          </section>
          <p className="text-sm text-muted-foreground">
            This receipt does not mean it passed review or grants training rights.
          </p>
          {permissionSummary && submittedPermissions && (
            <p className="text-xs text-muted-foreground">
              Permission recorded: {permissionSummary}. Policy {submittedPermissions.policyVersion}.
            </p>
          )}
          <div className="space-y-3">
            {showNextAfterReceipt && (
              <Button className="min-h-11 w-full" size="lg" onClick={onContinue ?? onNext}>
                {legacyCampaignLayout ? 'One more · about 15 seconds' : 'Do another'}
              </Button>
            )}
            <Button
              variant={showNextAfterReceipt ? 'outline' : 'default'}
              className="min-h-11 w-full"
              onClick={onComplete}
            >
              Done for now
            </Button>
            {!legacyCampaignLayout && onChooseTask && (
              <Button variant="ghost" className="min-h-11 w-full" onClick={onChooseTask}>
                Choose a different task
              </Button>
            )}
          </div>
        </Card>
      </Container>
    );
  }

  return (
    <Container
      id={embedded ? undefined : 'main-content'}
      tabIndex={embedded ? undefined : -1}
      className={embedded ? 'bg-background' : 'min-h-screen bg-background px-4 py-6 sm:py-12'}
    >
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center gap-2 text-sm font-medium text-amber-700">
          <Sparkles className="size-4" />A quick Changa task
        </div>
        <Card className="space-y-6 p-5 sm:p-7">
          <header className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                <Languages className="size-3" aria-hidden="true" />
                {LANGUAGE_NAMES[task.languageCode] ?? task.languageCode}
                {task.dialectCode ? ` · ${task.dialectCode}` : ''}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                <Clock3 className="size-3" aria-hidden="true" />
                about 15 seconds
              </span>
            </div>
            <Heading className="text-2xl font-bold tracking-tight">{copy.title}</Heading>
            <p className="text-sm text-muted-foreground">
              {legacyCampaignLayout
                ? copy.instruction
                : readAloud
                  ? `Read the text below aloud in ${language}, using your natural accent.`
                  : task.recordingMode === 'pronunciation'
                    ? `Type the word in ${language}, then record yourself saying it.`
                    : `Write the answer in ${language}. ${copy.instruction}`}
            </p>
            {!legacyCampaignLayout && !audio && (
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer underline">See an example</summary>
                <p className="mt-2">
                  {task.languageCode === 'sw'
                    ? 'For example, “See you tomorrow” can be “Tutaonana kesho.”'
                    : 'For example, if the prompt means “See you tomorrow,” use the phrase you would actually say to someone, not a word-for-word translation.'}
                </p>
              </details>
            )}
          </header>
          {!readAloud && promptCard}
          {needsText && (
            <div className="space-y-2">
              <Label htmlFor="changa-answer">Your answer</Label>
              <Textarea
                id="changa-answer"
                value={workspace.answer}
                disabled={!workspace.ready || !canWrite || busy || Boolean(workspace.recovery)}
                onFocus={markStarted}
                onKeyDown={(event) => {
                  if (
                    (event.ctrlKey || event.metaKey) &&
                    event.key === 'Enter' &&
                    canSubmitContribution
                  ) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                onChange={(event) => {
                  markStarted();
                  workspace.setAnswer(event.target.value);
                }}
                placeholder={copy.placeholder}
                className="min-h-28 text-base"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{workspace.answer.length}/5000 characters</span>
                <span>Ctrl/⌘ + Enter to submit when ready</span>
              </div>
            </div>
          )}
          {audio && task.recordingMode && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{CHANGA_FORMAT_LABELS[task.recordingMode]}</p>
              {readAloud
                ? promptCard
                : !legacyCampaignLayout &&
                  workspace.answer.trim() && (
                    <p className="text-sm">
                      Say the word you typed: <strong>{workspace.answer.trim()}</strong>
                    </p>
                  )}
              <ChangaRecorder
                showCaptureState={showCaptureState}
                checkQuality={showCaptureState}
                onQualityChange={setQualityHint}
                clip={audio.recording?.clip}
                disabled={
                  !workspace.ready ||
                  !canWrite ||
                  busy ||
                  audio.status === 'loading' ||
                  audio.status === 'saving'
                }
                onCapture={(clip) => {
                  markStarted();
                  void audio.capture(clip);
                }}
                onRecordingChange={setRecordingActive}
              />
              {qualityHint && (
                <p role="status" className="rounded-lg border p-3 text-sm">
                  {qualityHint} Listen back and retake if needed.
                </p>
              )}
              {audio.status === 'saved' && (
                <p role="status" className="text-sm">
                  Recording saved on this device.
                </p>
              )}
              {audio.status === 'memory' && (
                <p role="alert" className="text-sm">
                  This device could not save your recording. Keep this page open until you submit
                  it.
                </p>
              )}
            </div>
          )}
          {workspace.recovery && (
            <section className="space-y-3 rounded-xl border p-4" aria-label="Recover private draft">
              <h2 className="font-semibold">We found text saved in this tab</h2>
              <p className="text-sm text-muted-foreground">
                Compare it with your saved draft before continuing. Nothing will be submitted
                automatically.
              </p>
              <p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm">
                {workspace.recovery.targetText || '(Empty recovered answer)'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => workspace.resolveRecovery('local')}>
                  Keep recovered text
                </Button>
                <Button variant="outline" onClick={() => workspace.resolveRecovery('server')}>
                  Use saved draft
                </Button>
              </div>
            </section>
          )}
          {workspace.offline && (
            <p role="status" className="rounded-lg border p-3 text-sm">
              You are offline.{' '}
              {audio?.status === 'saved'
                ? 'Your recording is saved on this device.'
                : workspace.localBackupAvailable && needsText
                  ? 'Your latest text stays in this tab while you reconnect.'
                  : 'Keep this page open until your draft can be saved.'}{' '}
              Reconnecting saves a draft; you choose when to submit.
            </p>
          )}
          {!workspace.localBackupAvailable && workspace.dirty && !workspace.offline && (
            <p role="status" className="rounded-lg border p-3 text-sm">
              This browser cannot keep a recovery copy. Keep this page open until your draft is
              saved.
            </p>
          )}
          {!canWrite && (
            <p role="status" className="rounded-lg border p-3 text-sm">
              Private draft saving is unavailable for this account right now.
            </p>
          )}
          <ConsentPolicyBoundary onUnavailable={() => onPolicy(null)}>
            <ConsentPolicyLoader accountId={accountId} taskId={task._id} onPolicy={onPolicy} />
          </ConsentPolicyBoundary>
          {rememberedPrivateReview && (
            <p className="text-sm text-muted-foreground">
              Your permission to store this translation for authorized human review is saved.{' '}
              <Link className="underline" href="/dashboard/settings/privacy">
                Manage Changa permissions in Settings
              </Link>
            </p>
          )}
          {policy && !rememberedPrivateReview && (
            <section className="space-y-3 rounded-xl border p-4" aria-labelledby="consent-heading">
              <h2 id="consent-heading" className="font-semibold">
                Permission for this contribution
              </h2>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  disabled={!workspace.ready || busy || workspace.submitting}
                  checked={collect}
                  onChange={(event) => choosePermission('collect', event.target.checked)}
                />
                <span>
                  {audio
                    ? 'I agree that Samiati may store this recording and let authorized community reviewers listen to it.'
                    : policy.privateReviewOnly
                      ? 'I agree that Samiati may store this translation and let authorized reviewers read it.'
                      : 'I agree that Samiati may collect and store this contribution.'}
                </span>
              </label>
              {privateReviewPreference && policy.rememberPrivateReview && (
                <p className="text-sm text-muted-foreground">
                  We’ll remember this permission for future text contributions unless you turn this
                  off in{' '}
                  <Link className="underline" href="/dashboard/settings/privacy">
                    Settings
                  </Link>
                  .
                </p>
              )}
              {audio && (
                <p className="text-sm text-muted-foreground">
                  Recordings in this pilot are for private collection and human review.
                </p>
              )}
              {audio && (needsTraining || needsResearch) && (
                <p role="status" className="text-sm">
                  Recording submission is paused under the current collection terms. Your recording
                  can stay on this device.
                </p>
              )}
              {!audio && !policy.privateReviewOnly && (
                <>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      disabled={!workspace.ready || busy || workspace.submitting}
                      checked={training}
                      onChange={(event) => choosePermission('training', event.target.checked)}
                    />
                    <span>
                      Allow internal language-model training (
                      {needsTraining ? 'required' : 'optional'}).
                    </span>
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      disabled={!workspace.ready || busy || workspace.submitting}
                      checked={research}
                      onChange={(event) => choosePermission('research', event.target.checked)}
                    />
                    <span>Allow research use ({needsResearch ? 'required' : 'optional'}).</span>
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border-t px-2 pt-3 pb-1.5 text-sm hover:bg-muted/40">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-primary"
                      disabled={!workspace.ready || busy || workspace.submitting}
                      checked={rememberChoice}
                      onChange={(event) => setRememberChoice(event.target.checked)}
                    />
                    <span>
                      Remember these choices on this device for policy {policy.policyVersion}. You
                      can change them on any task.
                    </span>
                  </label>
                </>
              )}
              <p className="text-xs text-muted-foreground">
                {policy.summaryText ?? 'The current Changa consent policy applies.'} Policy{' '}
                {policy.policyVersion}. Public attribution is off.
              </p>
              {policy.fullText && (
                <details>
                  <summary className="cursor-pointer text-sm underline">
                    Read the full policy
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{policy.fullText}</p>
                </details>
              )}
              <Link className="text-sm underline" href="/privacy-policy#changa-consent">
                Read about Changa consent and withdrawal
              </Link>
            </section>
          )}
          {workspace.saving && (
            <p role="status" className="rounded-lg bg-muted p-3 text-sm">
              Saving your private draft…
            </p>
          )}
          {!workspace.saving && workspace.savedAt && !workspace.dirty && (
            <p role="status" className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-800">
              {legacyCampaignLayout
                ? audio
                  ? 'Draft details saved to Changa.'
                  : 'Private draft saved.'
                : audio
                  ? 'Draft details saved to Changa. Not submitted.'
                  : 'Private draft saved to Changa. Not submitted.'}
            </p>
          )}
          {!workspace.saving &&
            workspace.dirty &&
            workspace.ready &&
            canWrite &&
            !workspace.error &&
            !localError && (
              <p role="status" className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                {legacyCampaignLayout
                  ? 'Unsaved changes. Your private draft saves automatically.'
                  : workspace.localBackupAvailable && needsText
                    ? 'Changes are kept in this tab while your Changa draft saves.'
                    : 'Your latest changes have not been saved yet.'}
              </p>
            )}
          {(localError || workspace.error) && (
            <div
              className="space-y-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
            >
              <p>{localError ?? workspace.error}</p>
              {/conflict|stale|version|changed elsewhere/i.test(
                localError ?? workspace.error ?? ''
              ) && (
                <Button variant="outline" onClick={workspace.reload}>
                  Refresh and compare drafts
                </Button>
              )}
            </div>
          )}
          <div className="space-y-3">
            <Button
              className="min-h-11 w-full"
              size="lg"
              disabled={!canSubmitContribution}
              onClick={submit}
            >
              {busy || workspace.submitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  {audio ? 'Uploading recording…' : 'Submitting…'}
                </>
              ) : audio && localError ? (
                'Retry submission'
              ) : (
                'Submit contribution'
              )}
            </Button>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="min-h-11"
                disabled={
                  !workspace.ready ||
                  !canWrite ||
                  busy ||
                  workspace.saving ||
                  Boolean(workspace.recovery) ||
                  workspace.offline
                }
                onClick={save}
              >
                {workspace.saving ? 'Saving…' : 'Save private draft'}
              </Button>
              <Button
                variant="ghost"
                className="min-h-11"
                disabled={
                  !workspace.ready ||
                  !workspace.cleanupReady ||
                  busy ||
                  workspace.saving ||
                  Boolean(workspace.recovery) ||
                  workspace.offline
                }
                onClick={skip}
              >
                Skip this task
              </Button>
            </div>
            {!legacyCampaignLayout && onChooseTask && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full"
                onClick={onChooseTask}
                disabled={busy || workspace.saving || recordingActive}
              >
                Browse other prompts
              </Button>
            )}
          </div>
        </Card>
      </div>
    </Container>
  );
}

function ConsentPolicyLoader({
  accountId,
  taskId,
  onPolicy,
}: {
  accountId: string;
  taskId: Id<'changaTasks'>;
  onPolicy: (value: ConsentPolicy | null) => void;
}) {
  const policy = useQuery(api.changa.submissions.getTaskConsent, {
    expectedClerkId: accountId,
    taskId,
  });
  useLayoutEffect(() => {
    onPolicy(policy ?? null);
  }, [onPolicy, policy]);
  return policy === undefined ? <p role="status">Loading the current consent policy…</p> : null;
}

class ConsentPolicyBoundary extends Component<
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
    return this.state.failed ? (
      <p role="alert">
        The current consent policy could not be loaded. Your draft remains available; submission is
        paused.
      </p>
    ) : (
      this.props.children
    );
  }
}
