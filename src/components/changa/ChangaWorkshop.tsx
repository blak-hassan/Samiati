'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Clock3,
  Flag,
  Globe,
  Heart,
  Mic,
  PencilLine,
  Target,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import WorkshopVoiceTask from './WorkshopVoiceTask';

type Language = 'Kikuyu' | 'Kiswahili';
type Tab = 'task' | 'activity' | 'languages';
type Status = 'In review' | 'Accepted' | 'Needs a fix';
type Entry = { key: string; answer: string; status: Status };
type Request = { name: string; variety: string; role: string };
type Saved = {
  language: Language;
  format?: 'text' | 'voice';
  voiceIndex?: Partial<Record<Language, number>>;
  remember: boolean;
  grant: boolean;
  entries: Entry[];
  drafts: Record<string, string>;
  requests: Request[];
};
const prompts = {
  Kikuyu: [
    'How was your journey?',
    'I’ll see you at the market tomorrow.',
    'Please bring me a glass of water.',
  ],
  Kiswahili: [
    'Is this seat free?',
    'Please show me the way to the market.',
    'I’ll call you when I get home.',
  ],
};
const start: Saved = {
  language: 'Kikuyu',
  remember: true,
  grant: false,
  entries: [],
  drafts: {},
  requests: [],
};
const key = 'samiati.changa.workshop.v1';
const initialAccepted = 12;
const goal = 20;

function restore(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Saved> | null;
    if (!v || (v.language !== 'Kikuyu' && v.language !== 'Kiswahili')) return start;
    return {
      language: v.language,
      format: v.format === 'voice' ? 'voice' : 'text',
      voiceIndex: {
        Kikuyu: v.voiceIndex?.Kikuyu === 1 ? 1 : 0,
        Kiswahili: v.voiceIndex?.Kiswahili === 1 ? 1 : 0,
      },
      remember: v.remember !== false,
      grant: v.remember !== false && v.grant === true,
      entries: Array.isArray(v.entries)
        ? v.entries
            .filter(
              (e) =>
                e &&
                typeof e.key === 'string' &&
                typeof e.answer === 'string' &&
                ['In review', 'Accepted', 'Needs a fix'].includes(e.status)
            )
            .slice(0, 6)
        : [],
      drafts:
        v.drafts && typeof v.drafts === 'object' && !Array.isArray(v.drafts)
          ? Object.fromEntries(
              Object.entries(v.drafts).filter(([, value]) => typeof value === 'string')
            )
          : {},
      requests: Array.isArray(v.requests)
        ? v.requests
            .filter(
              (e) =>
                e &&
                typeof e.name === 'string' &&
                typeof e.variety === 'string' &&
                typeof e.role === 'string'
            )
            .slice(0, 10)
        : [],
    };
  } catch {
    return start;
  }
}

const surface = 'rounded-3xl border border-border/70 bg-card p-5 sm:p-6';
const field =
  'min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring';
const quiet = 'text-sm leading-relaxed text-muted-foreground';
const tabs = [
  { id: 'task', label: 'Contribute', icon: PencilLine },
  { id: 'activity', label: 'My activity', icon: Heart },
  { id: 'languages', label: 'Languages', icon: Globe },
] as const;

