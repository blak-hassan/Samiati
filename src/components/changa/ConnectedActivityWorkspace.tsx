'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import {
  readChangaLanguage,
  rememberChangaLanguage,
  readChangaLanguages,
  rememberChangaLanguages,
} from '@/lib/changaLanguagePreference';
import { changaLanguageName, ChangaQueryBoundary } from './ChangaPilotView';
import ChangaLanguageEnrollment from './ChangaLanguageEnrollment';
import ChangaProgressHeatmap from './ChangaProgressHeatmap';
import WorkshopActivityBoard, { type WorkshopActivityEvent } from './WorkshopActivityBoard';
import WorkshopReminder from './WorkshopReminder';
import { ConnectedCampaignPeers } from './ConnectedCampaignPeers';

type ActivityRow = {
  _id: Id<'changaSubmissions'>;
  taskId: Id<'changaTasks'>;
  status: string;
  languageCode: string;
  submittedAt?: number;
  updatedAt: number;
  correctionSuccessorId?: Id<'changaSubmissions'>;
};

const displayedStatus: ReadonlyMap<string, WorkshopActivityEvent['status']> = new Map([
  ['submitted', 'In review'],
  ['in_validation', 'In review'],
  ['validated', 'Accepted'],
  ['curated', 'Accepted'],
  ['needs_fix', 'Needs a fix'],
  ['draft', 'Draft'],
]);

export function boardEvents(rows: ActivityRow[], language: string): WorkshopActivityEvent[] {
  const events: WorkshopActivityEvent[] = [];
  for (const row of rows) {
    if (row.languageCode !== language || row.correctionSuccessorId) continue;
    const status = displayedStatus.get(row.status);
    if (!status) continue;
    events.push({
      id: row._id,
      language: changaLanguageName(row.languageCode),
      status,
      at: status === 'Draft' ? row.updatedAt : row.submittedAt,
    });
  }
  return events;
}

