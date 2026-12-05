'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, Clock, Link2, Plus, Share2, Trophy, UserPlus, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  CHALLENGE_GOAL_PRESETS,
  CHALLENGE_TEMPLATES,
  CHALLENGE_TIMELINE_PRESETS,
  CHALLENGE_TYPE_OPTIONS,
  CUSTOM_CHALLENGE_TITLE_VALUE,
  getChallengeTemplate,
  getChallengeTypeOption,
  type ChallengeTypeId,
} from '@/lib/challengeTemplates';
import { cn } from '@/lib/utils';
import { maktabaHref } from '@/lib/maktabaLocation';
import {
  demoChallengeRecords,
  demoId,
  type DemoChallenge,
  type DemoChallengeContributor,
  type DemoContribution,
  type DemoEcosystem,
} from './store';

const DEMO_LANGUAGES = [
  'Kiswahili',
  'Sheng',
  'English',
  'Kikuyu',
  'Dholuo',
  'Luhya',
  'Kamba',
  'Kalenjin',
  'Meru',
  'Maasai',
  'Gusii',
  'Somali',
] as const;

const DEMO_COMMUNITY_MEMBERS: readonly { name: string; handle: string }[] = [
  { name: 'Wanjiku Kamau', handle: 'wanjiku' },
  { name: 'Otieno Odhiambo', handle: 'otieno' },
  { name: 'Asha Hassan', handle: 'asha' },
  { name: 'Faith Wambui', handle: 'faith' },
  { name: 'Musa Kariuki', handle: 'musa' },
  { name: 'Amina Njeri', handle: 'amina' },
] as const;

type ChangeFn = (callback: (data: DemoEcosystem) => void, message: string) => void;

