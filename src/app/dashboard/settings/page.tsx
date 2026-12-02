'use client';

import AccountPreferencesPanel from '@/components/settings/AccountPreferencesPanel';
import { useNavigation } from '@/hooks/useNavigation';
import { useUser as useClerkUser, useClerk as useClerkAuth } from '@clerk/nextjs';
import { useUser as useMockUser, useClerk as useMockClerk } from '@/app/MockProviders';
import { isDemoMode } from '@/lib/appMode';
import { Screen } from '@/types';

const useUser = isDemoMode ? useMockUser : useClerkUser;
const useClerk = isDemoMode ? useMockClerk : useClerkAuth;

export default function SettingsPage() {
  const { navigate } = useNavigation();
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();

  if (!isLoaded) {
    return null;
  }

  return (
    <AccountPreferencesPanel
      name={isDemoMode ? 'Preview account' : user?.fullName || 'Guest'}
      email={isDemoMode ? null : (user?.primaryEmailAddress?.emailAddress ?? null)}
      navigate={navigate}
      onSignOut={async () => {
        await signOut();
        navigate(Screen.WELCOME);
      }}
    />
  );
}
