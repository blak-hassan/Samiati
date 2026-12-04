'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isLocalChangaPreview } from '../../../config/betaScope';
import { isDemoMode } from '@/lib/appMode';
import { isLocalChangaPilotUi } from '@/lib/changaPilotUi';
import { cn } from '@/lib/utils';

export type ChangaSectionLink = {
  readonly label: string;
  readonly href: string;
};

export const CHANGA_SECTION_LINKS: readonly ChangaSectionLink[] = [
  { label: 'Changa', href: '/dashboard/changa' },
  { label: 'Review', href: '/dashboard/validate' },
  { label: 'Challenges', href: '/dashboard/challenges' },
  { label: 'Maktaba', href: '/dashboard/maktaba' },
] as const;

export const CHANGA_PILOT_SECTION_LINKS: readonly ChangaSectionLink[] = [
  { label: 'Changa', href: '/dashboard/changa' },
  { label: 'Review', href: '/dashboard/validate' },
  { label: 'Challenges', href: '/dashboard/changa-campaigns' },
  { label: 'Maktaba', href: '/dashboard/maktaba' },
] as const;

export const CHANGA_CORE_SECTION_LINKS: readonly ChangaSectionLink[] = [
  { label: 'Maktaba', href: '/dashboard/maktaba' },
] as const;

export function getChangaSectionLinks(): readonly ChangaSectionLink[] {
  if (isDemoMode) return CHANGA_SECTION_LINKS;
  if (isLocalChangaPilotUi || isLocalChangaPreview) return CHANGA_PILOT_SECTION_LINKS;
  return CHANGA_CORE_SECTION_LINKS;
}

const reviewPaths = [
  '/dashboard/validate',
  '/dashboard/changa-validate',
  '/dashboard/review-entry',
  '/dashboard/curation',
  '/dashboard/manage-entries',
  '/dashboard/moderation-dashboard',
  '/dashboard/moderation-log',
];

const challengePaths = [
  '/dashboard/challenges',
  '/dashboard/challenge-details',
  '/dashboard/challenge-created',
  '/dashboard/challenge-winners',
  '/dashboard/add-challenge',
  '/dashboard/suggest-challenge',
];

const campaignPaths = ['/dashboard/changa-campaigns'];

export function ChangaSectionNav({ pathname }: { pathname?: string }) {
  const currentPathname = usePathname();
  const current = (pathname ?? currentPathname ?? '').replace(/\/$/, '');
  const links = getChangaSectionLinks();
  const hasCampaignsTab = links.some((item) => item.href === '/dashboard/changa-campaigns');
  const hasChallengesTab = links.some((item) => item.href === '/dashboard/challenges');
  const fallbackHref = links.some((item) => item.href === '/dashboard/changa')
    ? '/dashboard/changa'
    : '/dashboard/maktaba';

  const activeHref = reviewPaths.includes(current)
    ? '/dashboard/validate'
    : campaignPaths.includes(current) && hasCampaignsTab
      ? '/dashboard/changa-campaigns'
      : challengePaths.includes(current) && hasChallengesTab
        ? '/dashboard/challenges'
        : current === '/dashboard/maktaba'
          ? '/dashboard/maktaba'
          : fallbackHref;

  return (
    <nav
      aria-label="Changa sections"
      className="flex items-center gap-1 overflow-x-auto border-b border-border/70 pb-2 [scrollbar-width:none]"
    >
      {links.map(({ label, href }) => (
        <Link
          key={href}
          href={href}
          aria-current={activeHref === href ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-3.5 sm:text-sm',
            activeHref === href
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
