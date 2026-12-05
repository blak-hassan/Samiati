'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from 'convex/react';
import { Plus, Settings, Trophy } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { CHANGA_INVITE_REF_KEY, changaCampaignTaskLabel, changaTaskLabel } from '@/lib/changa';
import {
  CHALLENGE_GOAL_PRESETS,
  CHALLENGE_TEMPLATES,
  CHALLENGE_TYPE_OPTIONS,
  CUSTOM_CHALLENGE_TITLE_VALUE,
  getChallengeTemplate,
  getChallengeTypeOption,
  inferChallengeTypeId,
  type ChallengeTypeId,
} from '@/lib/challengeTemplates';
import { Screen } from '@/types';
import { ChangaCampaignCard, type ListedCampaign } from './ChangaCampaignCard';
import {
  ChangaPilotHeader,
  ChangaPilotShell,
  ChangaPilotView,
  ChangaQueryBoundary,
  changaLanguageName,
  type ChangaPilotSession,
  type PilotLanguage,
  type PilotTaskType,
} from './ChangaPilotView';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { maktabaHref } from '@/lib/maktabaLocation';

type ProposalStatus = 'pending' | 'approved' | 'adapted' | 'rejected';
type ChallengeTab = 'active' | 'completed';

const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: 'Pending review',
  approved: 'Approved',
  adapted: 'Adapted',
  rejected: 'Not selected',
};

