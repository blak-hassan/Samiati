'use client';

import { createContext, useContext, useMemo, ReactNode } from 'react';
import { useAuth as useClerkAuth, useUser as useClerkUser } from '@clerk/nextjs';
import { useUser as useMockUser } from '@/app/MockProviders';
import { isDemoMode } from '@/lib/appMode';
import { User } from '@/types';

interface AuthContextType {
  user: User | null;
  isGuest: boolean;
  isLoaded: boolean;
  isSignedIn: boolean;
  clerkUser: {
    fullName: string | null;
    username: string | null;
    imageUrl: string;
  } | null;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  isGuest: true,
  isLoaded: false,
  isSignedIn: false,
  clerkUser: null,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const { userId, isLoaded } = useClerkAuth();
  const { user: mockUser } = useMockUser();
  const { user: clerkUserObj } = useClerkUser();

  const isSignedIn = Boolean(userId || mockUser);

  const clerkUser = useMemo<AuthContextType['clerkUser']>(() => {
    if (!isDemoMode && clerkUserObj) {
      return {
        fullName: clerkUserObj.fullName,
        username: clerkUserObj.username,
        imageUrl: clerkUserObj.imageUrl,
      };
    }
    if (mockUser) {
      return {
        fullName: mockUser.fullName,
        username: mockUser.username,
        imageUrl: mockUser.imageUrl,
      };
    }
    return null;
  }, [clerkUserObj, mockUser]);

  const user = useMemo<User | null>(
    () =>
      clerkUser
        ? {
            name: clerkUser.fullName || 'User',
            handle: '@' + (clerkUser.username || 'user'),
            avatar: clerkUser.imageUrl,
            isGuest: false,
          }
        : null,
    [clerkUser]
  );

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isGuest: !isSignedIn,
      isLoaded,
      isSignedIn,
      clerkUser,
    }),
    [user, isSignedIn, isLoaded, clerkUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useDemoCurrentUser(): AuthContextType {
  const { user, isLoaded, isSignedIn, demoProfile, languages } = useMockUser();
  return {
    isLoaded,
    isSignedIn,
    isGuest: !isSignedIn,
    clerkUser: user,
    user: user
      ? {
          name: user.fullName,
          handle: '@' + user.username,
          avatar: user.imageUrl,
          bio: demoProfile.bio,
          location: demoProfile.location,
          culturalBackground: demoProfile.culturalBackground,
          languages,
          isGuest: false,
        }
      : null,
  };
}
function useLiveCurrentUser() {
  return useContext(AuthContext);
}
export const useCurrentUser = isDemoMode ? useDemoCurrentUser : useLiveCurrentUser;
