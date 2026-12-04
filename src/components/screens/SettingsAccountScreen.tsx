'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  CreditCard,
  Fingerprint,
  Key,
  Laptop,
  LogOut,
  Mail,
  Pencil,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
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
import SettingsRow from '@/components/settings/SettingsRow';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingsShell from '@/components/settings/SettingsShell';
import { User } from '@/types';

interface Props {
  user: User;
  /** The signed-in account's email address. */
  email: string | null;
  /** Whether two-factor authentication is active on the account. */
  twoFactorEnabled: boolean;
  /** Opens the identity provider's account panel (email, password, 2FA, delete). */
  onManageAccount: () => void;
  /** Navigates to the change-password screen. */
  onChangePassword: () => void;
  /** Current plan label shown in the Plan & Billing section. */
  planLabel?: string;
  /** Destination for exploring plans. */
  plansHref?: string;
  /** Optional billing page destination (shown when demo billing is active). */
  billingHref?: string;
  /** Optional inline status notice (e.g. when demo identity panel is unavailable). */
  notice?: string | null;
  /** Optional sign-out handler. */
  onSignOut?: () => void;
}

/**
 * Account settings.
 *
 * Reads real values from the identity provider (or local demo profile) and
 * provides direct access to profile editing, security, and plans/billing.
 */
const SettingsAccountScreen: React.FC<Props> = ({
  user,
  email,
  twoFactorEnabled,
  onManageAccount,
  onChangePassword,
  planLabel = 'Free beta',
  plansHref = '/pricing?from=account',
  billingHref,
  notice,
  onSignOut,
}) => {
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const initial = (user.name?.trim() || 'S').charAt(0).toUpperCase();

  return (
    <SettingsShell title="Account" activeSection="account">
      <div className="space-y-8">
        {/* Profile */}
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 bg-card p-5 sm:flex-row sm:justify-between">
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <Avatar className="size-16 border border-border/70">
              <AvatarImage src={user.avatar || undefined} alt="" className="object-cover" />
              <AvatarFallback className="text-lg font-bold">{initial}</AvatarFallback>
            </Avatar>
            <div className="text-center sm:text-left">
              <h2 className="text-lg font-bold text-foreground">{user.name}</h2>
              <p className="text-sm text-muted-foreground">{user.handle}</p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="min-h-10 gap-2 rounded-xl">
            <Link href="/dashboard/edit-profile">
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit profile
            </Link>
          </Button>
        </div>

        {notice ? (
          <p
            role="status"
            className="rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground"
          >
            {notice}
          </p>
        ) : null}

        <SettingsSection title="Account details">
          <SettingsRow
            id="account.username"
            title="Username"
            description={user.handle.replace('@', '')}
            icon={<UserIcon className="w-5 h-5" />}
            onClick={onManageAccount}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition-colors" />
            }
          />
          <SettingsRow
            id="account.email"
            title="Email"
            description={email ?? 'No email address on this account'}
            icon={<Mail className="w-5 h-5" />}
            onClick={onManageAccount}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition-colors" />
            }
          />
        </SettingsSection>

        <SettingsSection title="Plans & billing">
          <SettingsRow
            id="account.plans"
            title="Current plan"
            description={`${planLabel} — explore beta features and proposed monthly plans`}
            icon={<Sparkles className="w-5 h-5" />}
            control={
              <Button asChild variant="outline" size="sm" className="min-h-10 rounded-xl">
                <Link href={plansHref}>Explore plans</Link>
              </Button>
            }
          />
          {billingHref ? (
            <SettingsRow
              id="account.billing"
              title="Billing & usage"
              description="Preview plan allowances, explore beta benefits, and sample receipts"
              icon={<CreditCard className="w-5 h-5" />}
              control={
                <Button asChild variant="outline" size="sm" className="min-h-10 rounded-xl">
                  <Link href={billingHref}>View billing</Link>
                </Button>
              }
            />
          ) : null}
        </SettingsSection>

        <SettingsSection title="Security">
          <SettingsRow
            id="account.password"
            title="Change password"
            description="Update the password you sign in with"
            icon={<Key className="w-5 h-5" />}
            onClick={onChangePassword}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition-colors" />
            }
          />
          <SettingsRow
            id="account.twoFactor"
            title="Two-factor authentication"
            description={
              twoFactorEnabled
                ? 'On — a second step is required at sign in'
                : 'Off — add a second step to protect your account'
            }
            icon={<Fingerprint className="w-5 h-5" />}
            onClick={onManageAccount}
            control={
              <span
                className={`text-xs font-bold ${twoFactorEnabled ? 'text-rasta-green' : 'text-muted-foreground'}`}
              >
                {twoFactorEnabled ? 'On' : 'Off'}
              </span>
            }
          />
          <SettingsRow
            id="account.sessions"
            title="Active sessions"
            description="Review and sign out of devices"
            icon={<Laptop className="w-5 h-5" />}
            onClick={onManageAccount}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary transition-colors" />
            }
          />
        </SettingsSection>

        <SettingsSection title="Sign-in account">
          <SettingsRow
            id="account.delete"
            title="Manage sign-in account"
            description="Manage or remove your identity with the sign-in provider. This does not delete Samiati data."
            icon={<Fingerprint className="w-5 h-5" />}
            onClick={onManageAccount}
            control={
              <ChevronRight className="w-4 h-4 opacity-40 group-hover:opacity-100 transition-opacity" />
            }
          />
        </SettingsSection>

        <p className="px-2 text-xs leading-relaxed text-muted-foreground">
          Password, two-factor authentication, active sessions and sign-in identity are managed by
          your identity provider. Identity removal does not complete Samiati data deletion. Contact{' '}
          <a className="text-primary underline" href="mailto:hasb8882@gmail.com">
            hasb8882@gmail.com
          </a>{' '}
          to request a Samiati data copy or deletion.
        </p>

        {onSignOut ? (
          <div className="pt-1">
            <Button
              variant="ghost"
              onClick={() => setShowSignOutDialog(true)}
              className="w-full min-h-11 gap-2 rounded-xl border border-destructive/15 bg-destructive/5 text-sm font-bold text-destructive transition-all hover:bg-destructive/10"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        ) : null}
      </div>

      {onSignOut ? (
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
      ) : null}
    </SettingsShell>
  );
};

export default SettingsAccountScreen;
