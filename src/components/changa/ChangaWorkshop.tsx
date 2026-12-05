'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
import AfricanLanguagePicker from './AfricanLanguagePicker';
import {
  AFRICAN_LANGUAGE_CATALOG,
  getAfricanLanguageById,
  type AfricanLanguage,
} from '@/lib/changaLanguageCatalog';
import WorkshopVoiceTask from './WorkshopVoiceTask';
import WorkshopActivityBoard from './WorkshopActivityBoard';
import ChangaProgressHeatmap from './ChangaProgressHeatmap';
import WorkshopReminder from './WorkshopReminder';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const allLanguages = ['Kikuyu', 'Kiswahili', 'Dholuo', 'Sheng'] as const;
type SeedLanguage = (typeof allLanguages)[number];
type Language = string;
// The shared challenge uses fictional totals; personal progress uses only this device.
const exampleChallenge = (language: string) => {
  const day = (offset: number, count: number) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    return { at: date.getTime(), count };
  };
  return {
    title: 'Everyday ' + language,
    personal: [day(2, 3), day(4, 1), day(7, 4), day(9, 2), day(12, 1)],
    friends: [
      {
        id: 'sample-amina',
        displayName: 'Amina',
        days: [day(2, 2), day(3, 4), day(7, 1), day(10, 2)],
      },
      {
        id: 'sample-brian',
        displayName: 'Brian',
        days: [day(2, 1), day(4, 2), day(5, 1), day(13, 3)],
      },
    ],
  };
};
const isSeedLanguage = (value: unknown): value is SeedLanguage =>
  allLanguages.some((item) => item === value);
