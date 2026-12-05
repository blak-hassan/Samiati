'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from 'convex/react';
import { ClipboardCheck, Flag, Settings } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useNavigation } from '@/hooks/useNavigation';
import { CHANGA_SHENG_DIALECTS } from '@/lib/changa';
import { readChangaLanguage, rememberChangaLanguage } from '@/lib/changaLanguagePreference';
import { useChangaPilotTelemetry } from '@/hooks/useChangaPilotTelemetry';
import { Screen } from '@/types';
import {
  CHANGA_FORMAT_LABELS,
  type ChangaContributionFormat,
} from '../../../convex/changa/recordingFormats';
import { ChangaCampaignCard } from './ChangaCampaignCard';
import ChangaQuickTaskSession from './ChangaQuickTaskSession';
import { ChangaRecognition } from './ChangaRecognition';
import { ChangaLanguageRequests } from './ChangaLanguageRequests';
import { ChangaContributionTabs } from './ChangaContributionTabs';
import WorkshopReminder from './WorkshopReminder';

const EDITOR_ACTIVITY_ENABLED = process.env.NEXT_PUBLIC_SAMIATI_CHANGA_ACTIVITY_BOARD === '1';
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
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [dialect, setDialect] = useState('');
  const [formatChoice, setFormatChoice] = useState<{
    language: string;
    format: ChangaContributionFormat;
  }>();
  const [dismissedFix, setDismissedFix] = useState<string>();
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
  const requestedFix = useQuery(
    api.changa.activity.getMyRequestedFix,
    language && !campaignId && access.canWrite
      ? { languageCode: language, expectedClerkId: accountId }
      : 'skip'
  );
  const recordingModes = useQuery(
    api.changa.tasks.listRecordingModes,
    access.audioEnabled && language && !campaignId
      ? { languageCode: language, expectedClerkId: accountId }
      : 'skip'
  );
  const selectedFormat = formatChoice?.language === language ? formatChoice?.format : undefined;
  const format =
    selectedFormat === 'text' || (selectedFormat && recordingModes?.includes(selectedFormat))
      ? selectedFormat
      : undefined;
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
      {EDITOR_ACTIVITY_ENABLED && (
        <>
          <ChangaContributionTabs active="contribute" language={language} />
          {language && process.env.NEXT_PUBLIC_SAMIATI_CHANGA_CONNECTED_REMINDERS === '1' && (
            <WorkshopReminder cueOnly language={changaLanguageName(language)} scope={accountId} />
          )}
        </>
      )}
      <ChangaPilotHeader
        title="Changa"
        description={
          access.audioEnabled
            ? 'Share the words, phrases, and pronunciations you use in your language.'
            : 'Share one sentence the way you would say it. A fluent speaker reviews it, and you can track what happens next.'
        }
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
          </div>
        }
      />

      {campaignId ? (
        <Card className="flex-row flex-wrap items-center justify-between gap-2 p-4">
          <div className="space-y-0.5">
            <p className="text-sm font-medium">
              {scopedCampaign
                ? scopedCampaign.title
                : campaigns
                  ? 'This challenge is unavailable'
                  : 'Finding challenge…'}
            </p>
            {campaignProgress && (
              <p className="text-xs text-muted-foreground tabular-nums">
                {campaignProgress.acceptedCount} / {campaignProgress.goalCount} accepted ·{' '}
                {campaignProgress.remainingGoalSlots} slots open
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {scopedCampaign && (
              <Button asChild variant="outline" className="min-h-11">
                <Link
                  href={`/dashboard/changa-campaigns?campaignId=${encodeURIComponent(scopedCampaign._id)}`}
                >
                  Challenge overview
                </Link>
              </Button>
            )}
            <Button asChild variant="ghost" className="min-h-11">
              <Link href="/dashboard/changa">Show all tasks</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Contributing in</span>
            <strong>{changaLanguageName(language ?? '')}</strong>
            {access.languages.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11"
                aria-label="Change contribution language"
                aria-expanded={showLanguagePicker}
                onClick={() => setShowLanguagePicker((visible) => !visible)}
              >
                {showLanguagePicker ? 'Done' : 'Change'}
              </Button>
            )}
          </div>
          {showLanguagePicker && (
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
                  setShowLanguagePicker(false);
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
          )}
          {(showLanguagePicker || access.languages.length === 1) && language === 'sheng' && (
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
          {!!recordingModes?.length && language && (
            <label className="grid gap-1 text-sm font-medium">
              Contribution format
              <select
                value={format ?? ''}
                onChange={(event) => {
                  const selected = event.target.value;
                  const next =
                    selected === 'text'
                      ? selected
                      : recordingModes.find((mode) => mode === selected);
                  setFormatChoice(next ? { language, format: next } : undefined);
                }}
                className="min-h-11 min-w-40 rounded-xl border border-input bg-background px-3"
              >
                <option value="">Any available format</option>
                <option value="text">Text</option>
                {recordingModes.map((mode) => (
                  <option key={mode} value={mode}>
                    {CHANGA_FORMAT_LABELS[mode]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <section aria-labelledby="changa-text-tasks" className="space-y-3">
        <h2
          id="changa-text-tasks"
          className={campaignId ? 'font-display text-xl font-semibold' : 'sr-only'}
        >
          Your next contribution
        </h2>
        {!access.canWrite ? (
          <Card className="p-5 text-sm">
            This pilot is read-only right now. You can still view your contributions in My activity.
          </Card>
        ) : !canBrowse || !language ? (
          <p role="status" className="text-sm text-muted-foreground">
            {campaignId && campaigns && !scopedCampaign
              ? 'No tasks to show here.'
              : 'Finding available tasks…'}
          </p>
        ) : requestedFix?.submissionId && requestedFix.submissionId !== dismissedFix ? (
          <Card className="gap-3 p-5">
            <p className="text-sm">A reviewer asked for an update to one of your contributions.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link
                  href={`/dashboard/add-contribution?correctionSubmissionId=${encodeURIComponent(requestedFix.submissionId)}`}
                >
                  Make requested fix
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                onClick={() => setDismissedFix(requestedFix.submissionId)}
              >
                Work on another task
              </Button>
            </div>
          </Card>
        ) : (
          <ChangaQueryBoundary
            key={JSON.stringify([accountId, language, dialect, scopedCampaign?._id, format])}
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
              format={format}
              recordingEnabled={access.audioEnabled}
              canWrite={access.canWrite}
              allowNew={!campaignClosed}
              pausedMessage={
                campaignClosed
                  ? 'This challenge cannot accept new contributions right now. You can still open saved work.'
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

      {!campaignId && !EDITOR_ACTIVITY_ENABLED && (
        <ChangaQueryBoundary fallback={() => null}>
          <ChangaLanguageRequests accountId={accountId} />
        </ChangaQueryBoundary>
      )}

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
        <section aria-labelledby="changa-home-challenges" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="changa-home-challenges" className="font-display text-xl font-semibold">
              Challenges
            </h2>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => navigate(Screen.CHANGA_CAMPAIGNS, { language })}
            >
              <Flag aria-hidden="true" /> Browse challenges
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
                  isManager={access.canManage}
                  onOpen={() => openCampaign(campaign._id, campaign.languageCode)}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {campaigns ? 'No active challenges for this language.' : 'Finding challenges…'}
            </p>
          )}
        </section>
      )}
    </ChangaPilotShell>
  );
}
