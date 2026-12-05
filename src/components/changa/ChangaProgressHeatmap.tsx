'use client';

import { useId, useState } from 'react';

export type HeatmapEntry = { at: number; count?: number };
export type HeatmapFriend = { id: string; displayName: string; days: readonly HeatmapEntry[] };
export type HeatmapChallenge = {
  title: string;
  personal: readonly HeatmapEntry[];
  friends: readonly HeatmapFriend[];
};
export type ChangaHeatmapView = 'Me' | 'Friends' | 'Together';

const personalTones = ['bg-amber-500/20', 'bg-amber-500/40', 'bg-amber-500/65'];
const friendTones = ['bg-teal-600/15', 'bg-teal-600/30', 'bg-teal-600/50'];
const dayLabel = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

function dateKey(date: Date) {
  return [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
}

function indexCounts(entries: readonly HeatmapEntry[], dayKeys: Set<string>, now: number) {
  const counts = new Map<string, number>();
  for (const { at, count = 1 } of entries) {
    if (!Number.isFinite(at) || at > now || !Number.isSafeInteger(count) || count < 1) continue;
    const key = dateKey(new Date(at));
    if (!dayKeys.has(key)) continue;
    counts.set(key, (counts.get(key) ?? 0) + count);
  }
  return counts;
}

const tone = (count: number) => (count === 1 ? 0 : count <= 3 ? 1 : 2);
const activity = (count: number) => `${count} accepted`;

export default function ChangaProgressHeatmap({
  personal,
  friends,
  challenge,
  preview = false,
  personalOnly = false,
  defaultView = 'Me',
}: {
  personal: readonly HeatmapEntry[];
  friends: readonly HeatmapFriend[];
  challenge?: HeatmapChallenge;
  preview?: boolean;
  personalOnly?: boolean;
  defaultView?: ChangaHeatmapView;
}) {
  const scopeId = useId();
  const friendId = useId();
  const [requestedView, setView] = useState<ChangaHeatmapView>(defaultView);
  const view: ChangaHeatmapView = personalOnly ? 'Me' : requestedView;
  const [scope, setScope] = useState<'all' | 'challenge'>(
    !personalOnly && defaultView !== 'Me' && preview && challenge && friends.length === 0
      ? 'challenge'
      : 'all'
  );
  const [scopeWasChosen, setScopeWasChosen] = useState(false);
  const [selectedFriend, setSelectedFriend] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const activeChallenge = scope === 'challenge' ? challenge : undefined;
  // Missing challenge data is not permission to substitute all-activity data.
  const activePersonal = activeChallenge?.personal ?? (scope === 'all' ? personal : []);
  const eligibleFriends = activeChallenge?.friends ?? (scope === 'all' ? friends : []);
  const allowedFriends = [
    ...new Map(eligibleFriends.map((friend) => [friend.id, friend])).values(),
  ];
  const visibleFriends =
    view === 'Me'
      ? []
      : allowedFriends.filter((friend) => !selectedFriend || friend.id === selectedFriend);
  const now = new Date();
  const days = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(now);
    // Local noon retains the intended calendar day even when clocks change.
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (27 - index));
    return { date, key: dateKey(date) };
  });
  const dayKeys = new Set(days.map((day) => day.key));
  const personalCounts =
    view === 'Friends' ? new Map<string, number>() : indexCounts(activePersonal, dayKeys, +now);
  const friendCounts = visibleFriends.map((friend) => ({
    friend,
    counts: indexCounts(friend.days, dayKeys, +now),
  }));
  const countsFor = (key: string) => ({
    own: personalCounts.get(key) ?? 0,
    friendsTotal: friendCounts.reduce((total, { counts }) => total + (counts.get(key) ?? 0), 0),
  });
  const today = days[days.length - 1];
  const selected =
    days.find((day) => day.key === selectedDay) ??
    [...days].reverse().find((day) => {
      const { own, friendsTotal } = countsFor(day.key);
      return own + friendsTotal > 0;
    }) ??
    today;
  const selectedCounts = countsFor(selected.key);
  const totals = days.reduce(
    ({ count, active, shared }, { key }) => {
      const { own, friendsTotal } = countsFor(key);
      return {
        count: count + own + friendsTotal,
        active: active + (own + friendsTotal > 0 ? 1 : 0),
        shared: shared + (own > 0 && friendsTotal > 0 ? 1 : 0),
      };
    },
    { count: 0, active: 0, shared: 0 }
  );
  const hasActivity = totals.active > 0;
  const contributors = friendCounts.flatMap(({ friend, counts }) => {
    const count = counts.get(selected.key) ?? 0;
    return count > 0 ? [{ friend, count }] : [];
  });

  return (
    <section
      aria-label="Changa progress"
      className="space-y-4 rounded-3xl border bg-card p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="font-display text-xl font-semibold">Progress calendar</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Last 28 days · {shortDate.format(days[0].date)} to {shortDate.format(today.date)}
          </p>
        </div>
        {preview && (
          <span className="rounded-full border px-2.5 py-1 text-xs font-medium">
            Practice preview
          </span>
        )}
      </header>
      <div className="grid gap-3">
        {!personalOnly && (
          <div
            role="group"
            aria-label="Whose progress"
            className="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1"
          >
            {(['Me', 'Friends', 'Together'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => {
                  setView(option);
                  setSelectedDay('');
                  if (!scopeWasChosen && preview && challenge && friends.length === 0) {
                    const nextScope = option === 'Me' ? 'all' : 'challenge';
                    setScope(nextScope);
                    if (nextScope !== scope) setSelectedFriend('');
                  }
                }}
                className={`min-h-11 rounded-lg px-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${view === option ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:bg-card/70'}`}
              >
                {option}
              </button>
            ))}
          </div>
        )}
        {(challenge || scope === 'challenge' || (view !== 'Me' && allowedFriends.length > 0)) && (
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {(challenge || scope === 'challenge') && (
              <label htmlFor={scopeId} className="grid min-w-0 gap-1 text-xs font-semibold">
                Activity scope
                <select
                  id={scopeId}
                  value={scope}
                  onChange={(event) => {
                    setScopeWasChosen(true);
                    setScope(event.target.value === 'challenge' ? 'challenge' : 'all');
                    setSelectedFriend('');
                    setSelectedDay('');
                  }}
                  className="min-h-11 min-w-0 rounded-xl border bg-background px-2.5 text-sm font-medium"
                >
                  <option value="all">All activity</option>
                  <option value="challenge">
                    {challenge
                      ? 'Shared challenge: ' + challenge.title + (preview ? ' (example)' : '')
                      : 'Shared challenge unavailable'}
                  </option>
                </select>
              </label>
            )}
            {view !== 'Me' && allowedFriends.length > 0 && (
              <label htmlFor={friendId} className="grid min-w-0 gap-1 text-xs font-semibold">
                Show friends
                <select
                  id={friendId}
                  value={selectedFriend}
                  onChange={(event) => {
                    setSelectedFriend(event.target.value);
                    setSelectedDay('');
                  }}
                  className="min-h-11 min-w-0 rounded-xl border bg-background px-2.5 text-sm font-medium"
                >
                  <option value="">All sharing friends</option>
                  {selectedFriend && !allowedFriends.some(({ id }) => id === selectedFriend) && (
                    <option value={selectedFriend}>Friend no longer sharing</option>
                  )}
                  {allowedFriends.map(({ id, displayName }) => (
                    <option key={id} value={id}>
                      {displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-xl border bg-background px-3 py-2 text-sm tabular-nums">
        <strong>{activity(totals.count)} in 28 days</strong>
        <span className="text-muted-foreground">
          {view === 'Together'
            ? `${totals.shared} shared ${totals.shared === 1 ? 'day' : 'days'}`
            : `${totals.active} active ${totals.active === 1 ? 'day' : 'days'}`}
        </span>
      </div>
      <ul
        aria-label="Calendar key"
        className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
      >
        {view !== 'Friends' && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded bg-amber-500/60" /> You
          </li>
        )}
        {view !== 'Me' && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded bg-teal-600/40" /> Friends
          </li>
        )}
        {view === 'Together' && (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="rounded border border-teal-600 bg-amber-500/50 px-0.5 text-foreground"
            >
              ✦
            </span>{' '}
            Both
          </li>
        )}
        <li>Stronger color: 1, 2–3, or 4+ accepted</li>
      </ul>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {days.slice(0, 7).map(({ date, key }) => (
          <span key={key} aria-hidden className="text-center text-xs text-muted-foreground">
            {weekday.format(date)}
          </span>
        ))}
        {days.map(({ date, key }) => {
          const { own, friendsTotal } = countsFor(key);
          const mixed = own > 0 && friendsTotal > 0;
          const tint = own
            ? personalTones[tone(own + friendsTotal)]
            : friendsTotal
              ? friendTones[tone(friendsTotal)]
              : 'bg-muted/50';
          const color = mixed ? 'border-teal-600 dark:border-teal-400' : 'border-transparent';
          const label = [
            dayLabel.format(date),
            view !== 'Friends' ? `you: ${activity(own)}` : '',
            view !== 'Me' ? `friends: ${activity(friendsTotal)}` : '',
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <button
              type="button"
              key={key}
              aria-label={label}
              aria-current={key === today.key ? 'date' : undefined}
              aria-pressed={key === selected.key}
              onClick={() => setSelectedDay(key)}
              className={`flex min-h-11 min-w-0 items-center justify-center gap-0.5 rounded-lg border text-xs font-semibold tabular-nums text-foreground hover:outline-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ${tint} ${color} ${key === selected.key ? 'ring-1 ring-foreground ring-offset-1 ring-offset-background' : ''}`}
            >
              {date.getDate()}
              {mixed && <span aria-hidden>✦</span>}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="space-y-2 rounded-xl border bg-background p-3 sm:p-4">
        <h3 className="text-sm font-semibold">Who contributed</h3>
        <p className="text-xs text-muted-foreground">{dayLabel.format(selected.date)}</p>
        {view !== 'Friends' && (
          <p className="flex justify-between gap-2 text-sm">
            <span>You</span>
            <strong className="shrink-0 tabular-nums">{activity(selectedCounts.own)}</strong>
          </p>
        )}
        {view !== 'Me' &&
          (contributors.length ? (
            <ul className="divide-y text-sm" aria-label="Friend activity counts">
              {contributors.map(({ friend, count }) => (
                <li key={friend.id} className="flex justify-between gap-2 py-1.5">
                  <span className="min-w-0 break-words">{friend.displayName}</span>
                  <strong className="shrink-0 tabular-nums">{activity(count)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {visibleFriends.length
                ? 'No accepted contributions from sharing friends on this date.'
                : selectedFriend
                  ? 'This friend is not sharing progress here.'
                  : 'No friends have shared progress in this view.'}
            </p>
          ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Accepted contributions appear on the day they were submitted. Drafts and submissions still
        in review don’t count.
      </p>
      {!hasActivity && view === 'Me' && (
        <p className="text-sm text-muted-foreground">
          No accepted contributions in this scope in the last 28 days.
        </p>
      )}
      {preview && activeChallenge ? (
        <p className="text-xs text-muted-foreground">
          Everyone’s counts in this example challenge, including yours, are fictional. They do not
          reflect activity on this device.
        </p>
      ) : (
        view !== 'Me' && (
          <p className="text-xs text-muted-foreground">
            {preview
              ? 'Friend names and counts are examples. No real activity is shared in this preview.'
              : 'Only friends who share progress appear here. Their submissions remain private.'}
          </p>
        )
      )}
    </section>
  );
}