function DemoChallengeMaktabaAction({
  challenge,
  contributions,
  onChange,
}: {
  challenge: DemoChallenge;
  contributions: DemoContribution[];
  onChange: ChangeFn;
}) {
  if (challenge.status !== 'completed') return null;
  const records = demoChallengeRecords(challenge, contributions);
  if (records.length === 0) {
    return (
      <span className="text-sm text-muted-foreground">
        {challenge.publishedToMaktaba
          ? 'Dataset has no available records.'
          : 'No records available to publish.'}
      </span>
    );
  }
  if (challenge.publishedToMaktaba) {
    return (
      <Button asChild variant="outline" size="sm" className="min-h-11">
        <Link
          href={maktabaHref({
            category: 'datasets',
            search: '',
            language: 'all',
            dataset: challenge.id,
          })}
        >
          View dataset in Maktaba
        </Link>
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-11"
      onClick={() =>
        onChange((data) => {
          const row = data.challenges.find((item) => item.id === challenge.id);
          if (row?.status !== 'completed' || row.publishedToMaktaba) return;
          const currentRecords = demoChallengeRecords(row, data.contributions);
          if (currentRecords.length === 0) return;
          row.publishedRecordIds = currentRecords.map(({ id }) => id);
          row.publishedToMaktaba = true;
        }, 'Challenge dataset published to Maktaba.')
      }
    >
      Publish to Maktaba
    </Button>
  );
}

function challengeMetrics(item: DemoChallenge) {
  const goal = item.goalCount ?? 50;
  const accepted = item.acceptedCount ?? 0;
  const inReview = item.inReviewCount ?? 0;
  const needsFix = item.needsFixCount ?? 0;
  const acceptedPct = Math.min(100, Math.round((accepted / Math.max(1, goal)) * 100));
  const pendingPct = Math.min(
    100 - acceptedPct,
    Math.round(((inReview + needsFix) / Math.max(1, goal)) * 100)
  );
  return { goal, accepted, inReview, needsFix, acceptedPct, pendingPct };
}

function ChallengeInvitePanel({
  challenge,
  onAddContributor,
}: {
  challenge: DemoChallenge;
  onAddContributor: (member: DemoChallengeContributor) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<DemoChallengeContributor['role']>('Contributor');
  const [customHandle, setCustomHandle] = useState('');

  const existingHandles = new Set(
    (challenge.contributors ?? []).map((c) => c.handle.toLowerCase())
  );
  const query = memberSearch.trim().toLowerCase();
  const matchingMembers = DEMO_COMMUNITY_MEMBERS.filter(
    (member) =>
      !query ||
      member.name.toLowerCase().includes(query) ||
      member.handle.toLowerCase().includes(query)
  );

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/dashboard/challenge-details?id=${encodeURIComponent(challenge.id)}&ref=demo_invite`
      : `/dashboard/challenge-details?id=${encodeURIComponent(challenge.id)}`;
  const shareText = `Join the "${challenge.title}" challenge on Samiati! Help us reach ${challenge.goalCount ?? 50} accepted contributions:`;

  return (
    <div className="space-y-4 rounded-2xl border border-border/80 bg-muted/20 p-4 text-sm">
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 font-display text-base font-semibold">
          <UserPlus className="size-4 text-primary" aria-hidden="true" />
          Add & invite contributors
        </h3>
        <p className="text-xs text-muted-foreground">
          Add community members directly as contributors, reviewers, or moderators — or share an
          invite link.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-medium">
          Search community members
          <Input
            type="search"
            value={memberSearch}
            onChange={(event) => setMemberSearch(event.target.value)}
            placeholder="Filter by name or @handle…"
            className="min-h-10 bg-background"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Role for added member
          <select
            aria-label="Contributor role"
            value={selectedRole}
            onChange={(event) =>
              setSelectedRole(event.target.value as DemoChallengeContributor['role'])
            }
            className="min-h-10 rounded-xl border border-input bg-background px-3 text-sm"
          >
            <option value="Contributor">Contributor</option>
            <option value="Reviewer">Reviewer</option>
            <option value="Moderator">Trusted Moderator</option>
          </select>
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {matchingMembers.map((member) => {
          const alreadyAdded = existingHandles.has(member.handle.toLowerCase());
          return (
            <div
              key={member.handle}
              className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-card px-3 py-2 text-xs"
            >
              <div>
                <p className="font-medium text-foreground">{member.name}</p>
                <p className="text-muted-foreground">@{member.handle}</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={alreadyAdded ? 'ghost' : 'outline'}
                disabled={alreadyAdded}
                className="min-h-9"
                onClick={() =>
                  onAddContributor({
                    name: member.name,
                    handle: member.handle,
                    role: selectedRole,
                    accepted: 0,
                    submitted: 0,
                  })
                }
              >
                {alreadyAdded ? 'Added' : `Add as ${selectedRole}`}
              </Button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-2 border-t border-border/60 pt-3">
        <label className="grid min-w-44 flex-1 gap-1 text-xs font-medium">
          Or invite by name / @handle
          <Input
            value={customHandle}
            onChange={(event) => setCustomHandle(event.target.value)}
            placeholder="e.g. @juma_ke or Juma Bakari"
            className="min-h-10 bg-background"
          />
        </label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-10"
          disabled={!customHandle.trim()}
          onClick={() => {
            const raw = customHandle.trim();
            const cleanHandle = raw.replace(/^@/, '').toLowerCase().replace(/\s+/g, '_');
            const displayName = raw.startsWith('@') ? raw.slice(1) : raw;
            onAddContributor({
              name: displayName,
              handle: cleanHandle || 'member',
              role: selectedRole,
              accepted: 0,
              submitted: 0,
            });
            setCustomHandle('');
          }}
        >
          Add contributor
        </Button>
      </div>

      <div className="space-y-2 border-t border-border/60 pt-3">
        <p className="text-xs font-medium text-foreground">Share invite link</p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10"
            onClick={() => {
              if (typeof window === 'undefined') return;
              window.open(
                `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`,
                '_blank',
                'noopener,noreferrer'
              );
            }}
          >
            WhatsApp
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10"
            onClick={() => {
              if (typeof window === 'undefined') return;
              window.location.href = `sms:?body=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
            }}
          >
            SMS
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10"
            onClick={() => {
              if (typeof window === 'undefined') return;
              window.open(
                `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`,
                '_blank',
                'noopener,noreferrer'
              );
            }}
          >
            X
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10"
            onClick={() => {
              void navigator.clipboard?.writeText(shareUrl);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }}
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
      </div>
    </div>
  );
}

