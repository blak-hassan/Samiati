'use client';

import React, {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useUser as useClerkUser } from '@clerk/nextjs';
import { useUser as useMockUser } from '../../app/MockProviders';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import HomeSearchScreen from '../screens/HomeSearchScreen';
import DemoChatWorkspace from '@/demo/chat/DemoChatWorkspace';
import { ConversationLoading } from './ConversationLoading';
import type { ConversationId } from '../../lib/conversationRecords';
import type { Language } from './LanguageSelector';
import { useNavigation } from '../../hooks/useNavigation';
import {
  useConversationActions,
  useConversationList,
  useConversationThread,
} from '../../hooks/useConversationHistory';
import {
  adoptSavedConversationView,
  ConversationSaveCoordinator,
  createConversationView,
  hydrateConversationView,
  selectConversationView,
  shouldMountConversationEditor,
  shouldLoadMoreConversationMessages,
  type ConversationViewState,
  type SaveFeedback,
} from '../../lib/conversationWorkspace';
import { Screen } from '../../types';
import { isDemoMode } from '../../lib/appMode';
import { useManagedGeneration } from '../../hooks/useManagedGeneration';
import { useDemoGeneration } from '../../hooks/useDemoGeneration';
import { generationId } from '../../lib/generationClient';
import {
  browserSessionStorage,
  consumeChatHandoffData,
  type ChatHandoffData,
} from '../../lib/chatHandoff';

const useUser = isDemoMode ? useMockUser : useClerkUser;
const hasAccountHistoryProvider = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL) && !isDemoMode;

function uuid() {
  return globalThis.crypto.randomUUID();
}

class ThreadErrorBoundary extends Component<
  { children: React.ReactNode; resetKey: string; onNewChat: () => void },
  { failed: boolean; resetKey: string }
