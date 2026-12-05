'use client';

import { useId, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const days = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
type ReminderTime = { day: number; time: string };
type Schedule = ReminderTime & { zone: string; clearedThrough: string };
const defaultReminder: ReminderTime = { day: 6, time: '10:00' };
const changeEvent = 'samiati:changa:workshop-reminder:changed';

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener('storage', notify);
  };
}

function subscribeToTime(update: () => void) {
  const timer = window.setInterval(update, 15_000);
  window.addEventListener('focus', update);
  document.addEventListener('visibilitychange', update);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', update);
    document.removeEventListener('visibilitychange', update);
  };
}

function validReminder(value: unknown): value is ReminderTime {
  if (!value || typeof value !== 'object') return false;
  const { day, time } = value as Partial<ReminderTime>;
  return (
    typeof day === 'number' &&
    Number.isInteger(day) &&
    day >= 0 &&
    day < days.length &&
    typeof time === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  );
}

function formatter(zone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

/** Date of the latest scheduled occurrence, compared in the saved timezone. */
export function latestWorkshopOccurrence(reminder: ReminderTime, zone: string, now: Date): string {
  const parts = formatter(zone).formatToParts(now);
  const value = (part: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(({ type }) => type === part)?.value);
  // Use UTC only for civil-date arithmetic after reading the saved zone's wall clock.
  const date = new Date(Date.UTC(value('year'), value('month') - 1, value('day')));
  const [hour, minute] = reminder.time.split(':').map(Number);
  let daysBack = (date.getUTCDay() - reminder.day + 7) % 7;
  if (daysBack === 0 && value('hour') * 60 + value('minute') < hour * 60 + minute) daysBack = 7;
  date.setUTCDate(date.getUTCDate() - daysBack);
  return date.toISOString().slice(0, 10);
}

function storedReminder(raw: string | null): Schedule | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!validReminder(parsed)) return null;
    const { zone, clearedThrough } = parsed as Partial<Schedule>;
    if (
      typeof zone !== 'string' ||
      typeof clearedThrough !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(clearedThrough)
    )
      return null;
    formatter(zone);
    return { ...parsed, zone, clearedThrough };
  } catch {
    return null;
  }
}

const serverSnapshot = () => null;
const currentMinute = () => Math.floor(Date.now() / 60_000);
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

type WorkshopReminderProps = { language: string; scope?: string; cueOnly?: boolean };

function ReminderCard({ language, scope, cueOnly }: WorkshopReminderProps) {
  const key =
    'samiati:changa:workshop-reminder:v2:' +
    JSON.stringify([scope ?? '', language.trim().toLowerCase()]);
  const saved = storedReminder(
    useSyncExternalStore(
      subscribe,
      () => {
        try {
          return window.localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      serverSnapshot
    )
  );
  const minute = useSyncExternalStore(subscribeToTime, currentMinute, serverSnapshot);
  const [draft, setDraft] = useState<ReminderTime | null>(null);
  const reminder = draft ?? saved ?? defaultReminder;
  const id = useId();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const isSaved = saved?.day === reminder.day && saved?.time === reminder.time;
  const occurrence =
    saved && minute !== null
      ? latestWorkshopOccurrence(saved, saved.zone, new Date(minute * 60_000))
      : null;
  const due = saved && occurrence && occurrence > saved.clearedThrough;

  function persist(next: Schedule | null) {
    if (next) window.localStorage.setItem(key, JSON.stringify(next));
    else window.localStorage.removeItem(key);
    window.dispatchEvent(new Event(changeEvent));
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validReminder(reminder)) {
      setError('Choose a weekday and a valid time.');
      return;
    }
    setError('');
    try {
      const zone = saved?.zone ?? deviceZone();
      const clearedThrough = latestWorkshopOccurrence(reminder, zone, new Date());
      persist({ day: reminder.day, time: reminder.time, zone, clearedThrough });
      setDraft(null);
      setNotice('Weekly workshop reminder saved.');
    } catch {
      setError('This browser couldn’t save your reminder.');
    }
  }

  function turnOff() {
    setError('');
    try {
      persist(null);
      setDraft(null);
      setNotice('Weekly workshop reminder turned off.');
    } catch {
      setError('This browser couldn’t turn off your reminder.');
    }
  }

  function dismiss() {
    if (!saved || !occurrence) return;
    setError('');
    try {
      persist({ ...saved, clearedThrough: occurrence });
      setNotice('Reminder dismissed for this week.');
    } catch {
      setError('This browser couldn’t dismiss your reminder.');
    }
  }

  const cue = (
    <>
      <p className="sr-only" role="status">
        {due ? 'Workshop reminder is due.' : ''}
      </p>
      {due && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-background p-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <BellRing aria-hidden="true" className="size-4 shrink-0" />
            It’s time for your weekly Changa workshop.
          </p>
          <Button type="button" variant="ghost" className="min-h-11" onClick={dismiss}>
            Dismiss for this week
          </Button>
        </div>
      )}
    </>
  );

  if (cueOnly) {
    return (
      <>
        {cue}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </>
    );
  }

  return (
    <Card className="gap-5 border-primary/20 bg-primary/5 p-4 sm:p-6">
      <section aria-labelledby={id + '-title'} className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-ink">
            <Bell className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id={id + '-title'} className="font-semibold">
              Weekly reminder
            </h2>
            <p className="text-sm text-muted-foreground">
              Pick a weekly time for a quick {language} contribution.
            </p>
          </div>
        </div>

        {cue}

        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm font-medium">
              Day
              <select
                value={reminder.day}
                onChange={(event) => {
                  setDraft({ ...reminder, day: Number(event.target.value) });
                  setNotice('');
                }}
                className="min-h-11 min-w-0 rounded-lg border border-input bg-background px-2"
              >
                {days.map((label, value) => (
                  <option value={value} key={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              {saved ? 'Time (' + saved.zone.replaceAll('_', ' ') + ')' : 'Your local time'}
              <input
                type="time"
                required
                value={reminder.time}
                onChange={(event) => {
                  setDraft({ ...reminder, time: event.target.value });
                  setNotice('');
                }}
                className="min-h-11 min-w-0 rounded-lg border border-input bg-background px-2"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              type="submit"
              disabled={isSaved || !validReminder(reminder)}
            >
              {saved ? 'Save changes' : 'Turn on weekly reminder'}
            </Button>
            {saved && (
              <Button className="min-h-11" type="button" variant="ghost" onClick={turnOff}>
                Turn off
              </Button>
            )}
          </div>
        </form>
        <p className="text-xs text-muted-foreground">
          {saved ? 'Reminder on.' : 'Reminder off.'} Reminders appear here when due or when you
          return to Changa in this browser. They don’t send push notifications.
        </p>
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
    </Card>
  );
}

export default function WorkshopReminder(props: WorkshopReminderProps) {
  return <ReminderCard key={JSON.stringify([props.language, props.scope])} {...props} />;
}