export function DemoChallengesList({
  challenges,
  contributions,
  onChange,
}: {
  challenges: DemoChallenge[];
  contributions: DemoContribution[];
  onChange: ChangeFn;
}) {
  const [tab, setTab] = useState<'active' | 'completed'>('active');
  const [languageFilter, setLanguageFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'ending_soon' | 'closest_goal'>('newest');
  const [openInviteId, setOpenInviteId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visible = challenges
    .filter((item) => {
      const itemStatus = item.status ?? 'active';
      if (itemStatus !== tab) return false;
      if (languageFilter && item.language !== languageFilter) return false;
      if (
        normalizedQuery &&
        !`${item.title} ${item.description} ${item.challengeType ?? ''}`
          .toLowerCase()
          .includes(normalizedQuery)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'closest_goal') {
        const pctA = (a.acceptedCount ?? 0) / Math.max(1, a.goalCount ?? 50);
        const pctB = (b.acceptedCount ?? 0) / Math.max(1, b.goalCount ?? 50);
        return pctB - pctA;
      }
      if (sortBy === 'ending_soon') {
        const daysA = Number(a.timelineLabel?.match(/(\d+)d left/)?.[1] ?? 999);
        const daysB = Number(b.timelineLabel?.match(/(\d+)d left/)?.[1] ?? 999);
        return daysA - daysB;
      }
      return 0;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href="/dashboard/add-challenge">
              <Plus className="size-4" aria-hidden="true" />
              Add a challenge
            </Link>
          </Button>
        </div>
        <label className="grid gap-1 text-xs font-medium">
          Language
          <select
            aria-label="Filter challenges by language"
            value={languageFilter}
            onChange={(event) => setLanguageFilter(event.target.value)}
            className="min-h-10 rounded-xl border border-input bg-background px-3 text-sm"
          >
            <option value="">All languages</option>
            {DEMO_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div role="tablist" aria-label="Challenge status" className="flex flex-wrap gap-2">
        {(
          [
            ['active', 'Active'],
            ['completed', 'Completed'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-medium transition-colors',
              tab === key
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          type="search"
          aria-label="Search challenges"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search challenges by title, type, or topic…"
          className="min-h-11 max-w-sm flex-1"
        />
        <div role="group" aria-label="Sort challenges" className="flex flex-wrap gap-1.5">
          {(
            [
              ['newest', 'Newest'],
              ['ending_soon', 'Ending soonest'],
              ['closest_goal', 'Closest to goal'],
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

      {visible.length === 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">
          No {tab} challenges match this selection yet.
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((item) => {
            const { goal, accepted, inReview, needsFix, acceptedPct, pendingPct } =
              challengeMetrics(item);
            return (
              <Card key={item.id} className="gap-3 rounded-2xl p-5 shadow-none">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-semibold">
                      <Link
                        href={`/dashboard/challenge-details?id=${item.id}`}
                        className="hover:underline"
                      >
                        {item.title}
                      </Link>
                    </h2>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  {item.timelineLabel && (
                    <Badge variant="outline" className="shrink-0 gap-1 text-xs">
                      <Clock className="size-3" aria-hidden="true" />
                      {item.timelineLabel}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {item.language && <Badge variant="secondary">{item.language}</Badge>}
                  {item.challengeType && <Badge variant="outline">{item.challengeType}</Badge>}
                  {item.reviewQuorum && (
                    <Badge variant="outline">{item.reviewQuorum} reviews to accept</Badge>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div
                    role="progressbar"
                    aria-label={`Accepted progress for ${item.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={acceptedPct}
                    className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div className="h-full bg-primary" style={{ width: `${acceptedPct}%` }} />
                    {pendingPct > 0 && (
                      <div
                        className="h-full bg-amber-400/80 dark:bg-amber-500/70"
                        style={{ width: `${pendingPct}%` }}
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground tabular-nums">
                      {accepted} / {goal} accepted ({acceptedPct}%)
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {item.contributors?.length ?? item.participants} contributors
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
                    {inReview > 0 && <span>{inReview} awaiting review</span>}
                    {needsFix > 0 && <span>{needsFix} needs fix</span>}
                    {(item.activeNow ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <Users className="size-3" aria-hidden="true" />
                        {item.activeNow} active now
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  {tab === 'active' ? (
                    <>
                      <Button
                        className="min-h-11"
                        variant={item.joined ? 'outline' : 'default'}
                        onClick={() =>
                          onChange((data) => {
                            const row = data.challenges.find((r) => r.id === item.id)!;
                            row.joined = !row.joined;
                            row.participants += row.joined ? 1 : -1;
                          }, 'Challenge participation updated.')
                        }
                      >
                        {item.joined ? 'Joined ✓' : 'Join challenge'}
                      </Button>
                      <Button asChild variant="outline" size="sm" className="min-h-11">
                        <Link href={`/dashboard/submit-entry?id=${item.id}`}>Add entry</Link>
                      </Button>
                    </>
                  ) : (
                    <DemoChallengeMaktabaAction
                      challenge={item}
                      contributions={contributions}
                      onChange={onChange}
                    />
                  )}
                  <Button asChild variant="ghost" size="sm" className="min-h-11">
                    <Link href={`/dashboard/challenge-details?id=${item.id}`}>Overview</Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11 text-muted-foreground"
                    onClick={() => setOpenInviteId((cur) => (cur === item.id ? null : item.id))}
                  >
                    <Share2 className="size-4" aria-hidden="true" /> Contributors / Invite
                  </Button>
                </div>

                {openInviteId === item.id && (
                  <ChallengeInvitePanel
                    challenge={item}
                    onAddContributor={(member) =>
                      onChange((data) => {
                        const row = data.challenges.find((r) => r.id === item.id);
                        if (!row) return;
                        row.contributors = row.contributors ?? [];
                        row.contributors.push(member);
                        row.participants += 1;
                      }, `${member.name} added as ${member.role}.`)
                    }
                  />
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DemoAddChallengeView({
  challenges,
  creatorName,
  onChange,
}: {
  challenges: DemoChallenge[];
  creatorName: string;
  onChange: ChangeFn;
}) {
  const [titlePreset, setTitlePreset] = useState<string>(CHALLENGE_TEMPLATES[0].id);
  const [customTitle, setCustomTitle] = useState('');
  const [challengeTypeId, setChallengeTypeId] = useState<ChallengeTypeId>(
    CHALLENGE_TEMPLATES[0].typeId
  );
  const [language, setLanguage] = useState<string>('Kiswahili');
  const [description, setDescription] = useState<string>(CHALLENGE_TEMPLATES[0].description);
  const [goal, setGoal] = useState<string>(String(CHALLENGE_TEMPLATES[0].suggestedGoal));
  const [timelinePreset, setTimelinePreset] = useState<string>(
    String(CHALLENGE_TEMPLATES[0].suggestedDurationDays)
  );
  const [customEndDate, setCustomEndDate] = useState('');
  const [reviewQuorum, setReviewQuorum] = useState('2');
  const [notifySpeakers, setNotifySpeakers] = useState(true);
  const [starterPrompts, setStarterPrompts] = useState<string>(
    CHALLENGE_TEMPLATES[0].samplePrompts.join('\n')
  );
  const [createdId, setCreatedId] = useState<string | null>(null);

  const createdChallenge = createdId ? challenges.find((item) => item.id === createdId) : undefined;

  function applyTemplate(nextPreset: string) {
    setTitlePreset(nextPreset);
    if (nextPreset === CUSTOM_CHALLENGE_TITLE_VALUE) return;
    const tpl = getChallengeTemplate(nextPreset);
    if (!tpl) return;
    setChallengeTypeId(tpl.typeId);
    setDescription(tpl.description);
    setGoal(String(tpl.suggestedGoal));
    setTimelinePreset(String(tpl.suggestedDurationDays));
    setStarterPrompts(tpl.samplePrompts.join('\n'));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tpl =
      titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE ? undefined : getChallengeTemplate(titlePreset);
    const finalTitle =
      titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE ? customTitle.trim() : (tpl?.title ?? '');
    if (!finalTitle || !description.trim()) return;

    const typeOpt = getChallengeTypeOption(challengeTypeId);
    const goalNum = Math.min(1000, Math.max(1, Number(goal) || 50));
    const quorumNum = Math.min(10, Math.max(1, Number(reviewQuorum) || 2));
    const timelineLabel =
      timelinePreset === 'custom' && customEndDate
        ? `Ends ${new Date(customEndDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
        : timelinePreset === 'none'
          ? 'Until goal reached'
          : `${timelinePreset} days (${timelinePreset}d left)`;
    const prompts = starterPrompts
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const newId = demoId('challenge');

    onChange((data) => {
      data.challenges.unshift({
        id: newId,
        title: finalTitle,
        description: description.trim(),
        language,
        challengeType: typeOpt.shortLabel,
        goalCount: goalNum,
        acceptedCount: 0,
        inReviewCount: 0,
        needsFixCount: 0,
        activeNow: 1,
        timelineLabel,
        status: 'active',
        reviewQuorum: quorumNum,
        participants: 1,
        joined: true,
        prompts,
        contributors: [
          {
            name: creatorName,
            handle: creatorName.toLowerCase().replace(/\s+/g, '_'),
            role: 'Moderator',
            accepted: 0,
            submitted: 0,
          },
        ],
      });
      if (notifySpeakers) {
        data.notifications.unshift({
          id: demoId('notice'),
          title: `New ${language} challenge: ${finalTitle}`,
          text: `Goal: ${goalNum} accepted contributions (${timelineLabel}).`,
          read: false,
          href: `/dashboard/challenge-details?id=${newId}`,
        });
      }
    }, `Challenge "${finalTitle}" created! Now add contributors below.`);
    setCreatedId(newId);
  }

  if (createdChallenge) {
    return (
      <div className="space-y-4">
        <Card className="gap-3 rounded-2xl border-primary/30 bg-primary/5 p-5 shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <Badge variant="secondary">Step 2 of 2 · Add Contributors</Badge>
              <h2 className="font-display text-xl font-semibold">{createdChallenge.title}</h2>
              <p className="text-sm text-muted-foreground">{createdChallenge.description}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {createdChallenge.language && (
              <Badge variant="secondary">{createdChallenge.language}</Badge>
            )}
            {createdChallenge.challengeType && (
              <Badge variant="outline">{createdChallenge.challengeType}</Badge>
            )}
            <Badge variant="outline">Goal: {createdChallenge.goalCount ?? 50} accepted</Badge>
            {createdChallenge.timelineLabel && (
              <Badge variant="outline">{createdChallenge.timelineLabel}</Badge>
            )}
          </div>
        </Card>

        <ChallengeInvitePanel
          challenge={createdChallenge}
          onAddContributor={(member) =>
            onChange((data) => {
              const row = data.challenges.find((r) => r.id === createdChallenge.id);
              if (!row) return;
              row.contributors = row.contributors ?? [];
              row.contributors.push(member);
              row.participants += 1;
            }, `${member.name} added to "${createdChallenge.title}" as ${member.role}.`)
          }
        />

        {(createdChallenge.contributors?.length ?? 0) > 0 && (
          <Card className="gap-2 rounded-2xl p-4 shadow-none">
            <h3 className="text-sm font-semibold">
              Challenge team ({createdChallenge.contributors!.length})
            </h3>
            <ul className="divide-y divide-border/60 text-sm">
              {createdChallenge.contributors!.map((member) => (
                <li
                  key={member.handle}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    {member.name}{' '}
                    <span className="text-xs text-muted-foreground">@{member.handle}</span>
                  </span>
                  <Badge variant="secondary">{member.role}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href={`/dashboard/challenge-details?id=${createdChallenge.id}`}>
              Open challenge overview →
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setCreatedId(null)}
          >
            Create another challenge
          </Button>
          <Button asChild variant="ghost" className="min-h-11">
            <Link href="/dashboard/challenges">Back to all challenges</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/dashboard/challenges"
        className="inline-flex min-h-10 items-center text-sm text-muted-foreground hover:text-foreground"
      >
        ← All challenges
      </Link>

      <Card className="gap-4 rounded-2xl p-5 shadow-none">
        <div className="space-y-1">
          <Badge variant="secondary">Step 1 of 2 · Challenge details</Badge>
          <h2 className="font-display text-lg font-semibold">Create a language challenge</h2>
          <p className="text-xs text-muted-foreground">
            Pick a curated challenge title or choose Custom, set the challenge type, goal, and
            timeline — then add contributors next.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="grid gap-1.5 text-sm font-medium">
            Challenge title
            <select
              aria-label="Challenge title"
              value={titlePreset}
              onChange={(event) => applyTemplate(event.target.value)}
              className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
            >
              {CHALLENGE_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.title} ({tpl.category})
                </option>
              ))}
              <option value={CUSTOM_CHALLENGE_TITLE_VALUE}>Custom challenge title…</option>
            </select>
          </label>

          {titlePreset === CUSTOM_CHALLENGE_TITLE_VALUE && (
            <label className="grid gap-1.5 text-sm font-medium">
              Custom challenge title
              <Input
                required
                maxLength={200}
                value={customTitle}
                onChange={(event) => setCustomTitle(event.target.value)}
                placeholder="e.g. Coastal Swahili Fishing & Ocean Terms"
              />
            </label>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">
              Type of challenge
              <select
                aria-label="Type of challenge"
                value={challengeTypeId}
                onChange={(event) => setChallengeTypeId(event.target.value as ChallengeTypeId)}
                className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
              >
                {CHALLENGE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              Language
              <select
                aria-label="Language"
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
                className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
              >
                {DEMO_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="grid gap-1.5 text-sm font-medium">
            Content & challenge brief
            <Textarea
              required
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Explain what contributors should submit and any cultural context to include…"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="grid gap-1.5 text-sm font-medium">
                Challenge goal (accepted)
                <Input
                  type="number"
                  required
                  min={1}
                  max={1000}
                  step={1}
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {CHALLENGE_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGoal(String(preset))}
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-xs',
                      goal === String(preset)
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <label className="grid content-start gap-1.5 text-sm font-medium">
              Timeline
              <select
                aria-label="Challenge timeline"
                value={timelinePreset}
                onChange={(event) => setTimelinePreset(event.target.value)}
                className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
              >
                {CHALLENGE_TIMELINE_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid content-start gap-1.5 text-sm font-medium">
              Reviews to accept
              <Input
                type="number"
                required
                min={1}
                max={10}
                step={1}
                value={reviewQuorum}
                onChange={(event) => setReviewQuorum(event.target.value)}
              />
            </label>
          </div>

          {timelinePreset === 'custom' && (
            <label className="grid gap-1.5 text-sm font-medium">
              Custom end date
              <Input
                type="date"
                required
                value={customEndDate}
                onChange={(event) => setCustomEndDate(event.target.value)}
              />
            </label>
          )}

          <label className="grid gap-1.5 text-sm font-medium">
            Starter prompts (one per line, optional)
            <Textarea
              rows={3}
              value={starterPrompts}
              onChange={(event) => setStarterPrompts(event.target.value)}
              placeholder={'How much is this?\nGood morning\nSee you tomorrow'}
            />
          </label>

          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={notifySpeakers}
              onChange={(event) => setNotifySpeakers(event.target.checked)}
              className="size-4 accent-primary"
            />
            Notify {language} speakers when this challenge launches
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="submit" className="min-h-11">
              Save challenge & add contributors →
            </Button>
            <Button asChild type="button" variant="outline" className="min-h-11">
              <Link href="/dashboard/challenges">Cancel</Link>
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export function DemoChallengeDetailsView({
  challenge,
  contributions,
  onChange,
}: {
  challenge: DemoChallenge;
  contributions: DemoContribution[];
  onChange: ChangeFn;
}) {
  const { goal, accepted, inReview, needsFix, acceptedPct, pendingPct } =
    challengeMetrics(challenge);
  const rankedContributors = [...(challenge.contributors ?? [])].sort(
    (a, b) => b.accepted - a.accepted || b.submitted - a.submitted
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/dashboard/challenges"
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
        >
          ← All challenges
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link href={`/dashboard/challenge-winners?id=${challenge.id}`}>View recognition</Link>
          </Button>
          {challenge.status === 'completed' ? (
            <DemoChallengeMaktabaAction
              challenge={challenge}
              contributions={contributions}
              onChange={onChange}
            />
          ) : (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() =>
                onChange((data) => {
                  const row = data.challenges.find((r) => r.id === challenge.id);
                  if (row) {
                    row.status = 'completed';
                    row.timelineLabel = 'Completed';
                  }
                }, 'Challenge marked completed.')
              }
            >
              Mark complete
            </Button>
          )}
        </div>
      </div>

      <Card className="gap-4 rounded-2xl p-5 shadow-none">
        <div className="flex flex-wrap items-center gap-2">
          {challenge.language && <Badge variant="secondary">{challenge.language}</Badge>}
          {challenge.challengeType && <Badge variant="outline">{challenge.challengeType}</Badge>}
          {challenge.timelineLabel && <Badge variant="outline">{challenge.timelineLabel}</Badge>}
          {challenge.reviewQuorum && (
            <Badge variant="outline">{challenge.reviewQuorum} reviews to accept</Badge>
          )}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{challenge.description}</p>

        <div className="space-y-1.5">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${acceptedPct}%` }} />
            {pendingPct > 0 && (
              <div
                className="h-full bg-amber-400/80 dark:bg-amber-500/70"
                style={{ width: `${pendingPct}%` }}
              />
            )}
          </div>
          <p className="text-sm font-medium tabular-nums">
            {accepted} / {goal} accepted ({acceptedPct}%)
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {inReview} awaiting review · {needsFix} needs fix · {challenge.activeNow ?? 0} active
            now
          </p>
        </div>

        {(challenge.prompts?.length ?? 0) > 0 && (
          <div className="space-y-1.5 rounded-xl bg-muted/30 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Starter prompts ({challenge.prompts!.length})
            </p>
            <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
              {challenge.prompts!.map((prompt, index) => (
                <li key={index}>{prompt}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            className="min-h-11"
            variant={challenge.joined ? 'outline' : 'default'}
            onClick={() =>
              onChange((data) => {
                const row = data.challenges.find((r) => r.id === challenge.id)!;
                row.joined = !row.joined;
                row.participants += row.joined ? 1 : -1;
              }, 'Challenge participation updated.')
            }
          >
            {challenge.joined ? 'Leave challenge' : 'Join challenge'}
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href={`/dashboard/submit-entry?id=${challenge.id}`}>Contribute entry</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/validate">Review submissions</Link>
          </Button>
        </div>
      </Card>

      <Card className="gap-3 rounded-2xl p-5 shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Public contributors</h2>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {rankedContributors.length} listed
          </span>
        </div>
        {rankedContributors.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No contributors added yet. Use the panel below to invite speakers.
          </p>
        ) : (
          <ol className="divide-y divide-border/60">
            {rankedContributors.map((entry, idx) => (
              <li
                key={`${entry.handle}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-7 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">
                    #{idx + 1}
                  </span>
                  <div>
                    <p className="font-medium leading-tight">
                      {entry.name}{' '}
                      <Badge variant="outline" className="ml-1.5 text-[10px]">
                        {entry.role}
                      </Badge>
                    </p>
                    <p className="text-xs text-muted-foreground">@{entry.handle}</p>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-medium">{entry.accepted} accepted</p>
                  <p className="text-xs text-muted-foreground">{entry.submitted} submitted</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <ChallengeInvitePanel
        challenge={challenge}
        onAddContributor={(member) =>
          onChange((data) => {
            const row = data.challenges.find((r) => r.id === challenge.id);
            if (!row) return;
            row.contributors = row.contributors ?? [];
            row.contributors.push(member);
            row.participants += 1;
          }, `${member.name} added as ${member.role}.`)
        }
      />
    </div>
  );
}
