'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, Mail, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BILLING_SUPPORT_HREF } from '@/lib/pricing';
import { cn } from '@/lib/utils';

type PlanOption = '500' | '2000' | 'business';

const freePlanBenefits = [
  'Live text chat for invited accounts',
  'Explore experimental and planned languages',
  'Browse stories in Discover',
] as const;

const planOptions: ReadonlyArray<{ id: PlanOption; label: string; price: string }> = [
  { id: '500', label: 'Ksh 500', price: 'Ksh 500' },
  { id: '2000', label: 'Ksh 2,000', price: 'Ksh 2,000' },
  { id: 'business', label: 'Business', price: '' },
];

/** Proposed prices are information for enquiries, not purchasable entitlements. */
const UpgradePlans: React.FC = () => {
  const [planOption, setPlanOption] = useState<PlanOption>('500');
  const selectedPlan = planOptions.find((option) => option.id === planOption) ?? planOptions[0];
  const business = planOption === 'business';
  const enquiryUrl = new URL(BILLING_SUPPORT_HREF);
  enquiryUrl.searchParams.set(
    'subject',
    business
      ? 'Samiati business plan enquiry'
      : `Samiati proposed ${selectedPlan.price} monthly plan enquiry`
  );

  return (
    <div className="mx-auto w-full max-w-4xl">
      <header className="mb-8 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-ink">
          Samiati beta
        </p>
        <h1 className="mt-3 font-editorial text-4xl tracking-tight sm:text-5xl">
          Explore today. See what’s next.
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          Paid plans and checkout are not available in this beta. Explore the app now, or ask us
          about the plans we’re preparing.
        </p>
      </header>

      <section aria-label="Beta access and planned pricing" className="grid gap-5 md:grid-cols-2">
        <article className="flex flex-col rounded-3xl border border-border/70 bg-card p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold">Free beta</h2>
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
              Available to explore
            </span>
          </div>
          <h3 className="mt-7 font-display text-2xl font-semibold tracking-tight">
            Find your language
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Get to know Samiati. Live chat requires an invited account; public pages are open to
            everyone.
          </p>
          <ul className="mt-6 space-y-3">
            {freePlanBenefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>
          <p className="mt-7 text-3xl font-semibold tracking-tight">Free</p>
          <div className="mt-auto space-y-2 pt-6">
            <Button asChild className="min-h-12 w-full rounded-xl">
              <Link href="/languages">
                Explore languages <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="ghost" className="min-h-11 w-full rounded-xl">
              <Link href="/waitlist">Register account interest</Link>
            </Button>
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-primary/40 bg-linear-to-br from-primary/10 via-card to-card p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="size-4 text-primary-ink" aria-hidden="true" />
              Pro & teams
            </h2>
            <span className="rounded-full border border-primary/25 px-3 py-1 text-xs font-medium text-primary-ink">
              In development
            </span>
          </div>
          <div
            role="group"
            aria-label="Proposed plan to ask about"
            className="mt-6 grid grid-cols-3 gap-1 rounded-xl border border-border/70 bg-background/40 p-1"
          >
            {planOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={planOption === option.id}
                onClick={() => setPlanOption(option.id)}
                className={cn(
                  'min-h-11 rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  planOption === option.id
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true" className="mt-6">
            <h3 className="font-display text-2xl font-semibold tracking-tight">
              {business ? 'Business plans' : 'Pro, in the making'}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {business
                ? 'Team plans are still being prepared. Tell us what your team needs.'
                : 'We’re exploring two monthly price options. Features, usage limits, and differences between plans are still being defined.'}
            </p>
            <p className="mt-5 text-xs font-medium text-muted-foreground">
              {business
                ? 'Pricing to be confirmed'
                : 'Proposed monthly price · not available to buy'}
            </p>
            {!business && (
              <p className="mt-1 text-3xl font-semibold tracking-tight">
                {selectedPlan.price}{' '}
                <span className="text-sm font-normal text-muted-foreground">/ month</span>
              </p>
            )}
          </div>
          <div className="mt-auto pt-6">
            <Button asChild variant="outline" className="min-h-12 w-full rounded-xl">
              <a href={enquiryUrl.toString()}>
                <Mail className="size-4" aria-hidden="true" />
                {business ? 'Ask about team plans' : 'Ask about this plan'}
              </a>
            </Button>
            <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
              Opens your email app. An enquiry does not create a subscription.
            </p>
          </div>
        </article>
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-2 text-xs text-muted-foreground">
        <p>Have a question about an existing payment?</p>
        <a
          href={BILLING_SUPPORT_HREF}
          className="inline-flex min-h-11 items-center rounded-lg px-1 font-medium text-primary-ink underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Email billing support
        </a>
      </div>
    </div>
  );
};

export default UpgradePlans;