> {
  state = { failed: false, resetKey: '' };

  static getDerivedStateFromProps(
    props: Readonly<{ resetKey: string }>,
    state: { resetKey: string }
  ) {
    if (props.resetKey !== state.resetKey) return { failed: false, resetKey: props.resetKey };
    return null;
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-dvh bg-background px-4 py-6 sm:px-8 sm:py-10"
        >
          <section
            role="alert"
            className="mx-auto max-w-4xl space-y-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-5 text-sm"
          >
            <p>
              This conversation is unavailable. It may have been deleted, belong to another account,
              or contain invalid history data.
            </p>
            <Button type="button" variant="outline" onClick={this.props.onNewChat}>
              Start a new chat
            </Button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export default function DashboardContent() {
  if (isDemoMode) return <DemoChatWorkspace />;
  return <LiveDashboardContent />;
}

function LiveDashboardContent() {
  const { user, isLoaded } = useUser();
  const demoGeneration = useDemoGeneration();
  const { navigate } = useNavigation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const chatId = searchParams.get('chatId');
  const discoverQuery = searchParams.get('q');
  const draftQuery = searchParams.get('draft');
  const handoffValues = searchParams.getAll('handoff_id');
  const hasHandoffParam = searchParams.has('handoff_id');
  const handoffId = handoffValues.length === 1 ? handoffValues[0] : null;
  const cleanSearchParams = new URLSearchParams(searchParams.toString());
  cleanSearchParams.delete('handoff_id');
  const cleanDashboardUrl = cleanSearchParams.size
    ? `/dashboard?${cleanSearchParams.toString()}`
    : '/dashboard';
  const [fallbackHandoffHandled, setFallbackHandoffHandled] = useState(!hasHandoffParam);
  const [fallbackHandoff, setFallbackHandoff] = useState<{
    accountId: string;
    token: string | null;
    data: ChatHandoffData | null;
  }>();
  const fallbackAccountRef = useRef(user?.id);
  const fallbackHandoffTokenRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (fallbackAccountRef.current === user?.id) return;
    fallbackAccountRef.current = user?.id;
    setFallbackHandoff(undefined);
  }, [user?.id]);

  useEffect(() => {
    if (
      !hasHandoffParam ||
      !isLoaded ||
      !user ||
      hasAccountHistoryProvider ||
      fallbackHandoffTokenRef.current === handoffId
    )
      return;
    fallbackHandoffTokenRef.current = handoffId;
    const storage = browserSessionStorage();
    const data = storage ? consumeChatHandoffData(handoffId, { storage }) : null;
    // Consume tab storage only after the account is ready, then project that one-shot value into the editor.
    setFallbackHandoff({ accountId: user.id, token: handoffId, data });
    setFallbackHandoffHandled(true);
    router.replace(cleanDashboardUrl, { scroll: false });
  }, [hasHandoffParam, isLoaded, user, handoffId, cleanDashboardUrl, router]);

  const hasUser = Boolean(user);
  const userFullName = user?.fullName;
  const userHandle = user?.username;
  const userImageUrl = user?.imageUrl;
  const appUser = useMemo(
    () =>
      hasUser
        ? {
            name: userFullName || 'User',
            handle: '@' + (userHandle || 'user'),
            avatar: userImageUrl,
            role: 'member' as const,
            location: undefined,
            culturalBackground: undefined,
            isGuest: false as const,
          }
        : null,
    [hasUser, userFullName, userHandle, userImageUrl]
  );

  if (!isLoaded) return <ConversationLoading>Loading your conversations…</ConversationLoading>;

  if (!user || !appUser) {
    return (
      <HomeSearchScreen
        key={`guest:${draftQuery ?? discoverQuery ?? 'guest'}`}
        navigate={navigate}
        initialQuery={discoverQuery || undefined}
        initialDraft={draftQuery || undefined}
      />
    );
  }

  if (!hasAccountHistoryProvider && hasHandoffParam && !fallbackHandoffHandled) {
    return <ConversationLoading>Restoring your draft…</ConversationLoading>;
  }

  if (!hasAccountHistoryProvider || isDemoMode) {
    return (
      <HomeSearchScreen
        key={`${user.id}:${fallbackHandoff?.accountId === user.id ? fallbackHandoff.token : (draftQuery ?? 'draft')}`}
        user={appUser}
        navigate={navigate}
        unreadCount={0}
        notificationCounts={{ contributions: 0, moderation: 0 }}
        initialQuery={discoverQuery || undefined}
        initialDraft={
          fallbackHandoff?.accountId === user.id
            ? (fallbackHandoff.data?.question ?? (draftQuery || undefined))
            : draftQuery || undefined
        }
        initialDocument={
          fallbackHandoff?.accountId === user.id ? fallbackHandoff.data?.document : undefined
        }
        initialLanguageCode={
          fallbackHandoff?.accountId === user.id ? fallbackHandoff.data?.languageCode : undefined
        }
        managedGeneration={isDemoMode ? demoGeneration : undefined}
        demoMode={isDemoMode}
        onNewChat={isDemoMode ? demoGeneration.reset : undefined}
      />
    );
  }

  return (
    <ThreadErrorBoundary
      key={user.id}
      resetKey={chatId ?? 'new'}
      onNewChat={() => router.replace('/dashboard', { scroll: false })}
    >
      <AccountWorkspace
        key={user.id}
        accountId={user.id}
        user={appUser}
        navigate={navigate}
        router={router}
        chatId={chatId}
        discoverQuery={discoverQuery}
        draftQuery={draftQuery}
        handoffId={handoffId}
        hasHandoffParam={hasHandoffParam}
        cleanDashboardUrl={cleanDashboardUrl}
      />
    </ThreadErrorBoundary>
  );
}

