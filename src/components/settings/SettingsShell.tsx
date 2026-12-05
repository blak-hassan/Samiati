'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  Bell,
  ChevronRight,
  CreditCard,
  Database,
  HelpCircle,
  Languages,
  LayoutGrid,
  MessageSquarePlus,
  Palette,
  Scale,
  Settings2,
  Shield,
  User,
  UserCog,
} from 'lucide-react';
import AccountPageHeader from './AccountPageHeader';
import SettingsSearch from './SettingsSearch';
import { SETTINGS_SECTIONS, VISIBLE_SETTINGS_SECTIONS, SettingsSectionId } from '@/lib/settings';
import { cn } from '@/lib/utils';

const SECTION_ICONS: Record<SettingsSectionId, React.ElementType> = {
  overview: LayoutGrid,
  general: Settings2,
  appearance: Palette,
  profile: UserCog,
  account: User,
  billing: CreditCard,
  notifications: Bell,
  privacy: Shield,
  data: Database,
  moderation: Shield,
  languages: Languages,
  support: HelpCircle,
  feedback: MessageSquarePlus,
  legal: Scale,
};

const EXTERNAL_WORKSPACE_SECTIONS = new Set<SettingsSectionId>(['feedback', 'billing']);

export interface SettingsShellProps {
  title: string;
  /** Rendered on the right of the header — e.g. a "Restore defaults" button. */
  headerAction?: React.ReactNode;
  /** The current settings area, used to highlight the rail. */
  activeSection?: SettingsSectionId;
  children: React.ReactNode;
  /** Hide the section rail. */
  hideRail?: boolean;
  /** Where the back arrow points. Defaults to Samiati chat so users never bounce through an intermediate page. */
  backHref?: string;
  /** Accessible label for the back arrow. */
  backLabel?: string;
}

/**
 * Shared chrome for every settings screen: a sticky header plus the section
 * rail with inline search on desktop so users can jump directly to any
 * setting or return straight to chat.
 */
const SettingsShell: React.FC<SettingsShellProps> = ({
  title,
  headerAction,
  activeSection,
  children,
  hideRail = false,
  backHref = '/dashboard',
  backLabel = 'Back to chat',
}) => {
  const pathname = usePathname();

  const resolvedActive =
    activeSection ??
    SETTINGS_SECTIONS.find((section) => section.path.split('?')[0] === pathname)?.id ??
    SETTINGS_SECTIONS.find((section) => {
      const basePath = section.path.split('?')[0];
      return section.id !== 'general' && pathname.startsWith(`${basePath}/`);
    })?.id;

  const navRef = useRef<HTMLElement>(null);
  const [canScrollRight, setCanScrollRight] = useState(true);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const sync = () => {
      setCanScrollRight(nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 8);
    };
    sync();
    nav.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    const activeEl = nav.querySelector<HTMLElement>('[aria-current="page"]');
    activeEl?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
    return () => {
      nav.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [resolvedActive]);

  useEffect(() => {
    let clearHighlight: (() => void) | undefined;
    const highlight = () => {
      clearHighlight?.();
      const hash = window.location.hash.slice(1);
      if (!hash) return;

      let id: string;
      try {
        id = decodeURIComponent(hash);
      } catch {
        // A malformed external bookmark must not crash this settings screen.
        return;
      }

      const target = document.getElementById(id);
      if (!target) return;
      const addedTabIndex = !target.hasAttribute('tabindex');
      if (addedTabIndex) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({
        block: 'center',
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
      target.classList.add('ring-2', 'ring-primary/60', 'ring-inset');
      const removeHighlight = () =>
        target.classList.remove('ring-2', 'ring-primary/60', 'ring-inset');
      const timer = window.setTimeout(removeHighlight, 2200);
      clearHighlight = () => {
        window.clearTimeout(timer);
        removeHighlight();
        if (addedTabIndex) target.removeAttribute('tabindex');
      };
    };
    highlight();
    window.addEventListener('hashchange', highlight);
    return () => {
      window.removeEventListener('hashchange', highlight);
      clearHighlight?.();
    };
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <AccountPageHeader
        title={title}
        backHref={backHref}
        backLabel={backLabel}
        actions={headerAction}
        wide={!hideRail}
      />

      <div
        className={cn(
          'mx-auto flex w-full flex-1 flex-col lg:flex-row',
          hideRail ? 'max-w-4xl' : 'max-w-6xl'
        )}
      >
        {!hideRail ? (
          <div className="relative flex shrink-0 items-center border-b border-border/70 lg:block lg:border-r lg:border-b-0">
            <nav
              ref={navRef}
              aria-label="Settings sections"
              className="min-w-0 flex-1 overflow-x-auto px-4 py-3 [scrollbar-width:none] lg:sticky lg:top-[calc(4rem+var(--demo-toolbar-offset))] lg:max-h-[calc(100dvh-4rem-var(--demo-toolbar-offset))] lg:w-64 lg:overflow-y-auto lg:py-6 lg:pr-4 lg:pl-8 lg:[scrollbar-width:thin]"
            >
              <div className="mb-3 hidden lg:block">
                <SettingsSearch compact />
              </div>
              <ul className="flex gap-1 lg:flex-col">
                {VISIBLE_SETTINGS_SECTIONS.map((section) => {
                  const Icon = SECTION_ICONS[section.id];
                  const isActive = resolvedActive === section.id;
                  const opensWorkspace = EXTERNAL_WORKSPACE_SECTIONS.has(section.id);
                  return (
                    <li key={section.id} className="shrink-0">
                      <Link
                        href={section.path}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors',
                          isActive
                            ? 'bg-primary/15 text-primary-ink'
                            : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                        )}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="flex-1">{section.title}</span>
                        {opensWorkspace ? (
                          <ArrowUpRight
                            className="size-3.5 shrink-0 opacity-60"
                            aria-hidden="true"
                          />
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            {canScrollRight && (
              <div className="flex shrink-0 items-center border-l border-border/50 bg-background px-1.5 py-2 lg:hidden">
                <button
                  type="button"
                  aria-label="Scroll to more settings sections"
                  onClick={() => navRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
                  className="inline-flex size-11 items-center justify-center rounded-xl border border-border/70 bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        ) : null}

        <main className="min-w-0 flex-1 px-4 pt-6 pb-12 sm:px-8" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
};

export default SettingsShell;
