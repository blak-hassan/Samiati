'use client';

import {
  CHANGA_FORMAT_LABELS,
  isChangaRecordingMode,
} from '../../../convex/changa/recordingFormats';

import { Component, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Doc, Id } from '../../../convex/_generated/dataModel';
import { isDemoMode } from '@/lib/appMode';
import { CHANGA_LANGUAGE_OPTIONS, changaTaskLabel } from '@/lib/changa';
import {
  CHALLENGE_GOAL_PRESETS,
  CHALLENGE_TEMPLATES,
  CHALLENGE_TIMELINE_PRESETS,
  CHALLENGE_TYPE_OPTIONS,
  CUSTOM_CHALLENGE_TITLE_VALUE,
  getChallengeTemplate,
  getChallengeTypeOption,
  type ChallengeTaskKind,
  type ChallengeTypeId,
} from '@/lib/challengeTemplates';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { ChangaPilotReport } from './ChangaPilotReport';
import { ChangaLanguageRequestSummary } from './ChangaLanguageRequests';
import { ChangaSectionNav } from './ChangaSectionNav';

const taskKinds = ['lexicon_entry', 'phrase_translation', 'sentence_translation'] as const;
type Language = (typeof CHANGA_LANGUAGE_OPTIONS)[number]['id'];
type CampaignStatus = Doc<'changaCampaigns'>['status'];
type TaskStatus = Doc<'changaTasks'>['status'];
type GrantableRole =
  | 'new_contributor'
  | 'contributor'
  | 'trusted_contributor'
  | 'community_reviewer'
  | 'verified_expert'
  | 'language_moderator';

const campaignStatuses: CampaignStatus[] = ['draft', 'active', 'paused', 'completed', 'archived'];
const taskStatuses: TaskStatus[] = ['open', 'paused', 'full', 'closed'];
const priorities = ['low', 'normal', 'high', 'critical'] as const;

const ROLE_LABELS: Record<GrantableRole, string> = {
  new_contributor: 'New contributor',
  contributor: 'Contributor',
  trusted_contributor: 'Trusted contributor',
  community_reviewer: 'Community reviewer',
  verified_expert: 'Verified expert',
  language_moderator: 'Language moderator',
};

const selectStyle = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm';

function toDateTimeLocalValue(timestamp?: number): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatSchedule(startAt: number, endAt?: number): string {
  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  if (!endAt) return `Started ${fmt(startAt)} · No deadline`;
  const diffMs = endAt - Date.now();
  if (diffMs <= 0) return `Ended ${fmt(endAt)}`;
  const days = Math.ceil(diffMs / 86_400_000);
  return `Ends ${fmt(endAt)} (${days}d left)`;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-8">
      <Link
        href="/dashboard/changa"
        className="inline-flex min-h-11 items-center text-sm underline"
      >
        Back to Changa
      </Link>
      <ChangaSectionNav pathname="/dashboard/changa-admin" />
      <h1 className="font-editorial text-5xl">Changa administration</h1>
      {children}
    </main>
  );
}

class AdminBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div role="alert" className="space-y-3">
        <p>The administration workspace could not load. Check your access and connection.</p>
        <Button onClick={() => this.setState({ failed: false })}>Retry</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}

export default function ChangaAdmin() {
  return (
    <Shell>
      {isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL ? (
        <p>Connect an account with challenge management access to open this workspace.</p>
      ) : (
        <AdminAuthentication />
      )}
    </Shell>
  );
}

