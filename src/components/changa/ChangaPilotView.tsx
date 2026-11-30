'use client';

import { useUser } from '@clerk/nextjs';
import { useConvexAuth, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Component, useState, type ReactNode } from 'react';
import { api } from '../../../convex/_generated/api';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { isDemoMode } from '@/lib/appMode';
import { CHANGA_LANGUAGE_OPTIONS } from '@/lib/changa';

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
    <header className="flex flex-wrap items-start gap-3">
      <Button asChild variant="ghost" size="icon" className="size-11 rounded-full">
        <Link
          href={backHref}
          aria-label={backHref === '/dashboard' ? 'Back to Samiati' : 'Back to Changa'}
        >
          <ArrowLeft className="size-5" />
        </Link>
      </Button>
      <div className="min-w-44 flex-1">
        <h1 className="font-editorial text-4xl tracking-tight">{title}</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {actions}
    </header>
  );
}

export function ChangaPilotShell({ children }: { children: ReactNode }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="min-h-dvh bg-background px-4 py-6 sm:px-8 sm:py-10"
    >
      <div className="mx-auto max-w-4xl space-y-5">{children}</div>
    </main>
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
  if (!user?.id || !isAuthenticated)
    return (
      <PilotNotice title={title}>
        <p>Sign in to open Changa.</p>
      </PilotNotice>
    );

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
      </PilotNotice>
    );
  return children({ accountId, access });
}