export default function ChangaWorkshop() {
  const [saved, setSaved] = useState<Saved>(start);
  const [ready, setReady] = useState(false);
  const [persistent, setPersistent] = useState(true);
  const [tab, setTab] = useState<Tab>('task');
  const [offset, setOffset] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [submitted, setSubmitted] = useState('');
  const [feedback, setFeedback] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const receipt = useRef<HTMLHeadingElement>(null);
  const [edit, setEdit] = useState<string>();
  useEffect(() => {
    setSaved(restore());
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(key, JSON.stringify(saved));
    } catch {
      setPersistent(false);
    }
  }, [ready, saved]);
  useEffect(() => {
    if (submitted) receipt.current?.focus();
  }, [submitted]);

  const { language, entries, drafts, grant, remember } = saved;
  const mode = saved.format ?? 'text';
  const voiceIndex = saved.voiceIndex?.[language] ?? 0;
  const setMode = (format: 'text' | 'voice') => setSaved((s) => ({ ...s, format }));
  const slots = prompts[language].map((prompt, i) => ({ prompt, id: language + ':' + i }));
  const available = slots.filter(({ id }) => !entries.some((entry) => entry.key === id));
  const task = edit
    ? slots.find(({ id }) => id === edit)
    : available[offset % Math.max(available.length, 1)];
  const text = task ? (drafts[task.id] ?? '') : '';
  const accepted = entries.filter(
    (entry) => entry.key.startsWith(language + ':') && entry.status === 'Accepted'
  ).length;
  const reviewed = initialAccepted + accepted;
  const voicePrompts =
    language === 'Kikuyu'
      ? ['Wi mwega?', 'Nĩ wega.']
      : ['Tutakutana kesho.', 'Asante kwa msaada wako.'];
  const voicePrompt = voicePrompts[voiceIndex % voicePrompts.length];

  function goto(next: Tab) {
    setTab(next);
    setFeedback('');
    setRecording(false);
    setAgreed(false);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function resetTask() {
    setAgreed(false);
    setSubmitted('');
    setFeedback('');
    setEdit(undefined);
    setOffset(0);
  }
  function changeLanguage(value: Language) {
    setSaved((s) => ({ ...s, language: value }));
    setLanguageOpen(false);
    resetTask();
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || !task || !text.trim() || !(grant || agreed)) return;
    const id = task.id;
    setSaved((s) => {
      const remainingDrafts = { ...s.drafts };
      delete remainingDrafts[id];
      return {
        ...s,
        grant: s.remember && (s.grant || agreed),
        drafts: remainingDrafts,
        entries: [
          ...s.entries.filter((entry) => entry.key !== id),
          { key: id, answer: text.trim(), status: 'In review' },
        ],
      };
    });
    resetTask();
    setSubmitted(id);
  }
  function review(id: string, status: Status) {
    setSaved((s) => ({
      ...s,
      entries: s.entries.map((entry) => (entry.key === id ? { ...entry, status } : entry)),
    }));
    setFeedback(
      status === 'Accepted'
        ? 'Practice review accepted. Your contribution now counts toward the shared goal.'
        : 'Practice review requested a fix. Open your answer to edit it.'
    );
  }
  function requestLanguage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('language') ?? '')
      .normalize('NFKC')
      .trim()
      .replace(/\s+/g, ' ');
    const variety = String(data.get('variety') ?? '')
      .normalize('NFKC')
      .trim()
      .replace(/\s+/g, ' ');
    const role = String(data.get('role') ?? 'Not now');
    const same = (r: Request) =>
      r.name.toLowerCase() === name.toLowerCase() &&
      r.variety.toLowerCase() === variety.toLowerCase();
    if (name.length < 2 || name.length > 60 || variety.length > 60) {
      setFeedback('Enter a language name between 2 and 60 characters.');
      return;
    }
    if (saved.requests.some(same)) {
      setFeedback('That language and variety are already on your practice list.');
      return;
    }
    if (saved.requests.length >= 10) {
      setFeedback('Remove a practice request before adding another.');
      return;
    }
    setSaved((s) => ({ ...s, requests: [...s.requests, { name, variety, role }] }));
    setFeedback('Practice request saved on this device. No request was sent.');
    form.reset();
  }

  const navigation = (
    <nav
      aria-label="Changa workspace"
      className="mb-5 grid grid-cols-3 gap-1 rounded-2xl border bg-card p-1 sm:max-w-xl"
    >
      {tabs.map(({ id, label, icon: Icon }) => (
        <Button
          key={id}
          type="button"
          variant={tab === id ? 'secondary' : 'ghost'}
          aria-pressed={tab === id}
          className="min-h-11 gap-1.5 px-1 text-xs sm:text-sm"
          onClick={() => goto(id)}
        >
          <Icon size={16} aria-hidden />
          {label}
        </Button>
      ))}
    </nav>
  );

  return (
    <main id="main-content" className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-2 sm:px-8 sm:py-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft size={16} aria-hidden /> Back to Samiati
          </Link>
          <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary-ink">
            Design preview · practice only
          </span>
        </div>
        <header className="mb-3 flex items-baseline justify-between gap-3 border-b border-border/70 pb-3">
          <h1 className="font-editorial text-3xl tracking-tight">Changa</h1>
          <span className="text-sm text-muted-foreground">Documenting Culture</span>
        </header>
        {tab !== 'task' && navigation}
        {!persistent && (
          <p className="mb-3 text-sm" role="status">
            This browser can’t save practice work after you close the page.
          </p>
        )}
        {feedback && (
          <p className="mb-4 rounded-xl border border-primary/30 p-3 text-sm" role="status">
            {feedback}
          </p>
        )}
        {tab === 'task' ? (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto]">
            <section className={surface} aria-labelledby="workshop-task">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-primary-ink">
                    <Clock3 size={14} aria-hidden /> About 1 minute
                  </p>
                  <h2
                    id="workshop-task"
                    ref={heading}
                    tabIndex={-1}
                    className="font-display text-2xl font-semibold"
                  >
                    {mode === 'voice' ? 'Read aloud in ' + language : 'Translate into ' + language}
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  disabled={!ready || recording}
                  aria-expanded={languageOpen}
                  aria-controls="workshop-language-picker"
                  onClick={() => setLanguageOpen((open) => !open)}
                >
                  Change<span className="sr-only"> language</span>
                </Button>
              </div>
              <div id="workshop-language-picker" hidden={!languageOpen} className="mb-3">
                <label className="grid gap-1 text-sm font-medium">
                  Contribution language
                  <select
                    className={field}
                    value={language}
                    disabled={!ready || recording}
                    onChange={(e) => changeLanguage(e.target.value as Language)}
                  >
                    <option>Kikuyu</option>
                    <option>Kiswahili</option>
                  </select>
                </label>
              </div>
              {mode === 'text' && task && !submitted && (
                <div className="mb-3 rounded-2xl border bg-background/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    English prompt
                  </p>
                  <p className="mt-1 text-xl font-medium">{task.prompt}</p>
                </div>
              )}
              <div
                role="group"
                aria-label="Contribution format"
                className="mb-5 flex flex-wrap gap-2"
              >
                <Button
                  type="button"
                  variant={mode === 'text' ? 'secondary' : 'outline'}
                  aria-pressed={mode === 'text'}
                  disabled={recording}
                  onClick={() => {
                    setMode('text');
                    setFeedback('');
                  }}
                >
                  <PencilLine aria-hidden /> Text
                </Button>
                <Button
                  type="button"
                  variant={mode === 'voice' ? 'secondary' : 'outline'}
                  aria-pressed={mode === 'voice'}
                  onClick={() => {
                    setMode('voice');
                    setFeedback('');
                  }}
                >
                  <Mic aria-hidden /> Try voice
                </Button>
              </div>
              {mode === 'voice' ? (
                <WorkshopVoiceTask
                  key={language + ':' + voicePrompt}
                  language={language}
                  prompt={voicePrompt}
                  draftKey={language + ':' + voicePrompt}
                  onRecordingChange={setRecording}
                  onNext={() =>
                    setSaved((s) => ({
                      ...s,
                      voiceIndex: {
                        ...s.voiceIndex,
                        [language]: (voiceIndex + 1) % voicePrompts.length,
                      },
                    }))
                  }
                />
              ) : submitted ? (
                <div className="space-y-4 rounded-2xl border border-primary/30 bg-primary/5 p-5">
                  <Check aria-hidden className="text-primary-ink" />
                  <h3 ref={receipt} tabIndex={-1} className="text-lg font-semibold">
                    Received for review
                  </h3>
                  <p className={quiet}>
                    Practice receipt only. In the real flow, this means Samiati received your
                    contribution but has not accepted it. Nothing was sent from this preview.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={() => {
                        resetTask();
                        requestAnimationFrame(() => heading.current?.focus());
                      }}
                    >
                      Do another <ArrowRight aria-hidden />
                    </Button>
                    <Button variant="ghost" type="button" onClick={() => goto('activity')}>
                      See review status
                    </Button>
                  </div>
                </div>
              ) : task ? (
                <form onSubmit={submit} className="space-y-4">
                  <details className="rounded-xl border px-3 py-1">
                    <summary className="flex min-h-10 cursor-pointer items-center text-sm font-medium">
                      Show one example
                    </summary>
                    <p className="pb-3 text-sm leading-relaxed text-muted-foreground">
                      {language === 'Kikuyu'
                        ? 'For example, “How are you?” can be “Wi mwega?” Use the words you would naturally say.'
                        : 'For example, “We will meet tomorrow” can be “Tutakutana kesho.” Use the words you would naturally say.'}
                    </p>
                  </details>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Your natural translation
                    <textarea
                      className={field + ' min-h-24 resize-y py-3'}
                      rows={3}
                      maxLength={500}
                      required
                      disabled={!ready}
                      value={text}
                      placeholder="Write it the way you’d say it."
                      onChange={(e) => {
                        const value = e.target.value;
                        setSaved((s) => ({ ...s, drafts: { ...s.drafts, [task.id]: value } }));
                      }}
                    />
                  </label>
                  {text && (
                    <p className="text-xs text-muted-foreground">
                      {persistent
                        ? 'Saved on this device. Not sent.'
                        : 'Draft kept only while this page is open'}{' '}
                      · {text.length}/500
                    </p>
                  )}
                  {!grant && (
                    <label className="flex items-start gap-3 rounded-xl border p-3 text-sm">
                      <input
                        className="mt-0.5 size-5 shrink-0 accent-primary"
                        type="checkbox"
                        checked={agreed}
                        onChange={(e) => setAgreed(e.target.checked)}
                      />{' '}
                      <span>
                        I agree to private human review in this practice flow. No AI training,
                        public sharing, or upload.
                      </span>
                    </label>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="submit"
                      className="min-h-11"
                      disabled={!ready || !text.trim() || !(grant || agreed)}
                    >
                      {edit ? 'Resubmit for review' : 'Submit for review'}{' '}
                      <ArrowRight aria-hidden />
                    </Button>
                    {!edit && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11"
                        disabled={available.length < 2}
                        onClick={() => {
                          setOffset((n) => n + 1);
                          setAgreed(false);
                        }}
                      >
                        Skip for now
                      </Button>
                    )}
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl border p-4">
                  <p className="font-semibold">You’ve tried every practice text prompt.</p>
                  <Button
                    type="button"
                    variant="link"
                    className="min-h-11 px-0"
                    onClick={() => goto('activity')}
                  >
                    See your contributions
                  </Button>
                </div>
              )}
            </section>
            <div className="lg:col-start-1 lg:row-start-2">{navigation}</div>
            <aside
              aria-label="Your impact"
              className="space-y-4 lg:col-start-2 lg:row-start-1 lg:row-span-2"
            >
              <section className={surface} aria-labelledby="workshop-goal">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary-ink">
                  <Flag size={15} aria-hidden /> Example challenge
                </p>
                <h2 id="workshop-goal" className="mt-2 text-xl font-semibold">
                  Everyday {language}
                </h2>
                <p className={'mt-1 ' + quiet}>
                  Greetings, getting around, and the phrases we use every day.
                </p>
                <progress
                  aria-label="Practice contributions accepted"
                  value={reviewed}
                  max={goal}
                  className="mt-4 block h-3 w-full overflow-hidden rounded-full accent-primary"
                />
                <p className="mt-2 text-sm tabular-nums">
                  <strong>
                    {reviewed} of {goal}
                  </strong>{' '}
                  accepted · {accepted} from you
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Only accepted entries move this goal. Starting count is sample data.
                </p>
              </section>
              <section className={surface}>
                <h2 className="flex items-center gap-2 font-semibold">
                  <Target size={17} aria-hidden /> Your first milestone
                </h2>
                <p className={'mt-2 ' + quiet}>
                  {accepted
                    ? 'First phrase accepted. You helped move the community goal.'
                    : 'Get one phrase accepted. An honest correction is progress too.'}
                </p>
              </section>
            </aside>
          </div>
        ) : tab === 'activity' ? (
          <section className={surface} aria-labelledby="workshop-activity">
            <h2
              id="workshop-activity"
              ref={heading}
              tabIndex={-1}
              className="font-display text-2xl font-semibold"
            >
              My activity
            </h2>
            <p className={'mt-2 ' + quiet}>
              Try the review outcomes here without affecting real contributors.
            </p>
            {entries.length === 0 ? (
              <p className={'my-5 ' + quiet}>
                No practice submissions yet. Your first task is waiting.
              </p>
            ) : (
              <ul className="my-5 space-y-3">
                {entries.map((entry) => (
                  <li key={entry.key} className="rounded-2xl border bg-background/50 p-4">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-medium">{entry.key.split(':')[0]}</p>
                      <span className="rounded-full border border-primary/30 px-2 py-0.5 text-xs">
                        {entry.status}
                      </span>
                    </div>
                    <p className="mt-2 break-words text-sm">{entry.answer}</p>
                    {entry.status === 'In review' && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => review(entry.key, 'Accepted')}
                        >
                          Simulate accept
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => review(entry.key, 'Needs a fix')}
                        >
                          Simulate request a fix
                        </Button>
                      </div>
                    )}
                    {entry.status === 'Needs a fix' && (
                      <Button
                        className="mt-3"
                        type="button"
                        variant="outline"
                        onClick={() => {
                          const next = entry.key.split(':')[0] as Language;
                          setSaved((s) => ({
                            ...s,
                            language: next,
                            drafts: {
                              ...s.drafts,
                              [entry.key]: s.drafts[entry.key] ?? entry.answer,
                            },
                          }));
                          setEdit(entry.key);
                          setMode('text');
                          setSubmitted('');
                          goto('task');
                        }}
                      >
                        Edit and resubmit
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <label className="flex items-start gap-3 rounded-xl border p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                checked={remember}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAgreed(false);
                  setSaved((s) => ({ ...s, remember: checked, grant: checked && s.grant }));
                }}
              />
              <span>
                Remember private-review permission
                <small className="mt-1 block text-muted-foreground">
                  Off means Changa asks again next time. It doesn’t change submitted work.
                </small>
              </span>
            </label>
          </section>
        ) : (
          <section className={surface} aria-labelledby="workshop-languages">
            <h2
              id="workshop-languages"
              ref={heading}
              tabIndex={-1}
              className="font-display text-2xl font-semibold"
            >
              Bring a language to Samiati
            </h2>
            <p className={'mt-2 ' + quiet}>
              A request starts the conversation. It doesn’t add a language to Chat automatically.
            </p>
            <dl className="my-5 grid gap-3 sm:grid-cols-3">
              {[
                [PencilLine, 'Text replies', 'Reviewed translations in both directions'],
                [Mic, 'Voice input', 'Speech recognition tested with fluent speakers'],
                [AudioLines, 'Spoken replies', 'A tested voice with explicit speaker permission'],
              ].map(([Glyph, title, copy]) => {
                const Icon = Glyph as typeof Mic;
                return (
                  <div key={String(title)} className="rounded-xl border bg-background/50 p-3">
                    <dt className="flex items-center gap-2 text-sm font-semibold">
                      <Icon size={16} aria-hidden />
                      {String(title)}
                    </dt>
                    <dd className="mt-1 text-xs text-muted-foreground">{String(copy)}</dd>
                  </div>
                );
              })}
            </dl>
            <form onSubmit={requestLanguage} className="grid gap-4 border-t pt-5">
              <h3 className="font-semibold">Request a language</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-medium">
                  Language name
                  <input
                    name="language"
                    minLength={2}
                    maxLength={60}
                    required
                    className={field}
                    autoComplete="off"
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Variety or dialect (optional)
                  <input name="variety" maxLength={60} className={field} autoComplete="off" />
                </label>
              </div>
              <label className="grid gap-1 text-sm font-medium">
                I’d like to help as
                <select name="role" className={field}>
                  <option>Not now</option>
                  <option>Contributor</option>
                  <option>Reviewer</option>
                  <option>Contributor and reviewer</option>
                </select>
              </label>
              <Button type="submit" disabled={!ready} className="min-h-11 justify-self-start">
                Save practice request
              </Button>
            </form>
            {saved.requests.length > 0 && (
              <ul className="mt-5 grid gap-2">
                {saved.requests.map((request, i) => (
                  <li
                    key={request.name + ':' + request.variety + ':' + i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"
                  >
                    <span className="break-all">
                      <strong>{request.name}</strong>
                      {request.variety ? ' · ' + request.variety : ''} · Saved here only
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={'Remove ' + request.name}
                      onClick={() => {
                        setSaved((s) => ({
                          ...s,
                          requests: s.requests.filter((_, index) => index !== i),
                        }));
                        setFeedback('Practice request removed.');
                      }}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
