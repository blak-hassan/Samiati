'use client';

import { useId, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Bell, CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const days = [
  { label: 'Sunday', code: 'SU' },
  { label: 'Monday', code: 'MO' },
  { label: 'Tuesday', code: 'TU' },
  { label: 'Wednesday', code: 'WE' },
  { label: 'Thursday', code: 'TH' },
  { label: 'Friday', code: 'FR' },
  { label: 'Saturday', code: 'SA' },
] as const;

type Reminder = { day: number; time: string };
const defaultReminder: Reminder = { day: 6, time: '10:00' };
const changeEvent = 'samiati:changa:workshop-reminder:changed';

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener('storage', notify);
  };
}

function validReminder(value: unknown): value is Reminder {
  if (!value || typeof value !== 'object') return false;
  const { day, time } = value as Partial<Reminder>;
  return (
    typeof day === 'number' &&
    Number.isInteger(day) &&
    day >= 0 &&
    day < days.length &&
    typeof time === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  );
}

export function makeWorkshopCalendar(reminder: Reminder, now: Date, uid: string): string {
  if (!validReminder(reminder) || Number.isNaN(now.valueOf()) || !/^[a-zA-Z0-9-]+$/.test(uid)) {
    throw new Error('Invalid workshop reminder');
  }
  const start = new Date(now);
  const [hours, minutes] = reminder.time.split(':').map(Number);
  start.setDate(now.getDate() + ((reminder.day - now.getDay() + 7) % 7));
  start.setHours(hours, minutes, 0, 0);
  if (start <= now) start.setDate(start.getDate() + 7);
  // Keep DTSTART floating so a weekly reminder retains its wall-clock time.
  const pad = (value: number) => String(value).padStart(2, '0');
  const visualDate = [start.getFullYear(), pad(start.getMonth() + 1), pad(start.getDate())].join(
    ''
  );
  const scheduledStart = visualDate + 'T' + reminder.time.replace(':', '') + '00';
  const timestamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Samiati//Changa Workshop//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + uid + '@samiati.com',
    'DTSTAMP:' + timestamp,
    'DTSTART:' + scheduledStart,
    'DURATION:PT15M',
    'RRULE:FREQ=WEEKLY;BYDAY=' + days[reminder.day].code,
    'SUMMARY:Changa workshop',
    'DESCRIPTION:Set aside 15 minutes for your Changa contribution.',
    'URL:https://samiati.com/dashboard/changa-activity',
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Time for your Changa workshop',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

function storedReminder(raw: string | null): Reminder | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return validReminder(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function ReminderCard({ language }: { language: string }) {
  const key = 'samiati:changa:workshop-reminder:' + language.trim().toLowerCase();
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
      () => null
    )
  );
  const [draft, setDraft] = useState<Reminder | null>(null);
  const reminder = draft ?? saved ?? defaultReminder;
  const id = useId();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const isSaved = saved?.day === reminder.day && saved?.time === reminder.time;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validReminder(reminder)) {
      setError('Choose a weekday and a valid local time.');
      return;
    }
    setError('');
    try {
      window.localStorage.setItem(key, JSON.stringify(reminder));
      window.dispatchEvent(new Event(changeEvent));
      setDraft(null);
      setNotice('Preference saved in this browser. No notification has been scheduled.');
    } catch {
      setError('This browser couldn’t save your reminder preference.');
    }
  }

  function turnOff() {
    setError('');
    try {
      window.localStorage.removeItem(key);
      window.dispatchEvent(new Event(changeEvent));
      setDraft(null);
      setNotice(
        'Preference removed. Delete any imported event in your calendar to stop its alerts.'
      );
    } catch {
      setError('This browser couldn’t remove your reminder preference.');
    }
  }

  function exportCalendar() {
    if (!saved || !isSaved) return;
    setError('');
    try {
      const uid = crypto.randomUUID();
      const blob = new Blob([makeWorkshopCalendar(saved, new Date(), uid)], {
        type: 'text/calendar;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const download = document.createElement('a');
      download.href = url;
      download.download = 'changa-workshop.ics';
      document.body.append(download);
      download.click();
      download.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        'Calendar file downloaded. Import it and check that alerts are enabled in your calendar.'
      );
    } catch {
      setError('This browser couldn’t download your calendar file.');
    }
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
              Workshop reminder
            </h2>
            <p className="text-sm text-muted-foreground">
              Pick a weekly time to spend 15 minutes on Changa. This is off until you save a time.
            </p>
          </div>
        </div>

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
                {days.map(({ label }, value) => (
                  <option value={value} key={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Your local time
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
              Save reminder preference
            </Button>
            {saved && (
              <>
                <Button
                  className="min-h-11"
                  type="button"
                  variant="outline"
                  onClick={exportCalendar}
                  disabled={!isSaved}
                >
                  <CalendarDays aria-hidden="true" />
                  Download calendar file
                </Button>
                <Button className="min-h-11" type="button" variant="ghost" onClick={turnOff}>
                  Turn off
                </Button>
              </>
            )}
          </div>
        </form>
        <p className="text-xs text-muted-foreground">
          {saved ? 'Preference on in this browser.' : 'Preference off.'} Samiati does not send a
          notification. For alerts, import the file into your calendar. If you change or turn off
          the reminder, remove the old event from your calendar.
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

export default function WorkshopReminder({ language }: { language: string }) {
  return <ReminderCard key={language} language={language} />;
}
