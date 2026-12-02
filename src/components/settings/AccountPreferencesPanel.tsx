'use client';

import React, { useSyncExternalStore, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Clock3,
  LogOut,
  MessageSquare,
  Pencil,
  Settings,
  Sparkles,
  UserRound,
} from 'lucide-react';
import SamiatiLogo from '@/components/SamiatiLogo';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useSettings } from '@/hooks/useSettings';
import { FEEDBACK_PATH } from '@/lib/productFeedback';
import { PLANS_FROM_SETTINGS_HREF } from '@/lib/pricing';
import { THEME_LABELS } from '@/lib/settings';
import { Screen } from '@/types';

const DETAILED_SETTINGS_PATH = '/dashboard/settings/all';
const subscribeToClock = () => () => {};

/** Time until the next monthly usage reset, computed after mount to avoid hydration drift. */
function nextResetLabel(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const minutes = Math.max(1, Math.round((next.getTime() - now.getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

interface AccountPreferencesPanelProps {
  name: string;
  email?: string | null;
  navigate: (screen: Screen) => void;
  onSignOut: () => void;
}

/**
 * Compact account panel shown from the Settings entry: profile actions,
 * usage limits, the most common preferences, and sign out.
 */
const AccountPreferencesPanel: React.FC<AccountPreferencesPanelProps> = ({
  name,
  email,
  navigate,
  onSignOut,
}) => {
  const router = useRouter();
  const { settings } = useSettings();
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  // Server snapshot is null so hydration renders the stable fallback text.
  const resetLabel = useSyncExternalStore(subscribeToClock, nextResetLabel, () => null);

  return (
    <div className="flex min-h-dvh justify-center bg-background px-4 py-8 sm:px-8 sm:py-12">
      <div className="w-full max-w-[480px] self-start rounded-3xl border border-border/70 bg-card p-5 text-card-foreground sm:p-6">
        <div className="mb-3 flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Back to chat"
            onClick={() => navigate(Screen.HOME_CHAT)}
            className="-ml-2 size-10 rounded-full"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Button>
        </div>

        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <SamiatiLogo size={40} className="[&_span]:text-foreground!" />
          <div className="min-w-0 text-center">
            <p className="truncate text-sm font-bold tracking-tight">{name}</p>
            {email ? (
              <p className="truncate text-xs text-muted-foreground">{email}</p>
            ) : null}
          </div>
          <Button asChild variant="outline" size="sm" className="min-h-9 rounded-full px-3 text-xs">
            <Link href={PLANS_FROM_SETTINGS_HREF}>Upgrade</Link>
          </Button>
        </div>

        <section className="mt-7">
          <h2 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground">Profile</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => navigate(Screen.EDIT_PROFILE)}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border/70 bg-muted/30 text-sm font-semibold transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="size-4" aria-hidden="true" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => navigate(Screen.GUEST_PROFILE)}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border/70 bg-muted/30 text-sm font-semibold transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserRound className="size-4" aria-hidden="true" />
              Incognito mode
            </button>
          </div>
        </section>

        <section className="mt-7">
          <h2 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground">
            Usage limits
          </h2>
          <div className="rounded-2xl border border-border/70 bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold">Base</span>
              <span className="text-xs font-bold text-primary-ink">100% left</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full w-full rounded-full bg-primary" />
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock3 className="size-3.5" aria-hidden="true" />
              {resetLabel ? `Resets in ${resetLabel}` : 'Resets monthly'}
            </p>
          </div>
        </section>

        <section className="mt-7">
          <h2 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground">
            Preferences
          </h2>
          <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-muted/30">
            <button
              type="button"
              onClick={() => navigate(Screen.SETTINGS_APPEARANCE)}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <Sparkles className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-sm font-bold">Appearance</span>
              <span className="text-xs text-muted-foreground">{THEME_LABELS[settings.theme]}</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => router.push(DETAILED_SETTINGS_PATH)}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <Settings className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-sm font-bold">Settings</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => router.push(FEEDBACK_PATH)}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <MessageSquare className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-sm font-bold">Feedback</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
        </section>

        <button
          type="button"
          onClick={() => setShowSignOutDialog(true)}
          className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-destructive/20 bg-destructive/5 text-sm font-bold text-destructive transition-colors hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Sign out
        </button>
      </div>

      <AlertDialog open={showSignOutDialog} onOpenChange={setShowSignOutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out of Samiati?</AlertDialogTitle>
            <AlertDialogDescription>
              You will need to sign in again to access your account and saved content.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={onSignOut}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Log Out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AccountPreferencesPanel;
