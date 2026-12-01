'use client';

import { Component, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Doc, Id } from '../../../convex/_generated/dataModel';
import { isDemoMode } from '@/lib/appMode';
import { CHANGA_LANGUAGE_OPTIONS, changaTaskLabel } from '@/lib/changa';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { ChangaPilotReport } from './ChangaPilotReport';

const taskKinds = ['lexicon_entry', 'phrase_translation', 'sentence_translation'] as const;
type Language = (typeof CHANGA_LANGUAGE_OPTIONS)[number]['id'];
type CampaignStatus = Doc<'changaCampaigns'>['status'];
type TaskStatus = Doc<'changaTasks'>['status'];
const campaignStatuses: CampaignStatus[] = ['draft', 'active', 'paused', 'completed', 'archived'];
const taskStatuses: TaskStatus[] = ['open', 'paused', 'full', 'closed'];
const priorities = ['low', 'normal', 'high', 'critical'] as const;
const selectStyle = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm';

function Shell({ children }: { children: ReactNode }) {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-8">
      <Link
        href="/dashboard/changa"
        className="inline-flex min-h-11 items-center text-sm underline"
      >
        Back to Changa
      </Link>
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
        <p>Connect a pilot account with management access to open this workspace.</p>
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
    return <p>Sign in with a connected pilot manager account.</p>;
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
  if (access.status !== 'ready') return <p>This account does not have pilot management access.</p>;
  const language = selected && access.languages.includes(selected) ? selected : access.languages[0];
  if (!language) return <p>No languages are configured for this pilot.</p>;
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
      <AdminWorkspace
        key={language}
        accountId={accountId}
        language={language}
        canWrite={access.canWrite}
      />
    </>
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
  const args = { languageCode: language, expectedClerkId: accountId };
  const campaigns = usePaginatedQuery(
    api.changa.admin.listCampaigns,
    { ...args, status: campaignStatus },
    { initialNumItems: 12 }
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
  const createCampaign = useMutation(api.changa.campaigns.createCampaign);
  const activateCampaign = useMutation(api.changa.campaigns.activateCampaign);
  const createTask = useMutation(api.changa.tasks.createTask);
  const updateCampaign = useMutation(api.changa.admin.updateCampaign);
  const updateTask = useMutation(api.changa.admin.updateTask);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function run(action: () => Promise<unknown>, success: string) {
    if (!canWrite || locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
      setMessage({ text: success });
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

  return (
    <>
      {message && (
        <p className="rounded-lg border p-3 text-sm" role={message.error ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
      <div className="grid items-start gap-5 md:grid-cols-2">
        <section className="space-y-4" aria-labelledby="admin-campaigns">
          <h2 id="admin-campaigns" className="text-xl font-semibold">
            Campaigns
          </h2>
          {canWrite && (
            <Card className="gap-3 p-4">
              <h3 className="font-semibold">Create a draft campaign</h3>
              <form
                onSubmit={(event) => {
                  const data = formData(event);
                  const taskTypes = taskKinds.filter((kind) => data.has(kind));
                  if (!taskTypes.length) {
                    setMessage({ text: 'Choose at least one task type.', error: true });
                    return;
                  }
                  void run(async () => {
                    await createCampaign({
                      ...args,
                      title: String(data.get('title')),
                      description: String(data.get('description')),
                      goalCount: Number(data.get('goal')),
                      taskTypes,
                    });
                    setCampaignStatus('draft');
                  }, 'Draft campaign created.');
                }}
              >
                <fieldset className="space-y-3" disabled={readOnly}>
                  <Field label="Title">
                    <Input name="title" required maxLength={200} />
                  </Field>
                  <Field label="Description">
                    <Textarea name="description" required maxLength={2000} />
                  </Field>
                  <Field label="Accepted contribution goal">
                    <Input
                      name="goal"
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      defaultValue={20}
                      required
                    />
                  </Field>
                  <fieldset className="space-y-2 text-sm">
                    <legend className="font-medium">Task types</legend>
                    {taskKinds.map((kind) => (
                      <label key={kind} className="flex items-center gap-2">
                        <input type="checkbox" name={kind} defaultChecked />
                        {changaTaskLabel(kind)}
                      </label>
                    ))}
                  </fieldset>
                  <Button type="submit">Create campaign</Button>
                </fieldset>
              </form>
            </Card>
          )}
          <Field label="Campaign status">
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
          {campaigns.status === 'LoadingFirstPage' && <p role="status">Loading campaigns…</p>}
          {campaigns.status === 'Exhausted' && !campaigns.results.length && (
            <p>No campaigns in this status.</p>
          )}
          {campaigns.results.map((campaign) => (
            <Card key={campaign._id} className="gap-3 p-4">
              <h3 className="font-semibold">{campaign.title}</h3>
              <p className="text-sm">{campaign.description}</p>
              <p className="text-sm text-muted-foreground">Goal: {campaign.goalCount} accepted</p>
              {canWrite && ['draft', 'active', 'paused'].includes(campaign.status) && (
                <>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">Edit campaign</summary>
                    <form
                      className="mt-2"
                      onSubmit={(event) => {
                        const data = formData(event);
                        void run(
                          () =>
                            updateCampaign({
                              expectedClerkId: accountId,
                              campaignId: campaign._id,
                              title: String(data.get('title')),
                              description: String(data.get('description')),
                              goalCount: Number(data.get('goal')),
                            }),
                          'Campaign saved.'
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
                        <Button type="submit" variant="outline">
                          Save campaign
                        </Button>
                      </fieldset>
                    </form>
                  </details>
                  <Button
                    variant="outline"
                    disabled={readOnly}
                    onClick={() => {
                      const identity = { campaignId: campaign._id, expectedClerkId: accountId };
                      void run(
                        () =>
                          campaign.status === 'draft'
                            ? activateCampaign(identity)
                            : updateCampaign({
                                ...identity,
                                status: campaign.status === 'active' ? 'paused' : 'active',
                              }),
                        campaign.status === 'active' ? 'Campaign paused.' : 'Campaign active.'
                      );
                    }}
                  >
                    {campaign.status === 'active'
                      ? 'Pause campaign'
                      : campaign.status === 'paused'
                        ? 'Resume campaign'
                        : 'Activate campaign'}
                  </Button>
                </>
              )}
            </Card>
          ))}
          {campaigns.status === 'CanLoadMore' && (
            <Button variant="outline" onClick={() => campaigns.loadMore(12)}>
              More campaigns
            </Button>
          )}
        </section>
        <section className="space-y-4" aria-labelledby="admin-tasks">
          <h2 id="admin-tasks" className="text-xl font-semibold">
            Tasks
          </h2>
          {canWrite && (
            <Card className="gap-3 p-4">
              <h3 className="font-semibold">Create a text task</h3>
              <form
                onSubmit={(event) => {
                  const data = formData(event);
                  const taskType = taskKinds.find((kind) => kind === data.get('type'));
                  const campaign = activeCampaigns?.find((row) => row._id === data.get('campaign'));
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
                      targetValidationCount: Number(data.get('reviews')),
                    });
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
                  <Field label="Campaign (optional)">
                    <select name="campaign" className={selectStyle}>
                      <option value="">No campaign</option>
                      {activeCampaigns?.map((campaign) => (
                        <option key={campaign._id} value={campaign._id}>
                          {campaign.title}
                        </option>
                      ))}
                    </select>
                  </Field>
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
                      defaultValue={2}
                      required
                    />
                  </Field>
                  <Button type="submit">Create task</Button>
                </fieldset>
              </form>
            </Card>
          )}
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
          {tasks.status === 'LoadingFirstPage' && <p role="status">Loading tasks…</p>}
          {tasks.status === 'Exhausted' && !tasks.results.length && <p>No tasks in this status.</p>}
          {tasks.results.map((task) => (
            <Card key={task._id} className="gap-3 p-4">
              <h3 className="font-semibold">
                {task.promptSourceText || task.promptTargetText || changaTaskLabel(task.taskType)}
              </h3>
              <p className="text-sm text-muted-foreground">
                {changaTaskLabel(task.taskType)} · {task.targetSubmissionCount} slots ·{' '}
                {task.targetValidationCount} reviews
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
                    <Button type="submit" variant="outline" disabled={readOnly}>
                      Save priority
                    </Button>
                  </form>
                  <Button
                    variant="outline"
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
    </>
  );
}
