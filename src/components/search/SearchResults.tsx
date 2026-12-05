'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Image as ImageIcon,
  ImageOff,
  Link2,
  RotateCcw,
  Share2,
  Volume2,
  Square,
} from 'lucide-react';
import SourceCard, { type Source, getSourceDomain } from './SourceCard';
import FollowUpChips from './FollowUpChips';
import type { SearchImage } from '@/services/sunflowerService';
import { Button } from '@/components/ui/button';
import FeedbackBar, { type FeedbackContext } from '@/components/feedback/FeedbackBar';
import { cn } from '@/lib/utils';

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
      <path d="M9 8.5c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .6l-.4.5c-.1.2-.3.4-.1.7.3.6 1 1.5 2.1 2 .5.2.7.1.9-.1l.6-.7c.2-.2.4-.2.6-.1l1.9.9c.2.1.4.3.4.5 0 .3 0 .9-.4 1.4-.4.5-1.1.8-2 .8-1 0-2.4-.3-4.1-1.8-1.7-1.5-2.7-3.5-2.9-4.2-.2-.7-.1-1.6.3-2.1Z" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.92 3.78-3.92 1.1 0 2.24.2 2.24.2v2.47H15.2c-1.24 0-1.63.78-1.63 1.58v1.88h2.78l-.44 2.91h-2.34V20A10 10 0 0 0 22 12.06Z" />
    </svg>
  );
}

interface SearchResultsProps {
  answer: string;
  error?: string | null;
  sources: Source[];
  followUps: string[];
  images?: SearchImage[];
  onFollowUpSelect: (query: string) => void;
  onRetry?: () => void;
  isPlaying?: boolean;
  onPlayAudio?: () => void;
  audioDisabledReason?: string;
  contextType?: FeedbackContext;
  messageId?: string;
  conversationId?: string;
  language?: string;
}

