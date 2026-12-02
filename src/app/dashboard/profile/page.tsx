'use client';

export const dynamic = 'force-dynamic';

import dynamicImport from 'next/dynamic';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import { useNavigation } from '@/hooks/useNavigation';
import { useAppUser } from '@/hooks/useAppUser';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { LanguageSkill, User } from '@/types';
import { useEffect, useState } from 'react';
import { useConversationStats } from '@/hooks/useConversationHistory';
import { isDemoMode } from '@/lib/appMode';

const ProfileScreen = dynamicImport(() => import('@/components/screens/ProfileScreen'), {
  ssr: false,
});

export default function ProfilePage() {
  if (isDemoMode) return <ProfilePresentation />;
  if (!process.env.NEXT_PUBLIC_CONVEX_URL)
    return (
      <ServiceUnavailable
        feature="Your profile"
        active="profile"
        description="Your languages, conversations, and contributions, all in one place. Account activity will appear when this workspace is connected."
      />
    );
  return <LiveProfilePage />;
}

function LiveProfilePage() {
  const { user: clerkUser } = useAppUser();
  const realAccountId = clerkUser?.id;
  if (!realAccountId) return <ProfilePresentation />;
  return <ConnectedProfilePage key={realAccountId} accountId={realAccountId} />;
}

function ConnectedProfilePage({ accountId }: { accountId: string }) {
  const { navigate, goBack } = useNavigation();
  const { languages, user: clerkUser } = useAppUser();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const ready = !!clerkUser?.id && clerkUser.id === accountId && isAuthenticated && !authLoading;
  const dashboardResult = useQuery(
    api.profile.queries.getDashboard,
    ready ? { expectedClerkId: accountId } : 'skip'
  );
  const dashboard = ready ? dashboardResult : undefined;
  const stats = useConversationStats(ready ? accountId : null);

  // dashboard: undefined = still loading, null = resolved with no data
  const profile = dashboard?.profile ?? null;
  const fallbackName = clerkUser?.fullName || 'Guest';
  const fallbackHandle = clerkUser?.username ? `@${clerkUser.username}` : '@guest';

  // Transform database user to App User Type, falling back to clerkUser if profile is null
  const appUser: User = profile
    ? {
        name: (profile.name as string) || fallbackName,
        handle: (profile.handle as string) || fallbackHandle,
        avatar: (profile.avatar as string | undefined) ?? clerkUser?.imageUrl ?? '',
        isGuest: !!profile.isGuest,
        bio: (profile.bio as string) || '',
        culturalBackground: profile.culturalBackground as string | undefined,
        location: profile.location as string | undefined,
        xp: profile.xp as number | undefined,
        level: profile.level as number | undefined,
        badges: profile.badges as string[] | undefined,
        followerCount: profile.followerCount as number | undefined,
        followingCount: profile.followingCount as number | undefined,
        languages: profile.languages as LanguageSkill[] | undefined,
        role: profile.role as User['role'],
      }
    : {
        name: fallbackName,
        handle: fallbackHandle,
        avatar: clerkUser?.imageUrl || '',
        isGuest: !clerkUser,
        bio: '',
        xp: 0,
        level: 1,
        badges: [],
        followerCount: 0,
        followingCount: 0,
        languages: languages,
        role: 'member',
      };

  // Never block on Convex — show the profile immediately with fallback data.
  // When the query resolves, ProfileScreen re-renders with real data.
  //
  // The skeleton is shown for a short grace period only. If the query is
  // slow, unavailable, or the visitor is not signed in, the page falls back
  // to the profile we already have rather than showing a skeleton forever.
  const [graceExpired, setGraceExpired] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setGraceExpired(true), 1200);
    return () => clearTimeout(timer);
  }, []);
  const showSkeleton = dashboard === undefined && !graceExpired;

  return (
    <ProfileScreen
      ownerAccountId={ready && profile?.isMe ? accountId : undefined}
      user={appUser}
      navigate={navigate}
      goBack={goBack}
      isOwnProfile={ready && dashboard === undefined ? true : !!profile?.isMe}
      languages={languages}
      dashboard={dashboard ?? null}
      loading={showSkeleton}
      conversationCount={stats.stats?.conversationCount ?? null}
      messageCount={stats.stats?.messageCount ?? null}
      conversationStatsComplete={stats.stats?.complete ?? null}
    />
  );
}

function ProfilePresentation() {
  const { navigate, goBack } = useNavigation();
  const { languages, user: clerkUser } = useAppUser();
  const appUser: User = {
    name: clerkUser?.fullName || 'Guest',
    handle: clerkUser?.username ? `@${clerkUser.username}` : '@guest',
    avatar: clerkUser?.imageUrl || '',
    isGuest: !clerkUser,
    bio: '',
    xp: 0,
    level: 1,
    badges: [],
    followerCount: 0,
    followingCount: 0,
    languages,
    role: 'member',
  };
  return (
    <ProfileScreen
      user={appUser}
      navigate={navigate}
      goBack={goBack}
      isOwnProfile={false}
      canManageLanguages={isDemoMode && Boolean(clerkUser)}
      languages={languages}
      conversationCount={null}
      messageCount={null}
    />
  );
}
