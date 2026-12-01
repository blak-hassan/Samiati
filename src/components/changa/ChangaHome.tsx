'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from 'convex/react';
import { ClipboardCheck, Flag, History, Settings } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useNavigation } from '@/hooks/useNavigation';
import { CHANGA_SHENG_DIALECTS } from '@/lib/changa';
import { readChangaLanguage, rememberChangaLanguage } from '@/lib/changaLanguagePreference';
import { useChangaPilotTelemetry } from '@/hooks/useChangaPilotTelemetry';
import { Screen } from '@/types';
import { ChangaCampaignCard } from './ChangaCampaignCard';
import ChangaQuickTaskSession from './ChangaQuickTaskSession';
import { ChangaRecognition } from './ChangaRecognition';
import {
  ChangaPilotHeader,
  ChangaPilotShell,
  ChangaPilotView,
  ChangaQueryBoundary,
  changaLanguageName,
  type ChangaPilotSession,
  type PilotLanguage,
} from './ChangaPilotView';

interface ChangaHomeProps {
  onViewActivity?: () => void;
}

export default function ChangaHome(props: ChangaHomeProps) {
  return (
    <ChangaPilotView title="Changa">
      {(session) => (
        <Suspense
          fallback={
            <p className="p-8" role="status">
              Loading Changa…
            </p>
          }
        >
          <ChangaTasks {...props} {...session} />
        </Suspense>
      )}
    </ChangaPilotView>
  );
}

