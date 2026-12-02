'use client';

import { useEffect, useRef } from 'react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { isDemoMode } from '@/lib/appMode';
import { api } from '../../../convex/_generated/api';
import {
  applyServerSnapshot,
  takePendingNotifications,
  takePendingPrivacy,
} from '@/lib/accountSettings';
import { useAccountSettings } from '@/hooks/useAccountSettings';

/**
 * Keeps the account-scoped settings mirror in sync with the Convex `users`
 * row.
 *
 * Two directions:
 *   server -> local  the account settings query seeds the mirror.
 *   local  -> server  every toggle is pushed with the existing
 *                      `updateNotificationPreferences` / `updatePrivacy`
 *                      mutations, which previously existed but were never
 *                      called from anywhere.
 */
function ConvexAccountSettingsSync() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const ready = isAuthenticated && !isLoading;
  const settings = useQuery(api.users.queries.getAccountSettings, ready ? {} : 'skip');
  const updateNotificationPreferences = useMutation(
    api.users.mutations.updateNotificationPreferences
  );
  const updatePrivacy = useMutation(api.users.mutations.updatePrivacy);

  const { notificationPreferences, privacy } = useAccountSettings();

  // Guests are not allowed to write these flags. Once a write is rejected we
  // stop applying server snapshots so the local choice is not reverted.
  const syncDisabled = useRef(false);

  useEffect(() => {
    if (!ready || !settings || syncDisabled.current) return;
    applyServerSnapshot(settings);
  }, [ready, settings]);

  useEffect(() => {
    if (!ready) return;
    const pendingNotifications = takePendingNotifications();
    const pendingPrivacy = takePendingPrivacy();

    const hasNotifications = Object.keys(pendingNotifications).length > 0;
    const hasPrivacy = Object.keys(pendingPrivacy).length > 0;
    if (!hasNotifications && !hasPrivacy) return;

    if (hasNotifications) {
      updateNotificationPreferences(pendingNotifications).catch((error) => {
        console.warn('Could not save notification preferences:', error);
        syncDisabled.current = true;
      });
    }
    if (hasPrivacy) {
      updatePrivacy(pendingPrivacy).catch((error) => {
        console.warn('Could not save privacy preferences:', error);
        syncDisabled.current = true;
      });
    }
  }, [ready, notificationPreferences, privacy, updateNotificationPreferences, updatePrivacy]);

  return null;
}

/**
 * Mounted once in the dashboard layout. When Convex is not configured or the
 * app runs in demo mode, the mirror simply stays on local values without
 * opening an unauthenticated Convex subscription.
 */
export default function AccountSettingsSync() {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL || isDemoMode) return null;
  return <ConvexAccountSettingsSync />;
}
