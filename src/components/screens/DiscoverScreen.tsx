'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Screen } from '@/types';
import { Button } from '@/components/ui/button';
import { DiscoverCard } from '@/components/discover/DiscoverCard';
import { ServiceUnavailable } from '@/components/shared/ServiceUnavailable';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  ArrowRight,
  Bookmark,
  Compass,
  Languages,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Id } from '../../../convex/_generated/dataModel';
import {
  DISCOVER_TOPICS,
  storyQuestion,
  storyImage,
  storyMatches,
  type DiscoverStory,
} from '@/components/discover/discoverContent';
import './discover.css';
import { browserSessionStorage, createChatHandoff } from '@/lib/chatHandoff';

interface DiscoverScreenProps {
  navigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

export function DiscoverScreen(props: DiscoverScreenProps) {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <ServiceUnavailable
        feature="Rada..."
        active="discover"
        description="Connect Rada... to find sourced stories and your saved reading list."
      />
    );
  }
  return (
    <Suspense
      fallback={
        <div className="discover-page min-h-dvh bg-background">
          <div className="flex items-center justify-center py-24 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            <span className="ml-2">Loading Rada...</span>
          </div>
        </div>
      }
    >
      <LiveDiscoverScreen {...props} />
    </Suspense>
  );
}

function LiveDiscoverScreen({ navigate }: DiscoverScreenProps) {
  const searchParams = useSearchParams();
  const [chosenCategory, setActiveCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'stories' | 'ask'>('stories');
  const [handoffError, setHandoffError] = useState('');
  const [sort, setSort] = useState<'recommended' | 'newest'>('recommended');
  const activeCategory =
    chosenCategory ?? (searchParams.get('view') === 'saved' ? 'saved' : 'for_you');
  const { isGuest } = useCurrentUser();
  const sharedId = searchParams.get('story');
  const sharedStory = useQuery(
    api.discover.feed.getCluster,
    sharedId ? { clusterId: sharedId } : 'skip'
  );
  const feed = useQuery(api.discover.feed.getFeed, {
    category: activeCategory === 'saved' ? 'for_you' : activeCategory,
    limit: 50,
  });
  const savedTopics = useQuery(api.discover.feed.getSavedTopics, isGuest ? 'skip' : {});
  const writers = useQuery(api.discover.writers.list, { limit: 6 });
  const trackEngagement = useMutation(api.discover.feed.trackEngagement);
  const saveTopic = useMutation(api.discover.feed.saveTopic);
  const savedIds = new Set((savedTopics ?? []).map((topic) => topic._id as string));
  const feedWithShared =
    sharedStory && feed && !feed.some((story) => story._id === sharedStory._id)
      ? [sharedStory, ...feed]
      : feed;
  const stories: DiscoverStory[] | undefined =
    activeCategory === 'saved' ? savedTopics : feedWithShared;
  const filteredStories = useMemo(() => {
    const result = stories?.filter((story) =>
      storyMatches(story, searchMode === 'ask' ? '' : query)
    );
    return sort === 'newest'
      ? result?.sort((a, b) => b.newestPublishedAt - a.newestPublishedAt)
      : result;
  }, [stories, query, searchMode, sort]);
  const isHome =
    activeCategory === 'for_you' &&
    (!query.trim() || searchMode === 'ask') &&
    sort === 'recommended' &&
    !sharedId;

  const openQuestion = (question: string) => {
    const storage = browserSessionStorage();
    const handoff = storage ? createChatHandoff(question, { storage }) : null;
    if (!handoff?.ok) {
      setHandoffError(
        "Your browser couldn't prepare the question. Allow session storage and try again."
      );
      throw new Error('Question handoff unavailable');
    }
    setHandoffError('');
    navigate(Screen.HOME_CHAT, {
      handoff_id: new URL(handoff.returnUrl, window.location.origin).searchParams.get('handoff_id'),
    });
  };

  const handleExplore = async (question: string, clusterId: string) => {
    void trackEngagement({
      clusterId: clusterId as Id<'discoverClusters'>,
      action: 'explore',
    }).catch(() => {});
    openQuestion(question);
  };
  const handleSave = async (clusterId: string) => {
    if (isGuest) throw new Error('Sign in to save stories to your account.');
    await saveTopic({ clusterId: clusterId as Id<'discoverClusters'> });
  };
  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    if (searchMode === 'ask' && query.trim()) {
      try {
        openQuestion(query.trim());
      } catch {
        /* The inline message explains recovery. */
      }
    }
  };
  const cardProps = { savedIds, onExplore: handleExplore, onSave: handleSave };

  return (
    <div className="discover-page min-h-dvh bg-background">
      <header className="discover-header">
        <div className="discover-header__inner">
          <button
            type="button"
            className="discover-brand"
            aria-label="Rada... home"
            onClick={() => {
              setActiveCategory('for_you');
              setQuery('');
              setSort('recommended');
            }}
          >
            <span className="discover-brand__mark">
              <Compass />
            </span>
            <span>
              Rada<span className="discover-brand__dot">!</span>
            </span>
          </button>
          <p className="discover-header__tagline">A wider world. A deeper understanding.</p>
          <button
            type="button"
            className={cn('discover-saved', activeCategory === 'saved' && 'is-active')}
            onClick={() => {
              setActiveCategory('saved');
              setQuery('');
            }}
          >
            <Bookmark />
            <span>Reading list</span>
            {savedTopics?.length ? (
              <span className="discover-saved__count">{savedTopics.length}</span>
            ) : null}
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="discover-main">
        <section className="discover-intro" aria-labelledby="discover-title">
          <p className="discover-kicker">
            <span /> Your window into Africa
          </p>
          <h1 id="discover-title">
            What&apos;s on your radar?
            <br />
            <em>Go a little deeper.</em>
          </h1>
          <p className="discover-intro__description">
            Stories, ideas, and perspectives from African publishers.{' '}
            <br className="hidden sm:block" />
            Find something new. Understand it in your own language.
          </p>
          <form className="discover-search" onSubmit={submitSearch} role="search">
            <div className="discover-search__modes" aria-label="Search mode">
              <button
                type="button"
                className={cn(searchMode === 'stories' && 'is-active')}
                aria-pressed={searchMode === 'stories'}
                onClick={() => setSearchMode('stories')}
              >
                <Search />
                Explore stories
              </button>
              <button
                type="button"
                className={cn(searchMode === 'ask' && 'is-active')}
                aria-pressed={searchMode === 'ask'}
                onClick={() => setSearchMode('ask')}
              >
                <Sparkles />
                Ask Samiati
              </button>
            </div>
            <div className="discover-search__field">
              <Search aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  searchMode === 'ask'
                    ? 'What would you like to understand?'
                    : 'Search a topic, place, or publication...'
                }
                aria-label={searchMode === 'ask' ? 'Ask Samiati a question' : 'Search stories'}
              />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
                  <X />
                </button>
              )}
              {searchMode === 'ask' && (
                <Button type="submit" size="icon" aria-label="Ask Samiati" disabled={!query.trim()}>
                  <ArrowRight />
                </Button>
              )}
            </div>
          </form>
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
          <div className="discover-feed-tools">
            <span>Read the original. Ask a question. Keep what matters.</span>
            <label>
              Sort by{' '}
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as 'recommended' | 'newest')}
              >
                <option value="recommended">Top stories</option>
                <option value="newest">Newest first</option>
              </select>
            </label>
          </div>
          <nav className="discover-topics" aria-label="Explore topics">
            {DISCOVER_TOPICS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={activeCategory === id}
                className={cn(activeCategory === id && 'is-active')}
                onClick={() => {
                  setActiveCategory(id);
                  setQuery('');
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        </section>
        {activeCategory === 'saved' && isGuest ? (
          <ReadingListSignIn navigate={navigate} />
        ) : stories === undefined ? (
          <div
            role="status"
            className="flex items-center justify-center gap-3 py-24 text-muted-foreground"
          >
            <Loader2 className="size-5 animate-spin" />
            Finding stories worth your time...
          </div>
        ) : !filteredStories?.length ? (
          <EmptyDiscover
            saved={activeCategory === 'saved'}
            searching={Boolean(query)}
            onReset={() => {
              setActiveCategory('for_you');
              setQuery('');
            }}
          />
        ) : isHome ? (
          <>
            <EditorialFeed
              stories={filteredStories}
              cardProps={cardProps}
              onExplore={handleExplore}
              onPublisherClick={(publisher) => {
                setActiveCategory('for_you');
                setQuery(publisher);
              }}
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
                    <a
                      key={writer._id}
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
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <section
            className="discover-results"
            aria-label={query ? 'Search results' : 'Topic stories'}
          >
            <div className="discover-section-heading">
              <div>
                <p className="discover-kicker">Follow your curiosity</p>
                <h2>
                  {query
                    ? `Results for "${query}"`
                    : activeCategory === 'saved'
                      ? 'Your reading list'
                      : DISCOVER_TOPICS.find((topic) => topic.id === activeCategory)?.label}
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
          <span>Rada... by Samiati</span>
          <p>
            Stories from publishers across Africa and beyond. Summaries help you explore; original
            reporting is always a click away.
          </p>
        </footer>
      </main>
    </div>
  );
}

function ReadingListSignIn({ navigate }: DiscoverScreenProps) {
  return (
    <div className="discover-empty">
      <Bookmark />
      <h2>Keep the stories that stay with you.</h2>
      <p>Sign in to build a reading list you can return to on any device.</p>
      <Button onClick={() => navigate(Screen.SIGN_IN)}>
        Sign in to your reading list
        <ArrowRight />
      </Button>
    </div>
  );
}

function EmptyDiscover({
  saved,
  searching,
  onReset,
}: {
  saved: boolean;
  searching: boolean;
  onReset: () => void;
}) {
  return (
    <div className="discover-empty">
      <Compass />
      <h2>
        {searching
          ? 'No stories found. Keep exploring.'
          : saved
            ? 'Your reading list starts here.'
            : 'Something worth exploring is on its way.'}
      </h2>
      <p>
        {searching
          ? 'Try a broader topic, a different spelling, or ask Samiati to help you understand the subject.'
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
}

function EditorialFeed({ stories, cardProps, onExplore, onPublisherClick }: EditorialFeedProps) {
  const lead = stories.find((story) => storyImage(story.imageUrl)) ?? stories[0];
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
            <span>From the latest reporting</span>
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
            <p className="discover-brief__intro">A little context for a rapidly changing world.</p>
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
            new Set(stories.flatMap((s) => s.sourceDomains ?? []).filter(Boolean))
          ).slice(0, 6);
          if (publishers.length < 3) return null;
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
                  <button key={pub} type="button" onClick={() => void onPublisherClick?.(pub)}>
                    <span className="discover-trending__number">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>
                      <strong>{pub}</strong>
                      <small>Explore stories from this publisher</small>
                    </span>
                    <ArrowRight />
                  </button>
                ))}
              </div>
            </section>
          );
        })()}
      </div>
    </>
  );
}
