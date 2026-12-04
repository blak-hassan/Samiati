'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Flag,
  History,
  Languages,
  LibraryBig,
  MessageSquare,
  NotebookPen,
  TextQuote,
} from 'lucide-react';
import { CHANGA_PREVIEW_PATHS, type ChangaPreviewView } from '@/lib/betaRoutes';
import { CHANGA_LANGUAGE_OPTIONS, changaTaskLabel } from '@/lib/changa';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Progress } from '../ui/progress';
import { Textarea } from '../ui/textarea';
import {
  previewCampaigns,
  previewExamples,
  previewTaskKinds,
  type PreviewLanguage,
  type PreviewTaskKind,
} from './previewExamples';

const navigation = [
  { view: 'tasks', label: 'Changa', icon: Languages },
  { view: 'review', label: 'Review', icon: ClipboardCheck },
  { view: 'campaigns', label: 'Challenges', icon: Flag },
  { view: 'maktaba', label: 'Maktaba', icon: LibraryBig },
] as const;

const taskDetails = {
  lexicon_entry: {
    icon: BookOpen,
    instructions: 'Give the word or expression you would use for this meaning.',
    inputLabel: 'Your word or expression',
  },
  phrase_translation: {
    icon: MessageSquare,
    instructions: 'Translate this phrase as you would say it in conversation.',
    inputLabel: 'Your translation',
  },
  sentence_translation: {
    icon: TextQuote,
    instructions: 'Translate the whole sentence and keep its meaning and tone.',
    inputLabel: 'Your translation',
  },
};

const headings = {
  tasks: {
    title: 'Changa',
    description: 'Share the words, phrases, and everyday expressions you use in your language.',
  },
  campaigns: {
    title: 'Challenges',
    description: 'Work with other speakers on a shared language goal.',
  },
  review: {
    title: 'Community review',
    description: 'Read a sample translation and decide whether it reads naturally.',
  },
  activity: {
    title: 'My activity',
    description: 'Pick up a draft or check the status of a practice contribution.',
  },
};

type Task = { language: PreviewLanguage; kind: PreviewTaskKind };
type EntryStatus = 'Draft' | 'In review';
type Entry = Task & { answer: string; status: EntryStatus };
type ReviewDecision = 'Accepted' | 'Changes requested';

const cardClass = 'gap-4 rounded-2xl border-border/70 p-5 shadow-none sm:p-6';

function languageLabel(language: PreviewLanguage) {
  return CHANGA_LANGUAGE_OPTIONS.find(({ id }) => id === language)?.label ?? language;
}

function sameTask(a: Task, b: Task) {
  return a.language === b.language && a.kind === b.kind;
}

function LanguagePicker({
  value,
  onChange,
}: {
  value: PreviewLanguage;
  onChange: (language: PreviewLanguage) => void;
}) {
  return (
    <div className="grid w-full gap-2 sm:w-44">
      <label htmlFor="changa-preview-language" className="text-sm font-medium">
        Language
      </label>
      <div className="relative">
        <select
          id="changa-preview-language"
          value={value}
          onChange={(event) => {
            const option = CHANGA_LANGUAGE_OPTIONS.find(({ id }) => id === event.target.value);
            if (option) onChange(option.id);
          }}
          className="min-h-11 w-full appearance-none rounded-xl border border-input bg-background py-2 pr-10 pl-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {CHANGA_LANGUAGE_OPTIONS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    </div>
  );
}

