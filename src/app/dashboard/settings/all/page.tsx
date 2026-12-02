'use client';

import SettingsScreen from '@/components/screens/SettingsScreen';
import { useNavigation } from '@/hooks/useNavigation';
import { useUser as useClerkUser, useClerk as useClerkAuth } from '@clerk/nextjs';
import { useUser as useMockUser, useClerk as useMockClerk } from '@/app/MockProviders';
import { isDemoMode } from '@/lib/appMode';
import { useMemo } from 'react';
import { Screen, User } from '@/types';

const useUser = isDemoMode ? useMockUser : useClerkUser;
const useClerk = isDemoMode ? useMockClerk : useClerkAuth;

/** The full settings catalogue, reached from the compact account panel. */
export default function DetailedSettingsPage() {
  const { navigate } = useNavigation();
  const { user: clerkUser, isLoaded } = useUser();
  const { signOut } = useClerk();

  const appUser: User = useMemo(
    () =>
      clerkUser
        ? {
            name: clerkUser.fullName || 'User',
            handle: '@' + (clerkUser.username || 'user'),
            avatar: clerkUser.imageUrl,
            isGuest: false,
          }
        : {
            name: 'Guest',
            handle: '@guest',
            avatar:
              'https://lh3.googleusercontent.com/aida-public/AB6AXuDKkfM9WqTPsqCfuM1KQIQ1QzsbiAaq2rab_EQ2MwL_8b9sbJ3-mIl3CjDCR888PPrsBNhkpl7tkden40rCqo3pJe3Sepe18k46KUvejTidyoAK941vcqejBnqRrcfC5hPZop_XFQ7S9jkteso1RvDSjv8s1JfGwGhOYE1uQ1M1J93quDxOniTqTNGD-1WZq2GOu_Z1EpzGjMzNeyvhYbuIwiqYK1TDLfGX5mpdg--_df6DoewiFO-RhrraeKpwY7MetQ94avb6spo',
            isGuest: true,
            role: 'member',
          },
    [clerkUser]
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
