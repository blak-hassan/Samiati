'use client';

import { useState } from 'react';

export type WorkshopActivityEvent = {
  id: string;
  language: string;
  status: 'In review' | 'Accepted' | 'Needs a fix' | 'Draft' | 'Practice complete';
  at?: number;
};

const STATUS_STYLE: Record<WorkshopActivityEvent['status'], string> = {
  'In review': 'bg-amber-500/15 text-amber-900 dark:text-amber-300',
  Accepted: 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-300',
  'Needs a fix': 'bg-orange-500/15 text-orange-900 dark:text-orange-300',
  Draft: 'bg-muted text-muted-foreground',
  'Practice complete': 'bg-sky-500/15 text-sky-900 dark:text-sky-300',
};

const DAY_STYLE = [
  'bg-muted/50 text-muted-foreground',
  'bg-amber-500/15 text-foreground',
  'bg-amber-500/30 text-foreground',
  'bg-amber-500/45 text-foreground',
  'bg-amber-500/65 text-foreground',
];

const dateLabel = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const weekdayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const rangeLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function dayKey(date: Date) {
  return [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
}

export default function WorkshopActivityBoard({
  events,
  language,
  weeklyGoal = 3,
  onNextTask,
  nextTaskLabel,
  practice = true,
  showHeatmap = true,
}: {
  events: WorkshopActivityEvent[];
  language?: string;
  weeklyGoal?: number;
  onNextTask?: () => void;
  nextTaskLabel?: string;
  practice?: boolean;
  showHeatmap?: boolean;
}) {
  const [selectedDay, setSelectedDay] = useState<string>();
  const now = new Date();
  const today = new Date(now);
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekGoal = Number.isFinite(weeklyGoal) ? Math.max(1, Math.floor(weeklyGoal)) : 3;
  const byLanguage = new Map<string, number>();
  const practiced = new Set<string>();
  if (language) byLanguage.set(language, 0);
  let voicePractices = 0;
  today.setHours(12, 0, 0, 0);
  const days = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - (27 - index));
    return { date, key: dayKey(date), entries: [] as WorkshopActivityEvent[] };
  });
  const daysByKey = new Map(days.map((day) => [day.key, day]));
  const totals = { Submitted: 0, Accepted: 0, 'Awaiting review': 0, 'Needs a fix': 0 };
  let undated = 0;
  for (const event of events) {
    if (event.status !== 'Draft') practiced.add(event.language);
    if (event.status === 'Practice complete') voicePractices++;
    if (event.status !== 'Draft' && event.status !== 'Practice complete') {
      totals.Submitted++;
      if (event.status === 'In review') totals['Awaiting review']++;
      else totals[event.status]++;
    }
    if (typeof event.at !== 'number' || !Number.isFinite(new Date(event.at).getTime())) {
      undated++;
      continue;
    }
    daysByKey.get(dayKey(new Date(event.at)))?.entries.push(event);
    if (event.status !== 'Draft' && event.at >= +weekStart && event.at <= +now) {
      byLanguage.set(event.language, (byLanguage.get(event.language) ?? 0) + 1);
    }
  }
  const milestones = [
    {
      label: 'First submission',
      met: totals.Submitted > 0,
      next: practice ? 'Send a text contribution.' : 'Send your first contribution.',
    },
    {
      label: 'First accepted contribution',
      met: totals.Accepted > 0,
      next: practice
        ? 'Get a text contribution accepted in practice review.'
        : 'Get your first contribution accepted by a reviewer.',
    },
    {
      label: 'First voice practice',
      met: voicePractices > 0,
      next: 'Complete a voice practice task.',
    },
    {
      label: 'Two languages',
      met: practiced.size >= 2,
      next: 'Complete a task in a second language.',
    },
  ].filter(({ label }) => practice || label !== 'First voice practice');
  const latest = days[days.length - 1];
  const selected =
    (selectedDay && daysByKey.get(selectedDay)) ||
    [...days].reverse().find((day) => day.entries.length > 0) ||
    latest;

  return (
    <section
      aria-label={
        practice ? 'Personal practice activity board' : 'Personal contribution activity board'
      }
      className="space-y-4"
    >
      <div>
        <h2 className="font-display text-xl font-semibold">
          {showHeatmap ? 'Your activity board' : 'Goals and review'}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {practice
            ? 'Your practice contributions and review progress in this preview.'
            : 'Your contributions and review progress.'}
        </p>
      </div>
      <section
        aria-label="Weekly goals by language"
        className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5"
      >
        <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="font-semibold">This week’s goals</h3>
          <p className="text-xs text-muted-foreground">
            {rangeLabel.format(weekStart)} to {rangeLabel.format(weekEnd)}
          </p>
        </header>
        <p className="text-sm text-muted-foreground">
          Aim for {weekGoal} completed {weekGoal === 1 ? 'task' : 'tasks'} per language.{' '}
          {practice
            ? 'Submitted text and finished voice practice count.'
            : 'Submitted contributions count.'}{' '}
          Drafts don’t.
        </p>
        {byLanguage.size ? (
          <ul className="space-y-3">
            {[...byLanguage].map(([item, count]) => (
              <li key={item} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                  <span className="min-w-0 font-medium">{item}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {count} of {weekGoal} completed{count >= weekGoal ? ' · Goal reached' : ''}
                  </span>
                </div>
                <progress
                  aria-label={`${item} weekly progress`}
                  max={weekGoal}
                  value={Math.min(count, weekGoal)}
                  className="block h-2 w-full overflow-hidden rounded-full border-0 bg-muted accent-primary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
            No goals have progress yet. Finish a task to see your language here.
          </p>
        )}
        {onNextTask && (
          <button
            type="button"
            onClick={onNextTask}
            className="min-h-11 w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            {nextTaskLabel ??
              (practiced.size
                ? 'Do another task'
                : practice
                  ? 'Start a practice task'
                  : 'Start a task')}
          </button>
        )}
      </section>
      <h3 className="font-semibold">Review status</h3>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {Object.entries(totals).map(([label, count]) => (
          <div key={label} className="rounded-xl border bg-card px-3 py-3 sm:px-4">
            <dt className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
      {showHeatmap && (
        <section
          aria-label="28-day contribution heatmap"
          className="rounded-2xl border bg-card p-3 sm:p-5"
        >
          <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold">Last 28 days</h3>
            <p className="text-xs text-muted-foreground">
              {rangeLabel.format(days[0].date)} to {rangeLabel.format(latest.date)}
            </p>
          </header>
          <p className="mb-4 text-sm text-muted-foreground">
            Choose a day to see its activity. Stronger color means more entries.
          </p>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {days.slice(0, 7).map(({ date, key }) => (
              <span
                key={key}
                aria-hidden="true"
                className="text-center text-xs text-muted-foreground"
              >
                {weekdayLabel.format(date)}
              </span>
            ))}
            {days.map(({ date, key, entries }) => {
              const count = entries.length;
              const active = key === selected.key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`${dateLabel.format(date)}: ${count} ${count === 1 ? 'entry' : 'entries'}`}
                  aria-pressed={active}
                  onClick={() => setSelectedDay(key)}
                  className={`min-h-10 min-w-0 rounded-md border text-xs font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-11 ${DAY_STYLE[Math.min(count, 4)]} ${active ? 'border-foreground ring-1 ring-foreground' : 'border-transparent hover:border-border'}`}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-xl border bg-background p-3 sm:p-4" aria-live="polite">
            <h4 className="text-sm font-semibold">{dateLabel.format(selected.date)}</h4>
            {selected.entries.length ? (
              <ul className="mt-2 divide-y">
                {[...selected.entries]
                  .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
                  .map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span>{entry.language}</span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[entry.status]}`}
                      >
                        {entry.status}
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {practice
                  ? 'No practice activity on this day.'
                  : 'No contribution activity on this day.'}
              </p>
            )}
          </div>
          {undated > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              {undated === 1 ? '1 older entry has' : `${undated} older entries have`} no saved date
              and cannot be placed on the calendar.
            </p>
          )}
        </section>
      )}
      {!showHeatmap && undated > 0 && (
        <p className="text-sm text-muted-foreground">
          {undated === 1 ? '1 older entry has' : undated + ' older entries have'} no saved date and
          cannot be placed on the calendar.
        </p>
      )}
      <section
        aria-label={practice ? 'Practice milestones' : 'Contribution milestones'}
        className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5"
      >
        <h3 className="font-semibold">Milestones</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {milestones.map(({ label, met, next }) => (
            <li key={label} className="space-y-1 rounded-xl border p-3">
              <p className="text-sm font-medium">{label}</p>
              <p
                className={
                  met
                    ? 'text-xs font-semibold text-emerald-800 dark:text-emerald-300'
                    : 'text-xs text-muted-foreground'
                }
              >
                {met ? 'Reached' : next}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {!events.length && (
        <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {practice
            ? 'Complete a practice task to start building your activity history.'
            : 'Your first saved draft or submission will appear here.'}
        </p>
      )}
    </section>
  );
}
