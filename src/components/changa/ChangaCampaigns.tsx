'use client';

import { Suspense, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import { Plus } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { changaTaskLabel } from '@/lib/changa';
import { Screen } from '@/types';
import { ChangaCampaignCard } from './ChangaCampaignCard';
import {
  ChangaPilotHeader,
  ChangaPilotShell,
  ChangaPilotView,
  changaLanguageName,
  type ChangaPilotSession,
  type PilotLanguage,
  type PilotTaskType,
} from './ChangaPilotView';

interface ChangaCampaignsProps {
  navigate: (screen: Screen, params?: Record<string, unknown>) => void;
  goBack: () => void;
}

const CAMPAIGN_WINDOW = 20;

export default function ChangaCampaigns({ navigate }: ChangaCampaignsProps) {
  return (
    <ChangaPilotView title="Campaigns">
      {(session) => (
        <Suspense
          fallback={
            <p role="status" className="p-8">
              Loading campaigns…
            </p>
          }
        >
          <CampaignList {...session} navigate={navigate} />
        </Suspense>
      )}
    </ChangaPilotView>
  );
}

function CampaignList({
  accountId,
  access,
  navigate,
}: ChangaPilotSession & Pick<ChangaCampaignsProps, 'navigate'>) {
  const requestedLanguage = useSearchParams().get('language');
  const [selection, setSelection] = useState<PilotLanguage | ''>();
  const language =
    selection === ''
      ? undefined
      : access.languages.find((item) => item === (selection ?? requestedLanguage));
  const [showProposal, setShowProposal] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const campaigns = useQuery(api.changa.campaigns.listActiveCampaigns, {
    expectedClerkId: accountId,
    languageCode: language,
    limit: CAMPAIGN_WINDOW,
  });

  return (
    <ChangaPilotShell>
      <ChangaPilotHeader
        title="Campaigns"
        description="Work with other speakers on a shared language goal."
        backHref="/dashboard/changa"
        actions={
          access.canWrite &&
          !showProposal && (
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setSubmitted(false);
                setShowProposal(true);
              }}
            >
              <Plus aria-hidden="true" /> Propose a campaign
            </Button>
          )
        }
      />

      {showProposal && access.canWrite && (
        <CampaignProposal
          accountId={accountId}
          access={access}
          initialLanguage={language}
          onCancel={() => setShowProposal(false)}
          onSent={() => {
            setSubmitted(true);
            setShowProposal(false);
          }}
        />
      )}
      {submitted && (
        <p role="status" className="rounded-xl border p-4 text-sm">
          Proposal submitted for review.
        </p>
      )}

      <section aria-labelledby="changa-campaign-results" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="changa-campaign-results" className="font-display text-xl font-semibold">
            Active campaigns
          </h2>
          <label className="grid gap-1 text-sm font-medium">
            Campaign language
            <select
              value={language ?? ''}
              onChange={(event) =>
                setSelection(access.languages.find((item) => item === event.target.value) ?? '')
              }
              className="min-h-11 min-w-40 rounded-xl border border-input bg-background px-3"
            >
              <option value="">All pilot languages</option>
              {access.languages.map((item) => (
                <option key={item} value={item}>
                  {changaLanguageName(item)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {campaigns === undefined ? (
          <p role="status" className="text-sm text-muted-foreground">
            Finding campaigns…
          </p>
        ) : campaigns.length === 0 ? (
          <Card className="p-5 text-sm">There are no active campaigns for this selection.</Card>
        ) : (
          <>
            {campaigns.length === CAMPAIGN_WINDOW && (
              <p className="text-sm text-muted-foreground">
                Showing the {CAMPAIGN_WINDOW} most recent campaigns. Choose a language to narrow the
                list.
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              {campaigns.map((campaign) => (
                <ChangaCampaignCard
                  key={campaign._id}
                  accountId={accountId}
                  campaign={campaign}
                  canWrite={access.canWrite}
                  onOpen={() =>
                    navigate(Screen.CHANGA, {
                      campaignId: campaign._id,
                      language: campaign.languageCode,
                    })
                  }
                />
              ))}
            </div>
          </>
        )}
      </section>
    </ChangaPilotShell>
  );
}

function CampaignProposal({
  accountId,
  access,
  initialLanguage,
  onSent,
  onCancel,
}: ChangaPilotSession & {
  initialLanguage?: PilotLanguage;
  onSent: () => void;
  onCancel: () => void;
}) {
  const submitProposal = useMutation(api.changa.campaigns.submitCampaignProposal);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('100');
  const [languageChoice, setLanguageChoice] = useState<PilotLanguage>();
  const [selectedTypes, setSelectedTypes] = useState<PilotTaskType[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const submissionLock = useRef(false);
  const language =
    access.languages.find((item) => item === (languageChoice ?? initialLanguage)) ??
    access.languages[0];
  const taskTypes = access.taskTypes.filter((type) => selectedTypes.includes(type));
  const goalCount = Number(goal);
  const valid =
    Boolean(language && title.trim() && description.trim() && taskTypes.length) &&
    Number.isSafeInteger(goalCount) &&
    goalCount >= 1 &&
    goalCount <= 1000;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || !access.canWrite || submissionLock.current) return;
    submissionLock.current = true;
    setPending(true);
    setError(undefined);
    try {
      await submitProposal({
        expectedClerkId: accountId,
        title: title.trim(),
        description: description.trim(),
        languageCode: language,
        taskTypes,
        goalCount,
      });
      onSent();
    } catch {
      setError('We couldn’t confirm your proposal. Please try again.');
    } finally {
      submissionLock.current = false;
      setPending(false);
    }
  }

  return (
    <Card className="gap-4 rounded-2xl p-5 shadow-none">
      <h2 className="font-display text-lg font-semibold">Propose a campaign</h2>
      <form onSubmit={send} className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <label className="grid gap-1 text-sm font-medium">
            Campaign title
            <Input
              value={title}
              required
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Description
            <Textarea
              value={description}
              required
              maxLength={2000}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium">
              Proposal language
              <select
                value={language ?? ''}
                className="min-h-11 rounded-xl border border-input bg-background px-3"
                onChange={(event) =>
                  setLanguageChoice(access.languages.find((item) => item === event.target.value))
                }
              >
                {access.languages.map((item) => (
                  <option key={item} value={item}>
                    {changaLanguageName(item)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Collection goal
              <Input
                type="number"
                value={goal}
                required
                min={1}
                max={1000}
                step={1}
                onChange={(event) => setGoal(event.target.value)}
              />
            </label>
          </div>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-medium">Task types</legend>
            {access.taskTypes.map((type) => (
              <label
                key={type}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm hover:bg-muted/40"
              >
                <input
                  type="checkbox"
                  checked={selectedTypes.includes(type)}
                  className="size-4 accent-primary"
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelectedTypes((items) =>
                      checked ? [...items, type] : items.filter((item) => item !== type)
                    );
                  }}
                />
                {changaTaskLabel(type)}
              </label>
            ))}
          </fieldset>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || !valid} className="min-h-11">
            {pending ? 'Sending proposal…' : 'Submit proposal'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            className="min-h-11"
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
