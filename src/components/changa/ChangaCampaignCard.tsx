'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Check, Clock, Link2, Share2, Users } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { changaCampaignTaskLabel } from '@/lib/changa';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChangaQueryBoundary, changaLanguageName } from './ChangaPilotView';

export type ListedCampaign = FunctionReturnType<
  typeof api.changa.campaigns.listActiveCampaigns
>[number];

function formatCountdown(endAt: number | null | undefined, now: number): string | null {
  if (!endAt) return null;
  const remaining = endAt - now;
  if (remaining <= 0) return 'Ended';
  const hours = Math.ceil(remaining / 3_600_000);
  if (hours < 24) return `${hours}h left`;
  const days = Math.ceil(remaining / 86_400_000);
  return `${days}d left`;
}

export function ChangaCampaignCard({
  campaign,
  accountId,
  canWrite,
  isManager = false,
  detailed = false,
  onOpen,
  onInspect,
}: {
  campaign: ListedCampaign;
  accountId: string;
  canWrite: boolean;
  isManager?: boolean;
  detailed?: boolean;
  onOpen: () => void;
  onInspect?: () => void;
}) {
  const [renderedAt] = useState(() => Date.now());
  const countdown = formatCountdown(campaign.endAt, renderedAt);

  return (
    <Card className="gap-3 rounded-2xl p-5 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold">{campaign.title}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{campaign.description}</p>
        </div>
        {countdown && (
          <Badge variant="outline" className="shrink-0 gap-1 text-xs">
            <Clock className="size-3" aria-hidden="true" />
            {countdown}
          </Badge>
        )}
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
        {campaign.defaultValidationCount ? (
          <Badge variant="outline">
            {campaign.defaultValidationCount}{' '}
            {campaign.defaultValidationCount === 1 ? 'review' : 'reviews'} to accept
          </Badge>
        ) : null}
      </div>
      <ChangaQueryBoundary
        fallback={(retry) => (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-muted-foreground">
              Challenge progress is unavailable.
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
          isManager={isManager}
          detailed={detailed}
          onOpen={onOpen}
          onInspect={onInspect}
        />
      </ChangaQueryBoundary>
    </Card>
  );
}

function CampaignProgress({
  campaign,
  accountId,
  canWrite,
  isManager,
  detailed,
  onOpen,
  onInspect,
}: {
  campaign: ListedCampaign;
  accountId: string;
  canWrite: boolean;
  isManager: boolean;
  detailed: boolean;
  onOpen: () => void;
  onInspect?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const generateInvite = useMutation(api.changa.invites.generateInviteCode);
  const progress = useQuery(api.changa.campaigns.getCampaignProgress, {
    expectedClerkId: accountId,
    campaignId: campaign._id,
  });

  if (!progress)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading challenge progress…
      </p>
    );

  const {
    acceptedCount,
    goalContributionCount,
    goalCount,
    allocationOpen,
    allocationReason,
    inReviewCount = 0,
    needsFixCount = 0,
    rejectedCount = 0,
    liveReservationCount = 0,
    remainingGoalSlots = Math.max(0, goalCount - goalContributionCount),
    taskCount = 0,
    endAt,
  } = progress;

  const acceptedPercent = Math.min(100, Math.round((acceptedCount / goalCount) * 100));
  const pendingReviewTotal = inReviewCount + needsFixCount;
  const pendingPercent = Math.min(
    100 - acceptedPercent,
    Math.round((pendingReviewTotal / goalCount) * 100)
  );
  const remainingAccepted = Math.max(0, goalCount - acceptedCount);
  const asOf = progress.asOf;
  const daysLeft =
    endAt && asOf && endAt > asOf ? Math.max(1, Math.ceil((endAt - asOf) / 86_400_000)) : null;
  const dailyPaceNeeded =
    daysLeft && remainingAccepted > 0 ? Math.ceil(remainingAccepted / daysLeft) : null;

  const closedLabel = !canWrite
    ? 'New contributions are paused.'
    : allocationReason === 'goal_reached'
      ? acceptedCount >= goalCount
        ? 'The accepted goal has been reached.'
        : goalContributionCount >= goalCount
          ? 'The collection goal has been reached.'
          : 'All available places are reserved.'
      : 'This challenge is currently closed.';

  const buildShareUrl = (code?: string | null) => {
    const params = new URLSearchParams();
    params.set('campaignId', campaign._id);
    if (campaign.languageCode) params.set('language', campaign.languageCode);
    if (code) params.set('ref', code);
    const path = `/dashboard/changa-campaigns?${params.toString()}`;
    return typeof window !== 'undefined' ? new URL(path, window.location.origin).toString() : path;
  };

  async function ensureInviteCode(channel: string): Promise<string | null> {
    if (inviteCode) return inviteCode;
    setShareBusy(true);
    try {
      const code = await generateInvite({ campaignId: campaign._id, channel });
      setInviteCode(code);
      return code;
    } catch {
      return null;
    } finally {
      setShareBusy(false);
    }
  }

  const copyLink = async () => {
    try {
      const code = await ensureInviteCode('clipboard');
      await navigator.clipboard?.writeText(buildShareUrl(code));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const shareText = `Join the "${campaign.title}" challenge on Samiati! ${acceptedCount}/${goalCount} accepted so far — help us reach the goal in 2 minutes:`;

  const openShareChannel = async (channel: 'whatsapp' | 'sms' | 'x' | 'native') => {
    const code = await ensureInviteCode(channel);
    const url = buildShareUrl(code);
    const fullMessage = `${shareText} ${url}`;
    if (
      channel === 'native' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({ title: campaign.title, text: shareText, url });
        return;
      } catch {
        return;
      }
    }
    if (typeof window === 'undefined') return;
    if (channel === 'whatsapp') {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } else if (channel === 'sms') {
      window.location.href = `sms:?body=${encodeURIComponent(fullMessage)}`;
    } else if (channel === 'x') {
      window.open(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(url)}`,
        '_blank',
        'noopener,noreferrer'
      );
    }
  };

  return (
    <div className="mt-auto space-y-2.5">
      {/* Stacked progress bar: Accepted (primary) + In Review / Needs Fix (amber/muted) */}
      <div className="space-y-1">
        <div
          role="progressbar"
          aria-label={`Accepted progress for ${campaign.title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={acceptedPercent}
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${acceptedPercent}%` }}
          />
          {pendingPercent > 0 && (
            <div
              className="h-full bg-amber-400/80 transition-all dark:bg-amber-500/70"
              style={{ width: `${pendingPercent}%` }}
            />
          )}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <p className="font-medium tabular-nums">
            {acceptedCount} / {goalCount} accepted ({acceptedPercent}%)
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {goalContributionCount} / {goalCount} submitted
          </p>
        </div>
      </div>

      {/* Live pipeline & momentum badges */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
        {inReviewCount > 0 && <span>{inReviewCount} awaiting review</span>}
        {needsFixCount > 0 && <span>{needsFixCount} needs fix</span>}
        {liveReservationCount > 0 && (
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <Users className="size-3" aria-hidden="true" />
            {liveReservationCount} active now
          </span>
        )}
        {allocationOpen && <span>{remainingGoalSlots} slots open</span>}
      </div>

      {progress.myAcceptedCount > 0 && (
        <p className="text-sm font-medium">
          {progress.myAcceptedCount} of those were yours. Thank you.
        </p>
      )}

      {/* Manager health strip */}
      {isManager && (
        <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-foreground">
            <span>Challenge health</span>
            <span>
              {taskCount} {taskCount === 1 ? 'prompt' : 'prompts'} stocked
            </span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
            <span>{rejectedCount} not accepted</span>
            {dailyPaceNeeded && <span>Need ~{dailyPaceNeeded} accepted/day to hit deadline</span>}
            {inReviewCount >= 25 && (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Review queue building ({inReviewCount})
              </span>
            )}
          </div>
          {detailed && (
            <div className="pt-1">
              <Link href="/dashboard/changa-admin" className="underline">
                Manage prompts, reviewers & Maktaba release
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {canWrite && allocationOpen ? (
          <Button variant="default" className="min-h-11" onClick={onOpen}>
            Join challenge
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{closedLabel}</p>
        )}
        {inReviewCount > 0 && campaign.languageCode && (
          <Button asChild variant="outline" size="sm" className="min-h-11">
            <Link
              href={`/dashboard/validate?language=${encodeURIComponent(campaign.languageCode)}&campaignId=${encodeURIComponent(campaign._id)}`}
            >
              Review ({inReviewCount})
            </Link>
          </Button>
        )}
        {onInspect && (
          <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={onInspect}>
            View overview
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 text-muted-foreground"
          onClick={() => setShareOpen((open) => !open)}
          aria-expanded={shareOpen}
          aria-label={`Invite people to ${campaign.title}`}
        >
          <Share2 className="size-4" aria-hidden="true" /> Invite
        </Button>
      </div>

      {shareOpen && (
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs">
          <p className="font-medium text-foreground">Invite speakers to this challenge</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              disabled={shareBusy}
              onClick={() => void openShareChannel('whatsapp')}
            >
              WhatsApp
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              disabled={shareBusy}
              onClick={() => void openShareChannel('sms')}
            >
              SMS
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              disabled={shareBusy}
              onClick={() => void openShareChannel('x')}
            >
              X
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              disabled={shareBusy}
              onClick={() => void copyLink()}
              aria-label={`Copy invite link for ${campaign.title}`}
            >
              {copied ? (
                <>
                  <Check className="size-3.5" aria-hidden="true" /> Link copied
                </>
              ) : (
                <>
                  <Link2 className="size-3.5" aria-hidden="true" /> Copy invite link
                </>
              )}
            </Button>
          </div>
          {detailed && <InviteStatsNote campaignId={campaign._id} />}
        </div>
      )}
    </div>
  );
}

function InviteStatsNote({ campaignId }: { campaignId: ListedCampaign['_id'] }) {
  const stats = useQuery(api.changa.invites.getChallengeInviteStats, { campaignId });
  if (!stats) return null;
  if (stats.totalChallengeClicks === 0 && stats.myClicks === 0) return null;
  return (
    <p className="text-muted-foreground tabular-nums">
      Your invite clicks: {stats.myClicks} · Total challenge invite clicks:{' '}
      {stats.totalChallengeClicks} ({stats.totalChallengeConversions} joined & contributed)
    </p>
  );
}
