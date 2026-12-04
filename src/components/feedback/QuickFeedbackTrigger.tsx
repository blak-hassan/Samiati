'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bug, Lightbulb, MessageSquarePlus } from 'lucide-react';
import FeedbackNewPostDialog from '@/components/settings/FeedbackNewPostDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDemoProductFeedback } from '@/hooks/useDemoProductFeedback';
import { useProductFeedback } from '@/hooks/useProductFeedback';
import { isDemoMode } from '@/lib/appMode';
import { PRODUCT_SUPPORT_HREF } from '@/lib/pricing';
import {
  FEEDBACK_PORTAL_PATH,
  feedbackPortalHref,
  type FeedbackFilters,
  type FeedbackKind,
} from '@/lib/productFeedback';

const EMPTY_FILTERS: FeedbackFilters = { sort: 'trending' };
const useBoard = isDemoMode ? useDemoProductFeedback : useProductFeedback;

function ConnectedQuickFeedbackModal({
  open,
  onOpenChange,
  initialKind,
  contextRoute,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialKind: FeedbackKind;
  contextRoute?: string;
}) {
  const router = useRouter();
  const data = useBoard(EMPTY_FILTERS, null, { view: 'board' });

  if (!data.canPost && !data.demo) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Share product feedback</DialogTitle>
            <DialogDescription>
              Sign in to submit feature requests, report bugs with screenshots, and get notified
              when updates ship.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button asChild variant="outline">
              <Link href={FEEDBACK_PORTAL_PATH} onClick={() => onOpenChange(false)}>
                Browse public board
              </Link>
            </Button>
            <Button asChild>
              <Link
                href={`/sign-in?redirect_url=${encodeURIComponent(FEEDBACK_PORTAL_PATH)}`}
                onClick={() => onOpenChange(false)}
              >
                Sign in
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <FeedbackNewPostDialog
      data={data}
      initialKind={initialKind}
      contextRoute={contextRoute}
      open={open}
      onOpenChange={onOpenChange}
      trigger={null}
      onOpenPost={(postId) => {
        onOpenChange(false);
        router.push(feedbackPortalHref(postId));
      }}
    />
  );
}

/**
 * In-app quick feedback trigger safe to mount anywhere in the dashboard shell:
 * Convex hooks are only mounted after the user opens the composer.
 */
export default function QuickFeedbackTrigger({
  onSelect,
  className,
}: {
  onSelect?: () => void;
  className?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>('feature');
  const [contextRoute, setContextRoute] = useState<string | undefined>(undefined);
  const canConnect = isDemoMode || Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

  function openComposer(nextKind: FeedbackKind) {
    const viewport =
      typeof window !== 'undefined' ? ` (${window.innerWidth}x${window.innerHeight})` : '';
    setContextRoute(pathname ? `${pathname}${viewport}` : undefined);
    setKind(nextKind);
    setOpen(true);
  }

  return (
    <>
      <div className={className}>
        <div className="flex min-h-10 items-center gap-1 rounded-lg pr-1 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground">
          <Link
            href={FEEDBACK_PORTAL_PATH}
            onClick={onSelect}
            className="flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <MessageSquarePlus className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Feedback</span>
          </Link>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              title="Submit a feature idea"
              aria-label="Quick submit feature idea"
              onClick={() => openComposer('feature')}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <Lightbulb className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              title="Report a bug on this page"
              aria-label="Quick report a bug"
              onClick={() => openComposer('bug')}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <Bug className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {open &&
        (canConnect ? (
          <ConnectedQuickFeedbackModal
            open={open}
            onOpenChange={setOpen}
            initialKind={kind}
            contextRoute={contextRoute}
          />
        ) : (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Feedback portal offline</DialogTitle>
                <DialogDescription>
                  Live feedback submissions are unavailable in this environment.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button asChild variant="outline">
                  <a href={PRODUCT_SUPPORT_HREF}>Email Samiati support</a>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ))}
    </>
  );
}
