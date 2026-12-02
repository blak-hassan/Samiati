import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Mail } from 'lucide-react';
import { isBetaSurfaceDeferred } from '../../../config/betaScope';
import { BILLING_SUPPORT_HREF, PLANS_FROM_SETTINGS_HREF } from '@/lib/pricing';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { WorkspaceHeading, WorkspaceShell } from './WorkspaceShell';

export function BillingAvailability({ children }: { children: ReactNode }) {
  if (!isBetaSurfaceDeferred('billing')) return children;
  return (
    <WorkspaceShell>
      <Button asChild variant="ghost" className="-ml-3">
        <Link href={PLANS_FROM_SETTINGS_HREF}>
          <ArrowLeft aria-hidden="true" />
          Back to plans
        </Link>
      </Button>
      <WorkspaceHeading title="Billing help" />
      <Card className="items-start gap-4 p-5 sm:p-6">
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          Billing and checkout are unavailable in this beta. Email support for help with an existing
          payment or subscription.
        </p>
        <Button asChild>
          <a href={BILLING_SUPPORT_HREF}>
            <Mail className="size-4" aria-hidden="true" />
            Email billing support
          </a>
        </Button>
      </Card>
    </WorkspaceShell>
  );
}

export function BetaFeatureUnavailable({
  feature,
  unknown = false,
}: {
  feature: string;
  unknown?: boolean;
}) {
  return (
    <WorkspaceShell>
      <Button asChild variant="ghost" className="-ml-3">
        <Link href="/dashboard">
          <ArrowLeft aria-hidden="true" />
          Back to chat
        </Link>
      </Button>
      <p className="text-sm font-semibold text-primary-ink">Samiati beta</p>
      <WorkspaceHeading
        title={unknown ? 'This page is unavailable' : 'Not available in this beta yet'}
      />
      <Card className="gap-4 p-5 sm:p-6">
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {unknown
            ? 'This page is not part of the current Samiati beta.'
            : `The ${feature} feature is not part of the current Samiati beta. No live activity or successful action is shown here.`}
        </p>
        <nav aria-label="Available pages" className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/languages">
              Explore languages <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/waitlist">Register account interest</Link>
          </Button>
        </nav>
      </Card>
    </WorkspaceShell>
  );
}
