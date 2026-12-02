'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDown, Check, Compass, Copy, Menu, SquarePen } from 'lucide-react';
import { type Conversation, type Message, Screen } from '@/types';
import { type Language } from '@/components/chat/LanguageSelector';
import SearchHero from '@/components/search/SearchHero';
import SearchPhaseIndicator from '@/components/search/SearchPhaseIndicator';
import SuggestionSentences from '@/components/search/SuggestionSentences';
import {
  fetchCommonsImages,
  fetchWikipediaLinks,
  getWikiLangCode,
  type SearchImage,
  type SearchAttachment,
} from '@/services/sunflowerService';
import { type Source } from '@/components/search/SourceCard';
import { Button } from '@/components/ui/button';
import { AppSidebar } from '@/components/shared/AppSidebar';
import { useSettings } from '@/hooks/useSettings';
import { formatMessageTime } from '@/lib/settings';
import { chatSignInReturnUrl, getSavedLanguageCode } from '@/components/chat/history';
import { cn } from '@/lib/utils';
import type { GenerationProjection } from '@/lib/generationClient';

const SearchResults = dynamic(() => import('@/components/search/SearchResults'));
const FeedbackBar = dynamic(() => import('@/components/feedback/FeedbackBar'));

interface Props {
  user?: {
    name?: string;
    handle?: string;
    avatar?: string;
    role?: string;
    location?: string;
    culturalBackground?: string;
    isGuest?: boolean;
  };
  navigate: (screen: Screen, params?: Record<string, unknown>) => void;
  unreadCount?: number;
  notificationCounts?: { contributions?: number; moderation?: number };
  activeConversation?: Conversation | null;
  onNewChat?: () => void;
  onSaveChat?: (conversationId: string | null, messages: Message[], language?: Language) => void;
  conversations?: Conversation[];
  initialQuery?: string;
  initialDraft?: string;
  initialDocument?: string;
  initialLanguageCode?: string;
  managedGeneration?: ManagedChatController;
  editorViewToken?: string | number;
  demoMode?: boolean;
}
interface ManagedChatController {
  ready: boolean;
  canSubmit: boolean;
  capabilitiesReady: boolean;
  languages: Language[];
  request: GenerationProjection | null;
  busy: boolean;
  unresolved: boolean;
  send: (input: {
    query: string;
    languageCode: string;
    document?: string;
  }) => Promise<GenerationProjection>;
  recover: () => Promise<GenerationProjection | null>;
  confirmUnresolved: () => void;
}