export default function SearchResults({
  answer,
  error,
  sources,
  followUps,
  images = [],
  onFollowUpSelect,
  onRetry,
  isPlaying = false,
  onPlayAudio,
  audioDisabledReason,
  contextType = 'search',
  messageId,
  conversationId,
  language,
}: SearchResultsProps) {
  const [selectedView, setView] = useState<'answer' | 'reading' | 'images'>('answer');
  const view =
    (selectedView === 'reading' && !sources.length) || (selectedView === 'images' && !images.length)
      ? 'answer'
      : selectedView;
  const [actionStatus, setActionStatus] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const shareRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shareOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!shareRef.current?.contains(event.target as Node)) setShareOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [shareOpen]);

  const shareText = `${answer.slice(0, 280)}${answer.length > 280 ? '…' : ''}\n\n— Samiati`;
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setActionStatus('Answer copied.');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setActionStatus('Copy is unavailable. Select and copy the answer text instead.');
    }
  };

  const copyShareText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setActionStatus('Share text copied.');
      setShareOpen(false);
    } catch {
      setActionStatus('Copy is unavailable. Select and copy the text instead.');
    }
  };

  const openShare = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
    setShareOpen(false);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Samiati', text: shareText, url: shareUrl });
        setShareOpen(false);
        return;
      } catch {
        // User cancelled or share failed; keep menu available.
      }
    }
    setShareOpen((v) => !v);
  };

  if (error)
    return (
      <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <AlertTriangle className="size-4 text-destructive" />
          We could not finish that answer.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{error}</p>
        {onRetry && (
          <Button onClick={onRetry} className="mt-4 min-h-11 gap-2 rounded-xl">
            <RotateCcw className="size-4" />
            Try again
          </Button>
        )}
      </div>
    );

  return (
    <div className="w-full min-w-0 space-y-4">
      {(sources.length > 0 || images.length > 0) && (
        <div className="flex flex-wrap gap-1" aria-label="Response views">
          <Button
            type="button"
            variant="ghost"
            aria-pressed={view === 'answer'}
            className={cn('min-h-11 rounded-xl text-xs', view === 'answer' && 'bg-primary/10')}
            onClick={() => setView('answer')}
          >
            Answer
          </Button>
          {sources.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              aria-pressed={view === 'reading'}
              className={cn(
                'min-h-11 gap-2 rounded-xl text-xs',
                view === 'reading' && 'bg-primary/10'
              )}
              onClick={() => setView('reading')}
            >
              <BookOpen className="size-3.5" />
              Related reading <span className="text-muted-foreground">{sources.length}</span>
            </Button>
          )}
          {images.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              aria-pressed={view === 'images'}
              className={cn(
                'min-h-11 gap-2 rounded-xl text-xs',
                view === 'images' && 'bg-primary/10'
              )}
              onClick={() => setView('images')}
            >
              <ImageIcon className="size-3.5" />
              Images
            </Button>
          )}
        </div>
      )}
      {view === 'answer' && (
        <>
          <p className="whitespace-pre-wrap leading-7 [overflow-wrap:anywhere]">{answer}</p>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-11 rounded-xl text-muted-foreground"
              aria-label={copied ? 'Answer copied' : 'Copy answer'}
              title="Copy answer"
              onClick={() => void copyAnswer()}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </Button>
            <div className="relative" ref={shareRef}>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-xl text-muted-foreground"
                aria-label="Share answer"
                aria-haspopup="menu"
                aria-expanded={shareOpen}
                title="Share"
                onClick={() => setShareOpen((v) => !v)}
              >
                <Share2 className="size-4" />
              </Button>
              {shareOpen && (
                <div
                  role="menu"
                  aria-label="Share options"
                  className="absolute left-0 top-full z-20 mt-1 min-w-[180px] rounded-2xl border border-border/70 bg-card p-1.5 shadow-lg"
                >
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary"
                      onClick={() => void handleNativeShare()}
                    >
                      <Share2 className="size-4 text-muted-foreground" />
                      Share via device
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary"
                    onClick={() =>
                      openShare(
                        `https://wa.me/?text=${encodeURIComponent(shareText + (shareUrl ? `\n${shareUrl}` : ''))}`
                      )
                    }
                  >
                    <WhatsAppIcon className="size-4 text-muted-foreground" />
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary"
                    onClick={() =>
                      openShare(
                        `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`
                      )
                    }
                  >
                    <XIcon className="size-4 text-muted-foreground" />
                    X
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary"
                    onClick={() =>
                      openShare(
                        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareText)}`
                      )
                    }
                  >
                    <FacebookIcon className="size-4 text-muted-foreground" />
                    Facebook
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-secondary"
                    onClick={() => void copyShareText()}
                  >
                    <Link2 className="size-4 text-muted-foreground" />
                    Copy share text
                  </button>
                </div>
              )}
            </div>
            {onPlayAudio && (
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-xl text-muted-foreground"
                disabled={Boolean(audioDisabledReason)}
                aria-label={audioDisabledReason ?? (isPlaying ? 'Stop audio' : 'Listen to answer')}
                title={audioDisabledReason ?? (isPlaying ? 'Stop audio' : 'Listen to answer')}
                onClick={onPlayAudio}
              >
                {isPlaying ? <Square className="size-4" /> : <Volume2 className="size-4" />}
              </Button>
            )}
            <div className="ml-auto min-w-0 [&_button]:min-h-11 [&_button]:min-w-11">
              <FeedbackBar
                contextType={contextType}
                messageId={messageId}
                conversationId={conversationId}
                language={language}
                originalText={answer}
                compact
              />
            </div>
          </div>
          {actionStatus && (
            <p role="status" className="text-xs leading-relaxed text-muted-foreground">
              {actionStatus}
            </p>
          )}
          <FollowUpChips suggestions={followUps} onSelect={onFollowUpSelect} />
        </>
      )}
      {view === 'reading' && (
        <section aria-label="Related reading" className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Wikipedia results for your question. These pages were not used to generate the answer.
          </p>
          {sources.map((source, index) => (
            <SourceCard
              key={`${source.url}_${index}`}
              source={source}
              index={index}
              variant="list"
            />
          ))}
        </section>
      )}
      {view === 'images' && (
        <section aria-label="Related images" className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Related images from Wikimedia Commons. Open an image to view its source and license.
          </p>
          {images.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {images.map((image, index) => (
                <a
                  key={`${image.url}_${index}`}
                  href={image.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-card transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <div className="aspect-square overflow-hidden bg-muted">
                    <Image
                      src={image.thumbnail}
                      alt={image.title}
                      width={200}
                      height={200}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 text-xs font-semibold leading-relaxed [overflow-wrap:anywhere]">
                      {image.title}
                    </p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {getSourceDomain(image.url)}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
              <ImageOff className="size-4" />
              No related images found.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
