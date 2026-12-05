'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { PUBLISHERS, publisherName, publisherUrl } from '../../../convex/discover/sourceFormat';
import { Screen } from '@/types';
import { Button } from '@/components/ui/button';
import { DiscoverCard } from '@/components/discover/DiscoverCard';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Compass,
  Languages,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Id } from '../../../convex/_generated/dataModel';
import {
  DISCOVER_TOPICS,
  demoStoryImage,
  storyQuestion,
  storyContext,
  storyImage,
  storyMatches,
  type DiscoverStory,
} from '@/components/discover/discoverContent';
import './discover.css';
import { browserSessionStorage, createChatHandoff } from '@/lib/chatHandoff';
import { useSettings } from '@/hooks/useSettings';
import { RADA_FOLLOWING_RETURN_URL, RADA_SAVED_RETURN_URL } from '@/lib/signInReturnUrl';
import { isDemoMode } from '@/lib/appMode';
import {
  DEMO_STORIES,
  DEMO_WRITERS,
  useDemoReadingList,
  toggleDemoStory,
} from '@/demo/discover/store';

const RADA_TOPICS = [
  DISCOVER_TOPICS[0],
  { id: 'latest', label: 'Latest' },
  { id: 'following', label: 'Following' },
  ...DISCOVER_TOPICS.slice(1),
];

type Follow = { kind: 'publisher' | 'writer'; key: string };

function domains(story: DiscoverStory) {
  return [...story.sourceDomains, ...(story.sources ?? []).map((source) => source.domain)].map(
    (domain) => domain.toLowerCase().replace(/^www\./, '')
  );
}

interface DiscoverScreenProps {
  navigate: (screen: Screen, params?: Record<string, unknown>) => void;
  goBack: () => void;
}

function DiscoverLoading({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="mt-6 flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-5 text-sm text-muted-foreground"
    >
      <Loader2
        className="size-4 shrink-0 text-primary-ink motion-safe:animate-spin"
        aria-hidden="true"
      />
      {children}
    </p>
  );
}

export function DiscoverScreen(props: DiscoverScreenProps) {
  if (!isDemoMode && !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <ServiceUnavailable
        feature="Rada"
        active="discover"
        description="Connect Rada to find sourced stories and your saved reading list."
      />
    );
  }
  return (
    <Suspense
      fallback={
        <main id="main-content" tabIndex={-1} className="discover-main min-h-dvh bg-background">
          <DiscoverLoading>Loading Rada</DiscoverLoading>
        </main>
      }
    >
      <LiveDiscoverScreen
        {...props}
        useData={isDemoMode ? useDemoDiscoverData : useLiveDiscoverData}
      />
    </Suspense>
  );
}

