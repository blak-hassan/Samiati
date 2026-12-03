'use client';

import React, { Component, type ReactNode } from 'react';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { WorkspaceHeading, WorkspaceShell } from '@/components/shared/WorkspaceShell';
import SavedConversationsScreen from '../../../components/screens/SavedConversationsScreen';
import { useConversationActions, useConversationList } from '../../../hooks/useConversationHistory';
import type { ConversationId } from '../../../lib/conversationRecords';
import { isDemoMode } from '../../../lib/appMode';
import { DemoSavedHistory } from '@/demo/chat/DemoChatWorkspace';

class SavedHistoryErrorBoundary extends Component<
  { children: ReactNode },
  { unavailable: boolean }
> {
  state = { unavailable: false };

  static getDerivedStateFromError() {
    return { unavailable: true };
  }

  render() {
    if (this.state.unavailable) return <UnavailableState />;
    return this.props.children;
  }
}

function UnavailableState({ signIn = false }: { signIn?: boolean }) {
  return (
    <WorkspaceShell>
      <WorkspaceHeading
        title="Saved sessions"
        back={
          <Button asChild variant="ghost" size="icon" className="rounded-full">
            <Link href="/dashboard" aria-label="Back to chat">
              <ArrowLeft className="size-5" aria-hidden="true" />
            </Link>
          </Button>
        }
      />
      <Card className="items-start gap-4 p-5 sm:p-6">
        <p className="text-sm leading-relaxed text-muted-foreground">
          {signIn
            ? 'Sign in to view saved sessions for your account.'
            : 'Saved sessions are unavailable because the account history service is not connected.'}
        </p>
        {signIn && (
          <Button asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
        )}
      </Card>
    </WorkspaceShell>
  );
}

function SavedHistoryAuthBoundary() {
  // Demo mode can render without Clerk or Convex providers. Do not mount their hooks there.
  if (isDemoMode) {
    return <DemoSavedHistory />;
  }
  return (
    <SavedHistoryErrorBoundary>
      <ClerkSavedHistory />
    </SavedHistoryErrorBoundary>
  );
}

function ClerkSavedHistory() {
  const { isLoaded, isSignedIn, user } = useUser();

  if (!isLoaded) {
    return (
      <p role="status" className="p-8 text-center text-muted-foreground">
        Loading account…
      </p>
    );
  }
  if (!isSignedIn || !user?.id) return <UnavailableState signIn />;

  return (
    <SavedHistoryErrorBoundary key={user.id}>
      <ConnectedSavedHistory accountId={user.id} />
    </SavedHistoryErrorBoundary>
  );
}

function ConnectedSavedHistory({ accountId }: { accountId: string }) {
  const router = useRouter();
  const list = useConversationList(accountId);
  const actions = useConversationActions(accountId);
  if (!list.authenticated) {
    return (
      <p role="status" className="p-8 text-center text-muted-foreground">
        Connecting account history…
      </p>
    );
  }
  const conversations = list.conversations.map((conversation) => ({
    ...conversation,
    // The list endpoint intentionally returns metadata, not message bodies.
    messages: [],
  }));

  return (
    <SavedConversationsScreen
      navigate={() => router.push('/dashboard')}
      goBack={() => router.push('/dashboard')}
      conversations={conversations}
      setConversations={() => undefined}
      onChatSelect={(id) => router.push(`/dashboard?chatId=${encodeURIComponent(id)}`)}
      onStartChat={() => router.push('/dashboard')}
      onRename={(id, title) => actions.rename(id as ConversationId, title)}
      onTogglePin={(id, isPinned) => actions.pin(id as ConversationId, isPinned)}
      onDelete={(id) => actions.delete(id as ConversationId)}
      metadataOnly
      loadedCount={conversations.length}
      loading={list.loading}
      hasMore={list.status === 'CanLoadMore'}
      loadingMore={list.status === 'LoadingMore'}
      onLoadMore={() => list.loadMore(100)}
    />
  );
}

export default function SavedConversationsPage() {
  return <SavedHistoryAuthBoundary />;
}
