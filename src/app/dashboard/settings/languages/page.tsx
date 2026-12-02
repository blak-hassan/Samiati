'use client';

import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import dynamic from 'next/dynamic';
import { api } from '../../../../../convex/_generated/api';
import { useNavigation } from '@/hooks/useNavigation';
import { useAppUser } from '@/hooks/useAppUser';
import { LanguageSkill } from '@/types';
import { isDemoMode } from '@/lib/appMode';
import AccountPageNotice from '@/components/settings/AccountPageNotice';

const ManageLanguagesScreen = dynamic(() => import('@/components/screens/ManageLanguagesScreen'), {
  ssr: false,
});

export default function ManageLanguagesPage() {
  return isDemoMode ? <DemoLanguagesPage /> : <ConnectedLanguagesPage />;
}

function DemoLanguagesPage() {
  const { navigate, goBack } = useNavigation();
  const { languages, setLanguages } = useAppUser();
  return (
    <ManageLanguagesScreen
      navigate={navigate}
      goBack={goBack}
      languages={languages}
      onSave={async (next) => setLanguages(next)}
      deviceOnly
    />
  );
}

function ConnectedLanguagesPage() {
  const { navigate, goBack } = useNavigation();
  const { user, isLoaded, setLanguages } = useAppUser();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const accountId = isLoaded && !isLoading && isAuthenticated ? user?.id : undefined;
  const dashboard = useQuery(
    api.profile.queries.getDashboard,
    accountId ? { expectedClerkId: accountId } : 'skip'
  );
  const updateProfile = useMutation(api.users.mutations.updateProfile);

  if (!isLoaded || isLoading || (accountId && dashboard === undefined)) {
    return (
      <AccountPageNotice
        title="Languages"
        onBack={goBack}
        message="Loading your languages…"
        loading
      />
    );
  }
  if (!accountId || !dashboard?.profile?.isMe || dashboard.profile.isGuest) {
    return (
      <AccountPageNotice
        title="Languages"
        onBack={goBack}
        message="Sign in to manage your profile languages."
      />
    );
  }
  const savedLanguages = (dashboard.profile.languages as LanguageSkill[] | undefined) ?? [];

  const handleSave = async (next: LanguageSkill[]) => {
    await updateProfile({ languages: next, expectedClerkId: accountId });
    setLanguages(next);
  };

  return (
    <ManageLanguagesScreen
      key={accountId}
      navigate={navigate}
      goBack={goBack}
      languages={savedLanguages}
      onSave={handleSave}
    />
  );
}
