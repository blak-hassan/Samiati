'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Screen, User as UserType } from '@/types';
import {
  ArrowUpRight,
  Bell,
  ChevronRight,
  CreditCard,
  Database,
  HelpCircle,
  LogOut,
  MessageSquarePlus,
  Palette,
  Scale,
  Shield,
  User,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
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
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSearch from '@/components/settings/SettingsSearch';
import RestoreDefaultsButton, {
  useChangedLabels,
} from '@/components/settings/RestoreDefaultsButton';
import { useSettings } from '@/hooks/useSettings';
import { useAccountSettings } from '@/hooks/useAccountSettings';
import { isDemoMode } from '@/lib/appMode';
import { useDemoBilling } from '@/demo/billing';
import { THEME_LABELS } from '@/lib/settings';
import { FEEDBACK_PORTAL_PATH } from '@/lib/productFeedback';

interface Props {
  navigate: (screen: Screen) => void;
  onSignOut: () => void;
  user: UserType;
}

interface OverviewTile {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
  external?: boolean;
}

/**
 * Unified "All settings" overview inside the persistent SettingsShell.
 * On large screens the left rail provides instant sideways navigation + search,
 * while the main column surfaces profile, plan status, and quick-jump cards.
 */
const SettingsScreen: React.FC<Props> = ({ onSignOut, user }) => {
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const { settings, resetAll } = useSettings();
  const { notificationPreferences, privacy } = useAccountSettings();
  const demoBilling = useDemoBilling();
  const changedLabels = useChangedLabels();

  const initial = (user.name?.trim() || 'S').charAt(0).toUpperCase();
  const activePlanLabel = isDemoMode ? `${demoBilling.plan} (demo)` : 'Free beta';

  const tiles: OverviewTile[] = [
    {
      id: 'section.account',
      title: 'Account',
      description: 'Email, password, two-factor authentication and sessions',
      href: '/dashboard/settings/account',
      icon: <User className="size-5" aria-hidden="true" />,
    },
    {
      id: 'section.appearance',
      title: 'Appearance',
      description: 'Theme, text size, contrast and chat behaviour',
      href: '/dashboard/settings/appearance',
      icon: <Palette className="size-5" aria-hidden="true" />,
      badge: THEME_LABELS[settings.theme],
    },
    {
      id: 'section.notifications',
      title: 'Notifications',
      description: 'Changa, moderation, sessions and weekly email digest',
      href: '/dashboard/settings/notifications',
      icon: <Bell className="size-5" aria-hidden="true" />,
      badge: notificationPreferences.pauseAll ? 'Paused' : 'Active',
    },
    {
      id: 'section.privacy',
      title: 'Privacy & Safety',
      description: 'Profile visibility, consent, blocked accounts and muted words',
      href: '/dashboard/settings/privacy',
      icon: <Shield className="size-5" aria-hidden="true" />,
      badge: privacy.profileVisible ? 'Public' : 'Private',
    },
    {
      id: 'section.data',
      title: 'Data & Storage',
      description: 'Data saver, media quality and account exports',
      href: '/dashboard/settings/data',
      icon: <Database className="size-5" aria-hidden="true" />,
      badge: settings.dataSaver ? 'Saver on' : undefined,
    },
    {
      id: 'section.feedback',
      title: 'Feedback & Roadmap',
      description: 'Suggest features, report bugs, and track upcoming releases',
      href: FEEDBACK_PORTAL_PATH,
      icon: <MessageSquarePlus className="size-5" aria-hidden="true" />,
      external: true,
    },
    {
      id: 'section.help',
      title: 'Help & Support',
      description: 'Frequently asked questions, assistant help and contact options',
      href: '/dashboard/settings/help',
      icon: <HelpCircle className="size-5" aria-hidden="true" />,
    },
    {
      id: 'section.privacy-policy',
      title: 'Privacy Policy',
      description: 'How your information is collected, used and protected',
      href: '/dashboard/privacy-policy',
      icon: <Scale className="size-5" aria-hidden="true" />,
    },
  ];

  return (
    <SettingsShell
      title="All settings"
      activeSection="overview"
      backHref="/dashboard"
      backLabel="Back to chat"
      headerAction={
        <RestoreDefaultsButton changedLabels={changedLabels} onRestore={() => resetAll()} />
      }
    >
      <div className="space-y-6">
        {/* Search on small/tablet screens (desktop has search in the left rail) */}
        <div className="lg:hidden">
          <SettingsSearch />
        </div>

        {/* Top overview row: Profile + Plan & Billing side by side on wider screens */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="justify-between gap-4 border-border/70 p-5">
            <div className="flex items-center gap-4">
              <Avatar className="size-14 rounded-full border border-border/70">
                <AvatarImage src={user.avatar || undefined} alt="" className="object-cover" />
                <AvatarFallback className="text-base font-bold">{initial}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-bold tracking-tight text-foreground">
                  {user.name}
                </h2>
                <p className="truncate text-xs font-medium text-muted-foreground">{user.handle}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" className="min-h-10 rounded-xl">
                <Link href="/dashboard/profile">View profile</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="min-h-10 rounded-xl">
                <Link href="/dashboard/edit-profile">Edit profile</Link>
              </Button>
            </div>
          </Card>

          <Card className="justify-between gap-4 border-primary/25 bg-primary/5 p-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-primary-ink">
                  <Zap className="size-4" aria-hidden="true" />
                  <h2 className="text-base font-bold">Plans &amp; Billing</h2>
                </div>
                <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-xs font-semibold text-foreground border border-border/60">
                  {activePlanLabel}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Explore Free beta benefits (chat, languages, Rada, Maktaba) and proposed Ksh plans.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline" className="min-h-10 rounded-xl">
                <Link href="/pricing?from=all">Explore plans</Link>
              </Button>
              {isDemoMode ? (
                <Button asChild size="sm" variant="ghost" className="min-h-10 gap-1.5 rounded-xl">
                  <Link href="/settings/billing?from=all">
                    <CreditCard className="size-4" aria-hidden="true" />
                    View billing
                  </Link>
                </Button>
              ) : null}
            </div>
          </Card>
        </div>

        {/* All settings quick-access grid */}
        <section aria-label="Settings categories" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold tracking-tight">Settings</h2>
            <Link
              href="/dashboard/terms-of-service"
              className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              Terms of Service
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {tiles.map((tile) => (
              <Link
                key={tile.id}
                id={tile.id}
                href={tile.href}
                className="group flex min-h-20 items-start gap-3.5 rounded-2xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-ink">
                  {tile.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {tile.title}
                    </span>
                    {tile.badge ? (
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                        {tile.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {tile.description}
                  </p>
                </div>
                {tile.external ? (
                  <ArrowUpRight
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary-ink"
                  />
                ) : (
                  <ChevronRight
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary-ink"
                  />
                )}
              </Link>
            ))}
          </div>
        </section>

        {/* Sign Out */}
        <div className="pt-2">
          <Button
            variant="ghost"
            onClick={() => setShowSignOutDialog(true)}
            className="w-full min-h-11 rounded-xl border border-destructive/15 bg-destructive/5 text-sm font-bold text-destructive transition-all hover:bg-destructive/10 active:scale-[0.99] gap-2"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </div>

      {/* Sign Out Confirmation Dialog */}
      <AlertDialog open={showSignOutDialog} onOpenChange={setShowSignOutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out of Samiati?</AlertDialogTitle>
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
              Sign out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsShell>
  );
};

export default SettingsScreen;
