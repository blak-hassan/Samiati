'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckoutForm } from '../../components/CheckoutForm';
import { Suspense } from 'react';
import { isDemoMode } from '@/lib/appMode';
import DemoBilling from '@/demo/DemoBilling';
import { BillingAvailability } from '../../components/shared/BetaFeatureUnavailable';
import { PublicPageHeader } from '@/components/public/PublicPageHeader';

type Plan = 'free' | 'learner' | 'fluent';

const planDetails: Record<Plan, { name: string; price: string; period: string }> = {
  free: { name: 'Free beta', price: 'Free', period: '' },
  learner: { name: 'Pro (Proposed)', price: 'Ksh 500', period: '/month' },
  fluent: { name: 'Team (Proposed)', price: 'Ksh 2,000', period: '/month' },
};

function CheckoutContent() {
  const searchParams = useSearchParams();
  const planParam = searchParams.get('plan');
  const initialPlan: Plan =
    planParam === 'free' || planParam === 'fluent' || planParam === 'learner'
      ? planParam
      : 'learner';
  return <CheckoutPlan key={initialPlan} initialPlan={initialPlan} />;
}

function CheckoutPlan({ initialPlan }: { initialPlan: Plan }) {
  const router = useRouter();
  const [plan, setPlan] = React.useState<Plan>(initialPlan);
  const details = planDetails[plan];

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-lg px-4 py-8 sm:px-8 sm:py-12">
      <div className="mb-8 text-center">
        <h1 className="font-editorial text-4xl tracking-tight">Complete Your Purchase</h1>
        <p className="mt-2 text-muted-foreground">
          {details.name} Plan — {details.price}
          {details.period}
        </p>
      </div>

      <div className="mb-6 flex gap-2">
        {(['free', 'learner', 'fluent'] as const).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={plan === p}
            onClick={() => setPlan(p)}
            className={`min-h-11 flex-1 rounded-xl border p-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
              plan === p
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border/70 bg-card hover:bg-muted'
            }`}
          >
            {planDetails[p].name}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
        <CheckoutForm
          plan={plan}
          onSuccess={() => {
            router.push('/settings/billing');
          }}
          onCancel={() => {
            router.push('/pricing');
          }}
        />
      </div>

      <div className="mt-6 space-y-2 text-center text-xs text-muted-foreground">
        <p>Payments secured by Paystack</p>
        <p>Cancel anytime from your account settings</p>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  if (isDemoMode) return <DemoBilling checkout />;
  return (
    <BillingAvailability>
      <div className="min-h-dvh bg-background text-foreground">
        <PublicPageHeader backHref="/pricing" backLabel="Back to plans" />
        <Suspense
          fallback={
            <main id="main-content" className="mx-auto max-w-lg px-4 py-8 sm:px-8 sm:py-12">
              <p
                role="status"
                className="rounded-2xl border border-border/70 bg-card p-5 text-sm text-muted-foreground"
              >
                Loading checkout…
              </p>
            </main>
          }
        >
          <CheckoutContent />
        </Suspense>
      </div>
    </BillingAvailability>
  );
}
