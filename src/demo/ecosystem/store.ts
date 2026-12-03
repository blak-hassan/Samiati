'use client';
import { useSyncExternalStore } from 'react';
export const DEMO_ECOSYSTEM_KEY = 'samiati:demo:ecosystem:v1';
export type DemoPost = {
  id: string;
  author: string;
  language: string;
  text: string;
  likes: number;
  liked: boolean;
  comments: string[];
};
export type DemoThread = {
  id: string;
  name: string;
  group: boolean;
  communityId?: string;
  unread: number;
  messages: { id: string; text: string; mine: boolean }[];
};
export type DemoContribution = {
  id: string;
  title: string;
  text: string;
  language: string;
  type: string;
  status: 'Draft' | 'Under Review' | 'Approved' | 'Needs Revision';
  reviews: string[];
};
export type DemoEcosystem = {
  version: 1;
  posts: DemoPost[];
  threads: DemoThread[];
  communities: {
    id: string;
    name: string;
    description: string;
    members: number;
    joined: boolean;
  }[];
  notifications: { id: string; title: string; text: string; read: boolean; href: string }[];
  contributions: DemoContribution[];
  challenges: {
    id: string;
    title: string;
    description: string;
    participants: number;
    joined: boolean;
  }[];
  feedback: { id: string; title: string; body: string; votes: number; voted: boolean }[];
  settings: Record<string, boolean>;
  blocked: string[];
  muted: string[];
};
export function seedDemoEcosystem(): DemoEcosystem {
  return {
    version: 1,
    posts: [
      {
        id: 'demo-post-1',
        author: 'Wanjiku Kamau',
        language: 'Kiswahili',
        text: 'Leo tumekusanyika kusoma pamoja. Ni methali gani inayokukumbusha nyumbani?',
        likes: 18,
        liked: false,
        comments: [
          'Otieno: Haraka haraka haina baraka.',
          'Asha: I love hearing the stories behind a proverb.',
        ],
      },
      {
        id: 'demo-post-2',
        author: 'Otieno Odhiambo',
        language: 'English',
        text: 'Our fictional reading circle is sharing one short story each week. What would you bring to the next conversation?',
        likes: 12,
        liked: false,
        comments: ['Wanjiku: A family memory about a journey to the coast.'],
      },
      {
        id: 'demo-post-3',
        author: 'Asha Hassan',
        language: 'English',
        text: 'A recipe is more than a list of ingredients. Ask someone you love about the meal that reminds them of home.',
        likes: 26,
        liked: true,
        comments: ['Amina: My grandmother’s stories always start in the kitchen.'],
      },
      {
        id: 'demo-post-4',
        author: 'Musa Kariuki',
        language: 'Kiswahili',
        text: 'Ninajifunza kupanda mboga kwenye vyombo vidogo. Ushauri wenu ni upi?',
        likes: 7,
        liked: false,
        comments: ['Faith: Start small and keep notes about watering.'],
      },
    ],
    threads: [
      {
        id: 'demo-dm-1',
        name: 'Wanjiku Kamau',
        group: false,
        unread: 2,
        messages: [
          {
            id: 'm1',
            mine: false,
            text: 'Habari Amina! Are you joining the sample reading circle?',
          },
          { id: 'm2', mine: true, text: 'Yes, I am bringing a short family story.' },
          { id: 'm3', mine: false, text: 'Wonderful. We can practise the introduction together.' },
        ],
      },
      {
        id: 'demo-dm-2',
        name: 'Otieno Odhiambo',
        group: false,
        unread: 0,
        messages: [
          { id: 'm4', mine: false, text: 'Thanks for the sample proverb contribution.' },
          { id: 'm5', mine: true, text: 'I added some context and an English explanation.' },
        ],
      },
      {
        id: 'demo-group-1',
        name: 'Nairobi reading circle',
        group: true,
        communityId: 'demo-community-1',
        unread: 4,
        messages: [
          { id: 'm6', mine: false, text: 'Asha: Welcome to our reading circle!' },
          { id: 'm7', mine: false, text: 'Wanjiku: This week’s theme is stories from home.' },
          { id: 'm8', mine: true, text: 'Looking forward to listening and learning.' },
        ],
      },
      {
        id: 'demo-dm-3',
        name: 'Faith Wambui',
        group: false,
        unread: 1,
        messages: [
          {
            id: 'm9',
            mine: false,
            text: 'The garden vocabulary list is ready for a practice review.',
          },
        ],
      },
    ],
    communities: [
      {
        id: 'demo-community-1',
        name: 'Nairobi reading circle',
        description: 'Stories, books and everyday conversations in our home languages.',
        members: 128,
        joined: true,
      },
      {
        id: 'demo-community-2',
        name: 'Kiswahili learners',
        description:
          'A welcoming space to practise with encouragement and share useful expressions.',
        members: 324,
        joined: false,
      },
      {
        id: 'demo-community-3',
        name: 'Culture & kitchens',
        description: 'Recipes, food memories and the words that bring people together.',
        members: 86,
        joined: true,
      },
    ],
    notifications: [
      {
        id: 'n1',
        title: 'Your sample contribution is ready for review',
        text: 'The proverb you added has entered the local demo review queue.',
        read: false,
        href: '/dashboard/changa-activity',
      },
      {
        id: 'n2',
        title: 'Wanjiku replied to your post',
        text: '“I love the story behind that expression.”',
        read: false,
        href: '/dashboard/post-thread?id=demo-post-1',
      },
      {
        id: 'n3',
        title: 'A new sample challenge is open',
        text: 'Try describing an everyday object in your home language.',
        read: false,
        href: '/dashboard/challenges',
      },
      {
        id: 'n4',
        title: 'First steps badge earned',
        text: 'You explored the fictional starter tasks.',
        read: true,
        href: '/dashboard/all-achievements',
      },
    ],
    contributions: [
      {
        id: 'demo-entry-1',
        title: 'Haraka haraka haina baraka',
        text: 'Haste makes waste. Use this proverb to encourage patience and care.',
        language: 'Kiswahili',
        type: 'Proverb',
        status: 'Under Review',
        reviews: [],
      },
      {
        id: 'demo-entry-2',
        title: 'A memory of home',
        text: 'A family gathers around an evening meal and trades stories in the language they call home.',
        language: 'English',
        type: 'Story',
        status: 'Approved',
        reviews: ['Wanjiku: Clear context and useful explanation.'],
      },
      {
        id: 'demo-entry-3',
        title: 'Garden vocabulary',
        text: 'Seedling, soil, watering can, and harvest: a draft list for a family garden.',
        language: 'English',
        type: 'Vocabulary',
        status: 'Draft',
        reviews: [],
      },
      {
        id: 'demo-entry-4',
        title: 'Welcome, neighbour',
        text: 'Karibu jirani. A sample greeting for a community gathering.',
        language: 'Kiswahili',
        type: 'Translation',
        status: 'Needs Revision',
        reviews: ['Otieno: Add when the expression is normally used.'],
      },
    ],
    challenges: [
      {
        id: 'demo-challenge-1',
        title: 'One object, many words',
        description: 'Describe a familiar household object and explain how you use its name.',
        participants: 24,
        joined: false,
      },
      {
        id: 'demo-challenge-2',
        title: 'A proverb from home',
        description: 'Share a proverb and describe a situation where it is useful.',
        participants: 42,
        joined: true,
      },
      {
        id: 'demo-challenge-3',
        title: 'The story of a favourite meal',
        description: 'Write a short memory about a meal and the people around it.',
        participants: 18,
        joined: false,
      },
    ],
    feedback: [
      {
        id: 'demo-feedback-1',
        title: 'Make language practice easier to find',
        body: 'A fictional request for a clearer route from a story to a practice question.',
        votes: 14,
        voted: false,
      },
      {
        id: 'demo-feedback-2',
        title: 'More options for reading comfortably',
        body: 'A sample request for larger text and a calmer reading view.',
        votes: 9,
        voted: true,
      },
      {
        id: 'demo-feedback-3',
        title: 'Share more everyday language examples',
        body: 'A fictional suggestion for greetings, food and family conversations.',
        votes: 22,
        voted: false,
      },
    ],
    settings: {
      'Email digest': true,
      'Contribution updates': true,
      'Message alerts': true,
      'Visible profile': true,
      'Share contribution activity': true,
      'Allow sample voice consent': false,
      'Two-factor authentication': false,
    },
    blocked: ['Example blocked profile'],
    muted: ['Example muted phrase'],
  };
}
const server = seedDemoEcosystem();
let cache: DemoEcosystem | null = null;
const listeners = new Set<() => void>();
export function readDemoEcosystem(): DemoEcosystem {
  if (typeof window === 'undefined') return server;
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(DEMO_ECOSYSTEM_KEY) ?? 'null');
    cache =
      raw?.version === 1 &&
      [
        'posts',
        'threads',
        'communities',
        'notifications',
        'contributions',
        'challenges',
        'feedback',
        'blocked',
        'muted',
      ].every((key) => Array.isArray(raw[key])) &&
      raw.settings &&
      typeof raw.settings === 'object'
        ? raw
        : seedDemoEcosystem();
  } catch {
    cache = seedDemoEcosystem();
  }
  return cache!;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const useDemoEcosystem = () =>
  useSyncExternalStore(subscribe, readDemoEcosystem, () => server);
