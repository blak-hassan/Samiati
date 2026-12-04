'use client';

import * as React from 'react';
import { useQuery } from 'convex/react';
import { useRouter } from 'next/navigation';
import { api } from '../../../../convex/_generated/api';
import { SubscriptionManager } from '../../../components/SubscriptionManager';
import { PricingCard } from '../../../components/PricingCard';
import Link from 'next/link';
import { BillingAvailability } from '../../../components/shared/BetaFeatureUnavailable';
import { PublicPageHeader } from '@/components/public/PublicPageHeader';
import { Button } from '@/components/ui/button';
import { isDemoMode } from '@/lib/appMode';
import { BILLING_SUPPORT_HREF, FREE_BETA_PLAN_BENEFITS } from '@/lib/pricing';
import DemoBilling from '@/demo/DemoBilling';

const upgradePlans = [
  {
    title: 'Free beta',
    price: 'Free',
    priceSuffix: '',
    description: 'Available to explore today',
    features: [...FREE_BETA_PLAN_BENEFITS],
    cta: 'Explore plans',
    href: '/pricing?from=billing',
  },
  {
    title: 'Pro (Proposed)',
    price: 'Ksh 500',
    priceSuffix: 'month',
    description: 'Proposed individual plan — in development',
    features: [
      'Everything in Free beta',
      'Higher monthly chat & translation allowance',
      'Final features & limits are being defined',
    ],
    cta: 'Ask about Pro',
    href: BILLING_SUPPORT_HREF,
  },
  {
    title: 'Team (Proposed)',
    price: 'Ksh 2,000',
    priceSuffix: 'month',
    description: 'Proposed team plan — in development',
    features: [
      'Everything in Pro',
      'Shared allowance for community teams',
      'Custom Business options on request',
    ],
    cta: 'Ask about Team',
    href: BILLING_SUPPORT_HREF,
  },
];

export default function BillingPage() {
  if (isDemoMode) return <DemoBilling />;
  return (
    <BillingAvailability>
      <BillingContent />
    </BillingAvailability>
  );
}

function BillingContent() {
  const router = useRouter();
  // The subscription and usage queries are keyed by the Convex user id, so
  // it is resolved from the signed-in profile rather than hard-coded.
  const profile = useQuery(api.users.queries.getProfile, {});

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PublicPageHeader backHref="/dashboard/settings/all" backLabel="Back to all settings" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12"
      >
        <div className="mb-8">
          <h1 className="font-editorial text-4xl tracking-tight">Billing & Subscription</h1>
          <p className="mt-2 text-muted-foreground">Manage your subscription plan and view usage</p>
        </div>

        <section className="mb-12">
          <h2 className="mb-4 font-display text-xl font-semibold">Current Plan</h2>
          {profile ? (
            <SubscriptionManager userId={profile._id} />
          ) : (
            <p className="rounded-2xl border border-border/70 bg-card p-5 text-sm text-muted-foreground">
              {profile === undefined
                ? 'Loading your subscription…'
                : 'Sign in to view your subscription and usage.'}
            </p>
          )}
        </section>

        <section>
          <h2 className="mb-4 font-display text-xl font-semibold">Beta &amp; Proposed Plans</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {upgradePlans.map((plan) => (
              <PricingCard
                key={plan.title}
                title={plan.title}
                price={plan.price}
                priceSuffix={plan.priceSuffix}
                description={plan.description}
                features={plan.features}
                cta={plan.cta}
                onSelect={() => {
                  if (plan.href.startsWith('mailto:')) {
                    window.location.href = plan.href;
                  } else {
                    router.push(plan.href);
                  }
                }}
              />
            ))}
          </div>
        </section>

        <div className="mt-8 text-center">
          <Button asChild variant="outline" className="min-h-11 rounded-xl">
            <Link href="/pricing">View all pricing plans</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
