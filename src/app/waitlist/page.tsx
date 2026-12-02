import type { Metadata } from 'next';
import Link from 'next/link';
import WaitlistHero from '../../components/waitlist/WaitlistHero';
import { PublicPageHeader } from '@/components/public/PublicPageHeader';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Samiati waitlist',
  description: 'Register your Samiati account interest in beta availability.',
};

export default function WaitlistPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PublicPageHeader backHref="/dashboard" backLabel="Back to chat">
        <Link
          href="/"
          className="font-display text-lg font-semibold tracking-tight hover:underline"
        >
          Samiati
        </Link>
      </PublicPageHeader>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-3xl px-4 py-8 text-center sm:px-8 sm:py-12"
      >
        <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
          Account interest
        </p>
        <h1 className="mt-3 font-editorial text-4xl tracking-tight sm:text-5xl">
          Register your interest
        </h1>
        <p className="mx-auto mt-4 max-w-xl leading-relaxed text-muted-foreground">
          Register a Samiati account for consideration as beta access expands. This registration
          does not sign you up for email updates.
        </p>
        <div className="mt-6 rounded-2xl border border-border/70 bg-card p-5 sm:p-8">
          <WaitlistHero />
        </div>
        <Button asChild variant="ghost" className="mt-4 min-h-11 rounded-xl">
          <Link href="/dashboard">Continue exploring Samiati</Link>
        </Button>
      </main>
    </div>
  );
}