export default function LocalChangaPreview({ view }: { view: ChangaPreviewView }) {
  const router = useRouter();
  const [language, setLanguage] = useState<PreviewLanguage>('sheng');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [reviews, setReviews] = useState<Partial<Record<PreviewLanguage, ReviewDecision>>>({});
  const entry = selectedTask && entries.find((item) => sameTask(item, selectedTask));
  const editingTask = view === 'editor' && entry?.status !== 'In review' ? selectedTask : null;
  const section = view === 'editor' ? 'tasks' : view;
  const heading = editingTask
    ? {
        title: changaTaskLabel(editingTask.kind),
        description: taskDetails[editingTask.kind].instructions,
      }
    : headings[section];
  const isTaskList = section === 'tasks' && !editingTask;
  const example = previewExamples[language];

  function openTask({ language, kind }: Task) {
    setSelectedTask({ language, kind });
    router.push(CHANGA_PREVIEW_PATHS.editor);
  }

  function saveEntry(task: Task, answer: string, status: EntryStatus) {
    const text = answer.trim();
    if (!text) return;
    setEntries((previous) => [
      { ...task, answer: text, status },
      ...previous.filter((item) => !sameTask(item, task)),
    ]);
    router.replace(CHANGA_PREVIEW_PATHS.activity);
  }

  function taskAction(kind: PreviewTaskKind, startLabel: string) {
    const task = { language, kind };
    const status = entries.find((item) => sameTask(item, task))?.status;
    if (status === 'In review') {
      return (
        <Button asChild variant="outline" className="mt-auto min-h-11 self-start rounded-xl">
          <Link href={CHANGA_PREVIEW_PATHS.activity}>View in activity</Link>
        </Button>
      );
    }
    return (
      <Button
        type="button"
        variant={isTaskList && kind === 'lexicon_entry' ? 'default' : 'outline'}
        className="mt-auto min-h-11 self-start rounded-xl"
        onClick={() => openTask(task)}
      >
        {status === 'Draft' ? 'Resume draft' : startLabel}
        <ArrowRight aria-hidden="true" />
      </Button>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border/70 bg-card/35">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-3">
            <Button asChild variant="ghost" className="-ml-3 min-h-11">
              <Link href="/dashboard">
                <ArrowLeft aria-hidden="true" />
                Back to Samiati
              </Link>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                asChild
                variant={section === 'activity' ? 'secondary' : 'outline'}
                size="sm"
                className="min-h-11"
              >
                <Link
                  href={CHANGA_PREVIEW_PATHS.activity}
                  aria-current={section === 'activity' ? 'page' : undefined}
                >
                  <History className="size-4" aria-hidden="true" />
                  My activity
                </Link>
              </Button>
              <Badge variant="outline" className="border-primary/50 bg-primary/10">
                Local preview
              </Badge>
            </div>
          </div>
          <nav
            aria-label="Changa"
            className="-mb-px mt-2 grid grid-cols-2 gap-x-2 sm:flex sm:gap-4"
          >
            {navigation.map(({ view: destination, label, icon: Icon }) => (
              <Link
                key={destination}
                href={
                  destination === 'maktaba'
                    ? '/dashboard/maktaba'
                    : CHANGA_PREVIEW_PATHS[destination]
                }
                aria-current={section === destination ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-t-lg border-b-2 px-3 py-2.5 text-sm font-semibold outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  section === destination
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-4 pb-12 sm:px-8">
        <p className="mb-5 text-xs leading-relaxed text-muted-foreground sm:mb-6">
          Sample content. Practice changes clear on refresh.
        </p>
        <div
          className={cn(
            'mb-6 grid items-end gap-5 sm:grid-cols-[1fr_auto]',
            isTaskList
              ? 'rounded-3xl border border-primary/25 bg-linear-to-br from-primary/15 via-card/70 to-card/40 p-5 sm:p-8'
              : 'pt-2 pb-3'
          )}
        >
          <div>
            <h1
              className={cn(
                'font-editorial leading-none tracking-tight',
                isTaskList ? 'text-6xl sm:text-7xl' : 'text-4xl sm:text-5xl'
              )}
            >
              {heading.title}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {heading.description}
            </p>
          </div>
          {!editingTask && section !== 'activity' && (
            <LanguagePicker value={language} onChange={setLanguage} />
          )}
        </div>

        {editingTask ? (
          <ContributionEditor
            key={`${editingTask.language}:${editingTask.kind}`}
            task={editingTask}
            initialAnswer={entry?.answer ?? ''}
            onSave={(answer, status) => saveEntry(editingTask, answer, status)}
          />
        ) : section === 'tasks' ? (
          <section aria-labelledby="changa-preview-tasks">
            <h2 id="changa-preview-tasks" className="mb-3 font-display text-xl font-semibold">
              Quick tasks
            </h2>
            <div className="grid gap-3 md:grid-cols-3">
              {previewTaskKinds.map((kind) => {
                const Icon = taskDetails[kind].icon;
                return (
                  <Card key={kind} className={cardClass}>
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="font-display text-lg font-semibold">
                        {changaTaskLabel(kind)}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {example.prompts[kind]}
                      </p>
                    </div>
                    {taskAction(kind, 'Start task')}
                  </Card>
                );
              })}
            </div>
          </section>
        ) : section === 'campaigns' ? (
          <div className="grid gap-3 md:grid-cols-2">
            {previewCampaigns.map((campaign) => (
              <Card key={campaign.title} className={cardClass}>
                <Badge variant="secondary">{languageLabel(language)}</Badge>
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-semibold">{campaign.title}</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {campaign.description}
                  </p>
                </div>
                <div className="space-y-2 py-1">
                  <Progress
                    value={Math.round((campaign.accepted / campaign.goal) * 100)}
                    aria-label={`Example progress for ${campaign.title}`}
                  />
                  <p className="text-xs text-muted-foreground">
                    {campaign.accepted} of {campaign.goal} example contributions accepted
                  </p>
                </div>
                {taskAction(campaign.kind, 'Start campaign task')}
              </Card>
            ))}
          </div>
        ) : section === 'review' ? (
          <PracticeReview
            key={language}
            language={language}
            savedDecision={reviews[language]}
            onSave={(decision) => setReviews((previous) => ({ ...previous, [language]: decision }))}
          />
        ) : (
          <PracticeActivity entries={entries} onResume={openTask} />
        )}
      </main>
    </div>
  );
}

function ContributionEditor({
  task,
  initialAnswer,
  onSave,
}: {
  task: Task;
  initialAnswer: string;
  onSave: (answer: string, status: EntryStatus) => void;
}) {
  const [answer, setAnswer] = useState(initialAnswer);
  const example = previewExamples[task.language];

  return (
    <Card className={cn(cardClass, 'max-w-2xl')}>
      <div className="rounded-xl border border-border/70 bg-muted/25 p-4">
        <p className="text-xs font-medium text-muted-foreground">
          {example.sourceLanguage} → {languageLabel(task.language)}
        </p>
        <p className="mt-1 font-display text-xl">{example.prompts[task.kind]}</p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(answer, 'In review');
        }}
      >
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="changa-practice-answer">
            {taskDetails[task.kind].inputLabel}
          </label>
          <Textarea
            id="changa-practice-answer"
            required
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            maxLength={2000}
            className="min-h-28 rounded-xl"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="min-h-11 rounded-xl" disabled={!answer.trim()}>
            Submit practice
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 rounded-xl"
            disabled={!answer.trim()}
            onClick={() => onSave(answer, 'Draft')}
          >
            Save draft
          </Button>
          <Button asChild variant="ghost" className="min-h-11 rounded-xl">
            <Link href={CHANGA_PREVIEW_PATHS.tasks} replace>
              Cancel
            </Link>
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PracticeReview({
  language,
  savedDecision,
  onSave,
}: {
  language: PreviewLanguage;
  savedDecision?: ReviewDecision;
  onSave: (decision: ReviewDecision) => void;
}) {
  const [decision, setDecision] = useState<ReviewDecision>();
  const { sourceLanguage, review } = previewExamples[language];

  return (
    <Card className={cn(cardClass, 'max-w-2xl')}>
      <dl className="grid gap-4 rounded-xl border border-border/70 bg-muted/25 p-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Prompt · {sourceLanguage}</dt>
          <dd className="mt-1 font-display text-lg">{review.prompt}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">
            Translation · {languageLabel(language)}
          </dt>
          <dd className="mt-1 font-display text-lg">{review.answer}</dd>
        </div>
      </dl>
      {savedDecision ? (
        <p role="status" className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          Practice review saved. {savedDecision}.
        </p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (decision) onSave(decision);
          }}
        >
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-medium">Your decision</legend>
            {(['Accepted', 'Changes requested'] as const).map((option) => (
              <label
                key={option}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-muted/30 has-checked:border-primary has-checked:bg-primary/10"
              >
                <input
                  type="radio"
                  name="changa-practice-decision"
                  checked={decision === option}
                  onChange={() => setDecision(option)}
                  className="size-4 accent-primary"
                />
                {option === 'Accepted' ? 'Accept translation' : 'Request changes'}
              </label>
            ))}
          </fieldset>
          <Button type="submit" className="min-h-11 rounded-xl" disabled={!decision}>
            Save practice review
          </Button>
        </form>
      )}
    </Card>
  );
}

function PracticeActivity({
  entries,
  onResume,
}: {
  entries: Entry[];
  onResume: (task: Task) => void;
}) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
      <section aria-labelledby="changa-practice-activity" className="space-y-3">
        <h2 id="changa-practice-activity" className="font-display text-xl font-semibold">
          This visit
        </h2>
        {entries.length === 0 ? (
          <Card className={cardClass}>
            <NotebookPen className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Save a draft or submit a practice answer to see it here.
            </p>
            <Button asChild variant="outline" className="min-h-11 self-start rounded-xl">
              <Link href={CHANGA_PREVIEW_PATHS.tasks}>Browse tasks</Link>
            </Button>
          </Card>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={`${entry.language}:${entry.kind}`}>
                <Card className={cardClass}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {languageLabel(entry.language)}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-semibold">
                        {previewExamples[entry.language].prompts[entry.kind]}
                      </h3>
                    </div>
                    <Badge variant="outline">{entry.status}</Badge>
                  </div>
                  <p className="text-sm wrap-anywhere whitespace-pre-wrap">{entry.answer}</p>
                  {entry.status === 'Draft' && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 self-start rounded-xl"
                      onClick={() => onResume(entry)}
                    >
                      Resume draft
                    </Button>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="changa-example-statuses" className="space-y-3">
        <h2 id="changa-example-statuses" className="font-display text-xl font-semibold">
          Example statuses
        </h2>
        <Card className={cardClass}>
          <dl className="grid gap-4 text-sm">
            <div>
              <dt className="font-semibold">Accepted</dt>
              <dd className="mt-1 text-muted-foreground">Your contribution passed review.</dd>
            </div>
            <div>
              <dt className="font-semibold">Needs changes</dt>
              <dd className="mt-1 text-muted-foreground">
                You can revise your answer using the reviewer’s feedback.
              </dd>
            </div>
          </dl>
        </Card>
      </section>
    </div>
  );
}