type Tab = 'task' | 'activity';
const roleOptions = [
  { id: 'contributor', title: 'Contributor', copy: 'Share how you would actually say a phrase.' },
  { id: 'reviewer', title: 'Reviewer', copy: 'Check a sample and decide whether it needs a fix.' },
  { id: 'both', title: 'Both', copy: 'Try contributing and reviewing.' },
] as const;
type PracticeRole = (typeof roleOptions)[number]['id'];
type Membership = { catalogId: string; role: PracticeRole };
const seedByCatalogId = new Map<string, SeedLanguage>([
  ['kiku1240', 'Kikuyu'],
  ['swah1253', 'Kiswahili'],
  ['luok1236', 'Dholuo'],
  ['samiati-sheng', 'Sheng'],
]);
const normalizedName = (name: string) => name.normalize('NFKC').toLowerCase();
const catalogNameCounts = new Map<string, number>();
for (const item of AFRICAN_LANGUAGE_CATALOG) {
  const key = normalizedName(item.name);
  catalogNameCounts.set(key, (catalogNameCounts.get(key) ?? 0) + 1);
}
const seedLabels = new Set<string>(allLanguages.map(normalizedName));
function languageName(language: AfricanLanguage) {
  const seeded = seedByCatalogId.get(language.id);
  if (seeded) return seeded;
  const normalized = normalizedName(language.name);
  return seedLabels.has(normalized) || (catalogNameCounts.get(normalized) ?? 0) > 1
    ? `${language.name} (${language.id})`
    : language.name;
}
function entryLanguage(id: string) {
  return id.slice(0, id.lastIndexOf(':'));
}
type Status = 'In review' | 'Accepted' | 'Needs a fix';
type Entry = { key: string; answer: string; status: Status; at?: number };
type VoiceEvent = { id: string; language: Language; at: number };
const validTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 8.64e15;
type Request = { name: string; variety: string; role: string };
type Saved = {
  language: Language;
  languages?: Language[];
  memberships?: Record<string, Membership>;
  joined?: Language[];
  draftTimes?: Record<string, number>;
  voiceEvents?: VoiceEvent[];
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
  Dholuo: ['Good morning.', 'Where are you going?', 'I am going to the market.'],
  Sheng: ['See you later.', 'Are you on your way?', 'Do you have any money?'],
};
const voiceLines: Record<SeedLanguage, string[]> = {
  Kikuyu: ['Wi mwega?', 'Nĩ wega.'],
  Kiswahili: ['Tutakutana kesho.', 'Asante kwa msaada wako.'],
  Dholuo: ['Oyawore.', 'Oyawore uru.'],
  Sheng: ['Uko na doo?', 'Niko rada.'],
};
const textExamples: Record<SeedLanguage, string> = {
  Kikuyu: 'For example, “How are you?” can be “Wi mwega?” Use the words you would naturally say.',
  Kiswahili:
    'For example, “We will meet tomorrow” can be “Tutakutana kesho.” Use the words you would naturally say.',
  Dholuo: 'For example, “Good morning” can be “Oyawore.” Use the words you would naturally say.',
  Sheng:
    'For example, “Do you have any money?” can be “Uko na doo?” Use the words you would naturally say.',
};
const start: Saved = {
  language: 'Kikuyu',
  languages: ['Kikuyu', 'Kiswahili'],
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
    if (!v) return start;
    const memberships = Object.fromEntries(
      Object.values(v.memberships ?? {}).flatMap((member) => {
        const item =
          member && typeof member.catalogId === 'string'
            ? getAfricanLanguageById(member.catalogId)
            : undefined;
        return item && roleOptions.some(({ id }) => id === member.role)
          ? [[languageName(item), { catalogId: item.id, role: member.role }] as const]
          : [];
      })
    );
    const isLanguage = (name: unknown): name is string =>
      isSeedLanguage(name) || (typeof name === 'string' && Object.hasOwn(memberships, name));
    if (!isLanguage(v.language)) return start;
    return {
      language: v.language,
      memberships,
      languages: [
        ...new Set([
          ...(Array.isArray(v.languages)
            ? v.languages.filter(isLanguage)
            : (start.languages ?? [])),
          v.language,
        ]),
      ],
      joined: Array.isArray(v.joined) ? v.joined.filter(isLanguage) : [],
      draftTimes:
        v.draftTimes && typeof v.draftTimes === 'object'
          ? Object.fromEntries(Object.entries(v.draftTimes).filter(([, at]) => validTime(at)))
          : {},
      voiceEvents: Array.isArray(v.voiceEvents)
        ? v.voiceEvents
            .filter(
              (event) =>
                event &&
                typeof event.id === 'string' &&
                isLanguage(event.language) &&
                validTime(event.at)
            )
            .slice(-100)
        : [],
      format: v.format === 'voice' ? 'voice' : 'text',
      voiceIndex: Object.fromEntries(
        allLanguages.map((name) => [name, v.voiceIndex?.[name] === 1 ? 1 : 0])
      ),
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
            .slice(-100)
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
  const [wizard, setWizard] = useState<'language' | 'role' | 'next' | 'review' | 'unlisted'>();
  const [candidate, setCandidate] = useState<AfricanLanguage | null>(null);
  const [role, setRole] = useState<PracticeRole>();
  const [practiceDecision, setPracticeDecision] = useState<'accept' | 'fix'>();
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [progressRequest, setProgressRequest] = useState<{ language: string; sequence: number }>();
  const [activityScope, setActivityScope] = useState<'all' | 'current'>('all');
  const [recording, setRecording] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const receipt = useRef<HTMLHeadingElement>(null);
  const [edit, setEdit] = useState<string>();
  useEffect(() => {
    const restored = restore();
    // Browser storage is unavailable during server rendering; hydrate after mounting.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(restored);
    if (restored.memberships?.[restored.language]?.role === 'reviewer') setTab('activity');
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(key, JSON.stringify(saved));
    } catch {
      // Expose whether the browser actually persisted the local-only draft.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPersistent(false);
    }
  }, [ready, saved]);
  useEffect(() => {
    if (submitted) receipt.current?.focus();
  }, [submitted]);

  const { language, entries, drafts, grant, remember } = saved;
  const myLanguages = saved.languages ?? start.languages ?? ['Kikuyu'];
  const chosenRole = saved.memberships?.[language]?.role;
  const starterLanguage = !isSeedLanguage(language);
  const selectedCatalogLanguage = saved.memberships?.[language]?.catalogId;
  const isSign =
    selectedCatalogLanguage && getAfricanLanguageById(selectedCatalogLanguage)?.kind === 'sign';
  const isJoined = saved.joined?.includes(language) ?? false;
  const mode = starterLanguage ? 'text' : (saved.format ?? 'text');
  const voiceIndex = saved.voiceIndex?.[language] ?? 0;
  const setMode = (format: 'text' | 'voice') => setSaved((s) => ({ ...s, format }));
  const starterPrompts = isSign
    ? [
        'Describe how you would sign the greeting “Good morning.”',
        'Describe how you would sign “Thank you.”',
      ]
    : ['Good morning.', 'Thank you for helping me.'];
  const slots = (isSeedLanguage(language) ? prompts[language] : starterPrompts).map(
    (prompt, i) => ({ prompt, id: language + ':' + i })
  );
  const available = slots.filter(({ id }) => !entries.some((entry) => entry.key === id));
  const task = edit
    ? slots.find(({ id }) => id === edit)
    : available[offset % Math.max(available.length, 1)];
  const text = task ? (drafts[task.id] ?? '') : '';
  const accepted = entries.filter(
    (entry) => entryLanguage(entry.key) === language && entry.status === 'Accepted'
  ).length;
  const reviewed = initialAccepted + accepted;
  const voicePrompts = isSeedLanguage(language) ? voiceLines[language] : [];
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
    setSaved((s) => ({
      ...s,
      language: value,
      languages: [...new Set([...(s.languages ?? start.languages ?? []), value])],
    }));
    setLanguageOpen(false);
    setProgressRequest(undefined);
    resetTask();
  }
  function openWizard() {
    setCandidate(null);
    setRole(undefined);
    setPracticeDecision(undefined);
    setWizard('language');
  }
  function addLanguage() {
    if (!candidate || !role || !ready) return;
    const name = languageName(candidate);
    changeLanguage(name);
    setSaved((s) => ({
      ...s,
      format: 'text',
      memberships: { ...s.memberships, [name]: { catalogId: candidate.id, role } },
    }));
    setWizard('next');
  }
  function saveUnlisted(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) return;
    const form = new FormData(e.currentTarget);
    const clean = (value: FormDataEntryValue | null) =>
      String(value ?? '')
        .normalize('NFKC')
        .trim()
        .replace(/\s+/g, ' ');
    const name = clean(form.get('language'));
    const variety = clean(form.get('variety'));
    if (name.length < 2 || name.length > 60 || variety.length > 60) {
      setFeedback('Enter a name between 2 and 60 characters.');
      return;
    }
    if (
      saved.requests.some(
        (item) =>
          item.name.toLowerCase() === name.toLowerCase() &&
          item.variety.toLowerCase() === variety.toLowerCase()
      )
    ) {
      setFeedback('That language and variety are already saved here.');
      return;
    }
    if (saved.requests.length >= 10) {
      setFeedback('Remove an earlier local request before saving another.');
      return;
    }
    setSaved((previous) => ({
      ...previous,
      requests: [...previous.requests, { name, variety, role: '' }],
    }));
    setWizard(undefined);
    setFeedback('Language note saved on this device. Nothing was sent.');
  }
  function startContribution() {
    setWizard(undefined);
    resetTask();
    setMode(available.length || starterLanguage ? 'text' : 'voice');
    goto('task');
  }
  function startReview() {
    setPracticeDecision(undefined);
    setWizard('review');
  }
  function recordVoicePractice() {
    const at = Date.now();
    setSaved((s) => ({
      ...s,
      voiceEvents: [
        ...(s.voiceEvents ?? []),
        { id: 'voice:' + crypto.randomUUID(), language, at },
      ].slice(-100),
    }));
  }
  function toggleChallenge() {
    setSaved((s) => ({
      ...s,
      joined: isJoined
        ? (s.joined ?? []).filter((name) => name !== language)
        : [...(s.joined ?? []), language],
    }));
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || !task || !text.trim() || !(grant || agreed)) return;
    const id = task.id;
    setSaved((s) => {
      const remainingDrafts = { ...s.drafts };
      delete remainingDrafts[id];
      const remainingTimes = { ...s.draftTimes };
      delete remainingTimes[id];
      return {
        ...s,
        grant: s.remember && (s.grant || agreed),
        drafts: remainingDrafts,
        draftTimes: remainingTimes,
        entries: [
          ...s.entries.filter((entry) => entry.key !== id),
          { key: id, answer: text.trim(), status: 'In review', at: Date.now() },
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
  const showEntry = (code: string) => activityScope === 'all' || code === language;
  const activityEntries = entries.filter((entry) => showEntry(entryLanguage(entry.key)));
  const events = [
    ...activityEntries.map((entry) => ({
      id: entry.key,
      language: entryLanguage(entry.key),
      status: entry.status,
      at: validTime(entry.at) ? entry.at : undefined,
    })),
    ...Object.entries(drafts)
      .filter(([id, answer]) => !!answer.trim() && showEntry(entryLanguage(id)))
      .map(([id]) => ({
        id: 'draft:' + id,
        language: entryLanguage(id),
        status: 'Draft' as const,
        at: saved.draftTimes?.[id],
      })),
    ...(saved.voiceEvents ?? [])
      .filter((event) => showEntry(event.language))
      .map((event) => ({ ...event, status: 'Practice complete' as const })),
  ];

  const navigation = (
    <nav
      aria-label="Changa workspace"
      className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border bg-card p-1 sm:max-w-xl"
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
        {navigation}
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
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] ">
            <section className={surface} aria-labelledby="workshop-task">
              <WorkshopReminder
                language={language}
                cueOnly
                suppressNudge={
                  recording || Boolean(text.trim()) || challengeOpen || Boolean(wizard)
                }
              />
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
                    {mode === 'voice'
                      ? 'Read aloud in ' + language
                      : isSign
                        ? 'Describe a sign in ' + language
                        : 'Translate into ' + language}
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
                    {myLanguages.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
              </div>
              {mode === 'text' && task && !submitted && (
                <div className="mb-3 rounded-2xl border bg-background/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {starterLanguage ? 'Starter prompt · practice only' : 'English prompt'}
                  </p>
                  <p className="mt-1 text-xl font-medium">{task.prompt}</p>
                  {starterLanguage && (
                    <p className={'mt-2 ' + quiet}>
                      Nothing leaves this device. This doesn’t open submissions for {language}.
                    </p>
                  )}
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
                  disabled={starterLanguage}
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
                  onPracticeComplete={recordVoicePractice}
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
                      {isSeedLanguage(language)
                        ? textExamples[language]
                        : isSign
                          ? 'In your notes, describe the hand movement, location, and any facial expression that changes the meaning. These notes are not a signed recording.'
                          : 'Try a natural phrase a fluent speaker would use. If two versions are common, choose the one you’d say.'}
                    </p>
                  </details>
                  <label className="grid gap-1.5 text-sm font-medium">
                    {isSign ? 'Your notes on how to sign it' : 'Your natural translation'}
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
                        setSaved((s) => ({
                          ...s,
                          drafts: { ...s.drafts, [task.id]: value },
                          draftTimes: { ...s.draftTimes, [task.id]: Date.now() },
                        }));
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
            {!starterLanguage && (
              <aside aria-label="Your impact" className="space-y-4 lg:col-start-2 lg:row-start-1 ">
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
                  <Button
                    type="button"
                    className="mt-4 w-full justify-between"
                    variant="outline"
                    aria-haspopup="dialog"
                    onClick={() => setChallengeOpen(true)}
                  >
                    Open example challenge <ArrowRight aria-hidden />
                  </Button>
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
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <section className={surface} aria-labelledby="workshop-activity">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="workshop-activity"
                  ref={heading}
                  tabIndex={-1}
                  className="font-display text-2xl font-semibold"
                >
                  My activity
                </h2>
                <WorkshopReminder
                  language={language}
                  preview
                  suppressNudge={challengeOpen || Boolean(wizard)}
                  onStart={() => goto('task')}
                />
              </div>
              <p className={'mt-2 ' + quiet}>
                See your progress, then pick one small thing to do next.
              </p>
            </section>
            <div className="flex justify-end">
              <label className="grid gap-1 text-xs font-medium">
                My personal activity for
                <select
                  className={field}
                  value={activityScope}
                  onChange={(e) =>
                    setActivityScope(e.target.value === 'current' ? 'current' : 'all')
                  }
                >
                  <option value="all">All my languages</option>
                  <option value="current">{language} only</option>
                </select>
              </label>
            </div>

            <ChangaProgressHeatmap
              key={
                language +
                ':' +
                (progressRequest?.language === language ? progressRequest.sequence : 0)
              }
              defaultView={progressRequest?.language === language ? 'Together' : 'Me'}
              personal={events.flatMap((event) =>
                event.status === 'Accepted' && validTime(event.at) ? [{ at: event.at }] : []
              )}
              friends={[]}
              challenge={exampleChallenge(starterLanguage ? 'Dholuo' : language)}
              preview
            />
            <section className={surface} aria-labelledby="activity-next">
              <h3 id="activity-next" className="font-display text-xl font-semibold">
                Next up
              </h3>
              <p className={'mt-1 ' + quiet}>
                One small task keeps you moving. Your current language is {language}.
              </p>
              <Button
                type="button"
                className="mt-3"
                onClick={chosenRole === 'reviewer' ? startReview : startContribution}
              >
                {chosenRole === 'reviewer'
                  ? 'Try a sample review'
                  : available.length
                    ? 'Continue with a short text task'
                    : starterLanguage
                      ? 'See practice tasks'
                      : 'Continue with a short voice task'}
              </Button>
            </section>
            <section className={surface} aria-labelledby="activity-languages">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="activity-languages"
                  className="flex items-center gap-2 font-display text-xl font-semibold"
                >
                  <Globe size={17} aria-hidden /> Contribution languages
                </h3>
                <Button type="button" variant="outline" aria-haspopup="dialog" onClick={openWizard}>
                  Add language
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {myLanguages.map((name) => (
                  <Button
                    key={name}
                    type="button"
                    variant={language === name ? 'secondary' : 'outline'}
                    aria-pressed={language === name}
                    onClick={() => changeLanguage(name)}
                  >
                    {language === name && <Check aria-hidden />}
                    {name}
                  </Button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {chosenRole !== 'reviewer' && (
                  <Button type="button" onClick={startContribution}>
                    Contribute in {language} <ArrowRight aria-hidden />
                  </Button>
                )}
                {chosenRole === 'both' && (
                  <Button type="button" variant="outline" onClick={startReview}>
                    Try a sample review
                  </Button>
                )}
              </div>
            </section>
            <WorkshopActivityBoard
              events={events}
              language={language}
              weeklyGoal={5}
              showHeatmap={false}
            />
            {!starterLanguage && (
              <section className={surface} aria-labelledby="activity-challenge">
                <h3 id="activity-challenge" className="font-display text-xl font-semibold">
                  Everyday {language}
                </h3>
                <p className={'mt-1 ' + quiet}>
                  {isJoined
                    ? 'You joined this practice challenge on this device.'
                    : 'Join the practice challenge to see a sample view of people working on the same goal.'}
                </p>
                <Button
                  type="button"
                  className="mt-3"
                  aria-haspopup="dialog"
                  variant="outline"
                  onClick={() => setChallengeOpen(true)}
                >
                  View example challenge
                </Button>
              </section>
            )}
            <section className={surface} aria-labelledby="activity-submissions">
              <h3 id="activity-submissions" className="font-display text-xl font-semibold">
                Practice submissions
              </h3>
              <p className={quiet}>Try a review outcome without affecting real contributors.</p>
              {activityEntries.length === 0 ? (
                <p className={'my-5 ' + quiet}>
                  No practice submissions yet. Your first task is waiting.
                </p>
              ) : (
                <ul className="my-5 space-y-3">
                  {activityEntries.map((entry) => (
                    <li key={entry.key} className="rounded-2xl border bg-background/50 p-4">
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="font-medium">{entryLanguage(entry.key)}</p>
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
                            const next = entryLanguage(entry.key);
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
            {saved.requests.length > 0 && (
              <section
                id="workshop-languages"
                className={surface}
                aria-label="Earlier local requests"
              >
                <h2 className="font-semibold">Earlier practice requests</h2>
                <p className={'mt-2 ' + quiet}>
                  These were saved on this device only. No request was sent.
                </p>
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
              </section>
            )}
          </div>
        )}
      </div>
      <Dialog
        open={Boolean(wizard)}
        onOpenChange={(open) => {
          if (!open) setWizard(undefined);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {wizard === 'role'
                ? 'How would you like to help?'
                : wizard === 'next'
                  ? `You added ${language}`
                  : wizard === 'review'
                    ? 'Try a sample review'
                    : wizard === 'unlisted'
                      ? 'Save an unlisted language or variety'
                      : 'Add a language'}
            </DialogTitle>
            <DialogDescription>
              {wizard === 'language'
                ? 'Find an African language to practice with. Not every local name or variety is listed. This doesn’t enable it in Chat or open live contributions.'
                : 'This is practice on this device. It doesn’t grant a live role or send contributions to Samiati.'}
            </DialogDescription>
          </DialogHeader>
          {wizard === 'language' && (
            <div className="space-y-4">
              <AfricanLanguagePicker
                inline
                value={candidate}
                onChange={setCandidate}
                getDetail={(item) =>
                  myLanguages.includes(languageName(item)) ? 'Already on this device' : undefined
                }
              />
              <Button
                type="button"
                disabled={!candidate || !ready}
                onClick={() => {
                  setRole(
                    candidate ? saved.memberships?.[languageName(candidate)]?.role : undefined
                  );
                  setWizard('role');
                }}
              >
                Continue <ArrowRight aria-hidden />
              </Button>
              <Button
                type="button"
                variant="link"
                onClick={() => {
                  setFeedback('');
                  setWizard('unlisted');
                }}
                className="min-h-11 px-2"
              >
                Can’t find the language or variety?
              </Button>
            </div>
          )}
          {wizard === 'unlisted' && (
            <form onSubmit={saveUnlisted} className="space-y-4">
              <p className={quiet}>
                Save a note on this device. It won’t send a request or create a live language.
              </p>
              <label className="grid gap-1 text-sm font-medium">
                Language name
                <input name="language" minLength={2} maxLength={60} required className={field} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Variety or dialect (optional)
                <input name="variety" maxLength={60} className={field} />
              </label>
              {feedback && (
                <p role="status" className={quiet}>
                  {feedback}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!ready}>
                  Save on this device
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setFeedback('');
                    setWizard('language');
                  }}
                >
                  Back
                </Button>
              </div>
            </form>
          )}
          {wizard === 'role' && (
            <div className="space-y-4">
              <p className={quiet}>
                Language: <strong>{candidate?.name}</strong>
              </p>
              <fieldset className="grid gap-2">
                <legend className="sr-only">Practice role</legend>
                {roleOptions.map(({ id, title, copy }) => (
                  <label
                    key={id}
                    className="flex min-h-11 items-start gap-3 rounded-xl border p-3 text-sm"
                  >
                    <input
                      type="radio"
                      name="workshop-practice-role"
                      checked={role === id}
                      onChange={() => setRole(id)}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    <span>
                      <strong>{title}</strong>
                      <span className="block text-muted-foreground">{copy}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={!role || !ready} onClick={addLanguage}>
                  Save language and role
                </Button>
                <Button type="button" variant="ghost" onClick={() => setWizard('language')}>
                  Back
                </Button>
              </div>
            </div>
          )}
          {wizard === 'next' && (
            <div className="space-y-4">
              <p className={quiet}>
                {starterLanguage
                  ? 'This language has no live intake through this preview. You can still try a starter exercise here.'
                  : 'Your practice language and role are saved here. Pick a first task.'}
              </p>
              <div className="grid gap-2 sm:flex sm:flex-wrap">
                {role !== 'reviewer' && (
                  <Button type="button" onClick={startContribution}>
                    Start first contribution <ArrowRight aria-hidden />
                  </Button>
                )}
                {role !== 'contributor' && (
                  <Button
                    type="button"
                    variant={role === 'both' ? 'outline' : 'default'}
                    onClick={startReview}
                  >
                    Start sample review
                  </Button>
                )}
                <Button type="button" variant="ghost" onClick={() => setWizard(undefined)}>
                  Not now
                </Button>
              </div>
            </div>
          )}
          {wizard === 'review' && (
            <div className="space-y-4">
              <section className="space-y-2 rounded-xl border p-4">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Fictional sample · {language}
                </p>
                <h3 className="font-semibold">Prompt: Thank you for helping me.</h3>
                <p className={quiet}>
                  {isSign
                    ? 'The sample is missing its signed recording.'
                    : 'The sample answer says “[translation to add]”. It doesn’t include a translation.'}
                </p>
              </section>
              <p className={quiet}>
                Would you accept this entry or ask the contributor to complete it?
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPracticeDecision('accept')}
                >
                  Accept sample
                </Button>
                <Button type="button" onClick={() => setPracticeDecision('fix')}>
                  Ask for a fix
                </Button>
              </div>
              {practiceDecision && (
                <p role="status" className="rounded-xl border p-3 text-sm">
                  {practiceDecision === 'fix'
                    ? 'Practice review complete. An incomplete entry needs a fix before reviewers can check the meaning.'
                    : 'Look again: the sample is incomplete, so you can’t check whether it preserves the meaning. Try asking for a fix.'}
                </p>
              )}
              <Button type="button" variant="ghost" onClick={() => setWizard(undefined)}>
                Back to My activity
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={challengeOpen} onOpenChange={setChallengeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Everyday {language}</DialogTitle>
            <DialogDescription>
              Practice challenge · greetings, getting around, and everyday conversation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-semibold" htmlFor="challenge-dialog-progress">
              {reviewed} of {goal} phrases accepted
            </label>
            <progress
              id="challenge-dialog-progress"
              value={reviewed}
              max={goal}
              className="block h-3 w-full accent-primary"
            />
            <p className={quiet}>
              {accepted} from you. Only accepted phrases move this example goal; the starting count
              is sample data.
            </p>
            <p className={quiet}>
              Joining here is local to this browser. No profile, recording, or activity is shared.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={toggleChallenge}>
              {isJoined ? 'Leave practice challenge' : 'Join practice challenge'}
            </Button>
            {isJoined && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setChallengeOpen(false);
                  setProgressRequest((last) => ({ language, sequence: (last?.sequence ?? 0) + 1 }));
                  goto('activity');
                }}
              >
                See challenge activity
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setChallengeOpen(false);
                goto('task');
              }}
            >
              Contribute
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
