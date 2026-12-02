'use client';

import { useState } from 'react';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { useAppUser } from '@/hooks/useAppUser';
import { useConversationStats } from '@/hooks/useConversationHistory';
import { isDemoMode } from '@/lib/appMode';
import Link from 'next/link';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import AccountPageHeader from '@/components/settings/AccountPageHeader';
import { Button } from '@/components/ui/button';
import {
  Award,
  CheckCircle2,
  FileCheck2,
  Languages,
  MessageCircle,
  Mic,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  goBack: () => void;
}
type MilestoneFilter = 'All' | 'Recognized' | 'In progress';

export default function AllAchievementsScreen(props: Props) {
  const { user } = useAppUser();
  if (!process.env.NEXT_PUBLIC_CONVEX_URL)
    return (
      <ServiceUnavailable
        feature="Contribution milestones"
        active="profile"
        description="Milestones reflect real conversations and reviewed contributions. They will appear when your account is connected."
      />
    );
  const accountId = !isDemoMode ? (user?.id ?? null) : null;
  return accountId ? (
    <LiveMilestones key={accountId} {...props} accountId={accountId} />
  ) : (
    <GuestMilestones {...props} />
  );
}

function LiveMilestones({ goBack, accountId }: Props & { accountId: string }) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const { user } = useAppUser();
  const ready = !!user?.id && user.id === accountId && isAuthenticated && !authLoading;
  const dashboardResult = useQuery(
    api.profile.queries.getDashboard,
    ready ? { expectedClerkId: accountId } : 'skip'
  );
  const dashboard = ready ? dashboardResult : undefined;
  const stats = useConversationStats(ready ? accountId : null);
  const [filter, setFilter] = useState<MilestoneFilter>('All');
  const conversationCount = stats.stats?.conversationCount ?? null;
  const conversationComplete = stats.stats?.complete ?? null;
  const contribution = dashboard?.contribution;
  const milestones = [
    {
      title: 'A first conversation',
      description: 'Start your first Samiati conversation.',
      icon: MessageCircle,
      count: conversationCount,
      goal: 1,
    },
    {
      title: 'A word that helps',
      description: 'Have your first Changa contribution accepted.',
      icon: FileCheck2,
      count: contribution?.accepted ?? 0,
      goal: 1,
    },
    {
      title: 'A voice in the collection',
      description: 'Have a voice recording accepted after review.',
      icon: Mic,
      count: contribution?.voiceAccepted ?? 0,
      goal: 1,
    },
    {
      title: 'A thoughtful second opinion',
      description: 'Review a community contribution.',
      icon: ShieldCheck,
      count: contribution?.validationCount ?? 0,
      goal: 1,
    },
    {
      title: 'Language builder',
      description: 'Build a collection of 25 accepted contributions.',
      icon: Languages,
      count: contribution?.accepted ?? 0,
      goal: 25,
    },
    {
      title: 'Community care',
      description: 'Share your perspective through 10 community reviews.',
      icon: Award,
      count: contribution?.validationCount ?? 0,
      goal: 10,
    },
  ];
  const shown = milestones.filter(
    (item) =>
      filter === 'All' ||
      (filter === 'Recognized'
        ? item.count !== null && item.count >= item.goal
        : filter === 'In progress'
          ? item.count !== null &&
            (item.title !== 'A first conversation' ||
              conversationComplete !== false ||
              item.count >= item.goal) &&
            item.count < item.goal
          : true)
  );

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AccountPageHeader title="Achievements" onBack={goBack} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 pt-6 pb-12 sm:px-8">
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter milestones">
          {(['All', 'Recognized', 'In progress'] as const).map((item) => (
            <Button
              key={item}
              variant={filter === item ? 'secondary' : 'ghost'}
              aria-pressed={filter === item}
              className="min-h-11 rounded-xl"
              onClick={() => setFilter(item)}
            >
              {item}
            </Button>
          ))}
        </div>
        {!ready || dashboard === undefined ? (
          <p
            role="status"
            className="rounded-2xl border border-border/70 bg-card p-5 text-sm text-muted-foreground sm:p-6"
          >
            Loading your contribution milestones…
          </p>
        ) : !dashboard ? (
          <p className="rounded-2xl border border-dashed border-border/70 p-5 text-sm text-muted-foreground sm:p-6">
            Sign in to see milestones from your contribution history.
          </p>
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/70 p-5 text-sm text-muted-foreground sm:p-6">
            No milestones in this view yet. Your next contribution can start whenever you are ready.
          </p>
        ) : (
          <section className="grid gap-3 sm:grid-cols-2" aria-label="Your milestones">
            {shown.map(({ title, description, icon: Icon, count, goal }) => {
              const unknown =
                count === null ||
                (title === 'A first conversation' &&
                  conversationComplete === false &&
                  count < goal);
              const recognized = !unknown && count !== null && count >= goal;
              return (
                <article
                  key={title}
                  className={cn(
                    'rounded-2xl border border-border/70 bg-card p-5 text-card-foreground',
                    recognized && 'border-primary/40'
                  )}
                >
                  <div className="mb-5 flex items-center justify-between gap-2">
                    <Icon className="size-6 text-primary" aria-hidden="true" />
                    {recognized ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-success">
                        <CheckCircle2 className="size-4" />
                        Recognized
                      </span>
                    ) : unknown ? (
                      <span className="text-xs text-muted-foreground">History incomplete</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">In progress</span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold">{title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                  <p className="mt-5 text-xs text-muted-foreground">
                    {count === null
                      ? '—'
                      : title === 'A first conversation' && conversationComplete === false
                        ? `≥${count} conversations`
                        : `${Math.min(count, goal)} of ${goal}`}
                  </p>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}

function GuestMilestones({ goBack }: Props) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AccountPageHeader title="Achievements" onBack={goBack} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
        <section className="space-y-4 rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Sign in to see account-owned conversation and contribution milestones.
          </p>
          <Button asChild variant="outline" className="min-h-11 rounded-xl">
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </section>
      </main>
    </div>
  );
}
