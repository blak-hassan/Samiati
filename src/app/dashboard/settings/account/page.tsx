'use client';

import { useState } from 'react';
import { useClerk as useClerkAuth } from '@clerk/nextjs';
import { useClerk as useMockClerk } from '@/app/MockProviders';
import { isDemoMode } from '@/lib/appMode';
import { useDemoBilling } from '@/demo/billing';
import SettingsAccountScreen from '@/components/screens/SettingsAccountScreen';
import { useNavigation } from '@/hooks/useNavigation';
import { useAppUser } from '@/hooks/useAppUser';
import { Screen, User } from '@/types';

const useClerk = isDemoMode ? useMockClerk : useClerkAuth;

export default function SettingsAccountPage() {
  const { navigate } = useNavigation();
  const { user: clerkUser, email, twoFactorEnabled, demoProfile } = useAppUser();
  const clerk = useClerk();
  const demoBilling = useDemoBilling();
  const [notice, setNotice] = useState<string | null>(null);

  const appUser: User = clerkUser
    ? {
        name: (isDemoMode ? demoProfile?.name : null) || clerkUser.fullName || 'User',
        handle: '@' + (clerkUser.username || 'user'),
        avatar: (isDemoMode ? demoProfile?.avatar : null) || clerkUser.imageUrl || '',
        isGuest: false,
      }
    : {
        name: 'Guest',
        handle: '@guest',
        avatar: '',
        isGuest: true,
      };

  // The identity provider owns password, 2FA, sessions and account
  // deletion, so those actions hand off to its own account panel.
  const openAccountPanel = () => {
    if (!isDemoMode && !clerkUser) {
      setNotice('Sign in to manage your account security settings.');
      return;
    }
    const openUserProfile = (clerk as { openUserProfile?: () => void }).openUserProfile;
    if (typeof openUserProfile === 'function') {
      openUserProfile.call(clerk);
      return;
    }
    setNotice(
      isDemoMode
        ? 'Identity controls (email, 2FA, active sessions) are managed by Clerk in live mode. Use Edit profile or Change password to test local account flows.'
        : 'Sign in to manage your identity provider account settings.'
    );
  };

  return (
    <SettingsAccountScreen
      user={appUser}
      email={email}
      twoFactorEnabled={twoFactorEnabled}
      onManageAccount={openAccountPanel}
      onChangePassword={isDemoMode ? () => navigate(Screen.CHANGE_PASSWORD) : openAccountPanel}
      planLabel={isDemoMode ? `${demoBilling.plan} (demo)` : 'Free beta'}
      plansHref="/pricing?from=account"
      billingHref={isDemoMode ? '/settings/billing?from=account' : undefined}
      notice={notice}
      onSignOut={async () => {
        await clerk.signOut();
        navigate(Screen.WELCOME);
      }}
    />
  );
}
