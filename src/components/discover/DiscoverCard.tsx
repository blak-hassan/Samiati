'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  ExternalLink,
  Languages,
  Share2,
} from 'lucide-react';
import Image from 'next/image';
import { DISCOVER_IMAGE_SOURCES } from '../../../config/securityHeaders.mjs';
import { cn } from '@/lib/utils';
import { isDemoMode } from '@/lib/appMode';
import {
  demoStoryImage,
  storyDate,
  storyExcerpt,
  storyImage,
  storyQuestion,
  topicLabel,
  type DiscoverStory,
} from './discoverContent';

interface DiscoverCardProps {
  cluster: DiscoverStory;
  variant?: 'lead' | 'standard' | 'compact';
  saved?: boolean;
  onExplore: (query: string, clusterId: string) => void | Promise<void>;
  onSave?: (clusterId: string) => void | Promise<void>;
}

export function DiscoverCard({
  cluster,
  variant = 'standard',
  saved = false,
  onExplore,
  onSave,
}: DiscoverCardProps) {
  const [reading, setReading] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('story') === cluster._id
  );
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const image =
    (isDemoMode ? demoStoryImage(cluster.imageUrl) : null) ?? storyImage(cluster.imageUrl);
  const optimizeImage = Boolean(
    image && DISCOVER_IMAGE_SOURCES.some((origin) => image.startsWith(`${origin}/`))
  );
  const sources = (cluster.sources ?? []).filter((source) => storyImage(source.url));
  const publisher = sources[0]?.name ?? cluster.sourceDomains[0] ?? 'Original publisher';
  const date = storyDate(cluster.newestPublishedAt);
  const excerpt = storyExcerpt(cluster);
  const feedback = (
    <>
      {notice && (
        <p role="status" className="discover-feedback">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="discover-feedback discover-feedback--error">
          {error}
        </p>
      )}
    </>
  );

  const handleSave = async () => {
    if (!onSave || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await onSave(cluster._id);
      setNotice(saved ? 'Removed from your reading list.' : 'Saved to your reading list.');
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message.startsWith('Sign in')
          ? failure.message
          : 'Could not update your reading list. Please try again.'
      );
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  };
  const explore = async () => {
    setError('');
    try {
      await onExplore(storyQuestion(cluster), cluster._id);
      setReading(false);
    } catch {
      setError('Could not open Samiati. Please try again.');
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/dashboard/rada?story=${encodeURIComponent(cluster._id)}`;
    setNotice('');
    setError('');
    try {
      if (navigator.share) await navigator.share({ title: cluster.topicTitle, url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice('Story link copied.');
      }
    } catch (failure) {
      if (!(failure instanceof Error && failure.name === 'AbortError'))
        setError('Could not share this story. Open the original reporting below.');
    }
  };
  const saveButton = (
    <button
      type="button"
      className="discover-icon-button"
      aria-pressed={saved}
      aria-label={saved ? 'Remove from reading list' : 'Save story to reading list'}
      onClick={() => void handleSave()}
      disabled={!onSave || saving}
      aria-busy={saving}
    >
      {saved ? <Check /> : <Bookmark />}
    </button>
  );

  return (
    <>
      <article className={cn('discover-story group', `discover-story--${variant}`)}>
        {variant !== 'compact' && (
          <button
            type="button"
            className="discover-story__media"
            onClick={() => setReading(true)}
            aria-label={`Read ${cluster.topicTitle}`}
          >
            {image && !imageFailed ? (
              <Image
                src={image}
                unoptimized={!optimizeImage}
                sizes={
                  variant === 'lead'
                    ? '(max-width: 767px) 100vw, 660px'
                    : '(max-width: 767px) 35vw, 360px'
                }
                alt=""
                onError={() => setImageFailed(true)}
                loading={variant === 'lead' ? 'eager' : 'lazy'}
                fetchPriority={variant === 'lead' ? 'high' : 'low'}
                decoding="async"
                fill
              />
            ) : (
              <div className="discover-story__image-fallback">
                <BookOpen />
                <span>{publisher}</span>
              </div>
            )}
            <span className="discover-story__image-label">{publisher}</span>
          </button>
        )}
        <div className="discover-story__body">
          <div className="discover-story__eyebrow">
            <span className="discover-story__category">{topicLabel(cluster.category)}</span>
            {date && (
              <time dateTime={new Date(cluster.newestPublishedAt).toISOString()}>{date}</time>
            )}
          </div>
          <h3>
            <button
              type="button"
              className="discover-story__title"
              onClick={() => setReading(true)}
            >
              {cluster.topicTitle}
            </button>
          </h3>
          {variant !== 'compact' && excerpt && <p className="discover-story__summary">{excerpt}</p>}
          <div className="discover-story__footer">
            <span className="discover-story__publisher">
              <span className="discover-story__publisher-mark" aria-hidden="true">
                {publisher.charAt(0)}
              </span>
              {publisher}
            </span>
            <div className="discover-story__actions">
              <button
                type="button"
                className="discover-understand-button"
                onClick={() => void explore()}
                aria-label={`Understand ${cluster.topicTitle}`}
              >
                <Languages />
                <span>Ask Samiati</span>
              </button>
              {saveButton}
            </div>
          </div>
          {!reading && feedback}
        </div>
      </article>
      <Dialog open={reading} onOpenChange={setReading}>
        <DialogContent className="discover-reader flex max-h-[90dvh] flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl sm:p-0">
          {image && !imageFailed && (
            <div className="discover-reader__image shrink-0">
              <Image
                src={image}
                unoptimized={!optimizeImage}
                alt=""
                onError={() => setImageFailed(true)}
                decoding="async"
                width={800}
                height={350}
              />
            </div>
          )}
          <div className="shrink-0 p-5 sm:p-8">
            <DialogHeader className="pr-5 text-left">
              <DialogDescription className="text-xs uppercase tracking-wider font-semibold mb-2">
                Rada story brief · {publisher}
                {date ? ` · ${date}` : ''}
              </DialogDescription>
              <DialogTitle className="font-editorial text-3xl font-normal leading-tight sm:text-4xl">
                {cluster.topicTitle}
              </DialogTitle>
            </DialogHeader>
            <p className="mt-5 whitespace-pre-wrap text-base leading-relaxed">
              {excerpt ||
                'The publisher has not provided a brief. Open the original reporting for the full story.'}
            </p>
            <section
              className="mt-6 space-y-3 border-t border-border pt-5"
              aria-label="Story sources"
            >
              <h3 className="text-sm font-semibold">
                {isDemoMode ? 'Illustrative story source' : 'Read the original reporting'}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isDemoMode
                  ? 'This is fictional content for testing. The example link does not lead to real reporting.'
                  : 'This brief uses publisher headlines and excerpts. It is not the full article. Check the original for details and updates.'}
              </p>
              {sources.length ? (
                sources.map((source) => (
                  <a
                    key={`${source.url}-${source.title}`}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="discover-source-link"
                  >
                    <span>
                      <strong>{source.name}</strong>
                      <span>{source.title}</span>
                    </span>
                    <ExternalLink />
                  </a>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  The original article link is not available yet.
                </p>
              )}
            </section>
            <div className="discover-reader__tools">
              <Button
                variant="outline"
                onClick={() => void handleSave()}
                disabled={!onSave || saving}
              >
                {saved ? <Check /> : <Bookmark />}
                {saved ? 'Remove from reading list' : 'Save story'}
              </Button>
              <Button variant="outline" onClick={() => void share()}>
                <Share2 />
                Share
              </Button>
            </div>
            {reading && feedback}
            <Button className="mt-5 w-full min-h-12 gap-2" onClick={() => void explore()}>
              <Languages />
              Explore in your language
              <ArrowUpRight />
            </Button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Take the brief and source links into Samiati. Choose your language and ask a question.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
