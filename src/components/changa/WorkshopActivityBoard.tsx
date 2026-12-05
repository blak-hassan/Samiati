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

export default function WorkshopActivityBoard({ events }: { events: WorkshopActivityEvent[] }) {
  const [selectedDay, setSelectedDay] = useState<string>();
  const today = new Date();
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
  }
  const latest = days[days.length - 1];
  const selected =
    (selectedDay && daysByKey.get(selectedDay)) ||
    [...days].reverse().find((day) => day.entries.length > 0) ||
    latest;

  return (
    <section aria-label="Personal practice activity board" className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-semibold">Your activity board</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Your practice contributions and review progress in this preview.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {Object.entries(totals).map(([label, count]) => (
          <div key={label} className="rounded-xl border bg-card px-3 py-3 sm:px-4">
            <dt className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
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
            <p className="mt-1 text-sm text-muted-foreground">No practice activity on this day.</p>
          )}
        </div>
        {undated > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            {undated === 1 ? '1 older entry has' : `${undated} older entries have`} no saved date
            and cannot be placed on the calendar.
          </p>
        )}
      </section>
      {!events.length && (
        <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Complete a practice task to start building your activity history.
        </p>
      )}
    </section>
  );
}
