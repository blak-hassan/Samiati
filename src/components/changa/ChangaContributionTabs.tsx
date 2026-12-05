'use client';

import Link from 'next/link';

export function ChangaContributionTabs({
  active,
  language,
}: {
  active: 'contribute' | 'activity';
  language?: string;
}) {
  const query = language ? '?language=' + encodeURIComponent(language) : '';
  const tabs = [
    ['contribute', 'Contribute', '/dashboard/changa'],
    ['activity', 'My activity', '/dashboard/changa-activity'],
  ] as const;
  return (
    <nav
      aria-label="Contribute and track activity"
      className="grid grid-cols-2 gap-1 rounded-2xl border bg-card p-1"
    >
      {tabs.map(([id, name, href]) => (
        <Link
          key={id}
          aria-current={id === active ? 'page' : undefined}
          href={href + query}
          className={
            'flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring ' +
            (id === active
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground')
          }
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
