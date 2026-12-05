'use client';

import { BarChart3, LockKeyhole, UsersRound } from 'lucide-react';
import { useId } from 'react';

const weekdays = [
  ['M', 'Monday'],
  ['T', 'Tuesday'],
  ['W', 'Wednesday'],
  ['T', 'Thursday'],
  ['F', 'Friday'],
  ['S', 'Saturday'],
  ['S', 'Sunday'],
] as const;

type ExamplePeer = {
  alias: string;
  initials: string;
  completed: readonly [number, number, number, number, number, number, number];
};

const peopleByLanguage = {
  Kikuyu: [
    { alias: 'Kĩrĩma', initials: 'KĨ', completed: [0, 1, 2, 0, 3, 1, 0] },
    { alias: 'Rũĩ', initials: 'RŨ', completed: [1, 0, 1, 2, 0, 0, 2] },
    { alias: 'Mũti', initials: 'MŨ', completed: [0, 0, 1, 1, 0, 3, 1] },
  ],
  Kiswahili: [
    { alias: 'Jua', initials: 'JU', completed: [1, 2, 0, 0, 3, 0, 2] },
    { alias: 'Nuru', initials: 'NU', completed: [0, 1, 3, 0, 1, 2, 0] },
    { alias: 'Pori', initials: 'PO', completed: [2, 0, 0, 1, 0, 1, 2] },
  ],
} as const satisfies Record<string, readonly ExamplePeer[]>;

const levels = [
  'bg-muted/70 text-muted-foreground',
  'bg-primary/15 text-foreground',
  'bg-primary/30 text-foreground',
  'bg-primary text-primary-foreground',
] as const;

export default function WorkshopChallengePeers({ language }: { language: string }) {
  const sectionId = useId();
  // These fixtures are intentionally not read from the contributor's device or any account.
  const normalizedLanguage = language.trim().toLowerCase();
  const sampleLanguage =
    normalizedLanguage === 'kikuyu' || normalizedLanguage === 'ki'
      ? 'Kikuyu'
      : normalizedLanguage === 'kiswahili' ||
          normalizedLanguage === 'swahili' ||
          normalizedLanguage === 'sw'
        ? 'Kiswahili'
        : undefined;
  const people = sampleLanguage ? peopleByLanguage[sampleLanguage] : [];
  const completed = people.reduce(
    (total, peer) => total + peer.completed.reduce<number>((sum, count) => sum + count, 0),
    0
  );

  return (
    <section
      aria-labelledby={sectionId}
      className="min-w-0 rounded-3xl border border-border/80 bg-card p-4 text-card-foreground shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary-ink">
            <UsersRound size={19} aria-hidden="true" />
          </span>
          <div>
            <h3 id={sectionId} className="text-base font-semibold sm:text-lg">
              People in this challenge
            </h3>
            <p className="text-sm text-muted-foreground">
              {sampleLanguage ?? language} · Example week
            </p>
          </div>
        </div>
        <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">
          Sample data
        </span>
      </div>

      {people.length > 0 ? (
        <>
          <p className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-medium">
            <BarChart3 size={16} className="text-primary-ink" aria-hidden="true" />
            {people.length} sample peers · {completed} example tasks completed
          </p>
          <table className="mt-2 w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-1 sm:border-spacing-x-1">
            <caption className="sr-only">
              Daily completed example tasks for sample {sampleLanguage} challenge peers
            </caption>
            <colgroup>
              <col className="w-[32%] sm:w-[35%]" />
              <col span={7} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="text-left text-xs font-medium text-muted-foreground">
                  Sample alias
                </th>
                {weekdays.map(([short, day]) => (
                  <th
                    key={day}
                    scope="col"
                    className="text-center text-[0.7rem] font-medium text-muted-foreground"
                  >
                    <span aria-hidden="true">{short}</span>
                    <span className="sr-only">{day}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map((peer) => (
                <tr key={peer.alias}>
                  <th scope="row" className="pr-1 text-left text-xs font-medium sm:text-sm">
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="hidden size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-[0.625rem] font-semibold text-primary-ink sm:grid"
                      >
                        {peer.initials}
                      </span>
                      <span>{peer.alias}</span>
                    </span>
                  </th>
                  {peer.completed.map((count, index) => (
                    <td key={weekdays[index][1]} aria-label={`${count} completed`}>
                      <span
                        aria-hidden="true"
                        className={`grid h-7 place-items-center rounded-md text-[0.7rem] font-medium tabular-nums sm:h-8 ${levels[count]}`}
                      >
                        {count}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">No example peers for this language.</p>
      )}
      <p className="mt-3 flex items-start gap-2 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        <LockKeyhole size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>Illustrative aliases and counts only. No real contributor activity is shared.</span>
      </p>
    </section>
  );
}