export function updateDemoEcosystem(change: (state: DemoEcosystem) => void) {
  const next = structuredClone(readDemoEcosystem());
  change(next);
  cache = next;
  try {
    localStorage.setItem(DEMO_ECOSYSTEM_KEY, JSON.stringify(next));
  } catch {
    /* in-memory testing remains usable */
  }
  listeners.forEach((listener) => listener());
}
export function resetDemoEcosystem() {
  cache = seedDemoEcosystem();
  try {
    localStorage.removeItem(DEMO_ECOSYSTEM_KEY);
  } catch {
    /* in-memory reset remains usable */
  }
  listeners.forEach((listener) => listener());
}
export function demoId(prefix: string) {
  return `demo-${prefix}-${crypto.randomUUID()}`;
}
export function likeDemoPost(id: string) {
  updateDemoEcosystem((state) => {
    const post = state.posts.find((post) => post.id === id);
    if (post) {
      post.liked = !post.liked;
      post.likes += post.liked ? 1 : -1;
    }
  });
}
export function sendDemoMessage(id: string, text: string) {
  if (!text.trim()) return;
  updateDemoEcosystem((state) => {
    const thread = state.threads.find((thread) => thread.id === id);
    if (thread) {
      thread.messages.push({ id: demoId('message'), mine: true, text: text.trim().slice(0, 2000) });
      thread.unread = 0;
    }
  });
}
