'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, Check, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { WorkspaceHeading, WorkspaceShell } from '@/components/shared/WorkspaceShell';
import {
  BILLING_SUPPORT_HREF,
  FREE_BETA_PLAN_BENEFITS,
  resolveSettingsBackTarget,
} from '@/lib/pricing';
import { useDemoBilling, setDemoPlan, type DemoPlan } from './billing';

const DEMO_PLAN_USAGE: Record<DemoPlan, { used: number; limit: number }> = {
  Free: { used: 42, limit: 100 },
  Pro: { used: 72, limit: 300 },
  Team: { used: 180, limit: 1000 },
};

const DEMO_PLAN_META: Record<
  DemoPlan,
  {
    badge: string;
    price: string;
    description: string;
    features: readonly string[];
  }
> = {
  Free: {
    badge: 'Free beta · Available to explore',
    price: 'Free',
    description: 'Explore Samiati today with text chat, languages, Rada, Maktaba, and feedback.',
    features: FREE_BETA_PLAN_BENEFITS,
  },
  Pro: {
    badge: 'Proposed monthly · In development',
    price: 'Ksh 500 / month',
    description:
      'Proposed individual monthly plan. Final features and limits are still being defined.',
    features: [
      'Everything in Free beta',
      'Higher monthly chat & translation allowance',
      'Sample billing history & receipts preview',
    ],
  },
  Team: {
    badge: 'Proposed monthly · In development',
    price: 'Ksh 2,000 / month',
    description:
      'Proposed team & contributor plan. Final limits and team tools are still being defined.',
    features: [
      'Everything in Pro',
      'Shared allowance for community teams',
      'Priority support & custom Business enquiries',
    ],
  },
};

export function DemoUsage({
  hideBillingLink = false,
  billingFrom = 'settings',
}: {
  hideBillingLink?: boolean;
  billingFrom?: 'settings' | 'all' | 'account';
}) {
  const { plan } = useDemoBilling();
  const usage = DEMO_PLAN_USAGE[plan] ?? DEMO_PLAN_USAGE.Pro;
  const remaining = Math.max(0, usage.limit - usage.used);

  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">
        {plan === 'Free' ? 'Free beta' : plan}
        <span className="ml-2 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          Mock usage
        </span>
      </p>
      <p className="text-muted-foreground">
        {usage.used} of {usage.limit.toLocaleString()} sample messages used ·{' '}
        {remaining.toLocaleString()} remaining
      </p>
      <Progress
        aria-label="Mock message usage"
        className="h-2 w-full"
        value={usage.used}
        max={usage.limit}
      />
      <p className="text-xs text-muted-foreground">
        Illustrative limits for testing. Paid plans are not available to buy in this beta.
      </p>
      {!hideBillingLink && (
        <Link
          href={`/settings/billing?from=${billingFrom}`}
          className="inline-flex min-h-11 items-center font-medium text-primary-ink hover:underline"
        >
          View demo billing
        </Link>
      )}
    </div>
  );
}

export default function DemoBilling({ checkout = false }: { checkout?: boolean }) {
  const billing = useDemoBilling();
  const [notice, setNotice] = useState('');

  const fromParam =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('from') : null;
  const backTarget = resolveSettingsBackTarget(fromParam, {
    href: '/dashboard/settings/all',
    label: 'Back to all settings',
  });

  return (
    <WorkspaceShell>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backTarget.href}
          className="inline-flex min-h-11 items-center text-sm text-primary-ink hover:underline"
        >
          ← {backTarget.label}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5 rounded-xl">
            <Link href="/pricing?from=billing">
              Explore plans
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="min-h-10 gap-1.5 rounded-xl">
            <a href={BILLING_SUPPORT_HREF}>
              <Mail className="size-3.5" aria-hidden="true" />
              Billing enquiries
            </a>
          </Button>
        </div>
      </div>

      <WorkspaceHeading
        title={checkout ? 'Try a demo checkout' : 'Plans & billing'}
        description="Explore what is included in the Free beta and preview proposed Ksh monthly plans. No card details, money, or payment provider is used."
      />

      <Card className="gap-4 p-5">
        <DemoUsage hideBillingLink />
        <p className="text-sm text-muted-foreground">
          Sample payment method: Demo card ending 4242 · Paid checkout is not live during beta.
        </p>
      </Card>

      <section className="grid gap-4 md:grid-cols-3" aria-label="Sample plans">
        {(['Free', 'Pro', 'Team'] as const).map((plan) => {
          const isCurrent = plan === billing.plan;
          const meta = DEMO_PLAN_META[plan];
          return (
            <Card
              className={`flex flex-col gap-3 p-5 ${isCurrent ? 'border-primary/50 bg-primary/5' : ''}`}
              key={plan}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold">
                    {plan === 'Free' ? 'Free beta' : plan}
                  </h2>
                  {isCurrent && (
                    <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary-ink">
                      Current plan
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-medium text-muted-foreground">{meta.badge}</p>
              </div>

              <p className="text-lg font-semibold tracking-tight">{meta.price}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{meta.description}</p>

              <ul className="flex-1 space-y-2 pt-1">
                {meta.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                  >
                    <Check
                      className="mt-0.5 size-3.5 shrink-0 text-primary-ink"
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                variant={isCurrent ? 'secondary' : 'default'}
                disabled={isCurrent}
                onClick={() => {
                  setDemoPlan(plan);
                  setNotice(`${plan} plan activated locally. No payment was taken.`);
                }}
                className="mt-2 min-h-11"
              >
                {isCurrent ? 'Current plan' : `Switch to ${plan}`}
              </Button>
            </Card>
          );
        })}
      </section>

      {notice && (
        <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm">
          {notice}
        </p>
      )}

      <Card className="gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Sample invoices</h2>
          <Link
            href="/languages"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline"
          >
            Explore languages
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        {billing.invoices.map((invoice) => (
          <div
            key={invoice.id}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm"
          >
            <div>
              <p>{invoice.id}</p>
              <p className="text-xs text-muted-foreground">
                {invoice.date} · {invoice.status}
              </p>
            </div>
            <span>{invoice.amount}</span>
          </div>
        ))}
      </Card>
    </WorkspaceShell>
  );
}
