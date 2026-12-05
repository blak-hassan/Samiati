import Link from 'next/link';
import { Mail } from 'lucide-react';
import { PublicPageHeader } from '@/components/public/PublicPageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BILLING_SUPPORT_HREF } from '@/lib/pricing';

export default function PaymentsPaused({ page }: { page: 'billing' | 'checkout' }) {
  const isCheckout = page === 'checkout';

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PublicPageHeader
        backHref={isCheckout ? '/pricing' : '/dashboard/settings/all'}
        backLabel={isCheckout ? 'Back to plans' : 'Back to all settings'}
      />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-10 sm:px-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary-ink">
          Samiati beta
        </p>
        <h1 className="mb-5 font-editorial text-4xl tracking-tight">
          {isCheckout ? 'Checkout is not available' : 'Billing help'}
        </h1>
        <Card className="gap-4 p-5 sm:p-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Billing and checkout are unavailable in this beta. Paid prices are proposals only;
            you cannot buy or activate a paid plan from this page.
          </p>
          <nav aria-label="Plan and billing help" className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href={isCheckout ? '/pricing' : '/pricing?from=billing'}>
                Explore beta plans
              </Link>
            </Button>
            <Button asChild variant="outline">
              <a href={BILLING_SUPPORT_HREF}>
                <Mail className="size-4" aria-hidden="true" />
                Email billing support
              </a>
            </Button>
          </nav>
          <p className="text-xs leading-relaxed text-muted-foreground">
            If you came here about a payment, this page does not confirm its status.
          </p>
        </Card>
      </main>
    </div>
  );
}
