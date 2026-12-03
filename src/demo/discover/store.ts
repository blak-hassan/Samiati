'use client';
import { useSyncExternalStore } from 'react';
import type { DiscoverStory } from '@/components/discover/discoverContent';

const topics = [
  [
    'kenya',
    'A neighbourhood reading circle finds its voice',
    'Neighbours share favourite books and invite children to tell stories in their home languages at the community library.',
  ],
  [
    'kenya',
    'Small gardens, shared harvests',
    'A Nairobi gardening group swaps seedlings and practical growing advice, starting with leafy greens and simple water-saving habits.',
  ],
  [
    'africa',
    'Young storytellers connect across borders',
    'Young writers across East Africa trade short stories, compare everyday expressions, and discover how a familiar tale travels across languages.',
  ],
  [
    'africa',
    'A listening project celebrates local knowledge',
    'An oral-history project invites volunteers to sit with elders with permission and preserve the context behind each shared memory.',
  ],
  [
    'culture',
    'The many meanings of a family proverb',
    'A family gathers to unpack how a proverb about patience guides learning, work, and friendship across generations.',
  ],
  [
    'culture',
    'Food memories become a community cookbook',
    'Contributors share cherished recipes alongside the stories behind their ingredients and the people who first cooked them.',
  ],
  [
    'tech',
    'Solar power, explained around the kitchen table',
    'A clear guide to how panels turn sunlight into household electricity, why an inverter matters, and what questions to ask before installing.',
  ],
  [
    'tech',
    'Designing language tools with their speakers',
    'Language communities and designers work together to review everyday examples, document nuance, and strengthen multilingual feedback.',
  ],
  [
    'world',
    'Community libraries share practical ideas',
    'An imagined network of libraries exchanges reading-club formats and low-cost ways to make books accessible. The focus is on ideas people can adapt locally.',
  ],
  [
    'world',
    'What makes a city feel welcoming?',
    'This sample urban-life brief considers shade, public seating, accessible paths and shared spaces. It invites readers to compare these ideas with their own neighbourhood.',
  ],
  [
    'culture',
    'Songs that carry a story home',
    'Fictional musicians describe how rhythm and language connect generations. The sample does not include recordings or copyrighted lyrics.',
  ],
  [
    'africa',
    'Learning together, one conversation at a time',
    'A sample study group practises short everyday conversations and asks fluent speakers to explain context rather than memorising isolated phrases.',
  ],
] as const;
const categoryArt: Record<string, string> = {
  kenya: '/demo/stories.svg',
  africa: '/demo/africa.svg',
  culture: '/demo/culture.svg',
  tech: '/demo/tech.svg',
  world: '/demo/world.svg',
};
const categoryDesk: Record<string, string> = {
  kenya: 'Nairobi Desk',
  africa: 'East Africa Desk',
  culture: 'Culture & Heritage',
  tech: 'Tech & Energy',
  world: 'Global Ideas',
};
export const DEMO_STORIES: DiscoverStory[] = topics.map(
  ([category, topicTitle, summary], index) => ({
    _id: `demo-story-${index + 1}`,
    topicTitle,
    summary,
    category,
    country: category === 'world' ? '' : 'KE',
    whyTrending: 'Featured community story',
    suggestedQuery: topicTitle,
    sourceCount: 1,
    sourceDomains: ['example.org'],
    newestPublishedAt: Date.UTC(2026, 11, 1, 12 - Math.floor(index / 2)),
    trendScore: 90 - index,
    imageUrl: categoryArt[category] ?? '/demo/stories.svg',
    sources: [
      {
        domain: 'example.org',
        name: categoryDesk[category] ?? 'Rada Editorial Desk',
        url: 'https://example.org',
        title: `${categoryDesk[category] ?? 'Rada'} story brief`,
      },
    ],
  })
);
export const DEMO_WRITERS = [
  {
    _id: 'demo-writer-1',
    name: 'Wanjiku Kamau',
    platform: 'Demo notebook',
    topics: ['Culture', 'Books'],
    bio: 'Fictional writer exploring language and family stories.',
    externalUrl: 'https://example.org',
  },
  {
    _id: 'demo-writer-2',
    name: 'Otieno Odhiambo',
    platform: 'Demo journal',
    topics: ['Community', 'Learning'],
    bio: 'Fictional teacher sharing practical ideas for learning together.',
    externalUrl: 'https://example.org',
  },
  {
    _id: 'demo-writer-3',
    name: 'Asha Hassan',
    platform: 'Demo stories',
    topics: ['Food', 'Languages'],
    bio: 'Fictional storyteller collecting memories around food.',
    externalUrl: 'https://example.org',
  },
];
export const DEMO_READING_KEY = 'samiati:demo:reading-list:v1';
const initial = ['demo-story-1', 'demo-story-5', 'demo-story-8'];
let cache: string[] | null = null;
const listeners = new Set<() => void>();
export function readDemoReadingList() {
  if (typeof window === 'undefined') return initial;
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(DEMO_READING_KEY) ?? 'null');
    cache = Array.isArray(raw) && raw.every((id) => typeof id === 'string') ? raw : [...initial];
  } catch {
    cache = [...initial];
  }
  return cache!;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const useDemoReadingList = () =>
  useSyncExternalStore(subscribe, readDemoReadingList, () => initial);
export function toggleDemoStory(id: string) {
  if (!DEMO_STORIES.some((story) => story._id === id)) return;
  const current = readDemoReadingList();
  cache = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
  try {
    localStorage.setItem(DEMO_READING_KEY, JSON.stringify(cache));
  } catch {
    /* session stays usable */
  }
  listeners.forEach((listener) => listener());
}
export function resetDemoDiscover() {
  cache = [...initial];
  try {
    localStorage.removeItem(DEMO_READING_KEY);
  } catch {
    /* session stays usable */
  }
  listeners.forEach((listener) => listener());
}
