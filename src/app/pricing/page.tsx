import type { Metadata } from 'next';
import Link from 'next/link';
import SamiatiLogo from '@/components/SamiatiLogo';
import { PublicPageHeader } from '@/components/public/PublicPageHeader';
import UpgradePlans from '@/components/pricing/UpgradePlans';

export const metadata: Metadata = {
  title: 'Beta access and planned pricing',
  description:
    'Explore Samiati’s free beta and ask about proposed plans. Paid plans are not available yet.',
  alternates: {
    canonical: new URL('/pricing', process.env.NEXT_PUBLIC_SITE_URL || 'https://samiati.ai'),
  },
};

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const fromSettings = (await searchParams).from === 'settings';
  const backHref = fromSettings ? '/dashboard/settings' : '/dashboard';
  const backLabel = fromSettings ? 'Back to settings' : 'Back to chat';

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PublicPageHeader backHref={backHref} backLabel={backLabel}>
        <Link
          href="/"
          aria-label="Samiati home"
          className="ml-auto inline-flex min-h-11 items-center rounded-xl px-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <SamiatiLogo size={32} className="[&_span]:text-foreground!" />
        </Link>
      </PublicPageHeader>

      <main id="main-content" tabIndex={-1} className="px-4 pt-10 pb-16 sm:px-8">
        <UpgradePlans />
      </main>
    </div>
  );
}