function ChangaTasks({ access, accountId, onViewActivity }: ChangaPilotSession & ChangaHomeProps) {
  const { navigate } = useNavigation();
  const search = useSearchParams();
  const campaignId = search.get('campaignId');
  const requestedLanguage = search.get('language');
  const [languageChoice, setLanguageChoice] = useState<PilotLanguage>(
    () =>
      access.languages.find((value) => value === readChangaLanguage(accountId)) ??
      access.languages[0]
  );
  const [languageChanged, setLanguageChanged] = useState(false);
  const [dialect, setDialect] = useState('');
  const requested = access.languages.find((value) => value === requestedLanguage);
  const defaultLanguage = requested ?? access.languages[0];
  const browseLanguage =
    (!languageChanged && requested) ||
    access.languages.find((value) => value === languageChoice) ||
    defaultLanguage;
  const telemetry = useChangaPilotTelemetry(accountId);
  useEffect(() => {
    telemetry('workspace_opened');
  }, [telemetry]);
  const campaigns = useQuery(
    api.changa.campaigns.listActiveCampaigns,
    defaultLanguage
      ? {
          expectedClerkId: accountId,
          languageCode: campaignId ? undefined : browseLanguage,
          limit: campaignId ? 100 : 5,
        }
      : 'skip'
  );
  // Only send IDs already returned by this account's campaign lookup to Convex.
  const scopedCampaign = campaignId
    ? campaigns?.find((item) => item._id === campaignId)
    : undefined;
  const campaignProgress = useQuery(
    api.changa.campaigns.getCampaignProgress,
    scopedCampaign ? { expectedClerkId: accountId, campaignId: scopedCampaign._id } : 'skip'
  );
  const scopedLanguage = access.languages.find((value) => value === scopedCampaign?.languageCode);
  const language = campaignId ? scopedLanguage : browseLanguage;
  const campaignClosed = !!campaignProgress && !campaignProgress.allocationOpen;
  const canBrowse = Boolean(language && (!campaignId || campaignProgress));
  const role = useQuery(
    api.changa.reputation.getMyChangaRole,
    language ? { expectedClerkId: accountId, languageCode: language } : 'skip'
  );
  const canReview =
    role === 'community_reviewer' || role === 'verified_expert' || role === 'language_moderator';

  const openActivity = () => (onViewActivity ? onViewActivity() : navigate(Screen.CHANGA_ACTIVITY));
  function openCampaign(id: string, campaignLanguage: string | undefined) {
    navigate(Screen.CHANGA, {
      campaignId: id,
      ...(campaignLanguage && { language: campaignLanguage }),
    });
  }

  return (
    <ChangaPilotShell>
      <ChangaPilotHeader
        title="Changa"
        description="Share the words, phrases, and everyday expressions you use in your language."
        backHref="/dashboard"
        actions={
          <div className="flex flex-wrap items-center gap-2 pl-12 sm:pl-0">
            {access.canManage && (
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/dashboard/changa-admin">
                  <Settings aria-hidden="true" />
                  Manage Changa
                </Link>
              </Button>
            )}
            <Button variant="outline" className="min-h-11" onClick={openActivity}>
              <History aria-hidden="true" /> My activity
            </Button>
          </div>
        }
      />

      {campaignId ? (
        <Card className="flex-row flex-wrap items-center justify-between gap-2 p-4">
          <p className="text-sm font-medium">
            {scopedCampaign
              ? scopedCampaign.title
              : campaigns
                ? 'This campaign is unavailable'
                : 'Finding campaign…'}
          </p>
          <Button asChild variant="ghost" className="min-h-11">
            <Link href="/dashboard/changa">Show all tasks</Link>
          </Button>
        </Card>
      ) : (
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Contribution language
            <select
              value={language ?? ''}
              onChange={(event) => {
                const value = access.languages.find((value) => value === event.target.value);
                if (!value) return;
                setLanguageChoice(value);
                setLanguageChanged(true);
                rememberChangaLanguage(accountId, value);
                setDialect('');
              }}
              className="min-h-11 min-w-40 rounded-xl border border-input bg-background px-3"
            >
              {access.languages.map((item) => (
                <option key={item} value={item}>
                  {changaLanguageName(item)}
                </option>
              ))}
            </select>
          </label>
          {language === 'sheng' && (
            <label className="grid gap-1 text-sm font-medium">
              Sheng variety
              <select
                value={dialect}
                onChange={(event) => setDialect(event.target.value)}
                className="min-h-11 min-w-40 rounded-xl border border-input bg-background px-3"
              >
                <option value="">All Sheng varieties</option>
                {CHANGA_SHENG_DIALECTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <section aria-labelledby="changa-text-tasks" className="space-y-3">
        <h2 id="changa-text-tasks" className="font-display text-xl font-semibold">
          Help your language in a moment
        </h2>
        {!access.canWrite ? (
          <Card className="p-5 text-sm">
            New contributions are paused. You can still view My activity.
          </Card>
        ) : !canBrowse || !language ? (
          <p role="status" className="text-sm text-muted-foreground">
            {campaignId && campaigns && !scopedCampaign
              ? 'No tasks to show here.'
              : 'Finding available tasks…'}
          </p>
        ) : (
          <ChangaQueryBoundary
            key={JSON.stringify([accountId, language, dialect, scopedCampaign?._id])}
            fallback={(retry) => (
              <Card className="gap-3 p-5">
                <p role="alert">We couldn’t load a task. Any saved draft remains available.</p>
                <Button variant="outline" onClick={retry}>
                  Retry tasks
                </Button>
              </Card>
            )}
          >
            <ChangaQuickTaskSession
              accountId={accountId}
              languageCode={language}
              dialectCode={language === 'sheng' && !campaignId ? dialect || undefined : undefined}
              campaignId={scopedCampaign?._id}
              canWrite={access.canWrite}
              allowNew={!campaignClosed}
              pausedMessage={
                campaignClosed
                  ? 'This campaign cannot accept new contributions right now. You can still open saved work.'
                  : undefined
              }
              embedded
              onActivity={openActivity}
            />
          </ChangaQueryBoundary>
        )}
      </section>

      <ChangaQueryBoundary
        fallback={(retry) => (
          <Card className="gap-2 p-4">
            <p role="alert" className="text-sm">
              Contribution counts are unavailable.
            </p>
            <Button variant="outline" className="min-h-11 self-start" onClick={retry}>
              Retry counts
            </Button>
          </Card>
        )}
      >
        {language && <ChangaRecognition accountId={accountId} language={language} />}
      </ChangaQueryBoundary>

      {canReview && (
        <Card className="flex-row flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1">
            <h2 className="font-display font-semibold">Community review</h2>
            <p className="text-sm text-muted-foreground">
              Review contributions in {changaLanguageName(language ?? '')}.
            </p>
          </div>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => navigate(Screen.CHANGA_VALIDATE, { language })}
          >
            <ClipboardCheck aria-hidden="true" /> Open review
          </Button>
        </Card>
      )}

      {!campaignId && (
        <section aria-labelledby="changa-home-campaigns" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="changa-home-campaigns" className="font-display text-xl font-semibold">
              Campaigns
            </h2>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => navigate(Screen.CHANGA_CAMPAIGNS, { language })}
            >
              <Flag aria-hidden="true" /> Browse campaigns
            </Button>
          </div>
          {campaigns?.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {campaigns.map((campaign) => (
                <ChangaCampaignCard
                  key={campaign._id}
                  campaign={campaign}
                  accountId={accountId}
                  canWrite={access.canWrite}
                  onOpen={() => openCampaign(campaign._id, campaign.languageCode)}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {campaigns ? 'No active campaigns for this language.' : 'Finding campaigns…'}
            </p>
          )}
        </section>
      )}
    </ChangaPilotShell>
  );
}
