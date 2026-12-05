'use client';

import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChangaQueryBoundary, changaLanguageName } from './ChangaPilotView';

function AcceptedProgress({ accountId, language }: { accountId: string; language: string }) {
  const stats = useQuery(api.changa.stats.getUserContributionStats, { expectedClerkId: accountId });
  if (!stats) return null;
  const count = stats.acceptedByLanguage?.[language] ?? 0;
  const name = changaLanguageName(language);
  const nextGoal = [1, 5, 20, 50, 100].find((goal) => goal > count);

  return (
    <Card className="gap-2 p-4">
      <h2 className="font-display font-semibold">Your contribution to {name}</h2>
      <p className="text-sm tabular-nums">
        {count} {name} {count === 1 ? 'contribution' : 'contributions'} accepted after review
      </p>
      {nextGoal && (
        <progress
          aria-label={'Accepted contributions toward your next milestone'}
          value={count}
          max={nextGoal}
          className="h-2.5 w-full overflow-hidden rounded-full accent-primary"
        />
      )}
      {nextGoal && (
        <p className="text-sm text-muted-foreground">
          {nextGoal === 1
            ? 'Your first accepted contribution will appear here.'
            : `Next milestone: ${nextGoal} accepted contributions.`}
        </p>
      )}
    </Card>
  );
}

function ReviewUpdates({ accountId }: { accountId: string }) {
  const updates = useQuery(api.changa.notifications.listMyReviewUpdates, {
    expectedClerkId: accountId,
  });
  const markRead = useMutation(api.notifications.mutations.markAsRead);
  if (!updates?.length) return null;

  return (
    <Card className="gap-3 p-4">
      <h2 className="font-display font-semibold">Review updates</h2>
      <ul className="space-y-3">
        {updates.map((update) => (
          <li key={update.id} className="space-y-1">
            <p className="text-sm font-medium">{update.title}</p>
            <p className="text-sm text-muted-foreground">{update.message}</p>
            <div className="flex flex-wrap gap-2">
              {update.correctionSubmissionId && (
                <Button asChild size="sm">
                  <Link
                    href={`/dashboard/add-contribution?correctionSubmissionId=${encodeURIComponent(update.correctionSubmissionId)}`}
                    onClick={() => {
                      void markRead({ notificationId: update.id }).catch(() => undefined);
                    }}
                  >
                    Open requested fix
                  </Link>
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  void markRead({ notificationId: update.id }).catch(() => undefined);
                }}
              >
                Dismiss update
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ChangaReviewUpdates({ accountId }: { accountId: string }) {
  return (
    <ChangaQueryBoundary fallback={() => null}>
      <ReviewUpdates accountId={accountId} />
    </ChangaQueryBoundary>
  );
}

function CampaignOutcome({
  accountId,
  campaignId,
  title,
}: {
  accountId: string;
  campaignId: Id<'changaCampaigns'>;
  title: string;
}) {
  const outcome = useQuery(api.changa.campaigns.getCampaignOutcome, {
    expectedClerkId: accountId,
    campaignId,
  });
  if (!outcome) return null;
  return (
    <Card className="gap-2 p-4">
      <h3 className="font-display font-semibold">{title}</h3>
      <p className="text-sm">
        The community made {outcome.contributionCount} contributions. {outcome.acceptedCount} were
        accepted after review.
      </p>
      {outcome.myAcceptedCount > 0 && (
        <p className="text-sm font-medium">
          {outcome.myAcceptedCount} of those were yours. Thank you.
        </p>
      )}
      {outcome.awaitingReview > 0 && (
        <p className="text-sm text-muted-foreground">
          {outcome.awaitingReview} still in review or awaiting a fix.
        </p>
      )}
    </Card>
  );
}

function RecentOutcomes({ accountId, language }: { accountId: string; language: string }) {
  const campaigns = useQuery(api.changa.campaigns.listRecentCampaignOutcomes, {
    expectedClerkId: accountId,
    languageCode: language,
  });
  if (!campaigns?.length) return null;
  return (
    <section className="space-y-2" aria-label="Recent challenge results">
      <h2 className="font-display text-lg font-semibold">Recent challenge results</h2>
      {campaigns.map(({ _id, title }) => (
        <ChangaQueryBoundary key={_id} fallback={() => null}>
          <CampaignOutcome accountId={accountId} campaignId={_id} title={title} />
        </ChangaQueryBoundary>
      ))}
    </section>
  );
}

export function ChangaRecognition({
  accountId,
  language,
}: {
  accountId: string;
  language: string;
}) {
  return (
    <div className="space-y-3">
      <ChangaReviewUpdates accountId={accountId} />
      <ChangaQueryBoundary fallback={() => null}>
        <AcceptedProgress accountId={accountId} language={language} />
      </ChangaQueryBoundary>
      <ChangaQueryBoundary fallback={() => null}>
        <RecentOutcomes accountId={accountId} language={language} />
      </ChangaQueryBoundary>
    </div>
  );
}