const SUGGESTED_DURATIONS = [
  { days: undefined, label: 'Until goal' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
] as const;

interface ChangaCampaignsProps {
  navigate: (screen: Screen, params?: Record<string, unknown>) => void;
  goBack: () => void;
}

const CAMPAIGN_WINDOW = 20;

export default function ChangaCampaigns({ navigate }: ChangaCampaignsProps) {
  return (
    <ChangaPilotView title="Challenges">
      {(session) => (
        <Suspense
          fallback={
            <p role="status" className="p-8">
              Loading challenges…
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
  const searchParams = useSearchParams();
  const requestedLanguage = searchParams.get('language');
  const requestedCampaignId = searchParams.get('campaignId');
  const requestedPropose = searchParams.get('propose') === '1';
  const requestedTab = searchParams.get('tab') === 'completed' ? 'completed' : 'active';
  const inviteRef = searchParams.get('ref');

  const [selection, setSelection] = useState<PilotLanguage | ''>();
  const [inspectedId, setInspectedId] = useState<string | null>(requestedCampaignId);
  const [activeTab, setActiveTab] = useState<ChallengeTab>(requestedTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'ending_soon' | 'goal'>('newest');
  const language =
    selection === ''
      ? undefined
      : access.languages.find((item) => item === (selection ?? requestedLanguage));
  const [showProposal, setShowProposal] = useState(() => requestedPropose && access.canWrite);
  const [submittedTitle, setSubmittedTitle] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const recordInviteClick = useMutation(api.changa.invites.recordInviteClick);
  const recordedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!inviteRef || recordedRef.current === inviteRef) return;
    recordedRef.current = inviteRef;
    try {
      window.sessionStorage?.setItem(CHANGA_INVITE_REF_KEY, inviteRef);
    } catch {
      // Ignore private browsing storage failures.
    }
    void recordInviteClick({ inviteCode: inviteRef }).catch(() => undefined);
  }, [inviteRef, recordInviteClick]);

  const campaigns = useQuery(api.changa.campaigns.listActiveCampaigns, {
    expectedClerkId: accountId,
    languageCode: inspectedId ? undefined : language,
    limit: inspectedId ? 100 : CAMPAIGN_WINDOW,
  });
  const completedCampaigns = useQuery(
    api.changa.campaigns.listCompletedCampaigns,
    activeTab === 'completed' ||
      (inspectedId && campaigns && !campaigns.some((c) => c._id === inspectedId))
      ? {
          expectedClerkId: accountId,
          languageCode: inspectedId ? undefined : language,
          limit: inspectedId ? 100 : CAMPAIGN_WINDOW,
        }
      : 'skip'
  );

  const inspectedActive = inspectedId
    ? campaigns?.find((item) => item._id === inspectedId)
    : undefined;
  const inspectedCompleted = inspectedId
    ? completedCampaigns?.find((item) => item._id === inspectedId)
    : undefined;

  const filterAndSort = (items: ListedCampaign[] | undefined) => {
    if (!items) return undefined;
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter((item) => `${item.title} ${item.description}`.toLowerCase().includes(q))
      : [...items];
    if (sortBy === 'ending_soon') {
      filtered.sort((a, b) => {
        if (a.endAt && b.endAt) return a.endAt - b.endAt;
        if (a.endAt) return -1;
        if (b.endAt) return 1;
        return b.createdAt - a.createdAt;
      });
    } else if (sortBy === 'goal') {
      filtered.sort((a, b) => a.goalCount - b.goalCount);
    }
    return filtered;
  };
  const visibleActive = filterAndSort(campaigns);
  const visibleCompleted = filterAndSort(completedCampaigns);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (inspectedId) url.searchParams.set('campaignId', inspectedId);
    else url.searchParams.delete('campaignId');
    if (language) url.searchParams.set('language', language);
    else url.searchParams.delete('language');
    if (showProposal) url.searchParams.set('propose', '1');
    else url.searchParams.delete('propose');
    if (activeTab === 'completed') url.searchParams.set('tab', 'completed');
    else url.searchParams.delete('tab');
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(null, '', next);
  }, [inspectedId, language, showProposal, activeTab]);

  return (
    <ChangaPilotShell>
      <ChangaPilotHeader
        title="Challenges"
        description="Team up with speakers to reach shared language goals and publish open datasets to Maktaba."
        backHref="/dashboard/changa"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {access.canManage && (
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/dashboard/changa-admin">
                  <Settings className="size-4" aria-hidden="true" /> Manage challenges
                </Link>
              </Button>
            )}
            {access.canWrite && !showProposal && (
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setSubmittedTitle(null);
                  setShowProposal(true);
                }}
              >
                <Plus aria-hidden="true" /> Propose a challenge
              </Button>
            )}
          </div>
        }
      />

      {showProposal && access.canWrite && (
        <CampaignProposal
          accountId={accountId}
          access={access}
          initialLanguage={language}
          onCancel={() => setShowProposal(false)}
          onSent={(title) => {
            setSubmittedTitle(title);
            setShowProposal(false);
          }}
        />
      )}
      {submittedTitle && (
        <Card
          role="status"
          className="gap-3 rounded-2xl border-primary/30 bg-primary/5 p-5 shadow-none"
        >
          <div className="space-y-1">
            <p className="font-display text-base font-semibold">
              Challenge proposal submitted for review
            </p>
            <p className="text-sm text-muted-foreground">
              “{submittedTitle}” is now in the review queue. Invite contributors early so speakers
              are ready once it goes live.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              onClick={() => {
                if (typeof window === 'undefined') return;
                const url = `${window.location.origin}/dashboard/changa-campaigns`;
                const msg = `Join our upcoming "${submittedTitle}" language challenge on Samiati: ${url}`;
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(msg)}`,
                  '_blank',
                  'noopener,noreferrer'
                );
              }}
            >
              Invite via WhatsApp
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              onClick={() => {
                if (typeof window === 'undefined') return;
                const url = `${window.location.origin}/dashboard/changa-campaigns`;
                void navigator.clipboard?.writeText(url);
                setInviteCopied(true);
                window.setTimeout(() => setInviteCopied(false), 2000);
              }}
            >
              {inviteCopied ? 'Invite link copied' : 'Copy invite link'}
            </Button>
            {access.canManage && (
              <Button asChild size="sm" variant="default" className="min-h-10">
                <Link href="/dashboard/changa-admin">Add contributors & launch in Admin</Link>
              </Button>
            )}
          </div>
        </Card>
      )}

      {inspectedId ? (
        <section aria-labelledby="changa-challenge-overview" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              className="-ml-2 min-h-11"
              onClick={() => setInspectedId(null)}
            >
              ← All challenges
            </Button>
            <h2 id="changa-challenge-overview" className="sr-only">
              Challenge overview
            </h2>
          </div>
          {campaigns === undefined || (!inspectedActive && completedCampaigns === undefined) ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading challenge details…
            </p>
          ) : inspectedActive ? (
            <div className="space-y-4">
              <ChangaCampaignCard
                accountId={accountId}
                campaign={inspectedActive}
                canWrite={access.canWrite}
                isManager={access.canManage}
                detailed
                onOpen={() =>
                  navigate(Screen.CHANGA, {
                    campaignId: inspectedActive._id,
                    language: inspectedActive.languageCode,
                  })
                }
              />
              <ChangaQueryBoundary fallback={() => null}>
                <ChallengeContributorsBoard
                  accountId={accountId}
                  campaignId={inspectedActive._id}
                />
              </ChangaQueryBoundary>
            </div>
          ) : inspectedCompleted ? (
            <div className="space-y-4">
              <CompletedChallengeCard
                accountId={accountId}
                campaign={inspectedCompleted}
                isManager={access.canManage}
              />
              <ChangaQueryBoundary fallback={() => null}>
                <ChallengeContributorsBoard
                  accountId={accountId}
                  campaignId={inspectedCompleted._id}
                />
              </ChangaQueryBoundary>
            </div>
          ) : (
            <Card className="gap-3 p-5 text-sm">
              <p>This challenge is unavailable or no longer active.</p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 self-start"
                onClick={() => setInspectedId(null)}
              >
                Browse active challenges
              </Button>
            </Card>
          )}
        </section>
      ) : (
        <section aria-labelledby="changa-challenge-results" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 id="changa-challenge-results" className="font-display text-xl font-semibold">
                {activeTab === 'active' ? 'Active challenges' : 'Completed challenges'}
              </h2>
              <div
                role="tablist"
                aria-label="Challenge list view"
                className="flex flex-wrap gap-1.5"
              >
                {(
                  [
                    ['active', 'Active'],
                    ['completed', 'Completed'],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      activeTab === tab
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Challenge language
              <select
                value={language ?? ''}
                onChange={(event) =>
                  setSelection(access.languages.find((item) => item === event.target.value) ?? '')
                }
                className="min-h-11 min-w-40 rounded-xl border border-input bg-background px-3"
              >
                <option value="">All languages</option>
                {access.languages.map((item) => (
                  <option key={item} value={item}>
                    {changaLanguageName(item)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              type="search"
              aria-label="Search challenges"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search challenges by title or topic…"
              className="min-h-11 max-w-sm flex-1"
            />
            <div role="group" aria-label="Sort challenges" className="flex flex-wrap gap-1.5">
              {(
                [
                  ['newest', 'Newest'],
                  ['ending_soon', 'Ending soonest'],
                  ['goal', 'Quickest goal'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={sortBy === key}
                  onClick={() => setSortBy(key)}
                  className={cn(
                    'inline-flex min-h-10 items-center rounded-full border px-3 text-xs font-medium transition-colors',
                    sortBy === key
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'active' ? (
            visibleActive === undefined ? (
              <p role="status" className="text-sm text-muted-foreground">
                Finding challenges…
              </p>
            ) : visibleActive.length === 0 ? (
              <Card className="p-5 text-sm">
                {searchQuery.trim()
                  ? 'No active challenges match your search.'
                  : 'There are no active challenges for this selection.'}
              </Card>
            ) : (
              <>
                {campaigns && campaigns.length === CAMPAIGN_WINDOW && (
                  <p className="text-sm text-muted-foreground">
                    Showing the {CAMPAIGN_WINDOW} most recent challenges. Choose a language to
                    narrow the list.
                  </p>
                )}
                <div className="grid gap-3 md:grid-cols-2">
                  {visibleActive.map((campaign) => (
                    <ChangaCampaignCard
                      key={campaign._id}
                      accountId={accountId}
                      campaign={campaign}
                      canWrite={access.canWrite}
                      isManager={access.canManage}
                      onInspect={() => setInspectedId(campaign._id)}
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
            )
          ) : visibleCompleted === undefined ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading completed challenges…
            </p>
          ) : visibleCompleted.length === 0 ? (
            <Card className="p-5 text-sm text-muted-foreground">
              {searchQuery.trim()
                ? 'No completed challenges match your search.'
                : 'No completed challenges for this selection yet.'}
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {visibleCompleted.map((campaign) => (
                <CompletedChallengeCard
                  key={campaign._id}
                  accountId={accountId}
                  campaign={campaign}
                  isManager={access.canManage}
                  onInspect={() => setInspectedId(campaign._id)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <ChangaQueryBoundary
        fallback={(retry) => (
          <Card className="gap-3 p-5">
            <p role="alert" className="text-sm">
              We couldn’t load challenge proposal history.
            </p>
            <Button variant="outline" className="min-h-11 self-start" onClick={retry}>
              Retry proposals
            </Button>
          </Card>
        )}
      >
        <ProposalHistory
          accountId={accountId}
          isManager={access.canManage}
          canWrite={access.canWrite}
        />
      </ChangaQueryBoundary>
    </ChangaPilotShell>
  );
}

function CompletedChallengeCard({
  accountId,
  campaign,
  isManager,
  onInspect,
}: {
  accountId: string;
  campaign: ListedCampaign;
  isManager: boolean;
  onInspect?: () => void;
}) {
  const outcome = useQuery(api.changa.campaigns.getCampaignOutcome, {
    expectedClerkId: accountId,
    campaignId: campaign._id,
  });
  const goal = outcome?.goalCount ?? campaign.goalCount;
  const accepted = outcome?.acceptedCount ?? 0;
  const percent = Math.min(100, Math.round((accepted / goal) * 100));
  const releaseId = outcome?.publishedReleaseId ?? campaign.publishedReleaseId;

  return (
    <Card className="gap-3 rounded-2xl p-5 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold">{campaign.title}</h3>
          <p className="text-sm text-muted-foreground">{campaign.description}</p>
        </div>
        <Badge variant="secondary">Completed</Badge>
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
      {outcome ? (
        <div className="space-y-1.5 text-sm">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
          <p className="font-medium tabular-nums">
            {accepted} / {goal} accepted ({percent}%) · {outcome.contributionCount} total submitted
          </p>
          {outcome.myAcceptedCount > 0 && (
            <p className="text-xs font-medium text-foreground">
              {outcome.myAcceptedCount} of those were yours. Thank you.
            </p>
          )}
          {outcome.awaitingReview > 0 && (
            <p className="text-xs text-muted-foreground">
              {outcome.awaitingReview} still awaiting review or a fix.
            </p>
          )}
        </div>
      ) : (
        <p role="status" className="text-xs text-muted-foreground">
          Loading challenge results…
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {releaseId && (
          <Button asChild size="sm" variant="outline" className="min-h-11">
            <Link
              href={maktabaHref({
                category: 'datasets',
                search: '',
                language: 'all',
                dataset: releaseId,
              })}
            >
              View dataset in Maktaba
            </Link>
          </Button>
        )}
        {isManager && !releaseId && (
          <Button asChild size="sm" variant="outline" className="min-h-11">
            <Link href="/dashboard/changa-admin">Publish to Maktaba</Link>
          </Button>
        )}
        {onInspect && (
          <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={onInspect}>
            View contributors
          </Button>
        )}
      </div>
    </Card>
  );
}

function ChallengeContributorsBoard({
  accountId,
  campaignId,
}: {
  accountId: string;
  campaignId: Id<'changaCampaigns'>;
}) {
  const board = useQuery(api.changa.campaigns.listChallengeContributors, {
    expectedClerkId: accountId,
    campaignId,
    limit: 20,
  });

  if (board === undefined) {
    return (
      <Card className="p-5 text-sm text-muted-foreground">
        <p role="status">Loading public contributors…</p>
      </Card>
    );
  }

  return (
    <Card className="gap-4 rounded-2xl p-5 shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="size-4 text-primary" aria-hidden="true" />
          <h3 className="font-display text-lg font-semibold">Public contributors</h3>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {board.totalContributors} {board.totalContributors === 1 ? 'contributor' : 'contributors'}
          {board.myRank ? ` · Your rank: #${board.myRank}` : ''}
        </p>
      </div>
      {board.contributors.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No public contributions yet — join the challenge to be first on the board.
        </p>
      ) : (
        <ol className="divide-y divide-border/60">
          {board.contributors.map((entry) => (
            <li
              key={entry.userId}
              className={cn(
                'flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm',
                entry.isCurrentUser && 'font-medium'
              )}
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex size-7 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">
                  #{entry.rank}
                </span>
                <div>
                  <p className="leading-tight">
                    {entry.name}
                    {entry.isCurrentUser && (
                      <Badge variant="secondary" className="ml-2 text-[10px]">
                        You
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">@{entry.handle}</p>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-medium">{entry.acceptedCount} accepted</p>
                <p className="text-xs text-muted-foreground">{entry.submittedCount} submitted</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function ProposalHistory({
  accountId,
  isManager,
  canWrite,
}: {
  accountId: string;
  isManager: boolean;
  canWrite: boolean;
}) {
  const [status, setStatus] = useState<ProposalStatus>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [adaptingId, setAdaptingId] = useState<string | null>(null);
  const [adaptTitle, setAdaptTitle] = useState('');
  const [adaptGoal, setAdaptGoal] = useState('');
  const [adaptDays, setAdaptDays] = useState('');
  const [adaptQuorum, setAdaptQuorum] = useState('2');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    text: string;
    error?: boolean;
    showAdminLink?: boolean;
  } | null>(null);
  const reviewProposal = useMutation(api.changa.campaigns.reviewCampaignProposal);
  const proposals = useQuery(api.changa.campaigns.listCampaignProposals, {
    expectedClerkId: accountId,
    status,
    limit: 10,
  });

  if (proposals === undefined) return null;

  async function decide(
    proposalId: Id<'changaCampaignProposals'>,
    decision: 'approved' | 'adapted' | 'rejected',
    adaptedDraft?: {
      title?: string;
      goalCount?: number;
      durationDays?: number;
      defaultValidationCount?: number;
    }
  ) {
    if (!isManager || !canWrite || reviewingId) return;
    setReviewingId(proposalId);
    setFeedback(null);
    try {
      await reviewProposal({
        expectedClerkId: accountId,
        proposalId,
        decision,
        reviewNote: notes[proposalId]?.trim() || undefined,
        ...(adaptedDraft ? { adaptedDraft } : {}),
      });
      setNotes((current) => {
        const next = { ...current };
        delete next[proposalId];
        return next;
      });
      setAdaptingId(null);
      const createdDraft = decision === 'approved' || Boolean(adaptedDraft);
      setFeedback({
        text: createdDraft
          ? `Proposal marked as ${PROPOSAL_STATUS_LABELS[decision].toLowerCase()} and saved as a draft challenge.`
          : `Proposal marked as ${PROPOSAL_STATUS_LABELS[decision].toLowerCase()}.`,
        showAdminLink: createdDraft,
      });
    } catch {
      setFeedback({
        error: true,
        text: 'We could not record that proposal decision. Please try again.',
      });
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <section
      aria-labelledby="changa-challenge-proposals"
      className="space-y-3 border-t border-border pt-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="changa-challenge-proposals" className="font-display text-xl font-semibold">
            {isManager ? 'Community proposals' : 'Your challenge proposals'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track submitted challenge ideas and moderator review outcomes.
          </p>
        </div>
        <div role="group" aria-label="Proposal status" className="flex flex-wrap gap-1.5">
          {(['pending', 'approved', 'adapted', 'rejected'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={status === option}
              onClick={() => setStatus(option)}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                status === option
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
              )}
            >
              {PROPOSAL_STATUS_LABELS[option]}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.error ? 'alert' : 'status'}
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm',
            feedback.error ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'bg-card'
          )}
        >
          <span>{feedback.text}</span>
          {feedback.showAdminLink && (
            <Link href="/dashboard/changa-admin" className="font-medium underline">
              Open draft in Admin →
            </Link>
          )}
        </div>
      )}

      {proposals.length === 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">
          No {PROPOSAL_STATUS_LABELS[status].toLowerCase()} proposals yet.
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {proposals.map((proposal) => (
            <Card key={proposal._id} className="gap-3 rounded-2xl p-4 shadow-none">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-display text-base font-semibold">{proposal.title}</h3>
                <Badge variant="secondary">{PROPOSAL_STATUS_LABELS[proposal.status]}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{proposal.description}</p>
              {proposal.rationale && (
                <p className="text-xs text-muted-foreground">Why: {proposal.rationale}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {proposal.languageCode ? `${changaLanguageName(proposal.languageCode)} · ` : ''}
                Goal: {proposal.goalCount} accepted
                {proposal.suggestedDurationDays
                  ? ` · Suggested: ${proposal.suggestedDurationDays} days`
                  : ''}
              </p>
              {proposal.reviewNote && (
                <p className="rounded-lg bg-muted/40 p-2.5 text-xs text-foreground">
                  Review note: {proposal.reviewNote}
                </p>
              )}
              {isManager && proposal.createdCampaignId && proposal.status !== 'pending' && (
                <Link
                  href="/dashboard/changa-admin"
                  className="text-xs font-medium text-primary underline"
                >
                  Manage draft in Admin →
                </Link>
              )}
              {isManager && canWrite && proposal.status === 'pending' && (
                <div className="space-y-2 border-t border-border/60 pt-3">
                  <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Review note (optional)
                    <Textarea
                      rows={2}
                      maxLength={1000}
                      disabled={reviewingId === proposal._id}
                      value={notes[proposal._id] ?? ''}
                      onChange={(event) =>
                        setNotes((current) => ({
                          ...current,
                          [proposal._id]: event.target.value,
                        }))
                      }
                      placeholder="Add context for the proposer…"
                    />
                  </label>
                  {adaptingId === proposal._id ? (
                    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
                      <p className="text-xs font-medium">Adapt & save as draft challenge</p>
                      <label className="grid gap-1 text-xs">
                        Draft title
                        <Input
                          value={adaptTitle}
                          maxLength={200}
                          onChange={(event) => setAdaptTitle(event.target.value)}
                        />
                      </label>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <label className="grid gap-1 text-xs">
                          Goal
                          <Input
                            type="number"
                            min={1}
                            max={1000}
                            value={adaptGoal}
                            onChange={(event) => setAdaptGoal(event.target.value)}
                          />
                        </label>
                        <label className="grid gap-1 text-xs">
                          Days (optional)
                          <Input
                            type="number"
                            min={1}
                            max={365}
                            value={adaptDays}
                            onChange={(event) => setAdaptDays(event.target.value)}
                            placeholder="e.g. 7"
                          />
                        </label>
                        <label className="grid gap-1 text-xs">
                          Quorum
                          <Input
                            type="number"
                            min={1}
                            max={10}
                            value={adaptQuorum}
                            onChange={(event) => setAdaptQuorum(event.target.value)}
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-10"
                          disabled={reviewingId !== null}
                          onClick={() =>
                            void decide(proposal._id, 'adapted', {
                              title: adaptTitle.trim() || proposal.title,
                              goalCount: Number(adaptGoal) || proposal.goalCount,
                              durationDays: adaptDays ? Number(adaptDays) : undefined,
                              defaultValidationCount: Number(adaptQuorum) || 2,
                            })
                          }
                        >
                          Save adapted draft
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="min-h-10"
                          onClick={() => setAdaptingId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-11"
                        disabled={reviewingId !== null}
                        onClick={() => void decide(proposal._id, 'approved')}
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        disabled={reviewingId !== null}
                        onClick={() => {
                          setAdaptingId(proposal._id);
                          setAdaptTitle(proposal.title);
                          setAdaptGoal(String(proposal.goalCount));
                          setAdaptDays(
                            proposal.suggestedDurationDays
                              ? String(proposal.suggestedDurationDays)
                              : '7'
                          );
                          setAdaptQuorum('2');
                        }}
                      >
                        Adapt
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="min-h-11 text-destructive hover:text-destructive"
                        disabled={reviewingId !== null}
                        onClick={() => void decide(proposal._id, 'rejected')}
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </section>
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
  onSent: (title: string) => void;
  onCancel: () => void;
}) {
  const submitProposal = useMutation(api.changa.campaigns.submitCampaignProposal);
  const [titlePreset, setTitlePreset] = useState<string>(CUSTOM_CHALLENGE_TITLE_VALUE);
  const [customTitle, setCustomTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rationale, setRationale] = useState('');
  const [goal, setGoal] = useState('50');
  const [durationDays, setDurationDays] = useState<number | undefined>(7);
  const [languageChoice, setLanguageChoice] = useState<PilotLanguage>();
  const [selectedTypes, setSelectedTypes] = useState<PilotTaskType[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const submissionLock = useRef(false);

  const selectedTemplate =
    titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE ? undefined : getChallengeTemplate(titlePreset);
  const resolvedTitle =
    titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE
      ? customTitle.trim()
      : (selectedTemplate?.title ?? '');
  const challengeTypeId: ChallengeTypeId = selectedTypes.length
    ? inferChallengeTypeId(selectedTypes)
    : 'phrase_translation';

  const language =
    access.languages.find((item) => item === (languageChoice ?? initialLanguage)) ??
    access.languages[0];
  const taskTypes = access.taskTypes.filter((type) => selectedTypes.includes(type));
  const goalCount = Number(goal);
  const valid =
    Boolean(language && resolvedTitle && description.trim() && taskTypes.length) &&
    Number.isSafeInteger(goalCount) &&
    goalCount >= 1 &&
    goalCount <= 1000;

  function applyTemplate(nextPreset: string) {
    setTitlePreset(nextPreset);
    if (nextPreset === CUSTOM_CHALLENGE_TITLE_VALUE) return;
    const template = getChallengeTemplate(nextPreset);
    if (!template) return;
    setDescription(template.description);
    setGoal(String(template.suggestedGoal));
    setDurationDays(template.suggestedDurationDays);
    const typeOpt = getChallengeTypeOption(template.typeId);
    setSelectedTypes(access.taskTypes.filter((item) => typeOpt.taskTypes.includes(item)));
  }

  function applyChallengeType(nextTypeId: ChallengeTypeId) {
    const typeOpt = getChallengeTypeOption(nextTypeId);
    setSelectedTypes(access.taskTypes.filter((item) => typeOpt.taskTypes.includes(item)));
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || !access.canWrite || submissionLock.current) return;
    submissionLock.current = true;
    setPending(true);
    setError(undefined);
    try {
      await submitProposal({
        expectedClerkId: accountId,
        title: resolvedTitle,
        description: description.trim(),
        languageCode: language,
        taskTypes,
        goalCount,
        ...(durationDays ? { suggestedDurationDays: durationDays } : {}),
        ...(rationale.trim() ? { rationale: rationale.trim() } : {}),
      });
      onSent(resolvedTitle);
    } catch {
      setError('We couldn’t confirm your proposal. Please try again.');
    } finally {
      submissionLock.current = false;
      setPending(false);
    }
  }

  return (
    <Card className="gap-4 rounded-2xl p-5 shadow-none">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold">Propose a challenge</h2>
        <p className="text-xs text-muted-foreground">
          Choose a ready-made challenge idea or write your own, then set the challenge type, goal,
          and timeline.
        </p>
      </div>
      <form onSubmit={send} className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <label className="grid gap-1 text-sm font-medium">
            Challenge title
            <select
              aria-label="Challenge title template"
              value={titlePreset}
              className="min-h-11 rounded-xl border border-input bg-background px-3"
              onChange={(event) => applyTemplate(event.target.value)}
            >
              <option value={CUSTOM_CHALLENGE_TITLE_VALUE}>Custom challenge title…</option>
              {CHALLENGE_TEMPLATES.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.title} ({template.category})
                </option>
              ))}
            </select>
          </label>
          {titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE && (
            <label className="grid gap-1 text-sm font-medium">
              Custom challenge title
              <Input
                value={customTitle}
                required
                maxLength={200}
                placeholder="e.g. Coastal Swahili Fishing & Ocean Vocabulary"
                onChange={(event) => setCustomTitle(event.target.value)}
              />
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium">
              Type of challenge
              <select
                aria-label="Type of challenge"
                value={selectedTypes.length ? challengeTypeId : ''}
                className="min-h-11 rounded-xl border border-input bg-background px-3"
                onChange={(event) => {
                  const val = event.target.value as ChallengeTypeId | '';
                  if (val) applyChallengeType(val);
                }}
              >
                <option value="">Choose a challenge type…</option>
                {CHALLENGE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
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
          </div>
          <label className="grid gap-1 text-sm font-medium">
            Description & content brief
            <Textarea
              value={description}
              required
              maxLength={2000}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="Explain what words, phrases, or sentences contributors should submit…"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Why this challenge matters (optional)
            <Textarea
              value={rationale}
              maxLength={2000}
              onChange={(event) => setRationale(event.target.value)}
              rows={2}
              placeholder="e.g. Everyday market expressions missing from translators…"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="grid gap-1 text-sm font-medium">
                Challenge goal (accepted items)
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
              <div className="flex flex-wrap gap-1.5">
                {CHALLENGE_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGoal(String(preset))}
                    className={cn(
                      'inline-flex min-h-8 items-center rounded-full border px-2.5 text-xs font-medium',
                      goal === String(preset)
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Challenge timeline</legend>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_DURATIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={durationDays === opt.days}
                    onClick={() => setDurationDays(opt.days)}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded-full border px-3 text-xs font-medium transition-colors',
                      durationDays === opt.days
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-medium">Included task formats</legend>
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
