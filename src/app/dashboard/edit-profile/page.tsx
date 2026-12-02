'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import EditProfileScreen, { ProfilePatch } from '@/components/screens/EditProfileScreen';
import AccountPageNotice from '@/components/settings/AccountPageNotice';
import { useNavigation } from '@/hooks/useNavigation';
import { useAppUser } from '@/hooks/useAppUser';
import { isDemoMode } from '@/lib/appMode';
import { LanguageSkill, User } from '@/types';

export default function EditProfilePage() {
  if (isDemoMode) return <DemoEditProfilePage />;
  return <ConnectedEditProfilePage />;
}

/** Demo mode edits the local profile copy; there is no Convex row to update. */
function DemoEditProfilePage() {
  const { navigate, goBack } = useNavigation();
  const { user, languages, setLanguages, demoProfile, setDemoProfile } = useAppUser();

  const appUser: User = {
    name: user?.fullName || demoProfile?.name || 'User',
    handle: '@' + (user?.username || 'you'),
    avatar: user?.imageUrl || '',
    isGuest: false,
    bio: demoProfile?.bio || '',
    location: demoProfile?.location || '',
    culturalBackground: demoProfile?.culturalBackground || '',
  };

  const handleSave = async (patch: ProfilePatch, photo?: File | null) => {
    if (photo !== undefined && photo !== null) {
      throw new Error('Profile photos are unavailable in demo mode.');
    }
    setDemoProfile({
      name: patch.name,
      bio: patch.bio,
      location: patch.location,
      culturalBackground: patch.culturalBackground,
      avatar: patch.avatar,
    });
    if (patch.languages) setLanguages(patch.languages);
  };

  return (
    <EditProfileScreen
      navigate={navigate}
      goBack={goBack}
      user={appUser}
      languages={languages}
      onSave={handleSave}
      canUploadPhoto={false}
    />
  );
}

/**
 * Signed-in editing. The profile page already falls back to the identity
 * provider when Convex has no row yet; editing must do the same instead of
 * declaring the profile unavailable.
 */
function ConnectedEditProfilePage() {
  const { navigate, goBack } = useNavigation();
  const { user: clerkUser, languages, setLanguages, setProfileImage } = useAppUser();
  const dashboard = useQuery(
    api.profile.queries.getDashboard,
    clerkUser?.id ? { expectedClerkId: clerkUser.id } : 'skip'
  );
  const updateProfile = useMutation(api.users.mutations.updateProfile);
  const [graceExpired, setGraceExpired] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setGraceExpired(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  const profile = dashboard?.profile;

  const appUser: User = profile
    ? {
        name: (profile.name as string) || clerkUser?.fullName || 'User',
        handle: '@' + ((profile.handle as string) || clerkUser?.username || 'user'),
        avatar: (profile.avatar as string | undefined) ?? clerkUser?.imageUrl ?? '',
        isGuest: !!profile.isGuest,
        bio: (profile.bio as string) || '',
        culturalBackground: profile.culturalBackground as string | undefined,
        location: profile.location as string | undefined,
      }
    : {
        name: clerkUser?.fullName || 'User',
        handle: '@' + (clerkUser?.username || 'user'),
        avatar: clerkUser?.imageUrl || '',
        isGuest: false,
        bio: '',
      };

  const profileLanguages: LanguageSkill[] =
    (profile?.languages as LanguageSkill[] | undefined) ?? languages;

  const handleSave = async (patch: ProfilePatch, photo?: File | null) => {
    let savedPatch = patch;
    if (photo !== undefined) {
      if (!setProfileImage) throw new Error('Sign in to update your photo.');
      const image = await setProfileImage({ file: photo });
      if (photo && !image.publicUrl)
        throw new Error('Your photo could not be uploaded. Please retry.');
      savedPatch = { ...patch, avatar: photo ? image.publicUrl! : '' };
    }
    await updateProfile({ ...savedPatch, expectedClerkId: clerkUser?.id });
    if (savedPatch.languages) {
      setLanguages(savedPatch.languages);
    }
    return savedPatch.avatar;
  };

  if (!clerkUser)
    return (
      <AccountPageNotice
        title="Edit Profile"
        onBack={goBack}
        message="Sign in to edit your profile."
      />
    );
  if (dashboard === undefined && !graceExpired)
    return (
      <AccountPageNotice
        title="Edit Profile"
        onBack={goBack}
        message="Loading your profile..."
        loading
      />
    );

  return (
    <EditProfileScreen
      key={profile ? `${clerkUser.id}-connected` : `${clerkUser.id}-local`}
      canUploadPhoto={!!setProfileImage}
      navigate={navigate}
      goBack={goBack}
      user={appUser}
      languages={profileLanguages}
      onSave={handleSave}
    />
  );
}
