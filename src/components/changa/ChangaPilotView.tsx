'use client';

import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Component, useState, type ComponentProps, type ReactNode } from 'react';
import { api } from '../../../convex/_generated/api';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import { WorkspaceHeading, WorkspaceShell } from '@/components/shared/WorkspaceShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { isDemoMode } from '@/lib/appMode';
import { CHANGA_LANGUAGE_OPTIONS } from '@/lib/changa';
import { ChangaSectionNav } from './ChangaSectionNav';

type PilotAccess = Extract<
  FunctionReturnType<typeof api.changa.tasks.getPilotAccess>,
  { status: 'ready' }
>;
export type PilotLanguage = PilotAccess['languages'][number];
export type PilotTaskType = PilotAccess['taskTypes'][number];
export type ChangaPilotSession = { accountId: string; access: PilotAccess };

export function changaLanguageName(language: string) {
  return CHANGA_LANGUAGE_OPTIONS.find((option) => option.id === language)?.label ?? language;
}

export function ChangaPilotHeader({
  title,
  description,
  backHref,
  actions,
}: {
  title: string;
  description: string;
  backHref: string;
  actions?: ReactNode;
}) {
  return (
    <WorkspaceHeading
      title={title}
      description={description}
      actions={actions}
      back={
        <Button asChild variant="ghost" size="icon" className="rounded-full">
          <Link
            href={backHref}
            aria-label={backHref === '/dashboard' ? 'Back to Samiati' : 'Back to Changa'}
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
        </Button>
      }
    />
  );
}

export function ChangaPilotShell({ children, ...props }: ComponentProps<typeof WorkspaceShell>) {
  return (
    <WorkspaceShell {...props}>
      <ChangaSectionNav />
      {children}
    </WorkspaceShell>
  );
}

export class ChangaQueryBoundary extends Component<
  { children: ReactNode; fallback: (retry: () => void) => ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? this.props.fallback(() => this.setState({ failed: false }))
      : this.props.children;
  }
}

type PilotViewProps = {
  title: string;
  children: (session: ChangaPilotSession) => ReactNode;
};

export function ChangaPilotView(props: PilotViewProps) {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <ServiceUnavailable
        feature={props.title}
        active="changa"
        description="Connect your account to open the Changa pilot."
      />
    );
  }
  return <ConnectedPilotView {...props} />;
}

function PilotNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ChangaPilotShell>
      <ChangaPilotHeader title={title} description="Changa text pilot" backHref="/dashboard" />
      <Card className="gap-3 p-5">{children}</Card>
    </ChangaPilotShell>
  );
}

function ConnectedPilotView({ title, children }: PilotViewProps) {
  const { user, isLoaded } = useUser();
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (!isLoaded || isLoading)
    return (
      <PilotNotice title={title}>
        <p role="status">Connecting to your account…</p>
      </PilotNotice>
    );
  if (!user?.id || !isAuthenticated) {
    const returnPath =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard/')
        ? `${window.location.pathname}${window.location.search}`
        : '/dashboard/changa';
    return (
      <PilotNotice title={title}>
        <p>Sign in to open Changa.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild className="min-h-11">
            <Link href={`/sign-in?redirect_url=${encodeURIComponent(returnPath)}`}>Sign in</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard">Back to Samiati</Link>
          </Button>
        </div>
      </PilotNotice>
    );
  }

  return (
    <AccountPilotView key={user.id} accountId={user.id} title={title}>
      {children}
    </AccountPilotView>
  );
}

function AccountPilotView({ title, accountId, children }: PilotViewProps & { accountId: string }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <ChangaQueryBoundary
      key={attempt}
      fallback={() => (
        <PilotNotice title={title}>
          <p role="alert">We couldn’t load Changa.</p>
          <Button
            variant="outline"
            className="min-h-11 self-start"
            onClick={() => setAttempt(attempt + 1)}
          >
            Retry
          </Button>
        </PilotNotice>
      )}
    >
      <PilotAccessView title={title} accountId={accountId}>
        {children}
      </PilotAccessView>
    </ChangaQueryBoundary>
  );
}

function PilotAccessView({ title, accountId, children }: PilotViewProps & { accountId: string }) {
  const access = useQuery(api.changa.tasks.getPilotAccess, { expectedClerkId: accountId });
  if (access === undefined)
    return (
      <PilotNotice title={title}>
        <p role="status">Checking pilot access…</p>
      </PilotNotice>
    );
  if (access.status !== 'ready')
    return (
      <PilotNotice title={title}>
        <p>The Changa pilot is unavailable for this account.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/maktaba">Explore Maktaba</Link>
          </Button>
          <Button asChild variant="ghost" className="min-h-11">
            <Link href="/dashboard">Back to Samiati</Link>
          </Button>
        </div>
      </PilotNotice>
    );
  return children({ accountId, access });
}
