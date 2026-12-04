'use client';

import React, { Component, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import { Screen } from '@/types';
import {
  ArrowLeft,
  Filter,
  Loader2,
  Search,
  SearchX,
  ShieldAlert,
  StickyNote,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { isDemoMode } from '@/lib/appMode';
import { changaTaskShortLabel } from '@/lib/changa';
import { formatModerationDecisionLabel } from '@/lib/changaReview';
import { getProductLanguage } from '@/lib/productLanguages';
import { ChangaSectionNav } from '@/components/changa/ChangaSectionNav';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface Props {
  navigate: (screen: Screen) => void;
  goBack: () => void;
  initialLanguage?: string;
}

const DECISION_FILTER_OPTIONS = [
  { key: 'all', label: 'All Decisions' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'needs_fix', label: 'Needs fix' },
  { key: 'escalated', label: 'Escalated' },
  { key: 'resume_peer_review', label: 'Resumed peer review' },
] as const;

function languageLabel(code: string) {
  return getProductLanguage(code)?.name ?? code;
}

function decisionStyle(decision: string, resolution?: string) {
  const key = resolution ?? decision;
  switch (key) {
    case 'accepted':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25';
    case 'rejected':
      return 'bg-destructive/15 text-destructive border border-destructive/25';
    case 'needs_fix':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25';
    case 'resume_peer_review':
      return 'bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-500/25';
    case 'escalated':
      return 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border border-orange-500/25';
    default:
      return 'bg-muted text-muted-foreground';
  }
}

class AuditLogErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Card className="mx-auto max-w-xl space-y-3 p-6 text-center">
        <ShieldAlert className="mx-auto size-7 text-muted-foreground" />
        <h2 className="font-semibold">Moderation audit log unavailable</h2>
        <p className="text-sm text-muted-foreground">
          This log is available to authorized language moderators and admins.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/validate">Community review</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/moderation-dashboard">Moderation queue</Link>
          </Button>
        </div>
      </Card>
    );
  }
}