export default function ConnectedActivityWorkspace({
  accountId,
  rows,
  loading,
  hasMore,
  onLanguage,
}: {
  accountId: string;
  rows: ActivityRow[];
  loading: boolean;
  hasMore: boolean;
  onLanguage: (language: string) => void;
}) {
  const router = useRouter();
  const showPeers = process.env.NEXT_PUBLIC_SAMIATI_CHANGA_PEER_ACTIVITY === '1';
  const requested = useSearchParams().get('language');
  const access = useQuery(api.changa.tasks.getPilotAccess, { expectedClerkId: accountId });
  const [choice, setChoice] = useState(() => requested ?? readChangaLanguage(accountId));
  const [storedLanguages, setStoredLanguages] = useState(() => readChangaLanguages(accountId));
  const [challenge, setChallenge] = useState<Id<'changaCampaigns'>>();
  const languages = access?.status === 'ready' ? access.languages : [];
  const language = languages.find((value) => value === choice) ?? languages[0];
  const savedLanguages = languages.filter(
    (item) => item === language || storedLanguages.includes(item)
  );
  const label = changaLanguageName(language ?? '');
  const canWrite = access?.status === 'ready' && access.canWrite;
  function addLanguage(code: string) {
    if (!languages.some((item) => item === code)) return;
    const next = Array.from(new Set([...savedLanguages, code]));
    setStoredLanguages(next);
    rememberChangaLanguages(accountId, next);
    rememberChangaLanguage(accountId, code);
    setChoice(code);
    setChallenge(undefined);
  }
  const campaigns = useQuery(
    api.changa.campaigns.listActiveCampaigns,
    language ? { expectedClerkId: accountId, languageCode: language, limit: 10 } : 'skip'
  );
  const selected = campaigns?.find(
    (item) => item._id === challenge && item.languageCode === language
  );

  useEffect(() => {
    if (language) onLanguage(language);
  }, [language, onLanguage]);

  if (!access) return <p role="status">Loading contribution languages.</p>;
  if (!language) return null;

  const current = rows.filter((row) => row.languageCode === language && !row.correctionSuccessorId);
  const fix = current.find((row) => row.status === 'needs_fix');
  const draft = current.find((row) => row.status === 'draft');
  const next = fix
    ? {
        label: 'Make a requested fix',
        href: '/dashboard/add-contribution?correctionSubmissionId=' + encodeURIComponent(fix._id),
      }
    : draft
      ? {
          label: 'Resume your draft',
          href: '/dashboard/add-contribution?taskId=' + encodeURIComponent(draft.taskId),
        }
      : {
          label: 'Find a ' + label + ' task',
          href: '/dashboard/changa?language=' + encodeURIComponent(language),
        };

  return (
    <>
      <ChangaQueryBoundary
        key={language}
        fallback={(retry) => (
          <Card className="gap-3 p-4">
            <h2 className="text-lg font-semibold">Progress calendar</h2>
            <p role="status">We could not load your recent accepted progress.</p>
            <Button type="button" variant="outline" onClick={retry}>
              Retry calendar
            </Button>
          </Card>
        )}
      >
        <ConnectedPersonalProgress accountId={accountId} language={language} />
      </ChangaQueryBoundary>
      {canWrite && (
        <Card className="gap-3 p-4">
          <h2 className="text-lg font-semibold">Next up</h2>
          <Button
            type="button"
            className="min-h-11 self-start"
            onClick={() => router.push(next.href)}
          >
            {next.label}
          </Button>
        </Card>
      )}
      <Card className="gap-3 p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-36 flex-1 gap-2 font-semibold">
            Your contribution language
            <select
              className="min-h-11 min-w-0 rounded-xl border bg-background px-3 text-sm"
              value={language}
              onChange={(event) => {
                const value = languages.find((item) => item === event.target.value);
                if (!value) return;
                setChoice(value);
                setChallenge(undefined);
                rememberChangaLanguage(accountId, value);
              }}
            >
              {savedLanguages.map((value) => (
                <option key={value} value={value}>
                  {changaLanguageName(value)}
                </option>
              ))}
            </select>
          </label>
          {process.env.NEXT_PUBLIC_SAMIATI_CHANGA_CONNECTED_REMINDERS === '1' && (
            <WorkshopReminder
              language={label}
              scope={accountId}
              onStart={canWrite ? () => router.push(next.href) : undefined}
            />
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Switch between your active contribution languages, or add another from the catalog.
        </p>
        <ChangaQueryBoundary
          fallback={(retry) => (
            <Button type="button" variant="outline" onClick={retry}>
              Retry language setup
            </Button>
          )}
        >
          <ChangaLanguageEnrollment
            accountId={accountId}
            available={languages}
            canWrite={canWrite}
            addLanguage={addLanguage}
          />
        </ChangaQueryBoundary>
      </Card>
      {!loading && (
        <WorkshopActivityBoard
          language={label}
          events={boardEvents(rows, language)}
          practice={false}
          weeklyGoal={5}
          showHeatmap={false}
        />
      )}
      {hasMore && (
        <p className="text-sm text-muted-foreground">
          Goals and review below use the history loaded so far. Load more for older contributions.
        </p>
      )}
      <Card className="gap-3 p-4">
        <h2 className="text-lg font-semibold">Your challenge circle</h2>
        <p className="text-sm text-muted-foreground">
          {showPeers
            ? 'See progress together without sharing what anyone wrote or recorded.'
            : 'Find available challenges in your contribution language.'}
        </p>
        {!campaigns ? (
          <p role="status">Finding active challenges.</p>
        ) : !campaigns.length ? (
          <p className="text-sm">
            No active challenge in {label} yet. Your individual progress still counts on your own
            board.
          </p>
        ) : (
          <div className="grid gap-2">
            {campaigns.map((item) => (
              <Button
                key={item._id}
                variant={selected?._id === item._id ? 'default' : 'outline'}
                type="button"
                aria-expanded={selected?._id === item._id}
                onClick={() => setChallenge((id) => (id === item._id ? undefined : item._id))}
                className="h-auto min-h-11 justify-start whitespace-normal text-start"
              >
                {item.title}
              </Button>
            ))}
          </div>
        )}
        {selected && (
          <div className="space-y-3">
            {showPeers && (
              <ChangaQueryBoundary
                key={selected._id}
                fallback={(retry) => (
                  <Button variant="outline" onClick={retry}>
                    Retry challenge circle
                  </Button>
                )}
              >
                <ConnectedCampaignPeers accountId={accountId} campaignId={selected._id} />
              </ChangaQueryBoundary>
            )}
            {canWrite && (
              <Button variant="outline" asChild>
                <Link
                  href={
                    '/dashboard/changa?campaignId=' +
                    encodeURIComponent(selected._id) +
                    '&language=' +
                    encodeURIComponent(language)
                  }
                >
                  Open challenge tasks
                </Link>
              </Button>
            )}
          </div>
        )}
      </Card>
    </>
  );
}

function ConnectedPersonalProgress({
  accountId,
  language,
}: {
  accountId: string;
  language: string;
}) {
  const progress = useQuery(api.changa.activity.getMyRecentAcceptedProgress, {
    expectedClerkId: accountId,
    languageCode: language,
  });

  if (!progress) return <p role="status">Loading your progress calendar.</p>;

  return (
    <>
      <ChangaProgressHeatmap personal={progress.dates} friends={[]} personalOnly />
      {!progress.complete && (
        <p className="text-sm text-muted-foreground">
          This calendar shows the most recent activity. Some earlier contributions may be missing.
        </p>
      )}
    </>
  );
}
