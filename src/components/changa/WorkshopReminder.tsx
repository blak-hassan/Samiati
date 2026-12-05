'use client';

import { useEffect, useId, useState, useSyncExternalStore, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Bell, BellRing } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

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
type Schedule = ReminderTime & { zone: string; clearedThrough: string; presentedThrough?: string };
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
    const { zone, clearedThrough, presentedThrough } = parsed as Partial<Schedule>;
    if (
      typeof zone !== 'string' ||
      typeof clearedThrough !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(clearedThrough)
    )
      return null;
    formatter(zone);
    return {
      ...parsed,
      zone,
      clearedThrough,
      presentedThrough:
        typeof presentedThrough === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(presentedThrough)
          ? presentedThrough
          : undefined,
    };
  } catch {
    return null;
  }
}

const serverSnapshot = () => null;
const currentMinute = () => Math.floor(Date.now() / 60_000);
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

type WorkshopReminderProps = {
  language: string;
  scope?: string;
  cueOnly?: boolean;
  suppressNudge?: boolean;
  preview?: boolean;
  onStart?: () => void;
};

function ReminderCard({
  language,
  scope,
  cueOnly,
  suppressNudge,
  preview,
  onStart,
}: WorkshopReminderProps) {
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shownOccurrence, setShownOccurrence] = useState<string>();
  const [exampleOpen, setExampleOpen] = useState(false);
  const [error, setError] = useState('');
  const isSaved = saved?.day === reminder.day && saved?.time === reminder.time;
  const occurrence =
    saved && minute !== null
      ? latestWorkshopOccurrence(saved, saved.zone, new Date(minute * 60_000))
      : null;
  const due = Boolean(
    saved &&
    occurrence &&
    occurrence > saved.clearedThrough &&
    occurrence > (saved.presentedThrough ?? '')
  );
  const shouldShow =
    exampleOpen ||
    Boolean(
      saved && occurrence && shownOccurrence === occurrence && occurrence > saved.clearedThrough
    );

  useEffect(() => {
    if (!due || !occurrence || settingsOpen || suppressNudge || shownOccurrence === occurrence)
      return;
    const present = () => {
      if (document.visibilityState === 'hidden') return;
      if (document.activeElement?.closest('input, textarea, select, [contenteditable="true"]'))
        return;
      if (
        document.querySelector('[role="dialog"][data-state="open"], [data-changa-recording="true"]')
      )
        return;
      const latest = (() => {
        try {
          return storedReminder(window.localStorage.getItem(key));
        } catch {
          return null;
        }
      })();
      if (
        !latest ||
        occurrence <= latest.clearedThrough ||
        occurrence <= (latest.presentedThrough ?? '')
      )
        return;
      if (latestWorkshopOccurrence(latest, latest.zone, new Date()) !== occurrence) return;
      try {
        window.localStorage.setItem(
          key,
          JSON.stringify({ ...latest, presentedThrough: occurrence })
        );
        window.dispatchEvent(new Event(changeEvent));
      } catch {
        // The visible reminder can still be dismissed for this open page.
      }
      setShownOccurrence(occurrence);
    };
    const timer = window.setTimeout(present, 350);
    const retry = () => {
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(present, 350);
    };
    let focusTimer: number | undefined;
    document.addEventListener('focusout', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(focusTimer);
      document.removeEventListener('focusout', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [due, key, minute, occurrence, settingsOpen, shownOccurrence, suppressNudge]);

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
      setNotice('Weekly reminder saved.');
      setShownOccurrence(undefined);
      setSettingsOpen(false);
    } catch {
      setError('This browser couldn’t save your reminder.');
    }
  }

  function turnOff() {
    setError('');
    try {
      persist(null);
      setDraft(null);
      setNotice('Weekly reminder turned off.');
      setShownOccurrence(undefined);
      setSettingsOpen(false);
    } catch {
      setError('This browser couldn’t turn off your reminder.');
    }
  }

  function dismiss() {
    setExampleOpen(false);
    setShownOccurrence(undefined);
    if (!exampleOpen && saved && occurrence) {
      try {
        persist({ ...saved, clearedThrough: occurrence });
      } catch {
        /* Stay closed for this visit. */
      }
    }
  }

  const cue =
    shouldShow &&
    !settingsOpen &&
    !suppressNudge &&
    createPortal(
      <aside
        aria-label="Changa reminder"
        data-changa-reminder-popup=""
        className="pointer-events-auto fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm rounded-2xl border border-primary/30 bg-card p-4 text-card-foreground shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-ink">
            <BellRing className="size-5" aria-hidden="true" />
          </span>
          <div>
            {exampleOpen && (
              <p className="text-xs font-medium text-muted-foreground">Reminder preview</p>
            )}
            <p className="font-semibold">A little time for {language}?</p>
            <p className="text-sm text-muted-foreground">One quick contribution is enough.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onStart && (
            <Button
              type="button"
              size="sm"
              className="min-h-11 px-3"
              onClick={() => {
                dismiss();
                onStart();
              }}
            >
              Do a quick task
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="min-h-11 px-3"
            onClick={dismiss}
          >
            Not now
          </Button>
        </div>
      </aside>,
      document.body
    );

  const announce = (
    <span role="status" className="sr-only">
      {cue ? 'Changa reminder for ' + language : ''}
    </span>
  );
  if (cueOnly)
    return (
      <>
        {announce}
        {cue}
      </>
    );
  return (
    <>
      <Dialog
        open={settingsOpen}
        onOpenChange={(open) => {
          setSettingsOpen(open);
          setDraft(null);
          setError('');
          if (open) {
            setExampleOpen(false);
            setShownOccurrence(undefined);
          }
        }}
      >
        <DialogTrigger asChild>
          <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0 gap-2">
            <Bell className="size-4" aria-hidden="true" />
            Reminder
            {saved && (
              <span className="size-1.5 rounded-full bg-primary" aria-label="Reminder is on" />
            )}
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-sm">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle>Weekly reminder</DialogTitle>
            <DialogDescription>
              Pick a time for a quick {language} contribution. Off until you turn it on.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">
                Day
                <select
                  value={reminder.day}
                  onChange={(event) => setDraft({ ...reminder, day: Number(event.target.value) })}
                  className="min-h-11 min-w-0 rounded-lg border border-input bg-background px-2"
                >
                  {days.map((label, value) => (
                    <option value={value} key={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid min-w-0 gap-1.5 text-sm font-medium">
                {saved ? 'Time' : 'Your local time'}
                <input
                  type="time"
                  required
                  value={reminder.time}
                  onChange={(event) => setDraft({ ...reminder, time: event.target.value })}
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
                {saved ? 'Save changes' : 'Turn on reminder'}
              </Button>
              {saved && (
                <Button className="min-h-11" type="button" variant="ghost" onClick={turnOff}>
                  Turn off
                </Button>
              )}
            </div>
          </form>
          <p className="text-sm text-muted-foreground">
            {saved ? 'On · ' + saved.zone.replaceAll('_', ' ') + '. ' : ''}
            One nudge a week in Changa. No push notifications.
          </p>
          {preview && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 justify-self-start px-0"
              onClick={() => {
                setSettingsOpen(false);
                setExampleOpen(true);
              }}
            >
              Preview the pop-up
            </Button>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
      <span role="status" className="sr-only">
        {notice}
      </span>
      {announce}
      {cue}
    </>
  );
}

export default function WorkshopReminder(props: WorkshopReminderProps) {
  return <ReminderCard key={JSON.stringify([props.language, props.scope])} {...props} />;
}
