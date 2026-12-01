'use client';

import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChangaQueryBoundary } from './ChangaPilotView';

function ratio(part: number, total: number, label: string) {
  if (total === 0) return 'No eligible sessions or contributors yet';
  return `${part} of ${total} ${label} (${Math.round((part / total) * 100)}%)`;
}

function Report({ accountId }: { accountId: string }) {
  const data = useQuery(api.changa.pilotTelemetry.getPilotReport, { expectedClerkId: accountId });
  if (!data) return <p role="status">Loading pilot results…</p>;
  const metrics = [
    ['First-time contributors', data.firstContributors],
    [
      'Contribution sessions',
      `${data.submittingSessions} submitted · ${data.openedSessions} opened`,
    ],
    [
      'Second contribution in the same session',
      ratio(data.secondTaskSessions, data.submittingSessions, 'contributing sessions'),
    ],
    [
      'Task interactions',
      `${data.starts} started · ${data.skips} skipped · ${data.submissions} submitted`,
    ],
    [
      'Average review turnaround',
      data.averageReviewMs === null
        ? 'No completed review rounds yet'
        : `${(data.averageReviewMs / 3_600_000).toFixed(1)} hours across ${data.reviewedRounds} completed review rounds`,
    ],
    [
      'Contributed again within 7 days',
      ratio(data.daySevenReturned, data.daySevenEligible, 'first-time contributors'),
    ],
  ];
  return (
    <Card className="gap-3 p-5">
      <h2 className="font-display text-lg font-semibold">Pilot results</h2>
      <p className="text-sm text-muted-foreground">
        Last {data.windowDays} UTC days. The return rate uses contributors with a full week of
        follow-up.
      </p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-sm tabular-nums text-muted-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function ChangaPilotReport({ accountId }: { accountId: string }) {
  return (
    <ChangaQueryBoundary
      fallback={(retry) => (
        <Card className="gap-2 p-4">
          <p role="alert">Pilot results could not load.</p>
          <Button variant="outline" onClick={retry}>
            Retry results
          </Button>
        </Card>
      )}
    >
      <Report accountId={accountId} />
    </ChangaQueryBoundary>
  );
}
