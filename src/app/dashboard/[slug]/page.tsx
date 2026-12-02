'use client';

import { Suspense, use } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useMutation } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { useClerk as useClerkAuth } from '@clerk/nextjs';
import { useClerk as useMockClerk } from '@/app/MockProviders';
import { isDemoMode } from '@/lib/appMode';
import { LanguageSkill, Screen, User } from '@/types';
import { useNavigation } from '@/hooks/useNavigation';
import { useAppUser } from '@/hooks/useAppUser';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useAccountSettings } from '@/hooks/useAccountSettings';
import SignInPrompt from '@/components/auth/SignInPrompt';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { WorkspaceHeading, WorkspaceShell } from '@/components/shared/WorkspaceShell';

const useClerk = isDemoMode ? useMockClerk : useClerkAuth;

function ScreenLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

// Dynamic Screen Imports — each loads only when needed
const SettingsAccountScreen = dynamic(() => import('@/components/screens/SettingsAccountScreen'), {
  ssr: false,
});
const SettingsNotificationsScreen = dynamic(
  () => import('@/components/screens/SettingsNotificationsScreen'),
  { ssr: false }
);
const SettingsPrivacyScreen = dynamic(() => import('@/components/screens/SettingsPrivacyScreen'), {
  ssr: false,
});
const SettingsHelpScreen = dynamic(() => import('@/components/screens/SettingsHelpScreen'), {
  ssr: false,
});
const SettingsBlockedScreen = dynamic(() => import('@/components/screens/SettingsBlockedScreen'), {
  ssr: false,
});
const SettingsMutedScreen = dynamic(() => import('@/components/screens/SettingsMutedScreen'), {
  ssr: false,
});
const SettingsDataScreen = dynamic(() => import('@/components/screens/SettingsDataScreen'), {
  ssr: false,
});
const ManageLanguagesScreen = dynamic(() => import('@/components/screens/ManageLanguagesScreen'), {
  ssr: false,
});
const ChangaHome = dynamic(() => import('@/components/changa/ChangaHome'), { ssr: false });
const ChangaCampaigns = dynamic(() => import('@/components/changa/ChangaCampaigns'), {
  ssr: false,
});

type DashboardScreenProps = {
  params: Promise<{ slug: string }>;
};

export default function DashboardCatchAllPage(props: DashboardScreenProps) {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <WorkspaceShell>
        <p className="text-sm font-medium text-primary">Samiati community</p>
        <WorkspaceHeading title="A connection is needed here." />
        <Card className="gap-4 p-5 sm:p-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            This workspace needs the Samiati service to load account and community activity. No
            demonstration submissions or statistics are presented as real.
          </p>
          <nav aria-label="Available pages" className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/dashboard">Back to chat</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/languages">Explore languages</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/settings">Settings</Link>
            </Button>
          </nav>
        </Card>
      </WorkspaceShell>
    );
  }
  return <ConnectedDashboardScreen {...props} />;
}

