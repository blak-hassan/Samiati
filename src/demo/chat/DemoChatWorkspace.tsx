'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser } from '@/app/MockProviders';
import { useNavigation } from '@/hooks/useNavigation';
import { useDemoGeneration } from '@/hooks/useDemoGeneration';
import HomeSearchScreen from '@/components/screens/HomeSearchScreen';
import SavedConversationsScreen from '@/components/screens/SavedConversationsScreen';
import {
  browserSessionStorage,
  consumeChatHandoffData,
  type ChatHandoffData,
} from '@/lib/chatHandoff';
import type { Conversation, Message } from '@/types';
import { Button } from '@/components/ui/button';
import {
  useDemoConversations,
  getDemoConversations,
  saveDemoConversation,
  renameDemoConversation,
  pinDemoConversation,
  deleteDemoConversation,
} from './store';

export default function DemoChatWorkspace() {
  const params = useSearchParams();
  const router = useRouter();
  const { user, isLoaded } = useUser();
  const { navigate } = useNavigation();
  const conversations = useDemoConversations();
  const token = params.get('handoff_id');
  const chatId = params.get('chatId');
  const [handoff, setHandoff] = useState<{ token: string; data: ChatHandoffData | null } | null>(
    null
  );
  const consumed = useRef<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!token || consumed.current === token) return;
    consumed.current = token;
    const storage = browserSessionStorage();
    setHandoff({ token, data: storage ? consumeChatHandoffData(token, { storage }) : null });
    const clean = new URLSearchParams(params.toString());
    clean.delete('handoff_id');
    router.replace(`/dashboard${clean.size ? `?${clean}` : ''}`, { scroll: false });
  }, [token, params, router]);
  const newChat = () => {
    setHandoff(null);
    setRevision((value) => value + 1);
    router.replace('/dashboard', { scroll: false });
  };
  const active = chatId
    ? (conversations.find((conversation) => conversation.id === chatId) ?? null)
    : null;
  if (!isLoaded || (token && handoff?.token !== token))
    return (
      <p role="status" className="p-6">
        Restoring local demo…
      </p>
    );
  if (chatId && !active)
    return (
      <main id="main-content" className="space-y-4 p-8">
        <h1 className="font-editorial text-3xl">This demo session was removed</h1>
        <Button onClick={newChat}>Start a new chat</Button>
      </main>
    );
  return (
    <DemoEditor
      key={`${user?.id ?? 'guest'}:${chatId ?? handoff?.token ?? 'new'}:${revision}`}
      user={user}
      active={active}
      conversations={conversations}
      navigate={navigate}
      onNewChat={newChat}
      draft={!chatId ? (handoff?.data?.question ?? params.get('draft') ?? undefined) : undefined}
      document={!chatId ? handoff?.data?.document : undefined}
      languageCode={!chatId ? handoff?.data?.languageCode : undefined}
      query={!chatId ? (params.get('q') ?? undefined) : undefined}
    />
  );
}

function DemoEditor({
  user,
  active,
  conversations,
  navigate,
  onNewChat,
  draft,
  document,
  languageCode,
  query,
}: {
  user: ReturnType<typeof useUser>['user'];
  active: Conversation | null;
  conversations: Conversation[];
  navigate: ReturnType<typeof useNavigation>['navigate'];
  onNewChat: () => void;
  draft?: string;
  document?: string;
  languageCode?: string;
  query?: string;
}) {
  const generation = useDemoGeneration();
  const { send: generate } = generation;
  const id = useRef(active?.id ?? `demo-chat-${crypto.randomUUID()}`);
  const send = useCallback(
    async (input: { query: string; languageCode: string; document?: string }) => {
      const result = await generate(input);
      const previous =
        getDemoConversations().find((conversation) => conversation.id === id.current)?.messages ??
        [];
      const messages: Message[] = [
        ...previous,
        { ...result.userMessage, timestamp: new Date(result.userMessage.timestamp) },
        ...(result.assistantMessage
          ? [{ ...result.assistantMessage, timestamp: new Date(result.assistantMessage.timestamp) }]
          : []),
      ];
      saveDemoConversation(id.current, messages, input.languageCode);
      return result;
    },
    [generate]
  );
  return (
    <HomeSearchScreen
      user={
        user
          ? {
              name: user.fullName,
              handle: '@' + user.username,
              avatar: user.imageUrl,
              isGuest: false,
            }
          : undefined
      }
      navigate={navigate}
      activeConversation={active}
      conversations={conversations}
      onNewChat={onNewChat}
      initialDraft={draft}
      initialDocument={document}
      initialLanguageCode={languageCode}
      initialQuery={query}
      managedGeneration={{ ...generation, send }}
      demoMode
      unreadCount={3}
    />
  );
}

export function DemoSavedHistory() {
  const router = useRouter();
  const { navigate } = useNavigation();
  const conversations = useDemoConversations();
  return (
    <SavedConversationsScreen
      navigate={navigate}
      goBack={() => router.push('/dashboard')}
      conversations={conversations}
      setConversations={() => undefined}
      onChatSelect={(id) => router.push(`/dashboard?chatId=${encodeURIComponent(id)}`)}
      onRename={renameDemoConversation}
      onTogglePin={pinDemoConversation}
      onDelete={deleteDemoConversation}
      onStartChat={() => router.push('/dashboard')}
    />
  );
}
