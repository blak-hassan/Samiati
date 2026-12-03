// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Screen } from '../src/types';
import { CHAT_HANDOFF_STORAGE_KEY, consumeChatHandoffData } from '../src/lib/chatHandoff';
import { storyQuestion, type DiscoverStory } from '../src/components/discover/discoverContent';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const state = vi.hoisted(() => ({ isGuest: false, demo: false, track: vi.fn() }));
const story: DiscoverStory = {
  _id: 'story-1',
  topicTitle: 'Community libraries in Nairobi',
  summary: 'Neighbours create a shared space for learning.',
  whyTrending: '',
  suggestedQuery: 'Nairobi libraries',
  category: 'culture',
  country: 'KE',
  sourceCount: 1,
  sourceDomains: ['example.org'],
  newestPublishedAt: Date.now(),
  trendScore: 20,
  sources: [
    {
      name: 'Local reporting',
      domain: 'example.org',
      title: 'Libraries',
      url: 'https://example.org/libraries',
    },
  ],
};

vi.mock('../convex/_generated/api', () => ({
  api: {
    discover: {
      feed: {
        getCluster: 'cluster',
        getFeed: 'feed',
        getSavedTopics: 'saved',
        trackEngagement: 'track',
        saveTopic: 'save',
      },
      writers: { list: 'writers' },
    },
  },
}));
vi.mock('convex/react', () => ({
  useQuery: (reference: string, args: unknown) =>
    args === 'skip' ? undefined : reference === 'feed' ? [story] : [],
  useMutation: () => state.track,
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('../src/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({ isGuest: state.isGuest }),
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('../src/hooks/useSettings', () => ({
  useSettings: () => ({ settings: { preferredLanguage: 'luo' } }),
}));
vi.mock('../src/components/discover/DiscoverCard', () => ({
  DiscoverCard: (props: {
    cluster: DiscoverStory;
    onExplore: (question: string, id: string) => Promise<void>;
  }) => (
    <button onClick={() => void props.onExplore(storyQuestion(props.cluster), props.cluster._id)}>
      Understand this story
    </button>
  ),
}));
import { DiscoverScreen } from '../src/components/screens/DiscoverScreen';
import { DEMO_STORIES } from '../src/demo/discover/store';

describe('Discover private story handoff', () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
    state.track.mockResolvedValue(undefined);
    sessionStorage.clear();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it.each([
    [false, false],
    [true, false],
    [true, true],
  ])(
    'preserves short draft, source context and language through guest=%s demo=%s navigation',
    async (guest, demo) => {
      state.isGuest = guest;
      state.demo = demo;
      const navigate = vi.fn();
      await act(async () => root.render(<DiscoverScreen navigate={navigate} goBack={vi.fn()} />));
      await act(async () =>
        Array.from(container.querySelectorAll('button'))
          .find((button) => button.textContent === 'Understand this story')!
          .click()
      );
      const [screen, params] = navigate.mock.calls[0];
      expect(screen).toBe(guest && !demo ? Screen.SIGN_IN : Screen.HOME_CHAT);
      const returnUrl =
        guest && !demo ? String(params.redirect_url) : `/dashboard?handoff_id=${params.handoff_id}`;
      expect(returnUrl).toMatch(/^\/dashboard\?handoff_id=[0-9a-f-]+$/);
      expect(returnUrl).not.toContain('libraries');
      expect(sessionStorage.getItem(CHAT_HANDOFF_STORAGE_KEY)).not.toBeNull();
      const token = new URL(returnUrl, 'https://samiati.invalid').searchParams.get('handoff_id');
      const handoff = consumeChatHandoffData(token, { storage: sessionStorage });
      const expectedStory = demo ? DEMO_STORIES[0] : story;
      expect(handoff?.question).toBe(storyQuestion(expectedStory));
      expect(handoff?.question.length).toBeLessThan(220);
      expect(handoff?.document).toContain(expectedStory.summary);
      expect(handoff?.document).toContain(expectedStory.sources![0].url);
      expect(handoff?.languageCode).toBe('luo');
      expect(consumeChatHandoffData(token, { storage: sessionStorage })).toBeNull();
    }
  );
});
