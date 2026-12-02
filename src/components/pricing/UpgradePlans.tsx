'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BILLING_SUPPORT_HREF } from '@/lib/pricing';
import { cn } from '@/lib/utils';

type PlanOption = '500' | '2000' | 'business';

const freePlanBenefits = [
  'Live text chat for invited accounts',
  'Explore the languages you can use in chat',
  'Beta access',
] as const;

const planOptions: ReadonlyArray<{ id: PlanOption; label: string; price: string }> = [
  { id: '500', label: 'Ksh500', price: 'Ksh 500' },
  { id: '2000', label: 'Ksh2000', price: 'Ksh 2,000' },
  { id: 'business', label: 'Business', price: '' },
];

/** The two visible upgrade options; every other tier stays hidden. */
const UpgradePlans: React.FC = () => {
  const [planOption, setPlanOption] = useState<PlanOption>('500');
  const selectedPlan = planOptions.find((option) => option.id === planOption) ?? planOptions[0];

  return (
    <div className="mx-auto w-full max-w-4xl">
      {planOption === 'business' ? (
        <section className="mx-auto max-w-xl rounded-3xl border border-border/70 bg-card p-8 text-center">
          <h2 className="font-display text-2xl font-bold tracking-tight">Business plans</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Team plans are still being prepared. Talk to us about early access.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button type="button" variant="ghost" onClick={() => setPlanOption('500')}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to plans
            </Button>
            <Button asChild variant="outline" className="min-h-11 rounded-xl">
              <a href={BILLING_SUPPORT_HREF}>Email billing support</a>
            </Button>
          </div>
        </section>
      ) : (
        <section aria-label="Upgrade plans" className="grid gap-5 md:grid-cols-2">
          <article className="flex min-h-80 flex-col rounded-3xl border border-border/70 bg-card p-6">
            <h2 className="text-sm font-bold">Free</h2>
            <h3 className="mt-8 font-display text-2xl font-bold tracking-tight">
              Start exploring
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Explore Samiati and discover the languages you can use in chat.
            </p>
            <ul className="mt-6 space-y-3">
              {freePlanBenefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary-ink" aria-hidden="true" />
                  {benefit}
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              disabled
              className="mt-6 min-h-12 w-full rounded-full bg-transparent text-foreground hover:bg-transparent"
            >
              Your current plan
            </Button>
            <p className="mt-auto pt-8 text-2xl font-semibold tracking-tight">
              Free <span className="text-sm font-normal text-muted-foreground">/ month</span>
            </p>
          </article>

          <article className="flex min-h-80 flex-col rounded-3xl border border-primary bg-card p-6 shadow-lg shadow-primary/5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold">Pro</h2>
              <div
                role="group"
                aria-label="Pro plan options"
                className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-muted/40 p-0.5"
              >
                {planOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={planOption === option.id}
                    onClick={() => setPlanOption(option.id)}
                    className={cn(
                      'min-h-7 rounded-full px-3 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      planOption === option.id
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <h3 className="mt-8 font-display text-2xl font-bold tracking-tight">
              Frontier intelligence
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Our most powerful models and agents.
            </p>
            <Button asChild className="mt-6 min-h-12 w-full rounded-full">
              <Link href="/settings/billing">
                <Sparkles className="size-4" aria-hidden="true" />
                Upgrade to Pro
              </Link>
            </Button>
            <p className="mt-auto pt-8 text-2xl font-semibold tracking-tight">
              {selectedPlan.price}{' '}
              <span className="text-sm font-normal text-muted-foreground">/ month</span>
            </p>
          </article>
        </section>
      )}
    </div>
  );
};

export default UpgradePlans;
