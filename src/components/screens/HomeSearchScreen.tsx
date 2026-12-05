'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDown, Check, Compass, Copy, Link2, Menu, Share2, SquarePen } from 'lucide-react';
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

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0?: { transcript?: string } }>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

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

function ShareMenuButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);
  const shareText = `${text.slice(0, 280)}${text.length > 280 ? 'ΓÇª' : ''}\n\nΓÇö Samiati`;
  const shareUrl = typeof window !== 'undefined' ? new URL('/', window.location.origin).href : '';
  const openShare = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
    setOpen(false);
  };
  const copyShareText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setStatus('Share text copied.');
      setOpen(false);
      window.setTimeout(() => setStatus(''), 1500);
    } catch {
      setStatus('Copy unavailable.');
    }
  };
  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Samiati', text: shareText, url: shareUrl });
        setOpen(false);
        return;
      } catch {
        /* ignore */
      }
    }
  };
  return (
    <div className="relative" ref={ref}>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 rounded-xl text-muted-foreground"
        aria-label="Share answer"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Share"
        onClick={() => setOpen((v) => !v)}
      >
        <Share2 className="size-4" />
      </Button>
      {open && (
        <div
          role="menu"
          aria-label="Share options"
          className="absolute left-0 top-full z-20 mt-1 min-w-[180px] rounded-2xl border border-border/70 bg-card p-1.5 shadow-lg"
        >
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary" onClick={() => void nativeShare()}>
              <Share2 className="size-4 text-muted-foreground" />
              Share via device
            </button>
          )}
          <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary" onClick={() => openShare(`https://wa.me/?text=${encodeURIComponent(shareText + (shareUrl ? `\n${shareUrl}` : ''))}`)}>
            <span className="inline-flex size-4 items-center justify-center text-muted-foreground" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/><path d="M9 8.5c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .6l-.4.5c-.1.2-.3.4-.1.7.3.6 1 1.5 2.1 2 .5.2.7.1.9-.1l.6-.7c.2-.2.4-.2.6-.1l1.9.9c.2.1.4.3.4.5 0 .3 0 .9-.4 1.4-.4.5-1.1.8-2 .8-1 0-2.4-.3-4.1-1.8-1.7-1.5-2.7-3.5-2.9-4.2-.2-.7-.1-1.6.3-2.1Z"/></svg></span>
            WhatsApp
          </button>
          <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary" onClick={() => openShare(`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`)}>
            <span className="inline-flex size-4 items-center justify-center text-muted-foreground" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" className="size-4"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></span>
            X
          </button>
          <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary" onClick={() => openShare(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareText)}`)}>
            <span className="inline-flex size-4 items-center justify-center text-muted-foreground" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" className="size-4"><path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.92 3.78-3.92 1.1 0 2.24.2 2.24.2v2.47H15.2c-1.24 0-1.63.78-1.63 1.58v1.88h2.78l-.44 2.91h-2.34V20A10 10 0 0 0 22 12.06Z"/></svg></span>
            Facebook
          </button>
          <button type="button" role="menuitem" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary" onClick={() => void copyShareText()}>
            <Link2 className="size-4 text-muted-foreground" />
            Copy share text
          </button>
        </div>
      )}
      {status && <span className="sr-only" role="status">{status}</span>}
    </div>
  );
}