function ConnectedDashboardScreen({ params }: DashboardScreenProps) {
  const { navigate, goBack } = useNavigation();
  const { user: clerkUser, languages, setLanguages, email, twoFactorEnabled } = useAppUser();
  const { isGuest } = useCurrentUser();
  const { notificationPreferences, privacy, setNotificationPreference, setPrivacyPreference } =
    useAccountSettings();
  const clerk = useClerk();
  const updateProfile = useMutation(api.users.mutations.updateProfile);

  // Unwrap params synchronously using React.use() where needed, but params is a Promise in Next.js 15+
  const resolvedParams = use(params);

  const slug = resolvedParams.slug;

  // Convert Slug to Screen Enum
  // e.g. "settings-account" -> "SETTINGS_ACCOUNT"
  const screenKey = slug.replace(/-/g, '_').toUpperCase();
  const screen = Screen[screenKey as keyof typeof Screen];

  // Transform Clerk User to App User
  const appUser: User = clerkUser
    ? {
        name: clerkUser.fullName || 'User',
        handle: '@' + (clerkUser.username || 'user'),
        avatar: clerkUser.imageUrl,
        isGuest: false,
        bio: 'Digital Storyteller',
      }
    : {
        name: 'Guest',
        handle: '@guest',
        avatar:
          'https://lh3.googleusercontent.com/aida-public/AB6AXuDKkfM9WqTPsqCfuM1KQIQ1QzsbiAaq2rab_EQ2MwL_8b9sbJ3-mIl3CjDCR888PPrsBNhkpl7tkden40rCqo3pJe3Sepe18k46KUvejTidyoAK941vcqejBnqRrcfC5hPZop_XFQ7S9jkteso1RvDSjv8s1JfGwGhOYE1uQ1M1J93quDxOniTqTNGD-1WZq2GOu_Z1EpzGjMzNeyvhYbuIwiqYK1TDLfGX5mpdg--_df6DoewiFO-RhrraeKpwY7MetQ94avb6spo',
        isGuest: true,
      };

  if (!screen) {
    return notFound();
  }

  const profileLanguages: LanguageSkill[] = appUser.languages ?? languages;

  const handleSaveLanguages = async (next: LanguageSkill[]) => {
    await updateProfile({ languages: next });
    setLanguages(next);
  };

  // The identity provider owns password, 2FA, sessions and account
  // deletion, so those actions hand off to its own account panel.
  const openAccountPanel = () => {
    const openUserProfile = (clerk as { openUserProfile?: () => void }).openUserProfile;
    if (typeof openUserProfile === 'function') {
      openUserProfile.call(clerk);
    }
  };

  // Render logic — each case only triggers the dynamic import of the screen it needs
  const renderScreen = () => {
    switch (screen) {
      // Settings sub-pages
      case Screen.SETTINGS_ACCOUNT:
        return (
          <SettingsAccountScreen
            user={appUser}
            email={email}
            twoFactorEnabled={twoFactorEnabled}
            onManageAccount={openAccountPanel}
            onChangePassword={() => navigate(Screen.CHANGE_PASSWORD)}
          />
        );
      case Screen.SETTINGS_NOTIFICATIONS:
        return (
          <SettingsNotificationsScreen
            notificationPreferences={notificationPreferences}
            onChange={setNotificationPreference}
          />
        );
      case Screen.SETTINGS_PRIVACY:
        return <SettingsPrivacyScreen privacy={privacy} onChange={setPrivacyPreference} />;
      case Screen.SETTINGS_BLOCKED:
        return <SettingsBlockedScreen />;
      case Screen.SETTINGS_MUTED:
        return <SettingsMutedScreen />;
      case Screen.SETTINGS_DATA:
        return <SettingsDataScreen />;
      case Screen.SETTINGS_HELP:
        return <SettingsHelpScreen />;

      case Screen.MANAGE_LANGUAGES:
        return (
          <ManageLanguagesScreen
            navigate={navigate}
            goBack={goBack}
            languages={profileLanguages}
            onSave={handleSaveLanguages}
          />
        );

      case Screen.CHANGA:
        if (isGuest)
          return (
            <SignInPrompt
              feature="Changa"
              description="Sign in to help your language with quick, consented tasks."
              navigate={navigate}
            />
          );
        return <ChangaHome onViewActivity={() => navigate(Screen.CHANGA_ACTIVITY)} />;

      case Screen.CHANGA_CAMPAIGNS:
        if (isGuest)
          return (
            <SignInPrompt
              feature="Changa"
              description="Sign in to view and join campaigns."
              navigate={navigate}
            />
          );
        return <ChangaCampaigns navigate={navigate} goBack={goBack} />;

      default:
        return <div>Screen {slug} not found</div>;
    }
  };

  return <Suspense fallback={<ScreenLoader />}>{renderScreen()}</Suspense>;
}
