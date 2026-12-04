'use client';

import * as React from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { UsageBar } from './UsageBar';
import { Button } from '@/components/ui/button';

interface SubscriptionManagerProps {
  userId: Id<'users'>;
}

const planDetails = {
  free: {
    name: 'Free beta',
    price: 'Free',
    period: '',
  },
  learner: {
    name: 'Pro (Proposed)',
    price: 'Ksh 500',
    period: '/month',
  },
  fluent: {
    name: 'Team (Proposed)',
    price: 'Ksh 2,000',
    period: '/month',
  },
  organization: {
    name: 'Business',
    price: 'Custom',
    period: '',
  },
};

export function SubscriptionManager({ userId }: SubscriptionManagerProps) {
  const subscription = useQuery(api.payments.billing.getActiveSubscription, { userId });

  const usage = useQuery(api.payments.usage.getUsageStats, {
    userId,
    tier: subscription?.plan ?? 'free',
  });

  const cancelSubscription = useMutation(api.payments.billing.cancelSubscription);

  if (subscription === undefined || usage === undefined) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded-lg bg-muted motion-safe:animate-pulse" />
        <div className="h-32 rounded-2xl bg-muted motion-safe:animate-pulse" />
      </div>
    );
  }

  if (subscription === null) {
    return (
      <div className="rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
        <p className="text-muted-foreground">
          No active subscription. Choose a plan to get started.
        </p>
      </div>
    );
  }

  const plan = planDetails[subscription.plan as keyof typeof planDetails];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold">{plan.name}</h3>
            <p className="text-sm text-muted-foreground">
              {plan.price}
              {plan.period}
              {subscription.status === 'active' && (
                <span className="ml-2 inline-flex items-center rounded-full border border-success/60 bg-success/10 px-2 py-0.5 text-xs font-medium text-foreground">
                  Active
                </span>
              )}
            </p>
          </div>
          {subscription.plan !== 'free' && (
            <Button
              type="button"
              variant="outline"
              onClick={() => cancelSubscription({ subscriptionId: subscription._id })}
              className="min-h-11 rounded-xl border-destructive/50"
            >
              Cancel
            </Button>
          )}
        </div>

        <div className="mt-4 text-sm text-muted-foreground">
          Current period: {new Date(subscription.currentPeriodStart).toLocaleDateString()} —{' '}
          {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
        <h4 className="font-display font-semibold">Current Period Usage</h4>
        <UsageBar label="AI Messages" current={usage.chat.current} limit={usage.chat.limit} />
        <UsageBar
          label="Translations"
          current={usage.translate.current}
          limit={usage.translate.limit}
        />
        <UsageBar
          label="Voice Messages"
          current={usage.voice.current}
          limit={usage.voice.limit}
          unit={` (${usage.voice.minutes.toFixed(1)} min)`}
        />
      </div>
    </div>
  );
}