function useLiveDiscoverData(activeCategory: string, sharedId: string | null, isGuest: boolean) {
  const sharedStory = useQuery(
    api.discover.feed.getCluster,
    sharedId ? { clusterId: sharedId } : 'skip'
  );
  const feed = useQuery(
    api.discover.feed.getFeed,
    ['saved', 'following'].includes(activeCategory)
      ? 'skip'
      : { category: activeCategory, limit: 24 }
  );
  const savedTopics = useQuery(api.discover.feed.getSavedTopics, isGuest ? 'skip' : {});
  const writers = useQuery(api.discover.writers.list, {});
  const trackEngagement = useMutation(api.discover.feed.trackEngagement);
  const saveTopic = useMutation(api.discover.feed.saveTopic);
  const followApi = api.discover.following;
  const follows = useQuery(
    followApi?.list ?? api.discover.feed.getSavedTopics,
    !isGuest && followApi ? {} : 'skip'
  );
  const followingFeed = useQuery(
    followApi?.getFollowingFeed ?? api.discover.feed.getFeed,
    !isGuest && activeCategory === 'following' && followApi ? { limit: 24 } : 'skip'
  );
  const freshness = useQuery(
    followApi?.getNewsFreshness ?? api.discover.feed.getSavedTopics,
    followApi ? {} : 'skip'
  );
  const setFollow = useMutation(followApi?.setFollow ?? api.discover.feed.saveTopic);
  return {
    sharedStory,
    feed,
    savedTopics,
    writers,
    trackEngagement,
    saveTopic,
    follows: follows as Follow[] | undefined,
    followingFeed,
    freshness: freshness as { lastSuccessfulCheckAt: number | null } | undefined,
    setFollow: setFollow as (args: Follow & { following: boolean }) => Promise<unknown>,
  };
}
function useDemoDiscoverData(activeCategory: string, sharedId: string | null) {
  const saved = useDemoReadingList();
  return {
    sharedStory: sharedId
      ? (DEMO_STORIES.find((story) => story._id === sharedId) ?? null)
      : undefined,
    feed:
      activeCategory === 'for_you' || activeCategory === 'saved'
        ? DEMO_STORIES
        : DEMO_STORIES.filter((story) => story.category === activeCategory),
    savedTopics: DEMO_STORIES.filter((story) => saved.includes(story._id)),
    writers: DEMO_WRITERS,
    follows: undefined,
    followingFeed: undefined,
    freshness: undefined,
    setFollow: async (args: Follow & { following: boolean }) => {
      void args;
    },
    trackEngagement: async () => undefined,
    saveTopic: async ({ clusterId }: { clusterId: string }) => {
      toggleDemoStory(clusterId);
    },
  };
}
function LiveDiscoverScreen({
  navigate,
  goBack,
  useData,
}: DiscoverScreenProps & { useData: typeof useLiveDiscoverData | typeof useDemoDiscoverData }) {
  const searchParams = useSearchParams();
  const { settings } = useSettings();
  const [handoffError, setHandoffError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [followError, setFollowError] = useState('');
  const view = searchParams.get('view');
  const topics = isDemoMode ? DISCOVER_TOPICS : RADA_TOPICS;
  const activeCategory =
    view && (view === 'saved' || topics.some(({ id }) => id === view)) ? view : 'for_you';
  const requestedPublisher = searchParams.get('publisher') ?? '';
  const publisher =
    activeCategory === 'for_you' &&
    (isDemoMode ? publisherUrl(requestedPublisher) : Object.hasOwn(PUBLISHERS, requestedPublisher))
      ? requestedPublisher
      : '';

  function selectView(category: string, domain?: string) {
    const { pathname, search } = window.location;
    const params = new URLSearchParams(search);
    params.delete('story');
    params.delete('publisher');
    if (category === 'for_you') params.delete('view');
    else params.set('view', category);
    if (domain) params.set('publisher', domain);
    const query = params.toString();
    const next = query ? pathname + '?' + query : pathname;
    if (next !== pathname + search) window.history.replaceState(null, '', next);
  }
  const { isGuest } = useCurrentUser();
  const sharedId = searchParams.get('story');
  const {
    sharedStory,
    feed,
    savedTopics,
    writers,
    trackEngagement,
    saveTopic,
    follows,
    followingFeed,
    freshness,
    setFollow,
  } = useData(activeCategory, sharedId, isGuest);
  const savedIds = useMemo(
    () => new Set((savedTopics ?? []).map((topic) => topic._id as string)),
    [savedTopics]
  );
  const feedWithShared =
    sharedStory && feed && !feed.some((story) => story._id === sharedStory._id)
      ? [sharedStory, ...feed]
      : feed;
  const stories: DiscoverStory[] | undefined =
    activeCategory === 'following'
      ? followingFeed
      : activeCategory === 'saved'
        ? savedTopics
        : feedWithShared;
  const filteredStories = useMemo(
    () =>
      publisher
        ? stories?.filter((story) =>
            isDemoMode ? storyMatches(story, publisher) : domains(story).includes(publisher)
          )
        : stories,
    [stories, publisher]
  );
  const isHome = activeCategory === 'for_you' && !publisher && !sharedId;
  const isFollowing = activeCategory === 'following';
  const lastChecked = freshness?.lastSuccessfulCheckAt;
  const signIn = () => navigate(Screen.SIGN_IN, { redirect_url: RADA_FOLLOWING_RETURN_URL });
  const browseAll = () => selectView('for_you');
  const renderFollow = (kind: Follow['kind'], key: string, name: string) => {
    if (isDemoMode || (kind === 'publisher' && !Object.hasOwn(PUBLISHERS, key))) return null;
    const following =
      follows?.some((follow) => follow.kind === kind && follow.key === key) ?? false;
    return (
      <FollowButton
        name={name}
        following={following}
        isGuest={isGuest}
        ready={follows !== undefined}
        onSignIn={signIn}
        onToggle={async () => {
          setFollowError('');
          try {
            await setFollow({ kind, key, following: !following });
          } catch {
            setFollowError('Could not update your Following list. Please try again.');
          }
        }}
      />
    );
  };

  const openQuestion = (question: string, story: DiscoverStory) => {
    const storage = browserSessionStorage();
    const handoff = storage
      ? createChatHandoff(question, {
          storage,
          document: storyContext(story),
          languageCode: settings.preferredLanguage,
        })
      : null;
    if (!handoff?.ok) {
      setHandoffError(
        "Your browser couldn't prepare the question. Allow session storage and try again."
      );
      throw new Error('Question handoff unavailable');
    }
    setHandoffError('');
    if (isGuest && !isDemoMode) {
      navigate(Screen.SIGN_IN, { redirect_url: handoff.returnUrl });
      return;
    }
    navigate(Screen.HOME_CHAT, {
      handoff_id: new URL(handoff.returnUrl, window.location.origin).searchParams.get('handoff_id'),
    });
  };

  const handleExplore = async (question: string, clusterId: string) => {
    const story = stories?.find((item) => item._id === clusterId);
    if (!story) {
      setHandoffError('This story has changed. Refresh Rada and try again.');
      throw new Error('Story unavailable');
    }
    void trackEngagement({
      clusterId: clusterId as Id<'discoverClusters'>,
      action: 'explore',
    }).catch(() => {});
    openQuestion(
      settings.preferredLanguage === 'sw' ? storyQuestion(story, 'sw') : question,
      story
    );
  };
  const handleSave = async (clusterId: string) => {
    if (isGuest && !isDemoMode) throw new Error('Sign in to save stories to your account.');
    await saveTopic({ clusterId: clusterId as Id<'discoverClusters'> });
  };
  const cardProps = { savedIds, onExplore: handleExplore, onSave: handleSave };

  return (
    <div className="discover-page min-h-dvh bg-background">
      <header className="discover-header">
        <div className="discover-header__inner">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 rounded-full"
            onClick={goBack}
            aria-label="Go back"
            title="Go back"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Button>
          <div className="discover-masthead">
            <h1>
              <Button
                type="button"
                variant="ghost"
                className="discover-brand"
                aria-label="Rada home"
                onClick={browseAll}
              >
                <Compass className="discover-brand__mark" aria-hidden="true" />
                <span>Rada</span>
              </Button>
            </h1>
            <p className="discover-masthead__description">
              {isDemoMode
                ? 'Fictional stories and ideas for testing the reading journey.'
                : 'Stories, ideas, and perspectives from African publishers.'}
            </p>
            {!isDemoMode && (
              <p className="pt-1 text-xs text-muted-foreground">
                {lastChecked ? (
                  <>
                    News sources last checked{' '}
                    <time dateTime={new Date(lastChecked).toISOString()}>
                      {new Date(lastChecked).toLocaleString()}
                    </time>
                  </>
                ) : freshness ? (
                  'No successful news source check yet.'
                ) : (
                  'Checking news source status…'
                )}
              </p>
            )}
          </div>
          <div className="discover-header__actions">
            <Button
              type="button"
              variant="ghost"
              className="discover-refresh"
              disabled={isRefreshing}
              aria-label="Refresh Rada page"
              aria-busy={isRefreshing}
              title="Refresh"
              onClick={() => {
                setIsRefreshing(true);
                window.location.reload();
              }}
            >
              <RefreshCw
                aria-hidden="true"
                className={cn(isRefreshing && 'animate-spin motion-reduce:animate-none')}
              />
              <span className="discover-refresh__label">Refresh</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              className={cn('discover-saved', activeCategory === 'saved' && 'is-active')}
              aria-label={
                savedTopics?.length ? `Reading list, ${savedTopics.length} stories` : 'Reading list'
              }
              aria-pressed={activeCategory === 'saved'}
              onClick={() => selectView('saved')}
            >
              <Bookmark aria-hidden="true" />
              <span className="discover-saved__label">Reading list</span>
              {savedTopics?.length ? (
                <span className="discover-saved__count">{savedTopics.length}</span>
              ) : null}
            </Button>
          </div>
        </div>
        <nav className="discover-topics" aria-label="Explore topics">
          {topics.map(({ id, label }) => {
            const isActive = activeCategory === id && !publisher;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isActive}
                className={cn(isActive && 'is-active')}
                onClick={(event) => {
                  selectView(id);
                  event.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
                }}
              >
                {label}
              </button>
            );
          })}
        </nav>
        <p className="px-4 py-2 text-xs text-muted-foreground sm:hidden">
          Swipe the topics to explore more →
        </p>
      </header>
      <main id="main-content" tabIndex={-1} className="discover-main">
        {followError && (
          <p role="alert" className="discover-feedback discover-feedback--error">
            {followError}
          </p>
        )}
        {isFollowing && !isGuest && Boolean(follows?.length) && (
          <section className="discover-trending" aria-labelledby="your-sources">
            <div className="discover-section-heading">
              <h2 id="your-sources">Writers and publishers you follow</h2>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {follows?.map(({ key, kind }) => {
                const writer = kind === 'writer' ? writers?.find((item) => item._id === key) : null;
                if (kind === 'writer' && !writer) return null;
                const name = writer?.name ?? publisherName(key);
                const url = writer?.externalUrl ?? publisherUrl(key);
                return (
                  <li
                    key={kind + ':' + key}
                    className="flex items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-4"
                      >
                        {name}
                      </a>
                    )}
                    {renderFollow(kind, key, name)}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {handoffError && (
          <p role="alert" className="discover-feedback discover-feedback--error">
            {handoffError}
          </p>
        )}
        {sharedId && sharedStory === null && (
          <p role="status" className="discover-feedback">
            This shared story is no longer available. Explore the latest reporting below.
          </p>
        )}
        {isFollowing && isGuest ? (
          <div className="discover-empty">
            <Compass aria-hidden="true" />
            <h2>Follow the voices you want to hear from</h2>
            <p>Sign in to follow writers and publishers and see their latest stories here.</p>
            <Button onClick={signIn}>Sign in to follow</Button>
          </div>
        ) : activeCategory === 'saved' && isGuest && !isDemoMode ? (
          <ReadingListSignIn navigate={navigate} />
        ) : stories === undefined ? (
          <DiscoverLoading>Finding stories worth your time...</DiscoverLoading>
        ) : !filteredStories?.length && isFollowing ? (
          <div className="discover-empty">
            <Compass aria-hidden="true" />
            <h2>
              {follows?.length ? 'No headlines from your follows yet' : 'Build your Following feed'}
            </h2>
            <p>
              {follows?.length
                ? 'Visit the links above for more from your writers and publishers.'
                : 'Find a writer or publisher on Rada and select Follow.'}
            </p>
            <Button variant="outline" onClick={browseAll}>
              Explore Rada
            </Button>
          </div>
        ) : !filteredStories?.length ? (
          <EmptyDiscover
            saved={activeCategory === 'saved'}
            hasPublisher={Boolean(publisher)}
            onReset={browseAll}
          />
        ) : isHome ? (
          <>
            <EditorialFeed
              stories={filteredStories}
              cardProps={cardProps}
              onExplore={handleExplore}
              renderPublisherFollow={(domain) =>
                renderFollow('publisher', domain, publisherName(domain))
              }
              onPublisherClick={(publisher) => selectView('for_you', publisher)}
            />
            {writers && writers.length > 0 && (
              <section className="discover-trending" aria-labelledby="voices-writers-title">
                <div className="discover-section-heading">
                  <div>
                    <p className="discover-kicker">Independent voices</p>
                    <h2 id="voices-writers-title">Voices worth reading</h2>
                  </div>
                  <Sparkles />
                </div>
                <div className="discover-trending__grid">
                  {writers.map((writer, index) => (
                    <div key={writer._id} className="pb-3">
                      <a
                        href={writer.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="discover-voice-card"
                      >
                        <span className="discover-trending__number">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span>
                          <strong>{writer.name}</strong>
                          <small>
                            {writer.platform} · {writer.topics.slice(0, 3).join(', ')}
                          </small>
                          <span className="discover-voice-card__bio">{writer.bio}</span>
                        </span>
                        <ArrowRight />
                      </a>
                      {renderFollow('writer', writer._id, writer.name)}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <section
            className="discover-results"
            aria-label={publisher ? 'Publisher stories' : 'Topic stories'}
          >
            <div className="discover-section-heading">
              <div>
                <p className="discover-kicker">Follow your curiosity</p>
                <h2>
                  {publisher
                    ? `Stories from ${isDemoMode ? publisher : publisherName(publisher)}`
                    : activeCategory === 'saved'
                      ? 'Your reading list'
                      : RADA_TOPICS.find((topic) => topic.id === activeCategory)?.label}
                </h2>
              </div>
              <span>
                {filteredStories.length} {filteredStories.length === 1 ? 'story' : 'stories'}
              </span>
            </div>
            <div className="discover-story-grid">
              {filteredStories.map((story) => (
                <DiscoverCard
                  key={story._id}
                  cluster={story}
                  saved={savedIds.has(story._id)}
                  onExplore={handleExplore}
                  onSave={handleSave}
                />
              ))}
            </div>
          </section>
        )}
        <section className="discover-understand">
          <Languages className="size-5 mr-2" />
          <div>
            <h2>Don&apos;t just read it. Understand it.</h2>
            <p>
              Ask questions, explore the context, and follow your curiosity in the language that
              feels like home.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate(Screen.HOME_CHAT)}>
            Talk to Samiati
            <ArrowRight />
          </Button>
        </section>
        <footer className="discover-footer">
          <span>Rada by Samiati</span>
          <p>
            {isDemoMode
              ? 'All stories, writers and sources in this demo are illustrative. Your reading list stays in this browser.'
              : 'Stories from publishers across Africa and beyond. Summaries help you explore; original reporting is always a click away.'}
          </p>
        </footer>
      </main>
    </div>
  );
}

function FollowButton({
  name,
  following,
  isGuest,
  ready,
  onSignIn,
  onToggle,
}: {
  name: string;
  following: boolean;
  isGuest: boolean;
  ready: boolean;
  onSignIn: () => void;
  onToggle: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={!isGuest && (!ready || pending)}
      aria-pressed={isGuest ? undefined : following}
      aria-label={
        isGuest ? `Sign in to follow ${name}` : following ? `Unfollow ${name}` : `Follow ${name}`
      }
      onClick={async () => {
        if (isGuest) return onSignIn();
        setPending(true);
        try {
          await onToggle();
        } finally {
          setPending(false);
        }
      }}
    >
      {isGuest ? 'Sign in to follow' : following ? 'Following' : 'Follow'}
    </Button>
  );
}

function ReadingListSignIn({ navigate }: Pick<DiscoverScreenProps, 'navigate'>) {
  return (
    <div className="discover-empty">
      <Bookmark />
      <h2>Keep the stories that stay with you.</h2>
      <p>Sign in to build a reading list you can return to on any device.</p>
      <Button onClick={() => navigate(Screen.SIGN_IN, { redirect_url: RADA_SAVED_RETURN_URL })}>
        Sign in to your reading list
        <ArrowRight />
      </Button>
    </div>
  );
}

function EmptyDiscover({
  saved,
  hasPublisher,
  onReset,
}: {
  saved: boolean;
  hasPublisher: boolean;
  onReset: () => void;
}) {
  return (
    <div className="discover-empty">
      <Compass />
      <h2>
        {hasPublisher
          ? 'No stories from this publisher.'
          : saved
            ? 'Your reading list starts here.'
            : 'Something worth exploring is on its way.'}
      </h2>
      <p>
        {hasPublisher
          ? 'Browse all stories to find another publisher.'
          : saved
            ? 'Save a story and it will be waiting for you here.'
            : 'There are no published stories in this topic yet. Explore another perspective.'}
      </p>
      <Button variant="outline" onClick={onReset}>
        Browse all stories
        <ArrowRight />
      </Button>
    </div>
  );
}

interface EditorialFeedProps {
  stories: DiscoverStory[];
  cardProps: {
    savedIds: Set<string>;
    onExplore: (query: string, id: string) => Promise<void>;
    onSave: (id: string) => Promise<void>;
  };
  onExplore: (query: string, id: string) => Promise<void>;
  onPublisherClick?: (publisher: string) => void;
  renderPublisherFollow?: (publisher: string) => React.ReactNode;
}

function EditorialFeed({
  stories,
  cardProps,
  onExplore,
  onPublisherClick,
  renderPublisherFollow,
}: EditorialFeedProps) {
  const lead =
    stories.find((story) =>
      isDemoMode
        ? demoStoryImage(story.imageUrl) || storyImage(story.imageUrl)
        : storyImage(story.imageUrl)
    ) ?? stories[0];
  const rest = stories.filter((story) => story._id !== lead._id);
  const brief: DiscoverStory[] = [];
  for (const story of [...rest].sort(
    (a, b) => Number(b.category !== lead.category) - Number(a.category !== lead.category)
  )) {
    if (!brief.some((selected) => selected.category === story.category)) brief.push(story);
    if (brief.length === 3) break;
  }
  for (const story of rest) {
    if (brief.length < 3 && !brief.includes(story)) brief.push(story);
  }
  const latest = rest.filter((story) => !brief.includes(story));
  const trending = [...stories]
    .sort((a, b) => b.sourceCount - a.sourceCount || b.newestPublishedAt - a.newestPublishedAt)
    .slice(0, 4);
  return (
    <>
      <div
        className={cn(
          'discover-editorial-grid',
          brief.length === 0 && 'discover-editorial-grid--single'
        )}
      >
        <section aria-labelledby="lead-story">
          <div className="discover-section-heading">
            <h2 id="lead-story">Today&apos;s perspective</h2>
          </div>
          <DiscoverCard
            cluster={lead}
            variant="lead"
            saved={cardProps.savedIds.has(lead._id)}
            onExplore={cardProps.onExplore}
            onSave={cardProps.onSave}
          />
        </section>
        {brief.length > 0 && (
          <aside className="discover-brief" aria-labelledby="daily-brief">
            <div className="discover-brief__heading">
              <h2 id="daily-brief">
                <Compass />
                The quick read
              </h2>
              <span>{brief.length} stories</span>
            </div>
            {brief.map((story) => (
              <DiscoverCard
                key={story._id}
                cluster={story}
                variant="compact"
                saved={cardProps.savedIds.has(story._id)}
                onExplore={cardProps.onExplore}
                onSave={cardProps.onSave}
              />
            ))}
          </aside>
        )}
        {latest.length > 0 && (
          <section className="discover-results" aria-labelledby="latest-stories">
            <div className="discover-section-heading">
              <div>
                <p className="discover-kicker">Worth your time</p>
                <h2 id="latest-stories">More to explore</h2>
              </div>
              <span>{latest.length} stories</span>
            </div>
            <div className="discover-story-grid">
              {latest.map((story) => (
                <DiscoverCard
                  key={story._id}
                  cluster={story}
                  saved={cardProps.savedIds.has(story._id)}
                  onExplore={cardProps.onExplore}
                  onSave={cardProps.onSave}
                />
              ))}
            </div>
          </section>
        )}
        <section className="discover-trending" aria-labelledby="trending-title">
          <div className="discover-section-heading">
            <div>
              <p className="discover-kicker">Questions worth asking</p>
              <h2 id="trending-title">Follow the thread</h2>
            </div>
            <Sparkles />
          </div>
          <div className="discover-trending__grid">
            {trending.map((story, index) => (
              <button
                key={story._id}
                type="button"
                onClick={() => void onExplore(storyQuestion(story), story._id).catch(() => {})}
              >
                <span className="discover-trending__number">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span>
                  <strong>
                    {
                      [
                        'Why does this matter?',
                        'Who is affected?',
                        'What is the wider context?',
                        'What should I read next?',
                      ][index]
                    }
                  </strong>
                  <small>{story.topicTitle}</small>
                </span>
                <ArrowRight />
              </button>
            ))}
          </div>
        </section>
        {(() => {
          const shown = new Set([
            lead._id,
            ...brief.map((s) => s._id),
            ...latest.map((s) => s._id),
          ]);
          const beyond = stories.filter((s) => !shown.has(s._id)).slice(0, 3);
          if (!beyond.length) return null;
          return (
            <section className="discover-results" aria-labelledby="beyond-bubble">
              <div className="discover-section-heading">
                <div>
                  <p className="discover-kicker">Fresh perspectives</p>
                  <h2 id="beyond-bubble">Beyond your bubble</h2>
                </div>
                <span>{beyond.length} stories</span>
              </div>
              <div className="discover-story-grid">
                {beyond.map((story) => (
                  <DiscoverCard
                    key={story._id}
                    cluster={story}
                    saved={cardProps.savedIds.has(story._id)}
                    onExplore={cardProps.onExplore}
                    onSave={cardProps.onSave}
                  />
                ))}
              </div>
            </section>
          );
        })()}
        {(() => {
          const roots = stories
            .filter((s) => /culture/i.test(s.category) || /culture/i.test(s.topicTitle))
            .slice(0, 2);
          if (!roots.length) return null;
          return (
            <section className="discover-results" aria-labelledby="roots-stories">
              <div className="discover-section-heading">
                <div>
                  <p className="discover-kicker">Languages & traditions</p>
                  <h2 id="roots-stories">Roots & stories</h2>
                </div>
                <span>{roots.length} stories</span>
              </div>
              <div className="discover-story-grid">
                {roots.map((story) => (
                  <DiscoverCard
                    key={story._id}
                    cluster={story}
                    variant="compact"
                    saved={cardProps.savedIds.has(story._id)}
                    onExplore={cardProps.onExplore}
                    onSave={cardProps.onSave}
                  />
                ))}
              </div>
            </section>
          );
        })()}
        {(() => {
          const publishers = Array.from(
            new Set(
              stories
                .flatMap(domains)
                .filter((domain) => isDemoMode || Object.hasOwn(PUBLISHERS, domain))
            )
          ).slice(0, 6);
          if (publishers.length === 0) return null;
          return (
            <section className="discover-trending" aria-labelledby="voices-title">
              <div className="discover-section-heading">
                <div>
                  <p className="discover-kicker">Independent publishers</p>
                  <h2 id="voices-title">Publishers to explore</h2>
                </div>
                <Sparkles />
              </div>
              <div className="discover-trending__grid">
                {publishers.map((pub, index) => (
                  <div key={pub} className="border-t border-border pb-3">
                    <button
                      type="button"
                      className="flex w-full items-center gap-4 py-4 text-left"
                      onClick={() => void onPublisherClick?.(pub)}
                    >
                      <span className="discover-trending__number">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span>
                        <strong>{isDemoMode ? pub : publisherName(pub)}</strong>
                        <small>Explore stories from this publisher</small>
                      </span>
                      <ArrowRight aria-hidden="true" className="ml-auto" />
                    </button>
                    {renderPublisherFollow?.(pub)}
                  </div>
                ))}
              </div>
            </section>
          );
        })()}
      </div>
    </>
  );
}