function ThreadMessageComponent({
  msg,
  conversationId,
  language,
  showTimestamps,
  timeFormat,
  children,
  feedbackEnabled = true,
}: {
  msg: Message;
  conversationId?: string;
  language?: string;
  showTimestamps: boolean;
  timeFormat: '12h' | '24h';
  children?: React.ReactNode;
  feedbackEnabled?: boolean;
}) {
  const [copyStatus, setCopyStatus] = useState('');
  const timestamp = msg.timestamp instanceof Date ? msg.timestamp : new Date(msg.timestamp);
  const validTimestamp = Number.isFinite(timestamp.getTime());
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopyStatus('Answer copied.');
    } catch {
      setCopyStatus('Copy is unavailable. Select and copy the answer text instead.');
    }
  };
  return (
    <article
      aria-label={msg.sender === 'user' ? 'Your message' : 'Samiati response'}
      className={cn('min-w-0 py-2', msg.sender === 'user' && 'flex justify-end')}
    >
      {msg.sender === 'user' ? (
        <div className="max-w-[90%] rounded-2xl rounded-br-md border border-border/70 bg-secondary px-4 py-3 leading-relaxed [overflow-wrap:anywhere]">
          <p className="whitespace-pre-wrap">{msg.text}</p>
          {showTimestamps && validTimestamp && (
            <time
              dateTime={timestamp.toISOString()}
              className="mt-2 block text-xs text-muted-foreground"
            >
              {formatMessageTime(timestamp, timeFormat)}
            </time>
          )}
        </div>
      ) : (
        <div className="min-w-0">
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-ai" />
            Samiati
          </p>
          {children ?? (
            <>
              <p className="whitespace-pre-wrap leading-7 [overflow-wrap:anywhere]">{msg.text}</p>
              {msg.translatedText && (
                <details className="mt-3 rounded-xl border border-border/70 bg-card p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    View saved translation
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
                    {msg.translatedText}
                  </p>
                </details>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground"
                  aria-label={copyStatus === 'Answer copied.' ? 'Answer copied' : 'Copy answer'}
                  onClick={copy}
                >
                  {copyStatus === 'Answer copied.' ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
                {feedbackEnabled && (
                  <div className="ml-auto [&_button]:min-h-11 [&_button]:min-w-11">
                    <FeedbackBar
                      contextType="search"
                      messageId={msg.id}
                      conversationId={conversationId}
                      language={language}
                      originalText={msg.text}
                      compact
                    />
                  </div>
                )}
              </div>
              {copyStatus && (
                <p role="status" className="text-xs text-muted-foreground">
                  {copyStatus}
                </p>
              )}
            </>
          )}
          {showTimestamps && validTimestamp && (
            <time
              dateTime={timestamp.toISOString()}
              className="mt-2 block text-xs text-muted-foreground"
            >
              {formatMessageTime(timestamp, timeFormat)}
            </time>
          )}
        </div>
      )}
    </article>
  );
}

const ThreadMessage =
  typeof React.memo === 'function' ? React.memo(ThreadMessageComponent) : ThreadMessageComponent;

export default function HomeSearchScreen(props: Props) {
  const identity = props.activeConversation?.id
    ? `conversation:${props.activeConversation.id}`
    : `draft:${props.user?.isGuest ? 'guest' : props.user ? 'account' : 'anonymous'}`;
  const editorKey =
    props.editorViewToken === undefined ? identity : `view:${props.editorViewToken}`;
  return <ChatSurface key={editorKey} {...props} />;
}

function ChatSurface({
  user,
  navigate,
  notificationCounts,
  activeConversation,
  onNewChat,
  conversations = [],
  initialQuery,
  initialDraft,
  initialDocument,
  initialLanguageCode: handoffLanguageCode,
  managedGeneration,
  demoMode = false,
}: Props) {
  const { settings, updateSetting } = useSettings();
  const showRelatedReading = settings.webSearch;
  const showRelatedImages = settings.visualAnswers && !settings.dataSaver;
  const initialLanguageCode =
    getSavedLanguageCode(activeConversation) ?? handoffLanguageCode ?? settings.preferredLanguage;
  const [selectedLanguageCode, setSelectedLanguageCode] = useState(initialLanguageCode);
  const initialInput = initialDraft ?? initialQuery ?? '';
  const [query, setQuery] = useState(initialInput);
  const queryRef = useRef(initialInput);
  const handleQueryChange = useCallback((nextQuery: string) => {
    queryRef.current = nextQuery;
    setQuery(nextQuery);
  }, []);
  const lastInitialDraftRef = useRef(initialInput);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState('');
  const [handoffError, setHandoffError] = useState('');
  const [sources, setSources] = useState<Source[]>([]);
  const [images, setImages] = useState<SearchImage[]>([]);
  const relatedContentRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const nearBottomRef = useRef(true);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [attachments, setAttachments] = useState<SearchAttachment[]>(() =>
    initialDocument
      ? [
          {
            id: 'discover-story-context',
            name: 'Story context',
            kind: 'doc',
            text: initialDocument,
          },
        ]
      : []
  );
  const [retainedMessages, setRetainedMessages] = useState<Message[]>([]);
  const docInputRef = useRef<HTMLInputElement>(null);
  const languageOptions = managedGeneration?.languages ?? [];
  const selectedLanguage =
    languageOptions.find((language) => language.code === selectedLanguageCode) ??
    languageOptions[0] ??
    null;
  const languageFallback = Boolean(
    selectedLanguage && selectedLanguage.code !== selectedLanguageCode
  );
  const preferredLanguageNotice = languageFallback
    ? `${initialLanguageCode} is not currently available for text chat. Choose an available language.`
    : '';
  const capabilityNotice =
    !managedGeneration && user && !user.isGuest
      ? 'Text chat is not available in this preview.'
      : managedGeneration
        ? managedGeneration.capabilitiesReady
          ? languageOptions.length
            ? ''
            : 'Text chat is unavailable right now. No question was sent.'
          : 'Checking available text languages.'
        : '';
  const statusText = handoffError || status || preferredLanguageNotice || capabilityNotice;
  const request = managedGeneration?.request ?? null;
  const isSearching = Boolean(isSubmitting || managedGeneration?.busy);
  const voiceDisabledReason = 'Voice is not available for this text chat.';
  const serverMessages = useMemo(
    () => activeConversation?.messages ?? [],
    [activeConversation?.messages]
  );
  const requestMessages = useMemo<Message[]>(
    () =>
      request
        ? [
            {
              id: request.userMessage.id,
              sender: 'user',
              text: request.userMessage.text,
              targetLanguage: request.userMessage.targetLanguage,
              timestamp: new Date(request.userMessage.timestamp),
            },
            ...(request.assistantMessage
              ? [
                  {
                    id: request.assistantMessage.id,
                    sender: 'ai' as const,
                    text: request.assistantMessage.text,
                    targetLanguage: request.assistantMessage.targetLanguage,
                    timestamp: new Date(request.assistantMessage.timestamp),
                  },
                ]
              : []),
          ]
        : [],
    [request]
  );
  const messages = useMemo(
    () =>
      Array.from(
        new Map(
          [...retainedMessages, ...serverMessages, ...requestMessages].map((message) => [
            message.id,
            message,
          ])
        ).values()
      ),
    [retainedMessages, serverMessages, requestMessages]
  );
  const latestMessageId = request?.assistantMessage?.id ?? null;
  const requestError =
    request?.status === 'unknown' || request?.status === 'failed'
      ? (request.errorMessage ??
        (request.status === 'unknown'
          ? 'The response status is unknown. Check this conversation before sending another question.'
          : 'Samiati could not answer this question. You can send a new question.'))
      : null;

  useEffect(() => {
    const nextInitialDraft = initialDraft ?? initialQuery ?? '';
    const previousInitialDraft = lastInitialDraftRef.current;
    lastInitialDraftRef.current = nextInitialDraft;
    if (query === previousInitialDraft) handleQueryChange(nextInitialDraft);
  }, [initialDraft, initialQuery, query, handleQueryChange]);

  useEffect(() => {
    if (nearBottomRef.current)
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: settings.reduceMotion ? 'instant' : 'smooth',
      });
  }, [messages, request?.streamingText, isSearching, requestError, settings.reduceMotion]);

  useEffect(
    () => () => {
      relatedContentRef.current?.abort();
    },
    [showRelatedReading, showRelatedImages]
  );

  const beginSignIn = useCallback(
    (question: string) => {
      const redirectUrl = chatSignInReturnUrl(question);
      if (!redirectUrl) {
        setHandoffError(
          'This tab could not save your draft. Copy it before signing in, then paste it after you return.'
        );
        return;
      }
      setHandoffError('');
      navigate(Screen.SIGN_IN, { redirect_url: redirectUrl });
    },
    [navigate]
  );

  const handleSearch = useCallback(
    async (rawQuery: string) => {
      const searchQuery = rawQuery.trim();
      if (!searchQuery || searchQuery.length > 5000 || isSearching) return;
      if (!user || user.isGuest) {
        beginSignIn(searchQuery);
        return;
      }
      if (!managedGeneration?.canSubmit || !selectedLanguage) {
        setStatus(
          !managedGeneration
            ? 'Text chat is not available in this preview. No question was sent.'
            : managedGeneration.capabilitiesReady
              ? 'Text chat is unavailable for now. No question was sent.'
              : 'Checking available text languages. No question was sent.'
        );
        return;
      }
      if (managedGeneration.unresolved) {
        setStatus('Check this conversation before sending another question.');
        return;
      }
      const transport = managedGeneration.send;
      // Keep the completed projection before replacing it with the next request.
      // The paginated history subscription can arrive after the request subscription.
      setRetainedMessages((previous) =>
        Array.from(
          new Map(
            [
              ...previous,
              ...serverMessages,
              ...(request?.status === 'succeeded' ? requestMessages : []),
            ].map((message) => [message.id, message])
          ).values()
        )
      );
      const submittedLanguage = selectedLanguage;
      const documentText = attachments
        .filter((attachment) => attachment.kind === 'doc' && attachment.text)
        .map((attachment) => attachment.text)
        .join('\n\n')
        .slice(0, 8000);
      relatedContentRef.current?.abort();
      const relatedContent = new AbortController();
      relatedContentRef.current = relatedContent;
      setIsSubmitting(true);
      handleQueryChange('');
      setStatus(
        languageFallback
          ? `${initialLanguageCode} is not available for text chat right now. Using ${submittedLanguage.name}.`
          : ''
      );
      setSources([]);
      setImages([]);
      nearBottomRef.current = true;
      try {
        await transport({
          query: searchQuery,
          languageCode: submittedLanguage.code,
          ...(documentText ? { document: documentText } : {}),
        });
        setAttachments([]);
        const { signal } = relatedContent;
        if (signal.aborted) return;
        // These helpers return empty results while enrichment is deferred.
        // Neither preference changes the text generation request.
        if (showRelatedReading) {
          void fetchWikipediaLinks(
            searchQuery,
            getWikiLangCode(submittedLanguage.code),
            undefined,
            signal
          )
            .then((results) => {
              if (!signal.aborted) setSources(results);
            })
            .catch(() => {});
        }
        if (showRelatedImages) {
          void fetchCommonsImages(searchQuery, undefined, signal)
            .then((results) => {
              if (!signal.aborted) setImages(results);
            })
            .catch(() => {});
        }
      } catch {
        setStatus(
          'The request could not be confirmed. Check this conversation before sending a new question.'
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      isSearching,
      user,
      beginSignIn,
      managedGeneration,
      selectedLanguage,
      attachments,
      showRelatedReading,
      showRelatedImages,
      languageFallback,
      initialLanguageCode,
      serverMessages,
      request,
      requestMessages,
      handleQueryChange,
    ]
  );

  const handleNewChat = useCallback(() => {
    if (isSearching) {
      setStatus('Samiati is still replying. Start a new chat when it finishes.');
      return;
    }
    relatedContentRef.current?.abort();
    handleQueryChange('');
    setStatus('');
    setSources([]);
    setImages([]);
    setAttachments([]);
    setRetainedMessages([]);
    setSelectedLanguageCode(settings.preferredLanguage);
    onNewChat?.();
  }, [isSearching, handleQueryChange, settings.preferredLanguage, onNewChat]);

  const handleLanguageSelect = useCallback(
    (language: Language) => {
      if (isSearching) return;
      setSelectedLanguageCode(language.code);
      updateSetting('preferredLanguage', language.code);
    },
    [isSearching, updateSetting]
  );

  const handleAttachDocument = useCallback(() => {
    docInputRef.current?.click();
  }, []);

  const handleRemoveAttachment = useCallback((id: string) => {
    setAttachments((previous) => previous.filter((attachment) => attachment.id !== id));
  }, []);

  const handleDocumentSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.(txt|md|csv|json|log)$/i.test(file.name)) {
      setStatus('Choose a plain text, Markdown, CSV, JSON or log document.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setStatus('Choose a text document smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setStatus('This document could not be read. Please try another file.');
    reader.onload = () => {
      setAttachments((previous) => [
        ...previous,
        {
          id: `doc_${Date.now()}`,
          name: file.name,
          kind: 'doc',
          text: String(reader.result ?? '').slice(0, 20000),
        },
      ]);
      setStatus('Document attached. Up to 8,000 characters will be used as context.');
    };
    reader.readAsText(file);
  };

  const composerProps = {
    value: query,
    onValueChange: handleQueryChange,
    onSubmit: handleSearch,
    isSearching,
    selectedLanguage: selectedLanguage ?? undefined,
    onLanguageSelect: handleLanguageSelect,
    availableLanguages: languageOptions,
    languageCapabilitiesAvailable: Boolean(managedGeneration?.capabilitiesReady),
    attachments,
    onAttachDocument: handleAttachDocument,
    onRemoveAttachment: handleRemoveAttachment,
    voiceDisabledReason,
  };
  const welcomeMode = messages.length === 0 && !isSearching && !requestError;
  const handleSignIn = useCallback(() => beginSignIn(queryRef.current), [beginSignIn]);
  const handleSidebarNavigate = useCallback(
    (screen: Screen) => {
      if (screen === Screen.SIGN_IN) handleSignIn();
      else navigate(screen);
    },
    [handleSignIn, navigate]
  );
  const handleChatSelect = useCallback(
    (id: string) => navigate(Screen.HOME_CHAT, { chatId: id }),
    [navigate]
  );
  const handleDiscoverNavigate = useCallback(() => navigate(Screen.DISCOVER), [navigate]);

  return (
    <div className="relative flex h-[100dvh] min-h-0 overflow-hidden bg-background">
      <input
        ref={docInputRef}
        type="file"
        accept=".txt,.md,.csv,.json,.log,text/plain,text/markdown,text/csv,application/json"
        className="hidden"
        aria-label="Attach a text document"
        onChange={handleDocumentSelect}
      />
      <AppSidebar
        historyUnavailable={demoMode}
        open={isNavOpen}
        onOpenChange={setIsNavOpen}
        user={user}
        onNavigate={handleSidebarNavigate}
        onNewSearch={handleNewChat}
        notificationCounts={notificationCounts}
        conversations={conversations}
        activeConversationId={activeConversation?.id}
        onChatSelect={handleChatSelect}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-20 flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-card/35 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-11 rounded-full lg:hidden"
              onClick={() => setIsNavOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={isNavOpen}
            >
              <Menu className="size-5" />
            </Button>
            <span className="text-sm font-semibold tracking-tight">Samiati</span>
            <span className="ml-2 rounded-full border border-border/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {demoMode ? 'Preview' : 'Text beta'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              className="min-h-11 gap-2 rounded-full px-3 text-sm"
              onClick={handleDiscoverNavigate}
              aria-label="Rada: discover stories"
              title="Discover African stories"
            >
              <Compass className="size-5" />
              <span>Discover</span>
            </Button>
            {user && !welcomeMode ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-full"
                onClick={handleNewChat}
                aria-label="Start a new chat"
              >
                <SquarePen className="size-4" />
              </Button>
            ) : !user ? (
              <Button variant="outline" className="min-h-11 rounded-xl" onClick={handleSignIn}>
                Sign in
              </Button>
            ) : null}
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          ref={scrollRef}
          onScroll={() => {
            const element = scrollRef.current;
            if (!element) return;
            const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
            nearBottomRef.current = distance < 160;
            setShowScrollBtn(distance > 240);
          }}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
        >
          {welcomeMode ? (
            <div className="mx-auto flex min-h-full w-full max-w-[calc(var(--app-content-width)+4rem)] flex-col items-center justify-center px-4 py-5 sm:px-8 sm:py-12">
              <div className="mb-6 w-full text-center sm:mb-9">
                <p className="mb-3 hidden text-xs font-medium tracking-wide text-primary-ink sm:block">
                  A little curiosity. A world of possibility.
                </p>
                <h1 className="font-editorial text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.08] tracking-tight">
                  Your world, <span className="text-primary-ink">in your words.</span>
                </h1>
                <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Make sense of an idea, find the right words, or explore a story. Start in the
                  language you call home.
                </p>
              </div>
              <div className="w-full rounded-3xl border border-primary/20 bg-card/35 p-2 shadow-lg shadow-black/5 sm:p-3">
                <SearchHero {...composerProps} />
              </div>
              {demoMode && (
                <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
                  Preview · Example replies. Chats aren’t saved to an account.
                </p>
              )}
              {settings.homepageSuggestions && (
                <SuggestionSentences
                  selectedLanguage={selectedLanguage ?? undefined}
                  onSelect={(suggestion) => {
                    handleQueryChange(suggestion);
                    scrollRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
                  }}
                />
              )}
              <div
                role="status"
                aria-live="polite"
                className="mt-3 text-center text-xs leading-relaxed text-muted-foreground empty:hidden"
              >
                {statusText}
              </div>
              {managedGeneration?.unresolved && (
                <Button
                  variant="outline"
                  className="mt-2 min-h-11 rounded-xl"
                  onClick={() => {
                    managedGeneration.confirmUnresolved();
                    setStatus('You may now send a new question.');
                  }}
                >
                  I checked conversation history
                </Button>
              )}
            </div>
          ) : (
            <div
              className="mx-auto w-full max-w-[calc(var(--app-content-width)+4rem)] space-y-5 px-4 py-6 sm:px-8 sm:py-10"
              aria-busy={isSearching}
            >
              <p className="mb-5 text-xs text-muted-foreground">
                AI answers can be mistaken. Recent messages in this chat may be used as context.
              </p>
              {messages.map((message) => (
                <ThreadMessage
                  key={message.id}
                  msg={message}
                  conversationId={activeConversation?.id ?? request?.conversationId}
                  language={message.targetLanguage ?? selectedLanguage?.code}
                  showTimestamps={Boolean(settings.showTimestamps)}
                  timeFormat={settings.timeFormat ?? '12h'}
                  feedbackEnabled={Boolean(managedGeneration?.ready)}
                >
                  {message.id === latestMessageId ? (
                    <SearchResults
                      answer={message.text}
                      sources={showRelatedReading ? sources : []}
                      followUps={[]}
                      images={showRelatedImages ? images : []}
                      onFollowUpSelect={handleQueryChange}
                      audioDisabledReason={voiceDisabledReason}
                      contextType="search"
                      messageId={message.id}
                      conversationId={activeConversation?.id ?? request?.conversationId}
                      language={message.targetLanguage ?? selectedLanguage?.code}
                    />
                  ) : undefined}
                </ThreadMessage>
              ))}
              {request?.status === 'running' && request.streamingText ? (
                <section
                  aria-label="Samiati responding"
                  aria-live="polite"
                  className="min-w-0 py-2"
                >
                  <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-foreground">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full bg-ai motion-safe:animate-pulse"
                    />
                    Samiati
                  </p>
                  <p className="whitespace-pre-wrap leading-7 [overflow-wrap:anywhere]">
                    {request.streamingText}
                    <span
                      aria-hidden="true"
                      className="ml-0.5 inline-block h-4 w-1.5 align-middle bg-primary/70 motion-safe:animate-pulse"
                    />
                  </p>
                </section>
              ) : request?.status === 'queued' || request?.status === 'running' ? (
                <SearchPhaseIndicator isSearching />
              ) : null}
              {requestError && (
                <>
                  <SearchResults
                    answer=""
                    error={requestError}
                    sources={[]}
                    followUps={[]}
                    onFollowUpSelect={handleQueryChange}
                  />
                  {request?.status === 'unknown' && managedGeneration?.recover && (
                    <Button
                      variant="outline"
                      className="min-h-11 rounded-xl"
                      onClick={() => void managedGeneration.recover()}
                    >
                      Check status
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </main>
        {!welcomeMode && (
          <div className="relative shrink-0 border-t border-border/70 bg-card/35 px-4 pt-3 pb-2 sm:px-8">
            {showScrollBtn && (
              <Button
                variant="outline"
                size="icon"
                onClick={() => {
                  scrollRef.current?.scrollTo({
                    top: scrollRef.current.scrollHeight,
                    behavior: settings.reduceMotion ? 'instant' : 'smooth',
                  });
                  nearBottomRef.current = true;
                }}
                className="absolute -top-14 right-5 size-11 rounded-full bg-card shadow-sm"
                aria-label="Scroll to latest message"
              >
                <ArrowDown className="size-4" />
              </Button>
            )}
            <div className="mx-auto max-w-[var(--app-content-width)]">
              <SearchHero {...composerProps} compact />
              <p
                role="status"
                aria-live="polite"
                className="mt-1 text-center text-xs leading-relaxed text-muted-foreground"
              >
                {statusText}
              </p>
              {managedGeneration?.unresolved && (
                <Button
                  variant="outline"
                  className="mx-auto mt-2 flex min-h-11 rounded-xl"
                  onClick={() => {
                    managedGeneration.confirmUnresolved();
                    setStatus('You may now send a new question.');
                  }}
                >
                  I checked conversation history
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
