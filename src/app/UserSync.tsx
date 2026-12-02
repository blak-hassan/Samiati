'use client';

import { useAuth, useUser } from '@clerk/nextjs';
import { useConvexAuth, useMutation } from 'convex/react';
import { useEffect, useRef } from 'react';
import { api } from '../../convex/_generated/api';

const MAX_SYNC_RETRIES = 5;
const USER_SYNC_STORAGE_PREFIX = 'samiati:user-sync:';

export function UserSync() {
  const { userId, isLoaded } = useAuth();
  const { user: clerkUser } = useUser();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const storeUser = useMutation(api.users.mutations.store);
  const lastSyncedUserId = useRef<string | null>(null);
  const hasSynced = useRef(false);
  const syncRetries = useRef(0);

  useEffect(() => {
    if (!isLoaded || authLoading || !isAuthenticated || !userId || !clerkUser) return;

    if (lastSyncedUserId.current !== userId) {
      lastSyncedUserId.current = userId;
      hasSynced.current = false;
      syncRetries.current = 0;
    }

    if (hasSynced.current) return;

    const name = clerkUser.fullName || clerkUser.firstName || 'User';
    const handle = clerkUser.username || `user_${userId.slice(-8)}`;
    const avatar =
      clerkUser.imageUrl || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + userId;
    const email = clerkUser.emailAddresses?.[0]?.emailAddress;
    const storageKey = `${USER_SYNC_STORAGE_PREFIX}${userId}`;
    const fingerprint = JSON.stringify({ userId, name, handle, avatar, email: email ?? null });

    try {
      if (window.sessionStorage.getItem(storageKey) === fingerprint) {
        hasSynced.current = true;
        return;
      }
    } catch {
      // Session storage may be unavailable; fall back to network sync once per mount.
    }

    hasSynced.current = true;

    // `emailVerified` is intentionally not sent: the server derives it from
    // the trusted Clerk identity claim, never from the client payload.
    storeUser({
      name,
      handle,
      avatar,
      email,
    })
      .then(() => {
        try {
          window.sessionStorage.setItem(storageKey, fingerprint);
        } catch {
          // Ignore quota or storage restriction failures after a successful sync.
        }
      })
      .catch((err) => {
        // Reset so a later render can retry, but cap retries to avoid an
        // infinite loop if the Convex backend is unreachable. This closes
        // the Clerk↔Convex sync gap: a Clerk identity without a Convex
        // record would otherwise silently block all data operations.
        syncRetries.current += 1;
        if (syncRetries.current < MAX_SYNC_RETRIES) {
          hasSynced.current = false;
        } else {
          console.error('UserSync: failed to sync Clerk user to Convex after retries', err);
        }
      });
  }, [isLoaded, authLoading, isAuthenticated, userId, clerkUser, storeUser]);

  // Note: the onboarding flag is written by the `completeOnboarding`
  // mutation. There is no onboarding screen yet, so no redirect is issued
  // here — pointing at a missing route would strand the user on a 404.

  return null;
}