function ThreadMessageComponent({
  msg,
  conversationId,
  language,
  showTimestamps,
  timeFormat,
  children,
  feedbackEnabled = true,
  onEdit,
}: {
  msg: Message;
  conversationId?: string;
  language?: string;
  showTimestamps: boolean;
  timeFormat: '12h' | '24h';
  children?: React.ReactNode;
  feedbackEnabled?: boolean;
  onEdit?: (text: string) => void;
}) {
  const [copyStatus, setCopyStatus] = useState('');
  const timestamp = msg.timestamp instanceof Date ? msg.timestamp : new Date(msg.timestamp);
  const validTimestamp = Number.isFinite(timestamp.getTime());
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopyStatus(msg.sender === 'user' ? 'Message copied.' : 'Answer copied.');
    } catch {
      setCopyStatus('Copy is unavailable. Select and copy the text instead.');
    }
  };
  return (
    <article
      aria-label={msg.sender === 'user' ? 'Your message' : 'Samiati response'}
      className={cn('min-w-0 py-2', msg.sender === 'user' && 'flex justify-end')}
    >
      {msg.sender === 'user' ? (
        <div className="max-w-[90%]">
          <div className="rounded-2xl rounded-br-md border border-border/70 bg-secondary px-4 py-3 leading-relaxed [overflow-wrap:anywhere]">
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
          <div className="mt-1 flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-9 rounded-xl text-muted-foreground"
              aria-label={copyStatus === 'Message copied.' ? 'Message copied' : 'Copy message'}
              title="Copy message"
              onClick={copy}
            >
              {copyStatus === 'Message copied.' ? (
                <Check className="size-4" />
              ) : (
                <Copy className="size-4" />
              )}
            </Button>
            {onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-9 rounded-xl text-muted-foreground"
                aria-label="Copy message to composer"
                title="Copy to composer without changing the sent message"
                onClick={() => onEdit(msg.text)}
              >
                <SquarePen className="size-4" />
              </Button>
            )}
          </div>
          {copyStatus && (
            <p role="status" className="text-right text-xs text-muted-foreground">
              {copyStatus}
            </p>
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
                  className="size-11 rounded-xl text-muted-foreground"
                  aria-label={copyStatus === 'Answer copied.' ? 'Answer copied' : 'Copy answer'}
                  onClick={copy}
                >
                  {copyStatus === 'Answer copied.' ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
                <ShareMenuButton text={msg.text} />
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
  const [status, setStatus] = useState('');
  const handleQueryChange = useCallback((nextQuery: string) => {
    queryRef.current = nextQuery;
    setQuery(nextQuery);
  }, []);
  const handleEditMessage = useCallback(
    (text: string) => {
      if (queryRef.current.trim() && queryRef.current !== text) {
        setStatus('Your draft is still here. Clear or send it before copying an earlier message.');
        return;
      }
      handleQueryChange(text);
      setStatus('Copied into a new draft. The original message was not changed.');
      requestAnimationFrame(() => {
        const textarea = document.querySelector<HTMLTextAreaElement>(
          'form[aria-label="Message Samiati"] textarea'
        );
        textarea?.focus();
        textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
      });
    },
    [handleQueryChange]
  );
  const lastInitialDraftRef = useRef(initialInput);
  const [isSubmitting, setIsSubmitting] = useState(false);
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
  const [isRecording, setIsRecording] = useState(false);
  const [voiceConsentOpen, setVoiceConsentOpen] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceConsentConfirm = useRef<HTMLButtonElement>(null);
  const dictationStopTimer = useRef<number | undefined>(undefined);
  const languageOptions = managedGeneration?.languages ?? [];
  const selectedLanguage =
    languageOptions.find((language) => language.code === selectedLanguageCode) ?? null;
  const preferredLanguageNotice =
    !selectedLanguage && languageOptions.length
      ? `${selectedLanguageCode} is not currently available for text chat. Choose an available language before sending.`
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
  const dictationLocale =
    selectedLanguage?.code === 'en'
      ? 'en-US'
      : selectedLanguage?.code === 'sw'
        ? 'sw-KE'
        : undefined;
  const voiceDisabledReason = !dictationLocale
    ? 'Browser dictation is only available for English or Kiswahili when that text language is enabled.'
    : undefined;
  const submitDisabledReason = isRecording
    ? 'Stop dictation and review your draft before sending.'
    : user && !user.isGuest && (!managedGeneration?.canSubmit || !selectedLanguage)
      ? preferredLanguageNotice ||
        capabilityNotice ||
        'Text chat is not ready. Your draft has not been sent.'
      : undefined;

  const clearDictationStopTimer = useCallback(() => {
    window.clearTimeout(dictationStopTimer.current);
    dictationStopTimer.current = undefined;
  }, []);

  const abortDictation = useCallback(() => {
    clearDictationStopTimer();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (!recognition) return;
    recognition.onresult = recognition.onerror = recognition.onend = null;
    try {
      recognition.abort();
    } catch {
      // Already stopped by the browser.
    }
  }, [clearDictationStopTimer]);

  useEffect(() => abortDictation, [abortDictation]);
  useEffect(() => {
    const stopWhenHidden = () => {
      if (!document.hidden || !recognitionRef.current) return;
      abortDictation();
      setIsRecording(false);
      setStatus('Dictation stopped when this tab was hidden. Your draft was kept.');
    };
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => document.removeEventListener('visibilitychange', stopWhenHidden);
  }, [abortDictation]);
  useEffect(() => {
    if (voiceConsentOpen) voiceConsentConfirm.current?.focus();
  }, [voiceConsentOpen]);

  const handleVoiceInput = useCallback(() => {
    if (isSearching || !dictationLocale) return;
    if (recognitionRef.current) {
      if (dictationStopTimer.current !== undefined) return;
      try {
        dictationStopTimer.current = window.setTimeout(() => {
          abortDictation();
          setIsRecording(false);
          setStatus('The browser did not finish dictation. Your draft was kept; you can try again.');
        }, 3000);
        recognitionRef.current.stop();
      } catch {
        abortDictation();
        setIsRecording(false);
        setStatus('Dictation stopped. Your typed draft was kept.');
      }
      return;
    }
    setVoiceConsentOpen(true);
  }, [abortDictation, dictationLocale, isSearching]);

  const startVoiceInput = useCallback(() => {
    setVoiceConsentOpen(false);
    if (isSearching || !dictationLocale || recognitionRef.current) return;
    const w = window as Window & {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setStatus('Browser dictation is not supported here. You can still type your message.');
      return;
    }
    let recognition: SpeechRecognitionLike;
    try {
      recognition = new SpeechRecognitionCtor();
    } catch {
      setStatus('Browser dictation could not start. You can still type your message.');
      return;
    }
    recognitionRef.current = recognition;
    recognition.lang = dictationLocale;
    recognition.continuous = false;
    recognition.interimResults = false;
    const original = queryRef.current;
    const finalSegments: string[] = [];
    setIsRecording(true);
    setStatus('Listening. Your message will not be sent automatically.');
    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (recognitionRef.current !== recognition) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalSegments[i] = result?.[0]?.transcript ?? '';
      }
    };
    recognition.onerror = ({ error } = {}) => {
      if (recognitionRef.current !== recognition) return;
      abortDictation();
      setIsRecording(false);
      const reason =
        error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone or speech access was blocked. Check your browser permissions before retrying.'
          : error === 'audio-capture'
            ? 'No available microphone was found. Connect one before retrying.'
            : error === 'network'
              ? 'The browser speech service could not connect. Check your connection before retrying.'
              : error === 'language-not-supported'
                ? 'This browser does not support dictation for this language.'
                : error === 'no-speech'
                  ? 'No words were captured. Try again when you are ready.'
                  : 'Browser dictation stopped.';
      setStatus(reason + ' Your draft was kept.');
    };
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      clearDictationStopTimer();
      recognitionRef.current = null;
      setIsRecording(false);
      if (queryRef.current !== original) {
        setStatus('Your newer draft was kept. Dictation was not added.');
        return;
      }
      const transcript = finalSegments
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' ');
      if (!transcript) {
        setStatus('No words were captured. Your typed draft was kept.');
        return;
      }
      const combined = original.trim() ? `${original.trimEnd()} ${transcript}` : transcript;
      handleQueryChange(combined.slice(0, 5000));
      setStatus('Dictation added to your draft. Review it before sending.');
    };
    try {
      recognition.start();
    } catch {
      abortDictation();
      setIsRecording(false);
      setStatus('Browser dictation could not start. Your typed draft was kept.');
    }
  }, [abortDictation, clearDictationStopTimer, dictationLocale, handleQueryChange, isSearching]);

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
      if (!searchQuery || searchQuery.length > 5000 || isSearching || recognitionRef.current)
        return;
      if (!user || user.isGuest) {
        beginSignIn(searchQuery);
        return;
      }
      if (!managedGeneration?.canSubmit || !selectedLanguage) {
        setStatus(
          !managedGeneration
            ? 'Text chat is not available in this preview. No question was sent.'
            : managedGeneration.capabilitiesReady
              ? preferredLanguageNotice || 'Text chat is unavailable for now. No question was sent.'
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
      setStatus('');
      setSources([]);
      setImages([]);
      nearBottomRef.current = true;
      try {
        await transport({
          query: searchQuery,
          languageCode: submittedLanguage.code,
          ...(documentText ? { document: documentText } : {}),
        });
        const sentAttachmentIds = new Set(attachments.map(({ id }) => id));
        setAttachments((current) => current.filter(({ id }) => !sentAttachmentIds.has(id)));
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
        if (!queryRef.current) handleQueryChange(searchQuery);
        setStatus(
          'The request could not be confirmed. Your draft was kept. Check this conversation before sending a new question.'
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
      preferredLanguageNotice,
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
    abortDictation();
    setIsRecording(false);
    setVoiceConsentOpen(false);
    handleQueryChange('');
    setStatus('');
    setSources([]);
    setImages([]);
    setAttachments([]);
    setRetainedMessages([]);
    setSelectedLanguageCode(settings.preferredLanguage);
    onNewChat?.();
  }, [abortDictation, isSearching, handleQueryChange, settings.preferredLanguage, onNewChat]);

  const handleLanguageSelect = useCallback(
    (language: Language) => {
      if (isSearching) return;
      const wasRecording = Boolean(recognitionRef.current);
      abortDictation();
      setIsRecording(false);
      setVoiceConsentOpen(false);
      setStatus(
        wasRecording ? 'Dictation stopped when you changed language. Your draft was kept.' : ''
      );
      setSelectedLanguageCode(language.code);
      updateSetting('preferredLanguage', language.code);
    },
    [abortDictation, isSearching, updateSetting]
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
    onVoiceInput: handleVoiceInput,
    isRecording,
    submitDisabledReason,
  };
  const voiceConsent = voiceConsentOpen && !voiceDisabledReason && !isSearching && (
    <section
      aria-label="Browser dictation permission"
      className="mt-2 space-y-2 rounded-xl border border-border/70 bg-card p-3 text-sm"
    >
      <p>
        Your browser may send microphone audio to its speech service to turn it into text. Only the
        draft text appears in Samiati. Nothing is sent to chat until you press Send.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          ref={voiceConsentConfirm}
          type="button"
          className="min-h-11"
          onClick={startVoiceInput}
        >
          Start dictation
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() => setVoiceConsentOpen(false)}
        >
          Cancel
        </Button>
      </div>
    </section>
  );
  const handleCheckStatus = async () => {
    if (!managedGeneration) return;
    try {
      const result = await managedGeneration.recover();
      if (!result || result.status === 'unknown') {
        setStatus('No confirmed response yet. This status check did not send a new message.');
      } else if (result.status === 'queued' || result.status === 'running') {
        setStatus('Your original message is still being processed.');
      } else {
        setStatus('The existing request status was found.');
      }
    } catch {
      setStatus('The status could not be checked. Your draft was kept.');
    }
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
    <div
      className="relative flex h-[100dvh] min-h-0 overflow-hidden bg-background"
      style={demoMode ? { height: 'calc(100dvh - 3rem)' } : undefined}
    >
      <input
        ref={docInputRef}
        type="file"
        accept=".txt,.md,.csv,.json,.log,text/plain,text/markdown,text/csv,application/json"
        className="hidden"
        aria-label="Attach a text document"
        onChange={handleDocumentSelect}
      />
      <AppSidebar
        historyUnavailable={false}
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
        <header
          className={cn(
            'z-20 flex min-h-14 shrink-0 items-center justify-between gap-2 px-4 sm:px-8 lg:min-h-12',
            welcomeMode && user && 'lg:hidden'
          )}
        >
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
            <span className="text-sm font-semibold tracking-tight lg:hidden">Samiati</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              className="min-h-11 gap-2 rounded-full px-3 text-sm lg:hidden"
              onClick={handleDiscoverNavigate}
              aria-label="Rada: discover stories"
              title="Rada: Discover African stories"
            >
              <Compass className="size-5" />
              <span>Rada</span>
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
            <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-5 py-10 sm:px-8 sm:pb-20">
              <div className="mb-6 w-full text-center sm:mb-8">
                <h1 className="font-editorial text-3xl leading-tight tracking-tight sm:text-4xl">
                  What’s on your mind?
                </h1>
              </div>
              <div className="w-full">
                <SearchHero {...composerProps} />
                {voiceConsent}
              </div>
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
                  className="mx-auto mt-2 flex min-h-11 rounded-xl"
                  onClick={() => void handleCheckStatus()}
                >
                  Check status
                </Button>
              )}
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
                {demoMode
                  ? 'Demo · Prepared sample replies and saved history stay in this browser.'
                  : 'AI answers can be mistaken. Recent messages in this chat may be used as context.'}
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
                  onEdit={isSearching || isRecording ? undefined : handleEditMessage}
                >
                  {message.id === latestMessageId ? (
                    <SearchResults
                      answer={message.text}
                      sources={showRelatedReading ? sources : []}
                      followUps={[]}
                      images={showRelatedImages ? images : []}
                      onFollowUpSelect={handleQueryChange}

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
                      onClick={() => void handleCheckStatus()}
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
              {voiceConsent}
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
                  onClick={() => void handleCheckStatus()}
                >
                  Check status
                </Button>
              )}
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
