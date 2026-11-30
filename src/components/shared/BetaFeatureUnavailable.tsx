import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { isBetaSurfaceDeferred } from '../../../config/betaScope';

export function BillingAvailability({ children }: { children: ReactNode }) {
  if (!isBetaSurfaceDeferred('billing')) return children;
  return <BetaFeatureUnavailable feature="Billing and checkout" />;
}

export function BetaFeatureUnavailable({
  feature,
  unknown = false,
}: {
  feature: string;
  unknown?: boolean;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-5 px-6 py-16 text-foreground"
    >
      <p className="text-sm font-semibold text-primary">Samiati beta</p>
      <h1 className="font-display text-3xl font-bold tracking-tight">
        {unknown ? 'This page is unavailable' : 'Not available in this beta yet'}
      </h1>
      <p className="max-w-2xl leading-relaxed text-muted-foreground">
        {unknown
          ? 'This page is not part of the current Samiati beta.'
          : `The ${feature} feature is not part of the current Samiati beta. No live activity or successful action is shown here.`}
      </p>
      <nav aria-label="Available pages" className="flex flex-wrap gap-3">
        <Link
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-primary-foreground"
          href="/dashboard"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to chat
        </Link>
        <Link
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4"
          href="/languages"
        >
          Explore languages <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
        <Link
          className="inline-flex min-h-11 items-center rounded-xl border border-border px-4"
          href="/waitlist"
        >
          Register account interest
        </Link>
      </nav>
    </main>
  );
}
