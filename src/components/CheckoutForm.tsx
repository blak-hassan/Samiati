'use client';

import * as React from 'react';
import Link from 'next/link';
import { useMutation, useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import LegalLinks from '@/components/legal/LegalLinks';
import { Button } from '@/components/ui/button';

interface CheckoutFormProps {
  plan: 'free' | 'learner' | 'fluent';
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function CheckoutForm({ plan, onSuccess, onCancel }: CheckoutFormProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const startSubscription = useMutation(api.payments.billing.startSubscription);
  const initializePayment = useAction(api.payments.paystack.initializePayment);

  const prices: Record<string, { cents: number; display: string }> = {
    free: { cents: 0, display: 'Free' },
    learner: { cents: 500, display: '$5' },
    fluent: { cents: 1500, display: '$15' },
  };

  const handleCheckout = async () => {
    setLoading(true);
    setError(null);

    try {
      // Free plan - just activate directly
      if (plan === 'free') {
        await startSubscription({ plan: 'free' });
        onSuccess?.();
        return;
      }

      // Paid plan - redirect to Paystack
      const subscriptionId = await startSubscription({ plan });

      const result = await initializePayment({
        subscriptionId,
        email: 'user@example.com',
        currency: 'USD',
      });

      if (result.authorizationUrl) {
        window.location.href = result.authorizationUrl;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setLoading(false);
    }
  };

  if (plan === 'free') {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-border/70 bg-muted/35 p-3 text-sm text-muted-foreground">
          Start using Samiati for free with basic features.
        </div>
        <LegalLinks />

        <Button
          type="button"
          onClick={handleCheckout}
          disabled={loading}
          className="min-h-11 w-full rounded-xl"
        >
          {loading ? 'Processing...' : 'Get Started Free'}
        </Button>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-sm text-foreground"
          >
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border/70 bg-muted/35 p-3 text-sm text-muted-foreground">
        You will be redirected to Paystack to complete your payment securely.
      </div>
      <LegalLinks />

      <p className="text-center text-xs leading-6 text-muted-foreground">
        Your first paid subscription payment has a seven-day full-refund guarantee.{' '}
        <Link
          href="/terms-of-service#cancellations-and-refunds"
          className="underline underline-offset-4"
        >
          See refund and cancellation terms
        </Link>
        . Statutory rights are unaffected.
      </p>

      <Button
        type="button"
        onClick={handleCheckout}
        disabled={loading}
        className="min-h-11 w-full rounded-xl"
      >
        {loading ? 'Processing...' : `Pay ${prices[plan].display}/month`}
      </Button>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-sm text-foreground"
        >
          {error}
        </div>
      )}

      <Button
        type="button"
        variant="ghost"
        onClick={onCancel}
        className="min-h-11 w-full rounded-xl"
      >
        Cancel
      </Button>
    </div>
  );
}