function AdminAuthentication() {
  const { userId, isLoaded } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (!isLoaded || isLoading) return <p role="status">Checking your account…</p>;
  if (!userId || !isAuthenticated) {
    return (
      <Card className="gap-4 p-6">
        <p>Sign in with a connected manager or language moderator account.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild className="min-h-11">
            <Link href="/sign-in?redirect_url=%2Fdashboard%2Fchanga-admin">Sign in</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/changa">Back to Changa</Link>
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <AdminBoundary key={userId}>
      <AdminAccess accountId={userId} />
    </AdminBoundary>
  );
}

function AdminAccess({ accountId }: { accountId: string }) {
  const access = useQuery(api.changa.admin.getAccess, { expectedClerkId: accountId });
  const [selected, setSelected] = useState<Language>();
  if (!access) return <p role="status">Checking management access…</p>;
  if (access.status !== 'ready')
    return <p>This account does not have challenge management access.</p>;
  const language = selected && access.languages.includes(selected) ? selected : access.languages[0];
  if (!language) return <p>No languages are configured for this workspace.</p>;
  return (
    <>
      <Field label="Manage language">
        <select
          className={selectStyle}
          value={language}
          onChange={(event) =>
            setSelected(access.languages.find((code) => code === event.target.value))
          }
        >
          {CHANGA_LANGUAGE_OPTIONS.filter(({ id }) => access.languages.includes(id)).map(
            ({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            )
          )}
        </select>
      </Field>
      {!access.canWrite && <p role="status">Intake is closed. You can inspect existing work.</p>}
      <ChangaPilotReport accountId={accountId} />
      {process.env.NEXT_PUBLIC_SAMIATI_CHANGA_LANGUAGE_REQUESTS === '1' && (
        <ChangaLanguageRequestSummary accountId={accountId} />
      )}
      {access.audioEnabled && access.canWrite && (
        <RecordingPromptForm key={language} accountId={accountId} language={language} />
      )}
      <AdminWorkspace
        key={language}
        accountId={accountId}
        language={language}
        canWrite={access.canWrite}
      />
    </>
  );
}

function RecordingPromptForm({ accountId, language }: { accountId: string; language: Language }) {
  const create = useMutation(api.changa.tasks.createTask);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const lock = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const recordingMode = data.get('recordingMode');
    if (!isChangaRecordingMode(recordingMode)) return;
    lock.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      await create({
        expectedClerkId: accountId,
        languageCode: language,
        taskType: 'audio_reading',
        recordingMode,
        promptSourceText: String(data.get('prompt') ?? '').trim(),
        targetSubmissionCount: Number(data.get('slots')),
        targetValidationCount: 2,
      });
      form.reset();
      setMessage({ text: 'Recording prompt opened for contributions.' });
    } catch {
      setMessage({
        text: 'The recording prompt could not be opened. Check the fields and try again.',
        error: true,
      });
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <Card className="gap-3 p-4">
      <h2 className="text-lg font-semibold">Add a recording prompt</h2>
      <form className="space-y-3" onSubmit={(event) => void submit(event)}>
        <Field label="Format">
          <select name="recordingMode" className={selectStyle}>
            <option value="read_phrase">Read a phrase</option>
            <option value="pronunciation">Write and pronounce a word</option>
          </select>
        </Field>
        <Field label="Phrase to read or cue for the word">
          <textarea
            name="prompt"
            required
            maxLength={500}
            className="w-full rounded-xl border bg-background p-3"
          />
        </Field>
        <Field label="Contribution slots">
          <input
            name="slots"
            type="number"
            min={1}
            max={100}
            defaultValue={10}
            required
            className="min-h-11 rounded-xl border bg-background px-3"
          />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? 'Opening prompt…' : 'Open recording prompt'}
        </Button>
      </form>
      {message && (
        <p role={message.error ? 'alert' : 'status'} className="text-sm">
          {message.text}
        </p>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 content-start gap-2 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}

function formData(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

function AdminWorkspace({
  accountId,
  language,
  canWrite,
}: {
  accountId: string;
  language: Language;
  canWrite: boolean;
}) {
  const [campaignStatus, setCampaignStatus] = useState<CampaignStatus>('draft');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('open');
  const [campaignSearch, setCampaignSearch] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [titlePreset, setTitlePreset] = useState<string>(CHALLENGE_TEMPLATES[0].id);
  const [customTitle, setCustomTitle] = useState('');
  const [challengeTypeId, setChallengeTypeId] = useState<ChallengeTypeId>(
    CHALLENGE_TEMPLATES[0].typeId
  );
  const [createDescription, setCreateDescription] = useState<string>(
    CHALLENGE_TEMPLATES[0].description
  );
  const [createGoal, setCreateGoal] = useState<string>(
    String(CHALLENGE_TEMPLATES[0].suggestedGoal)
  );
  const [createTaskTypes, setCreateTaskTypes] = useState<ChallengeTaskKind[]>([
    ...getChallengeTypeOption(CHALLENGE_TEMPLATES[0].typeId).taskTypes,
  ]);
  const [durationPreset, setDurationPreset] = useState<string>(
    String(CHALLENGE_TEMPLATES[0].suggestedDurationDays)
  );
  const [createdDraft, setCreatedDraft] = useState<{
    id: Id<'changaCampaigns'>;
    title: string;
    samplePrompts: readonly string[];
    taskType: ChallengeTaskKind;
    quorum: number;
    stockedCount: number;
  } | null>(null);
  const [draftInviteCopied, setDraftInviteCopied] = useState(false);
  const [directInviteSearch, setDirectInviteSearch] = useState('');
  const [notifySpeakersOnLaunch, setNotifySpeakersOnLaunch] = useState(true);
  const [taskMode, setTaskMode] = useState<'single' | 'bulk'>('single');
  const [selectedTaskCampaignId, setSelectedTaskCampaignId] = useState('');
  const [taskQuorum, setTaskQuorum] = useState('2');
  const [publishingId, setPublishingId] = useState<Id<'changaCampaigns'> | null>(null);
  const [reviewerSearch, setReviewerSearch] = useState('');
  const [escalationCampaignFilter, setEscalationCampaignFilter] = useState('');
  const [selectedModerators, setSelectedModerators] = useState<Record<string, string>>({});

  const args = { languageCode: language, expectedClerkId: accountId };
  const campaigns = usePaginatedQuery(
    api.changa.admin.listCampaigns,
    { ...args, status: campaignStatus },
    { initialNumItems: 12 }
  );
  const draftCampaignsForTasks = usePaginatedQuery(
    api.changa.admin.listCampaigns,
    { ...args, status: 'draft' },
    { initialNumItems: 25 }
  );
  const tasks = usePaginatedQuery(
    api.changa.admin.listTasks,
    { ...args, status: taskStatus },
    { initialNumItems: 12 }
  );
  const activeCampaigns = useQuery(api.changa.campaigns.listActiveCampaigns, {
    ...args,
    limit: 100,
  });
  const reviewerData = useQuery(api.changa.admin.listCohortReviewers, {
    ...args,
    search: reviewerSearch.trim() || undefined,
  });
  const directInviteCandidates = useQuery(
    api.changa.admin.listCohortReviewers,
    createdDraft && directInviteSearch.trim()
      ? { ...args, search: directInviteSearch.trim() }
      : 'skip'
  );
  const escalatedData = useQuery(api.changa.admin.listEscalatedReviews, {
    ...args,
    campaignId: escalationCampaignFilter
      ? (escalationCampaignFilter as Id<'changaCampaigns'>)
      : undefined,
  });

  const createCampaign = useMutation(api.changa.campaigns.createCampaign);
  const activateCampaign = useMutation(api.changa.campaigns.activateCampaign);
  const createTask = useMutation(api.changa.tasks.createTask);
  const bulkCreateTasks = useMutation(api.changa.admin.bulkCreateTasks);
  const updateCampaign = useMutation(api.changa.admin.updateCampaign);
  const updateTask = useMutation(api.changa.admin.updateTask);
  const grantChangaRole = useMutation(api.changa.reputation.grantChangaRole);
  const assignModeratorReview = useMutation(api.changa.validation.assignModeratorReview);
  const publishChallengeToMaktaba = useMutation(api.changa.admin.publishChallengeToMaktaba);
  const generateInviteCode = useMutation(api.changa.invites.generateInviteCode);
  const inviteUserToChallenge = useMutation(api.changa.campaigns.inviteUserToChallenge);

  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function run(
    action: () => Promise<unknown>,
    success: string | ((result: unknown) => string)
  ) {
    if (!canWrite || locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await action();
      setMessage({ text: typeof success === 'function' ? success(result) : success });
    } catch (error) {
      const description =
        error instanceof Error
          ? error.message.match(/Uncaught (?:Convex)?Error: ([^\r\n]+)/)?.[1]
          : undefined;
      setMessage({
        error: true,
        text: description ?? 'Could not save. Check the form and try again.',
      });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  const readOnly = !canWrite || busy;
  const attachableCampaigns = [
    ...(activeCampaigns ?? []).map((item) => ({
      _id: item._id,
      title: item.title,
      status: item.status,
      defaultValidationCount: item.defaultValidationCount,
    })),
    ...draftCampaignsForTasks.results.map((item) => ({
      _id: item._id,
      title: `${item.title} (Draft)`,
      status: item.status,
      defaultValidationCount: item.defaultValidationCount,
    })),
  ];

  const campaignQuery = campaignSearch.trim().toLocaleLowerCase();
  const filteredCampaigns = campaigns.results.filter(
    (item) =>
      !campaignQuery ||
      `${item.title} ${item.description}`.toLocaleLowerCase().includes(campaignQuery)
  );
  const taskQuery = taskSearch.trim().toLocaleLowerCase();
  const filteredTasks = tasks.results.filter(
    (item) =>
      !taskQuery ||
      `${item.promptSourceText ?? ''} ${item.promptTargetText ?? ''} ${changaTaskLabel(item.taskType)}`
        .toLocaleLowerCase()
        .includes(taskQuery)
  );

  const grantableRoles: GrantableRole[] = reviewerData?.isGlobalManager
    ? [
        'community_reviewer',
        'verified_expert',
        'language_moderator',
        'trusted_contributor',
        'contributor',
      ]
    : ['community_reviewer', 'trusted_contributor', 'contributor'];

  function handleSelectTitlePreset(nextPreset: string) {
    setTitlePreset(nextPreset);
    if (nextPreset === CUSTOM_CHALLENGE_TITLE_VALUE) return;
    const tpl = getChallengeTemplate(nextPreset);
    if (!tpl) return;
    setChallengeTypeId(tpl.typeId);
    setCreateDescription(tpl.description);
    setCreateGoal(String(tpl.suggestedGoal));
    setDurationPreset(String(tpl.suggestedDurationDays));
    setCreateTaskTypes([...getChallengeTypeOption(tpl.typeId).taskTypes]);
  }

  function handleSelectChallengeType(nextType: ChallengeTypeId) {
    setChallengeTypeId(nextType);
    setCreateTaskTypes([...getChallengeTypeOption(nextType).taskTypes]);
  }

  function handleSelectTaskCampaign(id: string) {
    setSelectedTaskCampaignId(id);
    const matched = attachableCampaigns.find((item) => item._id === id);
    if (matched?.defaultValidationCount) {
      setTaskQuorum(String(matched.defaultValidationCount));
    }
  }

  return (
    <>
      {message && (
        <p className="rounded-lg border p-3 text-sm" role={message.error ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
      <div className="grid items-start gap-5 md:grid-cols-2">
        <section className="space-y-4" aria-labelledby="admin-challenges">
          <h2 id="admin-challenges" className="text-xl font-semibold">
            Challenges
          </h2>
          {canWrite && (
            <Card className="gap-3 p-4">
              <h3 className="font-semibold">Create a draft challenge</h3>
              <form
                onSubmit={(event) => {
                  const form = event.currentTarget;
                  const data = formData(event);
                  const tpl =
                    titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE
                      ? undefined
                      : getChallengeTemplate(titlePreset);
                  const finalTitle =
                    titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE
                      ? customTitle.trim()
                      : (tpl?.title ?? '');
                  if (!finalTitle) {
                    setMessage({
                      text: 'Choose a challenge title or type a custom title.',
                      error: true,
                    });
                    return;
                  }
                  if (!createTaskTypes.length) {
                    setMessage({ text: 'Choose at least one task type.', error: true });
                    return;
                  }
                  const startRaw = String(data.get('startAt') ?? '').trim();
                  const startAt = startRaw ? new Date(startRaw).getTime() : Date.now();
                  let endAt: number | undefined;
                  if (durationPreset === 'custom') {
                    const endRaw = String(data.get('customEndAt') ?? '').trim();
                    if (!endRaw) {
                      setMessage({ text: 'Choose a custom end date.', error: true });
                      return;
                    }
                    endAt = new Date(endRaw).getTime();
                  } else if (durationPreset !== 'none') {
                    endAt = startAt + Number(durationPreset) * 86_400_000;
                  }
                  const defaultQuorum = Number(data.get('defaultQuorum')) || 2;
                  void run(async () => {
                    const newId = await createCampaign({
                      ...args,
                      title: finalTitle,
                      description: createDescription.trim(),
                      goalCount: Number(createGoal),
                      defaultValidationCount:
                        Number.isSafeInteger(defaultQuorum) && defaultQuorum >= 1
                          ? defaultQuorum
                          : undefined,
                      startAt,
                      endAt,
                      taskTypes: createTaskTypes,
                    });
                    setCreatedDraft({
                      id: newId,
                      title: finalTitle,
                      samplePrompts: tpl?.samplePrompts ?? [],
                      taskType: createTaskTypes[0],
                      quorum: defaultQuorum,
                      stockedCount: 0,
                    });
                    setSelectedTaskCampaignId(newId);
                    setTaskQuorum(String(defaultQuorum));
                    setCustomTitle('');
                    form.reset();
                    setCampaignStatus('draft');
                  }, 'Draft challenge created. Add starter prompts & contributors below, then activate.');
                }}
              >
                <fieldset className="space-y-3" disabled={readOnly}>
                  <Field label="Challenge title">
                    <select
                      name="titlePreset"
                      className={selectStyle}
                      value={titlePreset}
                      onChange={(event) => handleSelectTitlePreset(event.target.value)}
                    >
                      {CHALLENGE_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.title} ({tpl.category})
                        </option>
                      ))}
                      <option value={CUSTOM_CHALLENGE_TITLE_VALUE}>Custom challenge title…</option>
                    </select>
                  </Field>
                  {titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE && (
                    <Field label="Custom challenge title">
                      <Input
                        name="customTitle"
                        value={customTitle}
                        onChange={(event) => setCustomTitle(event.target.value)}
                        required
                        maxLength={200}
                        placeholder="Enter a custom challenge title…"
                      />
                    </Field>
                  )}
                  <Field label="Type of challenge">
                    <select
                      name="challengeType"
                      className={selectStyle}
                      value={challengeTypeId}
                      onChange={(event) =>
                        handleSelectChallengeType(event.target.value as ChallengeTypeId)
                      }
                    >
                      {CHALLENGE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Content & challenge description">
                    <Textarea
                      name="description"
                      value={createDescription}
                      onChange={(event) => setCreateDescription(event.target.value)}
                      required
                      maxLength={2000}
                    />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Field label="Goal (accepted items)">
                        <Input
                          name="goal"
                          type="number"
                          min={1}
                          max={1000}
                          step={1}
                          value={createGoal}
                          onChange={(event) => setCreateGoal(event.target.value)}
                          required
                        />
                      </Field>
                      <div className="flex flex-wrap gap-1">
                        {CHALLENGE_GOAL_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCreateGoal(String(preset))}
                            className="rounded-full border border-border px-2 py-0.5 text-xs hover:bg-muted"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Field label="Default review quorum">
                      <Input
                        name="defaultQuorum"
                        type="number"
                        min={1}
                        max={10}
                        step={1}
                        defaultValue={2}
                        required
                      />
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Challenge timeline">
                      <select
                        name="duration"
                        className={selectStyle}
                        value={durationPreset}
                        onChange={(event) => setDurationPreset(event.target.value)}
                      >
                        {CHALLENGE_TIMELINE_PRESETS.map((preset) => (
                          <option key={preset.value} value={preset.value}>
                            {preset.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Start time (optional)">
                      <Input name="startAt" type="datetime-local" className="min-h-11" />
                    </Field>
                  </div>
                  {durationPreset === 'custom' && (
                    <Field label="Custom end date & time">
                      <Input
                        name="customEndAt"
                        type="datetime-local"
                        required
                        className="min-h-11"
                      />
                    </Field>
                  )}
                  <fieldset className="space-y-2 text-sm">
                    <legend className="font-medium">Included task types</legend>
                    {taskKinds.map((kind) => (
                      <label key={kind} className="flex min-h-10 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          name={kind}
                          checked={createTaskTypes.includes(kind)}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setCreateTaskTypes((prev) =>
                              checked ? [...prev, kind] : prev.filter((item) => item !== kind)
                            );
                          }}
                          className="size-4 accent-primary"
                        />
                        {changaTaskLabel(kind)}
                      </label>
                    ))}
                  </fieldset>
                  <Button type="submit" className="min-h-11">
                    Create challenge & add contributors
                  </Button>
                </fieldset>
              </form>
            </Card>
          )}
          {canWrite && createdDraft && (
            <Card className="gap-3 border-primary/30 bg-primary/5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">
                    Next step: Add contributors to “{createdDraft.title}”
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Stock starter prompts, assign reviewers below, or share a direct invite link.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setCreatedDraft(null)}
                >
                  Dismiss
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {createdDraft.samplePrompts.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-10"
                    disabled={readOnly}
                    onClick={() =>
                      void run(async () => {
                        const res = await bulkCreateTasks({
                          ...args,
                          campaignId: createdDraft.id,
                          taskType: createdDraft.taskType,
                          prompts: [...createdDraft.samplePrompts],
                          targetSubmissionCount: 10,
                          targetValidationCount: createdDraft.quorum,
                        });
                        setCreatedDraft((cur) =>
                          cur ? { ...cur, stockedCount: cur.stockedCount + res.createdCount } : null
                        );
                      }, `Added ${createdDraft.samplePrompts.length} starter prompts to "${createdDraft.title}".`)
                    }
                  >
                    Add {createdDraft.samplePrompts.length} starter prompts
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10"
                  onClick={() => {
                    void (async () => {
                      const code = await generateInviteCode({
                        campaignId: createdDraft.id,
                        channel: 'clipboard',
                      }).catch(() => null);
                      const url =
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/dashboard/changa-campaigns?campaignId=${encodeURIComponent(createdDraft.id)}&language=${encodeURIComponent(language)}${code ? `&ref=${encodeURIComponent(code)}` : ''}`
                          : '';
                      if (url) await navigator.clipboard?.writeText(url);
                      setDraftInviteCopied(true);
                      window.setTimeout(() => setDraftInviteCopied(false), 2000);
                    })();
                  }}
                >
                  {draftInviteCopied ? 'Invite link copied' : 'Copy contributor invite link'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10"
                  onClick={() => {
                    void (async () => {
                      const code = await generateInviteCode({
                        campaignId: createdDraft.id,
                        channel: 'whatsapp',
                      }).catch(() => null);
                      if (typeof window === 'undefined') return;
                      const url = `${window.location.origin}/dashboard/changa-campaigns?campaignId=${encodeURIComponent(createdDraft.id)}&language=${encodeURIComponent(language)}${code ? `&ref=${encodeURIComponent(code)}` : ''}`;
                      const text = `Join the "${createdDraft.title}" challenge on Samiati: ${url}`;
                      window.open(
                        `https://wa.me/?text=${encodeURIComponent(text)}`,
                        '_blank',
                        'noopener,noreferrer'
                      );
                    })();
                  }}
                >
                  Invite via WhatsApp
                </Button>
              </div>
              {/* Direct in-app invite to specific signed-in members */}
              <div className="space-y-2 border-t border-border/60 pt-3">
                <Field label="Invite a specific Samiati member directly">
                  <Input
                    type="search"
                    value={directInviteSearch}
                    onChange={(event) => setDirectInviteSearch(event.target.value)}
                    placeholder="Search member by name or @handle…"
                    className="min-h-10 bg-background"
                  />
                </Field>
                {directInviteSearch.trim() && directInviteCandidates && (
                  <div className="space-y-1.5">
                    {directInviteCandidates.candidates.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No matching members found.</p>
                    ) : (
                      directInviteCandidates.candidates.slice(0, 6).map((member) => (
                        <div
                          key={member.userId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium">{member.name}</p>
                            <p className="text-muted-foreground">@{member.handle}</p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="min-h-9"
                              disabled={readOnly}
                              onClick={() =>
                                void run(
                                  () =>
                                    inviteUserToChallenge({
                                      expectedClerkId: accountId,
                                      campaignId: createdDraft.id,
                                      targetUserId: member.userId,
                                      role: 'contributor',
                                    }),
                                  `Invited ${member.name} to contribute to "${createdDraft.title}".`
                                )
                              }
                            >
                              Invite as Contributor
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="min-h-9"
                              disabled={readOnly}
                              onClick={() =>
                                void run(
                                  () =>
                                    inviteUserToChallenge({
                                      expectedClerkId: accountId,
                                      campaignId: createdDraft.id,
                                      targetUserId: member.userId,
                                      role: 'reviewer',
                                    }),
                                  `Invited ${member.name} as a reviewer for "${createdDraft.title}".`
                                )
                              }
                            >
                              Invite as Reviewer
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={notifySpeakersOnLaunch}
                    onChange={(event) => setNotifySpeakersOnLaunch(event.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Notify speakers of this language when launched
                </label>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-10"
                  disabled={readOnly || createdDraft.stockedCount === 0}
                  title={
                    createdDraft.stockedCount === 0
                      ? 'Add at least one prompt before launching'
                      : undefined
                  }
                  onClick={() =>
                    void run(async () => {
                      await activateCampaign({
                        campaignId: createdDraft.id,
                        notifySpeakers: notifySpeakersOnLaunch,
                        expectedClerkId: accountId,
                      });
                      setCampaignStatus('active');
                      setCreatedDraft(null);
                    }, `"${createdDraft.title}" is now live!`)
                  }
                >
                  {createdDraft.stockedCount === 0
                    ? 'Add prompts to launch'
                    : `Launch challenge (${createdDraft.stockedCount} prompts)`}
                </Button>
              </div>
            </Card>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Challenge status">
              <select
                className={selectStyle}
                value={campaignStatus}
                onChange={(event) => setCampaignStatus(event.target.value as CampaignStatus)}
              >
                {campaignStatuses.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </Field>
            <Field label="Search loaded challenges">
              <Input
                type="search"
                value={campaignSearch}
                onChange={(event) => setCampaignSearch(event.target.value)}
                placeholder="Filter by title or description…"
                className="min-h-11"
              />
            </Field>
          </div>
          {campaigns.status === 'LoadingFirstPage' && <p role="status">Loading challenges…</p>}
          {campaigns.status === 'Exhausted' && !campaigns.results.length && (
            <p>No challenges in this status.</p>
          )}
          {campaigns.results.length > 0 && !filteredCampaigns.length && (
            <p className="text-sm text-muted-foreground">No loaded challenges match your search.</p>
          )}
          {filteredCampaigns.map((campaign) => (
            <Card key={campaign._id} className="gap-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold">{campaign.title}</h3>
                <Badge variant="secondary">{campaign.status}</Badge>
              </div>
              <p className="text-sm">{campaign.description}</p>
              <p className="text-xs text-muted-foreground">
                Goal: {campaign.goalCount} accepted · {campaign.taskCount}{' '}
                {campaign.taskCount === 1 ? 'prompt' : 'prompts'} stocked · Quorum:{' '}
                {campaign.defaultValidationCount ?? 2} ·{' '}
                {formatSchedule(campaign.startAt, campaign.endAt)}
              </p>
              {campaign.status === 'draft' && campaign.taskCount === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-50/40 px-3 py-2 text-xs dark:bg-amber-950/20">
                  <span>0 prompts stocked — add prompts before launching.</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-8 text-xs"
                    onClick={() => {
                      handleSelectTaskCampaign(campaign._id);
                      setTaskMode('bulk');
                    }}
                  >
                    Stock prompts →
                  </Button>
                </div>
              )}
              {campaign.publishedReleaseId && (
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Published to Maktaba ·{' '}
                  <Link href="/dashboard/maktaba" className="underline">
                    View in Maktaba
                  </Link>
                </p>
              )}

              {canWrite && ['draft', 'active', 'paused'].includes(campaign.status) && (
                <>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">Edit challenge</summary>
                    <form
                      className="mt-2"
                      onSubmit={(event) => {
                        const data = formData(event);
                        const endRaw = String(data.get('endAt') ?? '').trim();
                        const clearEnd = data.has('clearEnd');
                        const startRaw = String(data.get('startAt') ?? '').trim();
                        const quorum = Number(data.get('defaultQuorum'));
                        void run(
                          () =>
                            updateCampaign({
                              expectedClerkId: accountId,
                              campaignId: campaign._id,
                              title: String(data.get('title')),
                              description: String(data.get('description')),
                              goalCount: Number(data.get('goal')),
                              defaultValidationCount:
                                Number.isSafeInteger(quorum) && quorum >= 1 ? quorum : undefined,
                              ...(campaign.status === 'draft' && startRaw
                                ? { startAt: new Date(startRaw).getTime() }
                                : {}),
                              ...(clearEnd
                                ? { endAt: null }
                                : endRaw
                                  ? { endAt: new Date(endRaw).getTime() }
                                  : {}),
                            }),
                          'Challenge saved.'
                        );
                      }}
                    >
                      <fieldset className="space-y-2" disabled={readOnly}>
                        <Field label="Title">
                          <Input
                            name="title"
                            required
                            maxLength={200}
                            defaultValue={campaign.title}
                          />
                        </Field>
                        <Field label="Description">
                          <Textarea
                            name="description"
                            required
                            maxLength={2000}
                            defaultValue={campaign.description}
                          />
                        </Field>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Field label="Accepted contribution goal">
                            <Input
                              name="goal"
                              type="number"
                              min={1}
                              max={1000}
                              step={1}
                              required
                              defaultValue={campaign.goalCount}
                            />
                          </Field>
                          <Field label="Default review quorum">
                            <Input
                              name="defaultQuorum"
                              type="number"
                              min={1}
                              max={10}
                              step={1}
                              defaultValue={campaign.defaultValidationCount ?? 2}
                            />
                          </Field>
                        </div>
                        {campaign.status === 'draft' && (
                          <Field label="Start time">
                            <Input
                              name="startAt"
                              type="datetime-local"
                              defaultValue={toDateTimeLocalValue(campaign.startAt)}
                            />
                          </Field>
                        )}
                        <Field label="End date & time">
                          <Input
                            name="endAt"
                            type="datetime-local"
                            defaultValue={toDateTimeLocalValue(campaign.endAt)}
                          />
                        </Field>
                        {campaign.endAt !== undefined && (
                          <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              name="clearEnd"
                              className="size-4 accent-primary"
                            />
                            Remove deadline (run until goal reached)
                          </label>
                        )}
                        <Button type="submit" variant="outline" className="min-h-11">
                          Save challenge
                        </Button>
                      </fieldset>
                    </form>
                  </details>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={
                        readOnly || (campaign.status === 'draft' && campaign.taskCount === 0)
                      }
                      title={
                        campaign.status === 'draft' && campaign.taskCount === 0
                          ? 'Add at least one prompt before activating'
                          : undefined
                      }
                      onClick={() => {
                        const identity = { campaignId: campaign._id, expectedClerkId: accountId };
                        void run(
                          () =>
                            campaign.status === 'draft'
                              ? activateCampaign({
                                  ...identity,
                                  notifySpeakers: notifySpeakersOnLaunch,
                                })
                              : updateCampaign({
                                  ...identity,
                                  status: campaign.status === 'active' ? 'paused' : 'active',
                                }),
                          campaign.status === 'active' ? 'Challenge paused.' : 'Challenge active.'
                        );
                      }}
                    >
                      {campaign.status === 'active'
                        ? 'Pause challenge'
                        : campaign.status === 'paused'
                          ? 'Resume challenge'
                          : campaign.taskCount === 0
                            ? 'Add prompts to activate'
                            : 'Activate challenge'}
                    </Button>
                    {campaign.status !== 'draft' && (
                      <Button
                        variant="outline"
                        className="min-h-11"
                        disabled={readOnly}
                        onClick={() =>
                          void run(
                            () =>
                              updateCampaign({
                                campaignId: campaign._id,
                                expectedClerkId: accountId,
                                status: 'completed',
                              }),
                            'Challenge marked completed.'
                          )
                        }
                      >
                        Mark complete
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      className="min-h-11 text-muted-foreground"
                      disabled={readOnly}
                      onClick={() =>
                        void run(
                          () =>
                            updateCampaign({
                              campaignId: campaign._id,
                              expectedClerkId: accountId,
                              status: 'archived',
                            }),
                          'Challenge archived.'
                        )
                      }
                    >
                      Archive
                    </Button>
                    {campaign.status === 'active' && (
                      <>
                        <Button asChild variant="ghost" size="sm" className="min-h-11">
                          <Link
                            href={`/dashboard/changa-campaigns?campaignId=${encodeURIComponent(campaign._id)}`}
                          >
                            Open page
                          </Link>
                        </Button>
                        <Button asChild variant="ghost" size="sm" className="min-h-11">
                          <Link
                            href={`/dashboard/validate?language=${encodeURIComponent(language)}&campaignId=${encodeURIComponent(campaign._id)}`}
                          >
                            Review queue
                          </Link>
                        </Button>
                      </>
                    )}
                  </div>
                </>
              )}

              {canWrite && campaign.status === 'completed' && !campaign.publishedReleaseId && (
                <div className="border-t border-border/60 pt-3">
                  {publishingId === campaign._id ? (
                    <form
                      className="space-y-2"
                      onSubmit={(event) => {
                        const data = formData(event);
                        void run(
                          async () => {
                            const res = await publishChallengeToMaktaba({
                              expectedClerkId: accountId,
                              campaignId: campaign._id,
                              releaseName: String(data.get('releaseName')),
                              version: String(data.get('version')),
                              releaseNotes: String(data.get('releaseNotes') ?? '') || undefined,
                            });
                            setPublishingId(null);
                            return res;
                          },
                          (res) => {
                            const r = res as {
                              exportedCount: number;
                              candidateCount: number;
                              skippedCount: number;
                            };
                            return `Published to Maktaba: ${r.exportedCount} public records, ${r.candidateCount} training candidates, ${r.skippedCount} skipped.`;
                          }
                        );
                      }}
                    >
                      <p className="text-xs font-medium">Publish accepted items to Maktaba</p>
                      <Field label="Dataset release name">
                        <Input
                          name="releaseName"
                          required
                          maxLength={200}
                          defaultValue={campaign.title}
                        />
                      </Field>
                      <Field label="Version">
                        <Input
                          name="version"
                          required
                          maxLength={100}
                          defaultValue={`challenge-${new Date().toISOString().slice(0, 10)}`}
                        />
                      </Field>
                      <Field label="Release notes (optional)">
                        <Textarea
                          name="releaseNotes"
                          rows={2}
                          maxLength={2000}
                          defaultValue={campaign.description}
                        />
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" size="sm" className="min-h-11" disabled={readOnly}>
                          Publish release
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="min-h-11"
                          onClick={() => setPublishingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="min-h-11"
                      disabled={readOnly}
                      onClick={() => setPublishingId(campaign._id)}
                    >
                      Publish accepted to Maktaba
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
          {campaigns.status === 'CanLoadMore' && (
            <Button variant="outline" onClick={() => campaigns.loadMore(12)}>
              More challenges
            </Button>
          )}
        </section>

        <section className="space-y-4" aria-labelledby="admin-tasks">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="admin-tasks" className="text-xl font-semibold">
              Tasks
            </h2>
            {canWrite && (
              <div role="group" aria-label="Task creation mode" className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={taskMode === 'single' ? 'default' : 'outline'}
                  className="min-h-10"
                  onClick={() => setTaskMode('single')}
                >
                  Single prompt
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={taskMode === 'bulk' ? 'default' : 'outline'}
                  className="min-h-10"
                  onClick={() => setTaskMode('bulk')}
                >
                  Bulk import (up to 50)
                </Button>
              </div>
            )}
          </div>
          {canWrite && taskMode === 'single' && (
            <Card className="gap-3 p-4">
              <h3 className="font-semibold">Create a text task</h3>
              <form
                onSubmit={(event) => {
                  const form = event.currentTarget;
                  const data = formData(event);
                  const taskType = taskKinds.find((kind) => kind === data.get('type'));
                  const campaign = attachableCampaigns.find(
                    (row) => row._id === selectedTaskCampaignId
                  );
                  const prompt = String(data.get('prompt')).trim();
                  if (!taskType || !prompt) {
                    setMessage({ text: 'Provide a task type and prompt.', error: true });
                    return;
                  }
                  void run(async () => {
                    await createTask({
                      ...args,
                      taskType,
                      campaignId: campaign?._id,
                      promptSourceText: prompt,
                      targetSubmissionCount: Number(data.get('capacity')),
                      targetValidationCount: Number(taskQuorum),
                    });
                    if (campaign?._id) {
                      setCreatedDraft((cur) =>
                        cur && cur.id === campaign._id
                          ? { ...cur, stockedCount: cur.stockedCount + 1 }
                          : cur
                      );
                    }
                    form.reset();
                    setTaskStatus('open');
                  }, 'Task created.');
                }}
              >
                <fieldset className="space-y-3" disabled={readOnly}>
                  <Field label="Task type">
                    <select name="type" className={selectStyle}>
                      {taskKinds.map((kind) => (
                        <option key={kind} value={kind}>
                          {changaTaskLabel(kind)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Prompt">
                    <Textarea name="prompt" required maxLength={2000} />
                  </Field>
                  <Field label="Challenge (draft or active, optional)">
                    <select
                      name="campaign"
                      className={selectStyle}
                      value={selectedTaskCampaignId}
                      onChange={(event) => handleSelectTaskCampaign(event.target.value)}
                    >
                      <option value="">No challenge</option>
                      {attachableCampaigns.map((campaign) => (
                        <option key={campaign._id} value={campaign._id}>
                          {campaign.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Contribution slots">
                      <Input
                        name="capacity"
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        defaultValue={10}
                        required
                      />
                    </Field>
                    <Field label="Accept votes required">
                      <Input
                        name="reviews"
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        value={taskQuorum}
                        onChange={(event) => setTaskQuorum(event.target.value)}
                        required
                      />
                    </Field>
                  </div>
                  <Button type="submit" className="min-h-11">
                    Create task
                  </Button>
                </fieldset>
              </form>
            </Card>
          )}
          {canWrite && taskMode === 'bulk' && (
            <Card className="gap-3 p-4">
              <h3 className="font-semibold">Bulk import prompts</h3>
              <p className="text-xs text-muted-foreground">
                Paste one prompt per line (up to 50 prompts). Works with both draft and active
                challenges so you can stock a challenge before launching it.
              </p>
              <form
                onSubmit={(event) => {
                  const form = event.currentTarget;
                  const data = formData(event);
                  const taskType = taskKinds.find((kind) => kind === data.get('type'));
                  const campaign = attachableCampaigns.find(
                    (row) => row._id === selectedTaskCampaignId
                  );
                  const prompts = String(data.get('prompts') ?? '')
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean);
                  if (!taskType || prompts.length === 0) {
                    setMessage({ text: 'Paste at least one prompt.', error: true });
                    return;
                  }
                  if (prompts.length > 50) {
                    setMessage({ text: 'Import at most 50 prompts per batch.', error: true });
                    return;
                  }
                  void run(
                    async () => {
                      const res = await bulkCreateTasks({
                        ...args,
                        taskType,
                        campaignId: campaign?._id,
                        prompts,
                        targetSubmissionCount: Number(data.get('capacity')),
                        targetValidationCount: Number(taskQuorum),
                      });
                      if (campaign?._id) {
                        setCreatedDraft((cur) =>
                          cur && cur.id === campaign._id
                            ? { ...cur, stockedCount: cur.stockedCount + res.createdCount }
                            : cur
                        );
                      }
                      form.reset();
                      setTaskStatus('open');
                      return res;
                    },
                    (res) =>
                      `Imported ${(res as { createdCount: number }).createdCount} tasks into the queue.`
                  );
                }}
              >
                <fieldset className="space-y-3" disabled={readOnly}>
                  <Field label="Task type">
                    <select name="type" className={selectStyle}>
                      {taskKinds.map((kind) => (
                        <option key={kind} value={kind}>
                          {changaTaskLabel(kind)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Challenge (draft or active, optional)">
                    <select
                      name="campaign"
                      className={selectStyle}
                      value={selectedTaskCampaignId}
                      onChange={(event) => handleSelectTaskCampaign(event.target.value)}
                    >
                      <option value="">No challenge</option>
                      {attachableCampaigns.map((campaign) => (
                        <option key={campaign._id} value={campaign._id}>
                          {campaign.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Prompts (one per line)">
                    <Textarea
                      name="prompts"
                      rows={5}
                      required
                      placeholder={'Good morning\nHow much is this?\nSee you tomorrow'}
                    />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Contribution slots per prompt">
                      <Input
                        name="capacity"
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        defaultValue={5}
                        required
                      />
                    </Field>
                    <Field label="Accept votes required">
                      <Input
                        name="reviews"
                        type="number"
                        min={1}
                        max={100}
                        step={1}
                        value={taskQuorum}
                        onChange={(event) => setTaskQuorum(event.target.value)}
                        required
                      />
                    </Field>
                  </div>
                  <Button type="submit" className="min-h-11">
                    Import prompts
                  </Button>
                </fieldset>
              </form>
            </Card>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Task status">
              <select
                className={selectStyle}
                value={taskStatus}
                onChange={(event) => setTaskStatus(event.target.value as TaskStatus)}
              >
                {taskStatuses.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </Field>
            <Field label="Search loaded tasks">
              <Input
                type="search"
                value={taskSearch}
                onChange={(event) => setTaskSearch(event.target.value)}
                placeholder="Filter by prompt or type…"
                className="min-h-11"
              />
            </Field>
          </div>
          {tasks.status === 'LoadingFirstPage' && <p role="status">Loading tasks…</p>}
          {tasks.status === 'Exhausted' && !tasks.results.length && <p>No tasks in this status.</p>}
          {tasks.results.length > 0 && !filteredTasks.length && (
            <p className="text-sm text-muted-foreground">No loaded tasks match your search.</p>
          )}
          {filteredTasks.map((task) => (
            <Card key={task._id} className="gap-3 p-4">
              <h3 className="font-semibold">
                {task.promptSourceText || task.promptTargetText || changaTaskLabel(task.taskType)}
              </h3>
              <p className="text-sm text-muted-foreground">
                {task.recordingMode
                  ? CHANGA_FORMAT_LABELS[task.recordingMode]
                  : changaTaskLabel(task.taskType)}{' '}
                · {task.targetSubmissionCount} slots · {task.targetValidationCount} reviews
              </p>
              {canWrite && (task.status === 'open' || task.status === 'paused') && (
                <div className="space-y-3">
                  <form
                    className="flex flex-wrap items-end gap-2"
                    onSubmit={(event) => {
                      const data = formData(event);
                      const priority = priorities.find((value) => value === data.get('priority'));
                      if (!priority) return;
                      void run(
                        () =>
                          updateTask({ expectedClerkId: accountId, taskId: task._id, priority }),
                        'Task priority saved.'
                      );
                    }}
                  >
                    <Field label="Priority">
                      <select
                        name="priority"
                        className={selectStyle}
                        defaultValue={task.priority}
                        disabled={readOnly}
                      >
                        {priorities.map((priority) => (
                          <option key={priority}>{priority}</option>
                        ))}
                      </select>
                    </Field>
                    <Button
                      type="submit"
                      variant="outline"
                      className="min-h-11"
                      disabled={readOnly}
                    >
                      Save priority
                    </Button>
                  </form>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={readOnly}
                    onClick={() =>
                      void run(
                        () =>
                          updateTask({
                            expectedClerkId: accountId,
                            taskId: task._id as Id<'changaTasks'>,
                            status: task.status === 'open' ? 'paused' : 'open',
                          }),
                        task.status === 'open' ? 'Task paused.' : 'Task open.'
                      )
                    }
                  >
                    {task.status === 'open' ? 'Pause task' : 'Resume task'}
                  </Button>
                </div>
              )}
            </Card>
          ))}
          {tasks.status === 'CanLoadMore' && (
            <Button variant="outline" onClick={() => tasks.loadMore(12)}>
              More tasks
            </Button>
          )}
        </section>
      </div>

      {/* Reviewer allocation & Escalation triage */}
      <div className="grid items-start gap-5 border-t border-border pt-6 md:grid-cols-2">
        <section className="space-y-3" aria-labelledby="admin-reviewers">
          <div>
            <h2 id="admin-reviewers" className="text-xl font-semibold">
              Reviewer allocation
            </h2>
            <p className="text-sm text-muted-foreground">
              Assign reviewers and trusted moderators for this language so challenge submissions get
              verified quickly.
            </p>
          </div>
          {canWrite && (
            <Card className="gap-3 p-4">
              <Field label="Find a member to assign">
                <Input
                  type="search"
                  value={reviewerSearch}
                  onChange={(event) => setReviewerSearch(event.target.value)}
                  placeholder="Search by name or @handle…"
                  className="min-h-11"
                />
              </Field>
              {reviewerSearch.trim() && reviewerData && (
                <div className="space-y-2">
                  {reviewerData.candidates.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No matching members found.</p>
                  ) : (
                    reviewerData.candidates.map((candidate) => (
                      <div
                        key={candidate.userId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium">{candidate.name}</p>
                          <p className="text-xs text-muted-foreground">@{candidate.handle}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Assign role for ${candidate.name}`}
                            defaultValue={
                              grantableRoles.includes(candidate.role as GrantableRole)
                                ? candidate.role
                                : 'community_reviewer'
                            }
                            onChange={(event) => {
                              const role = event.target.value as GrantableRole;
                              void run(
                                () =>
                                  grantChangaRole({
                                    expectedClerkId: accountId,
                                    languageCode: language,
                                    userId: candidate.userId,
                                    role,
                                  }),
                                `Updated ${candidate.name} to ${ROLE_LABELS[role]}.`
                              );
                            }}
                            disabled={readOnly}
                            className="min-h-10 rounded-lg border border-input bg-background px-2 text-xs"
                          >
                            {grantableRoles.map((role) => (
                              <option key={role} value={role}>
                                {ROLE_LABELS[role]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          )}
          <Card className="gap-3 p-4">
            <h3 className="text-sm font-semibold">
              Active reviewers & moderators ({reviewerData?.activeGrants.length ?? 0})
            </h3>
            {reviewerData === undefined ? (
              <p role="status" className="text-xs text-muted-foreground">
                Loading reviewer roster…
              </p>
            ) : reviewerData.activeGrants.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No language-scoped reviewers assigned yet. Global admins and moderators can still
                review.
              </p>
            ) : (
              <ul className="space-y-2">
                {reviewerData.activeGrants.map((grant) => (
                  <li
                    key={grant.grantId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">{grant.name}</p>
                      <p className="text-xs text-muted-foreground">@{grant.handle}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {ROLE_LABELS[grant.role as GrantableRole] ?? grant.role}
                      </Badge>
                      {canWrite &&
                        (reviewerData.isGlobalManager ||
                          (grant.role !== 'language_moderator' &&
                            grant.role !== 'verified_expert')) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="min-h-9 text-xs text-muted-foreground"
                            disabled={readOnly}
                            onClick={() =>
                              void run(
                                () =>
                                  grantChangaRole({
                                    expectedClerkId: accountId,
                                    languageCode: language,
                                    userId: grant.userId,
                                    role: 'contributor',
                                  }),
                                `Removed reviewer role from ${grant.name}.`
                              )
                            }
                          >
                            Revoke
                          </Button>
                        )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section className="space-y-3" aria-labelledby="admin-escalations">
          <div>
            <h2 id="admin-escalations" className="text-xl font-semibold">
              Escalated review queue
            </h2>
            <p className="text-sm text-muted-foreground">
              Assign split or escalated challenge submissions directly to a qualified moderator.
            </p>
          </div>
          <Field label="Filter escalations by challenge">
            <select
              className={selectStyle}
              value={escalationCampaignFilter}
              onChange={(event) => setEscalationCampaignFilter(event.target.value)}
            >
              <option value="">All challenges in this language</option>
              {(activeCampaigns ?? []).map((item) => (
                <option key={item._id} value={item._id}>
                  {item.title}
                </option>
              ))}
            </select>
          </Field>
          <Card className="gap-3 p-4">
            {escalatedData === undefined ? (
              <p role="status" className="text-xs text-muted-foreground">
                Loading escalations…
              </p>
            ) : escalatedData.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No escalated or held submissions waiting right now.
              </p>
            ) : (
              <ul className="space-y-3">
                {escalatedData.items.map((item) => {
                  const chosenMod = selectedModerators[item.submissionId] ?? item.assignedTo ?? '';
                  return (
                    <li key={item.assignmentId} className="space-y-2 rounded-lg border p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="outline">
                          {changaTaskLabel(item.submissionType as (typeof taskKinds)[number])}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {item.assignedToName
                            ? `Assigned to ${item.assignedToName}`
                            : 'Unassigned'}
                        </span>
                      </div>
                      {item.sourceText && (
                        <p className="text-xs text-muted-foreground">Prompt: {item.sourceText}</p>
                      )}
                      {item.targetText && <p className="font-medium">{item.targetText}</p>}
                      {canWrite && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select
                            aria-label="Assign moderator"
                            value={chosenMod}
                            onChange={(event) =>
                              setSelectedModerators((current) => ({
                                ...current,
                                [item.submissionId]: event.target.value,
                              }))
                            }
                            disabled={readOnly}
                            className="min-h-10 flex-1 rounded-lg border border-input bg-background px-2 text-xs"
                          >
                            <option value="">Open to any moderator</option>
                            {escalatedData.moderators.map((mod) => (
                              <option key={mod.userId} value={mod.userId}>
                                {mod.name} (@{mod.handle})
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="min-h-10"
                            disabled={readOnly}
                            onClick={() =>
                              void run(
                                () =>
                                  assignModeratorReview({
                                    expectedClerkId: accountId,
                                    submissionId: item.submissionId,
                                    assignedTo: chosenMod ? (chosenMod as Id<'users'>) : undefined,
                                    expectedRevision: item.revision,
                                    expectedReviewRound: item.reviewRound,
                                  }),
                                'Moderator assignment updated.'
                              )
                            }
                          >
                            Assign
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
