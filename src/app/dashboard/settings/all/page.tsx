'use client';

import { useMemo } from 'react';
import SettingsScreen from '@/components/screens/SettingsScreen';
import { useNavigation } from '@/hooks/useNavigation';
import { useAppUser } from '@/hooks/useAppUser';
import { useClerk as useClerkAuth } from '@clerk/nextjs';
import { useClerk as useMockClerk } from '@/app/MockProviders';
import { isDemoMode } from '@/lib/appMode';
import { Screen, User } from '@/types';

const useClerk = isDemoMode ? useMockClerk : useClerkAuth;

/** The full settings overview workspace inside SettingsShell. */
export default function DetailedSettingsPage() {
  const { navigate } = useNavigation();
  const { user: clerkUser, isLoaded, demoProfile } = useAppUser();
  const { signOut } = useClerk();

  const appUser: User = useMemo(
    () =>
      clerkUser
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
            role: 'member',
          },
    [clerkUser, demoProfile]
  );

  if (!isLoaded) {
    return null;
  }

  return (
    <SettingsScreen
      navigate={navigate}
      onSignOut={async () => {
        await signOut();
        navigate(Screen.WELCOME);
      }}
      user={appUser}
    />
  );
}