function AccountWorkspace({
  accountId,
  user,
  navigate,
  router,
  chatId,
  discoverQuery,
  draftQuery,
  handoffId,
  hasHandoffParam,
  cleanDashboardUrl,
}: {
  accountId: string;
  user: {
    name: string;
    handle: string;
    avatar?: string;
    role: 'member';
    location: undefined;
    culturalBackground: undefined;
    isGuest: false;
  };
  navigate: ReturnType<typeof useNavigation>['navigate'];
  router: ReturnType<typeof useRouter>;
  chatId: string | null;
  discoverQuery: string | null;
  draftQuery: string | null;
  handoffId: string | null;
  hasHandoffParam: boolean;
  cleanDashboardUrl: string;
}) {
  const list = useConversationList(accountId);
  const thread = useConversationThread(accountId, chatId as ConversationId | null);
  const actions = useConversationActions(accountId);
  const [feedback, setFeedback] = useState<SaveFeedback>({ status: 'idle' });
  const [ownSavedId, setOwnSavedId] = useState<string | null>(null);
  const syncedChatId = useRef(chatId);
  const lastRequestedPageAt = useRef<number | null>(null);
  const [coordinator] = useState(
    () =>
      new ConversationSaveCoordinator(
        accountId,
        {
          createId: uuid,
          persist: (input) => actions.save(input),
          onFeedback: setFeedback,
          onSaved: (id) => {
            setOwnSavedId(id);
            router.replace(`/dashboard?chatId=${encodeURIComponent(id)}`, { scroll: false });
          },
        },
        chatId
      )
  );
  const [view, setView] = useState<ConversationViewState>(() => createConversationView(chatId));
  const [handoffHandled, setHandoffHandled] = useState(!hasHandoffParam);
  const [handoffDraft, setHandoffDraft] = useState<
    { viewToken: number; token: string | null; data: ChatHandoffData } | undefined
  >();
  const handledHandoffTokenRef = useRef<string | null | undefined>(undefined);

  const threadConversation = thread.conversation;
  const threadMessages = thread.messages;
  const threadStatus = thread.status;
  const threadUnavailable = thread.unavailable;
  const threadLoading = thread.loading;
  const loadMore = thread.loadMore;

  useLayoutEffect(() => {
    coordinator.resume();
    return () => coordinator.suspend();
  }, [coordinator]);
  useLayoutEffect(() => {
    if (syncedChatId.current === chatId) return;
    syncedChatId.current = chatId;
    if (chatId && ownSavedId === chatId) {
      // Clear the one-shot adoption marker after the URL catches up.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOwnSavedId(null);
      setView((current) => adoptSavedConversationView(current, chatId));
      return;
    }
    setOwnSavedId(null);
    coordinator.activateConversation(chatId);
    setView((current) => selectConversationView(current, chatId));
  }, [chatId, coordinator, ownSavedId]);
  useLayoutEffect(() => {
    lastRequestedPageAt.current = null;
  }, [chatId]);

  const complete = threadStatus === 'Exhausted';
  const pageLimitReached = Boolean(threadConversation && threadConversation.messageCount > 500);
  // Reactive history is external input. Capture it once for this explicit view selection.
  useEffect(() => {
    if (
      !chatId ||
      !threadConversation ||
      !shouldLoadMoreConversationMessages(
        threadStatus,
        threadMessages.length,
        threadConversation.messageCount,
        lastRequestedPageAt.current
      )
    )
      return;
    lastRequestedPageAt.current = threadMessages.length;
    loadMore(100);
  }, [chatId, threadConversation, threadMessages.length, loadMore, threadStatus]);

  useEffect(() => {
    if (
      !chatId ||
      view.selectionId !== chatId ||
      view.ready ||
      !threadConversation ||
      !complete ||
      pageLimitReached ||
      threadMessages.length !== threadConversation.messageCount
    )
      return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView((current) =>
      hydrateConversationView(current, chatId, {
        ...threadConversation,
        messages: threadMessages,
      })
    );
  }, [
    chatId,
    view.selectionId,
    view.ready,
    threadConversation,
    complete,
    pageLimitReached,
    threadMessages,
  ]);

  const accountReady = list.authenticated && actions.authenticated;
  // Clerk can keep a cached user after its session token expires. Convex then
  // stays unauthenticated forever, so surface a recovery path instead of an
  // endless "Checking account access…" message.
  const [authStalled, setAuthStalled] = useState(false);
  useEffect(() => {
    if (accountReady) return;
    const timer = window.setTimeout(() => setAuthStalled(true), 8000);
    return () => window.clearTimeout(timer);
  }, [accountReady]);
  useEffect(() => {
    if (!hasHandoffParam || !accountReady || handledHandoffTokenRef.current === handoffId) return;
    handledHandoffTokenRef.current = handoffId;
    const storage = browserSessionStorage();
    const data = storage ? consumeChatHandoffData(handoffId, { storage }) : null;
    setHandoffDraft(data ? { viewToken: view.token, token: handoffId, data } : undefined);
    setHandoffHandled(true);
    router.replace(cleanDashboardUrl, { scroll: false });
  }, [hasHandoffParam, accountReady, handoffId, cleanDashboardUrl, router, view.token]);
  const currentServerThread =
    chatId && threadConversation?.id === chatId ? threadConversation : null;
  const initialSnapshot = view.conversation?.id === chatId ? view.conversation : null;
  const hasNewCompleteSnapshot = Boolean(
    currentServerThread &&
    complete &&
    threadMessages.length === currentServerThread.messageCount &&
    (!initialSnapshot || currentServerThread.messageCount > initialSnapshot.messageCount)
  );
  const activeConversation =
    initialSnapshot && !hasNewCompleteSnapshot
      ? initialSnapshot
      : currentServerThread
        ? {
            ...currentServerThread,
            messages: Array.from(
              new Map(
                [...(initialSnapshot?.messages ?? []), ...threadMessages].map((message) => [
                  message.id,
                  message,
                ])
              ).values()
            ).sort((left, right) => left.timestamp.getTime() - right.timestamp.getTime()),
          }
        : initialSnapshot;
  const activeConversationId = activeConversation?.id ?? chatId ?? undefined;
  const draftId = useMemo(() => `view-${view.token}-${generationId()}`, [view.token]);
  const onGenerationStarted = useCallback(
    (conversationId: string) => {
      if (!chatId && ownSavedId !== conversationId) {
        setOwnSavedId(conversationId);
        router.replace(`/dashboard?chatId=${encodeURIComponent(conversationId)}`, {
          scroll: false,
        });
      }
    },
    [chatId, ownSavedId, router]
  );
  const generation = useManagedGeneration({
    accountId,
    draftId,
    conversationId: activeConversationId,
    enabled: accountReady,
    onConversationStarted: onGenerationStarted,
  });
  const conversations = useMemo(
    () =>
      list.conversations.map((conversation) => ({
        ...conversation,
        messages: [],
      })),
    [list.conversations]
  );
  const managedGenerationProps = useMemo(
    () => ({
      ready: generation.ready,
      canSubmit: generation.canSubmit,
      capabilitiesReady: !generation.isLoadingCapabilities && Boolean(generation.capabilities),
      languages: (generation.capabilities?.enabled ? generation.capabilities.languages : []).map(
        ({ code, name }) => ({
          code,
          name,
          nllbCode: code,
        })
      ),
      request: generation.request,
      busy: generation.busy,
      unresolved: generation.unresolved,
      send: generation.send,
      recover: generation.recover,
      confirmUnresolved: generation.confirmUnresolved,
    }),
    [
      generation.ready,
      generation.canSubmit,
      generation.isLoadingCapabilities,
      generation.capabilities,
      generation.request,
      generation.busy,
      generation.unresolved,
      generation.send,
      generation.recover,
      generation.confirmUnresolved,
    ]
  );

  const handleSaveChat = useCallback(
    (
      _conversationId: string | null,
      messages: Parameters<typeof coordinator.save>[0],
      language?: Language
    ) => {
      coordinator.save(messages, language);
    },
    [coordinator]
  );
  const handleNewChat = useCallback(() => {
    syncedChatId.current = null;
    setOwnSavedId(null);
    coordinator.activateNewDraft();
    setView((current) => selectConversationView(current, null));
    router.replace('/dashboard', { scroll: false });
  }, [coordinator, router]);
  const handleSelectChat = useCallback(
    (screen: Parameters<typeof navigate>[0], params?: Record<string, unknown>) => {
      if (screen === Screen.HOME_CHAT && typeof params?.chatId === 'string') {
        syncedChatId.current = params.chatId;
        setOwnSavedId(null);
        coordinator.activateConversation(params.chatId);
        setView((current) => selectConversationView(current, params.chatId as string));
        router.replace(`/dashboard?chatId=${encodeURIComponent(params.chatId)}`, { scroll: false });
      } else {
        navigate(screen, params);
      }
    },
    [coordinator, navigate, router]
  );

  return (
    <>
      {handoffHandled && shouldMountConversationEditor(view, chatId, ownSavedId, accountReady) ? (
        <HomeSearchScreen
          key={`${view.token}:${handoffDraft?.viewToken === view.token ? handoffDraft.token : 'editor'}`}
          user={user}
          navigate={handleSelectChat}
          unreadCount={0}
          notificationCounts={{ contributions: 0, moderation: 0 }}
          activeConversation={activeConversation}
          onNewChat={handleNewChat}
          onSaveChat={handleSaveChat}
          conversations={conversations}
          editorViewToken={view.token}
          managedGeneration={managedGenerationProps}
          initialQuery={!chatId ? discoverQuery || undefined : undefined}
          initialDraft={
            (handoffDraft?.viewToken === view.token ? handoffDraft.data.question : undefined) ??
            (draftQuery || undefined)
          }
          initialDocument={
            handoffDraft?.viewToken === view.token ? handoffDraft.data.document : undefined
          }
          initialLanguageCode={
            handoffDraft?.viewToken === view.token ? handoffDraft.data.languageCode : undefined
          }
        />
      ) : null}
      {(!accountReady || (chatId && !view.ready)) && (
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-4 my-6 max-w-4xl space-y-3 rounded-2xl border border-border/70 bg-card p-5 sm:mx-8 sm:my-10 sm:p-6 lg:mx-auto"
          aria-label="Conversation recovery"
        >
          <p role="status" className="text-sm text-muted-foreground">
            {!accountReady || !thread.authenticated
              ? authStalled
                ? 'Your session could not be verified. Check your system clock, then sign in again.'
                : 'Checking account access…'
              : threadLoading
                ? 'Loading saved conversation…'
                : 'This conversation is unavailable or its saved history is incomplete.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {authStalled && !accountReady && (
              <Button asChild>
                <Link href="/sign-in">Sign in again</Link>
              </Button>
            )}
            <Button type="button" variant="outline" onClick={handleNewChat}>
              Start a new chat
            </Button>
          </div>
          {conversations.length > 0 && (
            <div className="space-y-2" aria-label="Saved sessions">
              <p className="text-sm font-medium">Open a saved session</p>
              {conversations.map((conversation) => (
                <Button
                  key={conversation.id}
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 w-full justify-start text-left whitespace-normal wrap-anywhere"
                  onClick={() => handleSelectChat(Screen.HOME_CHAT, { chatId: conversation.id })}
                >
                  {conversation.title}
                </Button>
              ))}
            </div>
          )}
        </main>
      )}
      {chatId &&
        view.ready &&
        !view.conversation &&
        (threadUnavailable ||
          pageLimitReached ||
          (threadConversation &&
            complete &&
            threadMessages.length !== threadConversation.messageCount) ||
          (!threadLoading && !complete && !threadConversation)) && (
          <p role="status" className="mx-auto max-w-3xl px-6 pb-4 text-sm text-destructive">
            This conversation is unavailable or its saved history is incomplete.
          </p>
        )}
      {chatId && threadLoading && !activeConversation && (
        <p
          role="status"
          className="fixed bottom-4 right-4 z-40 rounded-xl border border-border/70 bg-card px-4 py-2 text-sm shadow-sm"
        >
          Loading saved conversation…
        </p>
      )}
      {(feedback.status === 'saving' || feedback.status === 'saved') && (
        <p
          role="status"
          className="fixed bottom-4 right-4 z-40 rounded-xl border border-border/70 bg-card px-4 py-2 text-sm shadow-sm"
        >
          {feedback.status === 'saving' ? 'Saving conversation…' : 'Conversation saved.'}
        </p>
      )}
      {feedback.status === 'error' && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center gap-3 rounded-2xl border border-destructive/40 bg-card p-4 shadow-sm"
        >
          <p className="text-sm">Your answer is here, but saving failed: {feedback.message}</p>
          {feedback.retryAvailable && (
            <Button type="button" variant="outline" onClick={() => coordinator.retry()}>
              Retry save
            </Button>
          )}
        </div>
      )}
    </>
  );
}
