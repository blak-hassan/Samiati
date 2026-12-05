import Link from 'next/link';
import { notFound } from 'next/navigation';

const review = [
  {
    number: '01',
    title: 'Explore plans',
    copy: 'Check what free access includes and how paid plans are explained. No real payment can be taken here.',
    href: '/pricing',
    action: 'Open pricing',
  },
  {
    number: '02',
    title: 'Start a chat',
    copy: 'Check the sidebar, composer, and language controls. This preview does not call the live reasoning model.',
    href: '/dashboard',
    action: 'Open Chat',
  },
  {
    number: '03',
    title: 'Browse Rada',
    copy: 'Open a tab, refresh the page, and check that its address preserves your place. Preview stories are sample content.',
    href: '/dashboard/rada',
    action: 'Open Rada',
  },
  {
    number: '04',
    title: 'Try Changa',
    copy: 'Open My Activity, try the language picker, and explore progress. Practice here is separate from real contributions.',
    href: '/review/changa',
    action: 'Open Changa',
  },
  {
    number: '05',
    title: 'Check sign-in',
    copy: 'Review the entry screen. A real Google sign-in needs to be checked separately on a connected deployment.',
    href: '/sign-in',
    action: 'Open sign-in',
  },
  {
    number: '06',
    title: 'Find a setting',
    copy: 'Try privacy or appearance. Connected account changes aren’t available in this demo.',
    href: '/dashboard/settings/all',
    action: 'Open Settings',
  },
] as const;

export default function MorningReviewPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== 'demo') notFound();

  return (
    <main
      id="main-content"
      className="min-h-dvh bg-background px-4 py-10 text-foreground sm:px-8 sm:py-16"
    >
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-4 border-b pb-7">
          <p className="text-sm font-semibold text-primary-ink">Samiati · Review build</p>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            Morning review
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
            Walk through the main journeys before approving any release. Nothing in this preview
            changes the live app.
          </p>
        </header>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {review.map((item) => (
            <li key={item.href} className="flex min-w-0 flex-col rounded-3xl border bg-card p-5">
              <p className="text-sm font-semibold tabular-nums text-primary-ink" aria-hidden="true">
                {item.number}
              </p>
              <h2 className="mt-2 font-display text-xl font-semibold">{item.title}</h2>
              <p className="mt-2 mb-4 text-sm leading-relaxed text-muted-foreground">{item.copy}</p>
              <Link
                href={item.href}
                className="mt-auto inline-flex min-h-11 items-center self-start rounded-xl border px-3.5 text-sm font-semibold outline-offset-4 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                {item.action}
              </Link>
              {item.number === '01' && (
                <Link
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary-ink hover:underline"
                  href="/review/checkout"
                >
                  See the checkout notice
                </Link>
              )}
              {item.number === '04' && (
                <Link
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary-ink hover:underline"
                  href="/dashboard/maktaba"
                >
                  Open Maktaba
                </Link>
              )}
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
