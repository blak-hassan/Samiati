'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { WorkspaceHeading, WorkspaceShell } from '@/components/shared/WorkspaceShell';
import { useDemoBilling, setDemoPlan } from './billing';

export function DemoUsage({ hideBillingLink = false }: { hideBillingLink?: boolean }) {
  const { plan } = useDemoBilling();
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">
        {plan}
        <span className="ml-2 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
          Mock usage
        </span>
      </p>
      <p className="text-muted-foreground">72 of 300 sample messages used · 228 remaining</p>
      <Progress aria-label="Mock message usage" className="h-2 w-full" value={72} max={300} />
      <p className="text-xs text-muted-foreground">
        Illustrative limits for testing. No paid entitlement is granted.
      </p>
      {!hideBillingLink && (
        <Link
          href="/settings/billing"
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
  return (
    <WorkspaceShell>
      <Link
        href="/dashboard/settings"
        className="inline-flex min-h-11 items-center text-sm text-primary-ink hover:underline"
      >
        ← Back to settings
      </Link>
      <WorkspaceHeading
        title={checkout ? 'Try a demo checkout' : 'Plans & billing'}
        description="Local plan previews and sample receipts. No card details, money, or payment provider is used."
      />
      <Card className="gap-4 p-5">
        <DemoUsage hideBillingLink />
        <p className="text-sm text-muted-foreground">
          Sample payment method: Demo card ending 4242
        </p>
      </Card>
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Sample plans">
        {(['Free', 'Pro', 'Team'] as const).map((plan) => {
          const isCurrent = plan === billing.plan;
          return (
            <Card
              className={`gap-3 p-5 ${isCurrent ? 'border-primary/50 bg-primary/5' : ''}`}
              key={plan}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold">{plan}</h2>
                {isCurrent && (
                  <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-ink">
                    Current plan
                  </span>
                )}
              </div>
              <p className="text-sm font-medium">
                {plan === 'Free'
                  ? 'Free'
                  : plan === 'Pro'
                    ? 'Ksh 500 / month'
                    : 'Ksh 2,000 / month'}
              </p>
              <p className="flex-1 text-xs leading-relaxed text-muted-foreground">
                {plan === 'Free'
                  ? 'Essential chat and Rada reading experience.'
                  : plan === 'Pro'
                    ? 'Individual workspace with higher limits and billing history.'
                    : 'Shared workspace for community teams and contributors.'}
              </p>
              <Button
                variant={isCurrent ? 'secondary' : 'default'}
                disabled={isCurrent}
                onClick={() => {
                  setDemoPlan(plan);
                  setNotice(`${plan} plan activated locally. No payment was taken.`);
                }}
                className="min-h-11"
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
        <h2 className="text-lg font-semibold">Sample invoices</h2>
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
