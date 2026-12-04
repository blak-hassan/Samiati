'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Bell, CheckCheck, LogIn } from 'lucide-react';
import FeedbackBoard from '@/components/settings/FeedbackBoard';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDemoProductFeedback } from '@/hooks/useDemoProductFeedback';
import { useProductFeedback } from '@/hooks/useProductFeedback';
import { isDemoMode } from '@/lib/appMode';
import { PRODUCT_SUPPORT_HREF } from '@/lib/pricing';
import {
  FEEDBACK_PORTAL_PATH,
  FEEDBACK_ROADMAP_PATH,
  feedbackPortalHref,
  formatRelativeTime,
  parseFeedbackFiltersFromSearchParams,
  serializeFeedbackFiltersToSearchParams,
  type FeedbackBoardData,
  type FeedbackFilters,
  type FeedbackView,
} from '@/lib/productFeedback';
import { cn } from '@/lib/utils';

const useBoard = isDemoMode ? useDemoProductFeedback : useProductFeedback;

function FeedbackNotificationsPopover({
  data,
  onOpenPost,
}: {
  data: FeedbackBoardData;
  onOpenPost: (postId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const unread = data.unreadNotifications ?? 0;
  const items = data.notifications ?? [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Feedback updates${unread > 0 ? ` (${unread} unread)` : ''}`}
          className="relative size-9 rounded-full text-muted-foreground hover:text-foreground"
        >
          <Bell className="size-4" aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
          <h2 className="font-display text-sm font-bold">Feedback updates</h2>
          {unread > 0 && data.markNotificationsRead && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void data.markNotificationsRead?.()}
              className="h-7 gap-1 px-2 text-xs text-primary-ink"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all read
            </Button>
          )}
        </div>
        {items.length ? (
          <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (item.postId) onOpenPost(item.postId);
                    if (!item.isRead) void data.markNotificationsRead?.();
                  }}
                  className={cn(
                    'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/40',
                    !item.isRead && 'bg-primary/6'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{item.title}</span>
                    <time
                      dateTime={new Date(item.time).toISOString()}
                      className="shrink-0 text-[11px] text-muted-foreground"
                    >
                      {formatRelativeTime(item.time)}
                    </time>
                  </div>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {item.message}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-center text-xs text-muted-foreground">
            Follow any request to get notified here when its status changes or the team replies.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

const LAST_FEEDBACK_LIST_URL_KEY = 'samiati:feedback:last-list-url';

function PortalInner({
  initialView,
  routePostId,
}: {
  initialView: FeedbackView;
  routePostId?: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryPostId = searchParams.get('post') || null;
  const postId = routePostId ?? queryPostId;

  const activeView: FeedbackView =
    initialView === 'roadmap' || initialView === 'changelog' ? 'roadmap' : 'board';

  const urlFilters = parseFeedbackFiltersFromSearchParams(searchParams);
  const [filters, setFilters] = useState<FeedbackFilters>(() => ({
    ...urlFilters,
    ...(initialView === 'following' ? { following: true } : {}),
  }));

  function handleFiltersChange(next: FeedbackFilters) {
    setFilters(next);
    if (!postId) {
      const basePath = activeView === 'roadmap' ? FEEDBACK_ROADMAP_PATH : FEEDBACK_PORTAL_PATH;
      const qs = serializeFeedbackFiltersToSearchParams(next);
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    }
  }

  const effectiveFilters: FeedbackFilters =
    activeView === 'board' ? filters : { ...filters, following: undefined };

  const data = useBoard(effectiveFilters, postId, {
    view: activeView,
  });

  const currentQuery = serializeFeedbackFiltersToSearchParams(filters);
  const currentReturnPath = postId
    ? feedbackPortalHref(postId)
    : activeView === 'roadmap'
      ? FEEDBACK_ROADMAP_PATH
      : FEEDBACK_PORTAL_PATH;

  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(currentReturnPath)}`;

  function openPost(id: string | null) {
    if (id) {
      try {
        const basePath = activeView === 'roadmap' ? FEEDBACK_ROADMAP_PATH : FEEDBACK_PORTAL_PATH;
        window.sessionStorage.setItem(
          LAST_FEEDBACK_LIST_URL_KEY,
          currentQuery ? `${basePath}?${currentQuery}` : basePath
        );
      } catch {
        // Ignore storage errors in restricted environments.
      }
      router.push(feedbackPortalHref(id));
    } else {
      let destination = FEEDBACK_PORTAL_PATH;
      try {
        const saved = window.sessionStorage.getItem(LAST_FEEDBACK_LIST_URL_KEY);
        if (saved && saved.startsWith(FEEDBACK_PORTAL_PATH)) {
          destination = saved;
        }
      } catch {
        // Ignore storage errors in restricted environments.
      }
      router.push(destination);
    }
  }

  function navigateView(next: FeedbackView) {
    const cleaned: FeedbackFilters = { ...filters, status: undefined };
    setFilters(cleaned);
    if (next === 'roadmap' || next === 'changelog') router.push(FEEDBACK_ROADMAP_PATH);
    else router.push(FEEDBACK_PORTAL_PATH);
  }

  const navItems = [
    { id: 'board' as const, label: 'Feedback', href: FEEDBACK_PORTAL_PATH },
    { id: 'roadmap' as const, label: 'Roadmap', href: FEEDBACK_ROADMAP_PATH },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Single-row sticky portal header */}
      <header className="sticky top-[var(--demo-toolbar-offset)] z-30 border-b border-border/60 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="-ml-2 shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <Link href="/dashboard">
                <ArrowLeft className="size-4" aria-hidden="true" />
                <span>Back to Samiati</span>
              </Link>
            </Button>

            {/* Desktop inline nav tabs */}
            <nav
              aria-label="Feedback portal sections"
              className="hidden items-center gap-1 border-l border-border/60 pl-4 sm:flex"
            >
              {navItems.map(({ id, label, href }) => {
                const isActive = !postId && activeView === id;
                return (
                  <Link
                    key={id}
                    href={href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      navigateView(id);
                    }}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/14 font-semibold text-primary-ink'
                        : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                    )}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {data.canPost && (
              <FeedbackNotificationsPopover data={data} onOpenPost={(id) => openPost(id)} />
            )}
            {!data.canPost && !data.demo && (
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href={signInHref}>
                  <LogIn className="size-4" aria-hidden="true" />
                  Sign in
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile compact nav strip */}
        <nav
          aria-label="Feedback portal mobile sections"
          className="flex items-center gap-1 overflow-x-auto border-t border-border/40 px-4 py-1.5 [scrollbar-width:none] sm:hidden"
        >
          {navItems.map(({ id, label, href }) => {
            const isActive = !postId && activeView === id;
            return (
              <Link
                key={id}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  navigateView(id);
                }}
                className={cn(
                  'shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-primary/14 font-semibold text-primary-ink'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8"
      >
        <FeedbackBoard
          data={data}
          filters={effectiveFilters}
          onFiltersChange={handleFiltersChange}
          postId={postId}
          onOpenPost={openPost}
          view={activeView}
          onViewChange={navigateView}
          getPostHref={feedbackPortalHref}
          hideViewTabs
          signInHref={signInHref}
        />
      </main>

      <footer className="border-t border-border/40">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <p>Samiati Feedback</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/dashboard" className="hover:text-foreground hover:underline">
              Open Samiati
            </Link>
            <Link href="/privacy-policy" className="hover:text-foreground hover:underline">
              Privacy
            </Link>
            <Link href="/terms-of-service" className="hover:text-foreground hover:underline">
              Terms
            </Link>
            <a href={PRODUCT_SUPPORT_HREF} className="hover:text-foreground hover:underline">
              Support
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function FeedbackPortal({
  initialView = 'board',
  postId = null,
}: {
  initialView?: FeedbackView;
  postId?: string | null;
}) {
  if (!isDemoMode && !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <div className="flex min-h-dvh flex-col bg-background text-foreground">
        <header className="border-b border-border/60 bg-background/95">
          <div className="mx-auto flex min-h-14 max-w-4xl items-center px-4 sm:px-6">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="-ml-2 gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <Link href="/dashboard">
                <ArrowLeft className="size-4" aria-hidden="true" />
                <span>Back to Samiati</span>
              </Link>
            </Button>
          </div>
        </header>
        <main id="main-content" className="mx-auto max-w-2xl px-4 py-12 text-center">
          <p role="status" className="text-sm text-muted-foreground">
            The feedback portal is currently offline.{' '}
            <a href={PRODUCT_SUPPORT_HREF} className="font-semibold text-primary-ink underline">
              Email Samiati support
            </a>
          </p>
        </main>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-muted-foreground" role="status">
          Loading feedback portal…
        </div>
      }
    >
      <PortalInner initialView={initialView} routePostId={postId} />
    </Suspense>
  );
}
