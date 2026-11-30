import type { Metadata } from 'next';
import Link from 'next/link';
import WaitlistHero from '../../components/waitlist/WaitlistHero';

export const metadata: Metadata = {
  title: 'Samiati waitlist',
  description: 'Register your Samiati account interest in beta availability.',
};

export default function WaitlistPage() {
  return (
    <main id="main-content" className="min-h-dvh bg-background px-4 py-16 text-foreground">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-8 text-center">
        <Link href="/" className="text-sm font-semibold text-primary hover:underline">
          Samiati
        </Link>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Account interest
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            Register your interest
          </h1>
          <p className="mx-auto mt-4 max-w-xl leading-relaxed text-muted-foreground">
            Register a Samiati account for consideration as beta access expands. This registration
            does not sign you up for email updates.
          </p>
        </div>
        <WaitlistHero />
        <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
          Continue exploring Samiati
        </Link>
      </div>
    </main>
  );
}
