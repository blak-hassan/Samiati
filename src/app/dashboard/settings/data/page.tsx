'use client';

import { useRouter } from 'next/navigation';
import { useClerk as useClerkAuth, useUser as useClerkUser } from '@clerk/nextjs';
import { isDemoMode } from '@/lib/appMode';
import { readDemoEcosystem } from '@/demo/ecosystem/store';
import SettingsDataScreen from '@/components/screens/SettingsDataScreen';
import { useConvex, useConvexAuth } from 'convex/react';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';

function openIdentityPanel(clerk: unknown) {
  const openUserProfile = (clerk as { openUserProfile?: () => void }).openUserProfile;
  if (typeof openUserProfile === 'function') openUserProfile.call(clerk);
}

function DemoSettingsDataPage() {
  const router = useRouter();
  return (
    <SettingsDataScreen
      exportIdentity="demo-account"
      exportReady
      exportAccountData={async () => ({ demo: true, ...readDemoEcosystem() })}
      onManageAccount={() => router.push('/dashboard/settings/account')}
    />
  );
}

function AuthenticatedExportSettings({ clerkId }: { clerkId: string }) {
  const clerk = useClerkAuth();
  const convex = useConvex();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const exportReady = !isLoading && isAuthenticated;
  return (
    <SettingsDataScreen
      exportIdentity={clerkId}
      exportReady={exportReady}
      exportAccountData={
        exportReady
          ? (expectedClerkId) =>
              convex.query(api.users.mutations.exportUserData, { expectedClerkId })
          : undefined
      }
      listConversations={
        exportReady ? (args) => convex.query(api.chat.listConversations, args) : undefined
      }
      listMessages={
        exportReady
          ? (args) =>
              convex.query(api.chat.listMessages, {
                ...args,
                conversationId: args.conversationId as Id<'conversations'>,
              })
          : undefined
      }
      onManageAccount={() => openIdentityPanel(clerk)}
    />
  );
}

function LiveSettingsDataPage() {
  const clerk = useClerkAuth();
  const { isLoaded, user } = useClerkUser();
  const hasConvexUrl = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

  return isLoaded && user && hasConvexUrl ? (
    <AuthenticatedExportSettings key={user.id} clerkId={user.id} />
  ) : (
    <SettingsDataScreen
      exportUnavailable={isLoaded && !!user && !hasConvexUrl}
      onManageAccount={isLoaded && user ? () => openIdentityPanel(clerk) : undefined}
    />
  );
}

export default function SettingsDataPage() {
  return isDemoMode ? <DemoSettingsDataPage /> : <LiveSettingsDataPage />;
}