function ConnectedAuditLogContent({
  isEmbedded = false,
  initialLanguage,
}: {
  isEmbedded?: boolean;
  initialLanguage?: string;
}) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const actor = user?.id;
  const [selectedLanguage, setSelectedLanguage] = useState<string>(initialLanguage ?? '');
  const [decisionFilter, setDecisionFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [referenceTime] = useState(() => Date.now());

  const auditRef = api.changa.validation?.listModerationAuditLog;
  const data = useQuery(
    auditRef ?? api.changa.validation.listValidationQueue,
    auditRef && actor && isLoaded && isAuthenticated && !isDemoMode
      ? {
          expectedClerkId: actor,
          ...(selectedLanguage ? { languageCode: selectedLanguage } : {}),
          ...(decisionFilter !== 'all' ? { decisionFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          limit: 60,
        }
      : 'skip'
  ) as
    | {
        managedLanguages: string[];
        items: Array<{
          _id: string;
          submissionId: string;
          languageCode: string;
          submissionType: string;
          sourceText?: string;
          targetText?: string;
          decision: string;
          resolution?: string;
          reason?: string;
          sourceRevision: number;
          reviewRound: number;
          createdAt: number;
          resolverName: string;
          resolverHandle: string;
        }>;
      }
    | undefined;

  const formatTimestamp = (timestamp: number) => {
    const diff = Math.max(0, referenceTime - timestamp);
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  if (authLoading || !isLoaded) {
    return (
      <div className="flex items-center justify-center p-10 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Loading moderation history…
      </div>
    );
  }

  if (!actor || !isAuthenticated) {
    return (
      <Card className="mx-auto max-w-xl space-y-3 p-6 text-center">
        <ShieldAlert className="mx-auto size-7 text-muted-foreground" />
        <h2 className="font-semibold">Sign in required</h2>
        <p className="text-sm text-muted-foreground">
          Sign in with a language moderator or admin account to view the Changa moderation audit
          log.
        </p>
        <Button asChild className="min-h-11">
          <Link href="/sign-in?redirect_url=%2Fdashboard%2Fmoderation-log">Sign in</Link>
        </Button>
      </Card>
    );
  }

  const managedLanguages = data?.managedLanguages ?? [];
  const items = data?.items ?? [];

  return (
    <div
      className={`flex flex-col ${!isEmbedded ? 'min-h-screen bg-background' : 'h-full'} transition-colors`}
    >
      {/* Filters */}
      <div className="space-y-3 border-b border-border/70 px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search moderation decisions"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search text, reason, or moderator…"
              className="min-h-11 w-full rounded-xl border border-input bg-background py-2 pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
          </div>
          {managedLanguages.length > 0 && (
            <div className="flex items-center gap-2">
              <Filter className="size-4 text-muted-foreground" aria-hidden="true" />
              <select
                aria-label="Filter by language"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <option value="">All managed languages</option>
                {managedLanguages.map((code) => (
                  <option key={code} value={code}>
                    {languageLabel(code)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div
          role="group"
          aria-label="Filter by decision type"
          className="flex flex-wrap gap-1.5"
        >
          {DECISION_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={decisionFilter === opt.key}
              onClick={() => setDecisionFilter(opt.key)}
              className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                decisionFilter === opt.key
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Decisions List */}
      <div className="flex-1 space-y-3 p-4 pb-24">
        {data === undefined ? (
          <div className="flex items-center justify-center p-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Fetching recorded decisions…
          </div>
        ) : items.length > 0 ? (
          items.map((entry) => (
            <Card key={entry._id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-foreground">{entry.resolverName}</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.resolverHandle} · {languageLabel(entry.languageCode)} ·{' '}
                    {changaTaskShortLabel(entry.submissionType)} · Rev {entry.sourceRevision}, round{' '}
                    {entry.reviewRound}
                  </p>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${decisionStyle(entry.decision, entry.resolution)}`}
                  >
                    {formatModerationDecisionLabel(entry.decision, entry.resolution)}
                  </span>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatTimestamp(entry.createdAt)}
                  </p>
                </div>
              </div>

              {(entry.sourceText || entry.targetText) && (
                <div className="space-y-1 rounded-lg bg-muted/30 p-3 text-sm">
                  {entry.sourceText && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold uppercase">Prompt:</span> {entry.sourceText}
                    </p>
                  )}
                  {entry.targetText && (
                    <p className="font-medium text-foreground">{entry.targetText}</p>
                  )}
                </div>
              )}

              {entry.reason && (
                <div className="flex items-start gap-2 text-xs text-muted-foreground">
                  <StickyNote className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p className="flex-1">{entry.reason}</p>
                </div>
              )}
            </Card>
          ))
        ) : (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-8 text-center">
            <SearchX className="mb-3 size-12 text-muted-foreground/40" aria-hidden="true" />
            <h3 className="text-base font-semibold text-foreground">No decisions found</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              No Changa review or moderation decisions match your current filters yet.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export const ModerationLogContent: React.FC<{
  isEmbedded?: boolean;
  initialLanguage?: string;
}> = ({ isEmbedded = false, initialLanguage }) => {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <Card className="mx-auto max-w-xl space-y-3 p-6 text-center">
        <ShieldAlert className="mx-auto size-7 text-muted-foreground" />
        <h2 className="font-semibold">Live audit log requires a connected workspace</h2>
        <p className="text-sm text-muted-foreground">
          Connect to Convex and sign in as a moderator to inspect recorded Changa decisions.
        </p>
      </Card>
    );
  }
  return (
    <AuditLogErrorBoundary>
      <ConnectedAuditLogContent isEmbedded={isEmbedded} initialLanguage={initialLanguage} />
    </AuditLogErrorBoundary>
  );
};

const ModerationLogScreen: React.FC<Props> = ({ goBack, initialLanguage }) => {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <ChangaSectionNav pathname="/dashboard/moderation-log" />
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goBack}
              aria-label="Go back"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
            >
              <ArrowLeft className="size-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Moderation audit log</h1>
              <p className="text-xs text-muted-foreground">
                Live Changa review decisions, escalations, and moderator resolutions.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/validate">Community review</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/moderation-dashboard">Moderation queue</Link>
            </Button>
          </div>
        </header>
        <Card className="overflow-hidden p-0">
          <ModerationLogContent isEmbedded initialLanguage={initialLanguage} />
        </Card>
      </div>
    </main>
  );
};

export default ModerationLogScreen;
