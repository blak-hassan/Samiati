'use client';

import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { api } from '../../../convex/_generated/api';
import { changaCampaignTaskLabel } from '@/lib/changa';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { ChangaQueryBoundary, changaLanguageName } from './ChangaPilotView';

export type ListedCampaign = FunctionReturnType<
  typeof api.changa.campaigns.listActiveCampaigns
>[number];

export function ChangaCampaignCard({
  campaign,
  accountId,
  canWrite,
  onOpen,
}: {
  campaign: ListedCampaign;
  accountId: string;
  canWrite: boolean;
  onOpen: () => void;
}) {
  return (
    <Card className="gap-3 rounded-2xl p-5 shadow-none">
      <div className="space-y-1">
        <h3 className="font-display text-lg font-semibold">{campaign.title}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{campaign.description}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {campaign.languageCode && (
          <Badge variant="secondary">{changaLanguageName(campaign.languageCode)}</Badge>
        )}
        {campaign.taskTypes.map((type) => (
          <Badge key={type} variant="outline">
            {changaCampaignTaskLabel(type)}
          </Badge>
        ))}
      </div>
      <ChangaQueryBoundary
        fallback={(retry) => (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-muted-foreground">
              Campaign progress is unavailable.
            </p>
            <Button variant="outline" className="min-h-11" onClick={retry}>
              Retry progress
            </Button>
          </div>
        )}
      >
        <CampaignProgress
          campaign={campaign}
          accountId={accountId}
          canWrite={canWrite}
          onOpen={onOpen}
        />
      </ChangaQueryBoundary>
    </Card>
  );
}

function CampaignProgress({
  campaign,
  accountId,
  canWrite,
  onOpen,
}: {
  campaign: ListedCampaign;
  accountId: string;
  canWrite: boolean;
  onOpen: () => void;
}) {
  const progress = useQuery(api.changa.campaigns.getCampaignProgress, {
    expectedClerkId: accountId,
    campaignId: campaign._id,
  });
  if (!progress)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading campaign progress…
      </p>
    );

  const { acceptedCount, goalContributionCount, goalCount, allocationOpen, allocationReason } =
    progress;
  const percent = Math.min(100, Math.round((goalContributionCount / goalCount) * 100));
  const closedLabel = !canWrite
    ? 'New contributions are paused.'
    : allocationReason === 'goal_reached'
      ? goalContributionCount >= goalCount
        ? 'The collection goal has been reached.'
        : 'All available places are reserved.'
      : 'This campaign is currently closed.';
  return (
    <div className="mt-auto space-y-2">
      <Progress value={percent} aria-label={`Collection progress for ${campaign.title}`} />
      <p className="text-sm">
        {goalContributionCount} / {goalCount} toward the collection goal
      </p>
      <p className="text-sm text-muted-foreground">{acceptedCount} accepted after review</p>
      {progress.myAcceptedCount > 0 && (
        <p className="text-sm font-medium">
          {progress.myAcceptedCount} of those were yours. Thank you.
        </p>
      )}
      {canWrite && allocationOpen ? (
        <Button variant="outline" className="min-h-11" onClick={onOpen}>
          Browse campaign tasks
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{closedLabel}</p>
      )}
    </div>
  );
}
