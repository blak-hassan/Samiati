'use client';
import { useSyncExternalStore } from 'react';
import { clearRecordingDrafts } from '@/lib/changaRecordingDraft';
import type { ChangaRecordingMode } from '../../../convex/changa/recordingFormats';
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
export type DemoAuditEntry = {
  id: string;
  submissionId: string;
  title: string;
  decision: 'accepted' | 'needs_fix' | 'rejected' | 'escalated' | 'resume_peer_review';
  reason: string;
  reviewer: string;
  createdAt: number;
};
export type DemoContribution = {
  id: string;
  title: string;
  text: string;
  language: string;
  type: string;
  recordingMode?: ChangaRecordingMode;
  status: 'Draft' | 'Under Review' | 'Approved' | 'Needs Revision' | 'Rejected';
  reviews: string[];
  challengeId?: string;
  authorName?: string;
  escalated?: boolean;
  lastVerdict?: string;
  issueCodes?: string[];
  suggestedFix?: string;
};
export type DemoChallengeContributor = {
  name: string;
  handle: string;
  role: 'Contributor' | 'Reviewer' | 'Moderator';
  accepted: number;
  submitted: number;
};
export type DemoChallenge = {
  id: string;
  title: string;
  description: string;
  language?: string;
  challengeType?: string;
  goalCount?: number;
  acceptedCount?: number;
  inReviewCount?: number;
  needsFixCount?: number;
  activeNow?: number;
  timelineLabel?: string;
  status?: 'active' | 'completed';
  publishedToMaktaba?: boolean;
  publishedRecordIds?: string[];
  reviewQuorum?: number;
  participants: number;
  joined: boolean;
  contributors?: DemoChallengeContributor[];
  prompts?: string[];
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
  challenges: DemoChallenge[];
  auditLog: DemoAuditEntry[];
  reviewStats: { reviewed: number; agreed: number };
  feedback: { id: string; title: string; body: string; votes: number; voted: boolean }[];
  settings: Record<string, boolean>;
  blocked: string[];
  muted: string[];
};

export function demoChallengeRecords(challenge: DemoChallenge, contributions: DemoContribution[]) {
  return contributions.filter(
    (item) =>
      item.challengeId === challenge.id &&
      item.status === 'Approved' &&
      !item.recordingMode &&
      (challenge.publishedRecordIds?.includes(item.id) ?? true)
  );
}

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
      {
        id: 'demo-greetings-1',
        challengeId: 'demo-challenge-4',
        title: 'Good morning',
        text: 'Habari za asubuhi?',
        language: 'Kiswahili',
        type: 'Translation',
        status: 'Approved',
        reviews: [],
      },
      {
        id: 'demo-greetings-2',
        challengeId: 'demo-challenge-4',
        title: 'Welcome home',
        text: 'Karibu nyumbani.',
        language: 'Kiswahili',
        type: 'Translation',
        status: 'Approved',
        reviews: [],
      },
    ],
    challenges: [
      {
        id: 'demo-challenge-1',
        title: 'Everyday Market & Shopping Phrases',
        description:
          'Translate practical phrases for asking prices, bargaining politely, and buying produce at the market.',
        language: 'Kiswahili',
        challengeType: 'Everyday Phrases',
        goalCount: 50,
        acceptedCount: 34,
        inReviewCount: 8,
        needsFixCount: 2,
        activeNow: 3,
        timelineLabel: '7 days (5d left)',
        status: 'active',
        reviewQuorum: 2,
        participants: 24,
        joined: false,
        prompts: ['How much is this?', 'Please reduce the price a little', 'Give me two kilos'],
        contributors: [
          {
            name: 'Wanjiku Kamau',
            handle: 'wanjiku',
            role: 'Moderator',
            accepted: 14,
            submitted: 15,
          },
          {
            name: 'Otieno Odhiambo',
            handle: 'otieno',
            role: 'Reviewer',
            accepted: 11,
            submitted: 13,
          },
          { name: 'Asha Hassan', handle: 'asha', role: 'Contributor', accepted: 9, submitted: 10 },
        ],
      },
      {
        id: 'demo-challenge-2',
        title: 'Proverbs, Methali & Wisdom from Home',
        description: 'Share a proverb and describe a situation where it is useful.',
        language: 'Kiswahili',
        challengeType: 'Sentences & Proverbs',
        goalCount: 50,
        acceptedCount: 41,
        inReviewCount: 5,
        needsFixCount: 1,
        activeNow: 2,
        timelineLabel: '14 days (9d left)',
        status: 'active',
        reviewQuorum: 2,
        participants: 42,
        joined: true,
        prompts: ['Patience pays off in the end', 'Unity is strength'],
        contributors: [
          {
            name: 'Amina Njeri',
            handle: 'amina',
            role: 'Contributor',
            accepted: 16,
            submitted: 17,
          },
          {
            name: 'Wanjiku Kamau',
            handle: 'wanjiku',
            role: 'Moderator',
            accepted: 15,
            submitted: 15,
          },
          { name: 'Faith Wambui', handle: 'faith', role: 'Reviewer', accepted: 10, submitted: 12 },
        ],
      },
      {
        id: 'demo-challenge-3',
        title: 'Nairobi Sheng Slang Pack',
        description:
          'Collect current everyday Sheng words and expressions used across neighborhoods.',
        language: 'Sheng',
        challengeType: 'Words & Vocabulary',
        goalCount: 40,
        acceptedCount: 19,
        inReviewCount: 6,
        needsFixCount: 0,
        activeNow: 4,
        timelineLabel: '3 days (2d left)',
        status: 'active',
        reviewQuorum: 2,
        participants: 18,
        joined: false,
        prompts: ['Best friend', 'Hurry up', 'Money / cash'],
        contributors: [
          {
            name: 'Musa Kariuki',
            handle: 'musa',
            role: 'Contributor',
            accepted: 11,
            submitted: 12,
          },
          {
            name: 'Otieno Odhiambo',
            handle: 'otieno',
            role: 'Reviewer',
            accepted: 8,
            submitted: 9,
          },
        ],
      },
      {
        id: 'demo-challenge-4',
        title: 'Greetings & Respectful Responses',
        description: 'Warm greetings and respectful replies across East African homes.',
        language: 'Kiswahili',
        challengeType: 'Everyday Phrases',
        goalCount: 30,
        acceptedCount: 30,
        inReviewCount: 0,
        needsFixCount: 0,
        activeNow: 0,
        timelineLabel: 'Completed',
        status: 'completed',
        publishedToMaktaba: true,
        publishedRecordIds: ['demo-greetings-1', 'demo-greetings-2'],
        reviewQuorum: 2,
        participants: 31,
        joined: true,
        contributors: [
          {
            name: 'Amina Njeri',
            handle: 'amina',
            role: 'Contributor',
            accepted: 12,
            submitted: 12,
          },
          { name: 'Asha Hassan', handle: 'asha', role: 'Reviewer', accepted: 10, submitted: 11 },
          {
            name: 'Wanjiku Kamau',
            handle: 'wanjiku',
            role: 'Moderator',
            accepted: 8,
            submitted: 8,
          },
        ],
      },
    ],
    auditLog: [
      {
        id: 'demo-audit-1',
        submissionId: 'demo-entry-2',
        title: 'A memory of home',
        decision: 'accepted',
        reason: 'Clear context and useful explanation.',
        reviewer: 'Wanjiku Kamau',
        createdAt: Date.now() - 60 * 60 * 1000,
      },
      {
        id: 'demo-audit-2',
        submissionId: 'demo-entry-4',
        title: 'Welcome, neighbour',
        decision: 'needs_fix',
        reason: 'Add when the expression is normally used.',
        reviewer: 'Otieno Odhiambo',
        createdAt: Date.now() - 2 * 60 * 60 * 1000,
      },
    ],
    reviewStats: { reviewed: 4, agreed: 3 },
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
function hydrateDemoEcosystem(raw: DemoEcosystem): DemoEcosystem {
  const starter = seedDemoEcosystem();
  const starterById = new Map(starter.challenges.map((item) => [item.id, item]));
  const hydratedChallenges = raw.challenges.map((item) => {
    if (item.goalCount !== undefined && item.challengeType && item.contributors) return item;
    const match = starterById.get(item.id);
    return {
      ...match,
      ...item,
      language: item.language ?? match?.language ?? 'Kiswahili',
      challengeType: item.challengeType ?? match?.challengeType ?? 'Everyday Phrases',
      goalCount: item.goalCount ?? match?.goalCount ?? 50,
      acceptedCount: item.acceptedCount ?? match?.acceptedCount ?? 12,
      inReviewCount: item.inReviewCount ?? match?.inReviewCount ?? 4,
      needsFixCount: item.needsFixCount ?? match?.needsFixCount ?? 0,
      activeNow: item.activeNow ?? match?.activeNow ?? 2,
      timelineLabel: item.timelineLabel ?? match?.timelineLabel ?? '7 days (5d left)',
      status: item.status ?? match?.status ?? 'active',
      reviewQuorum: item.reviewQuorum ?? match?.reviewQuorum ?? 2,
      contributors: item.contributors ?? match?.contributors ?? [],
      prompts: item.prompts ?? match?.prompts ?? [],
    };
  });
  const completedStarter = starter.challenges.find((item) => item.id === 'demo-challenge-4');
  if (completedStarter && !hydratedChallenges.some((item) => item.status === 'completed')) {
    hydratedChallenges.push(completedStarter);
  }
  const existingRecords = new Set(raw.contributions.map((item) => item.id));
  const existingStarter = raw.challenges.find((item) => item.id === completedStarter?.id);
  const hydrateStarterRecords =
    hydratedChallenges.some((item) => item.id === completedStarter?.id) &&
    (!existingStarter ||
      (existingStarter.publishedToMaktaba && !existingStarter.publishedRecordIds));
  const contributions = hydrateStarterRecords
    ? [
        ...raw.contributions,
        ...starter.contributions.filter(
          (item) => item.challengeId === completedStarter?.id && !existingRecords.has(item.id)
        ),
      ]
    : raw.contributions;
  return {
    ...raw,
    contributions,
    challenges: hydratedChallenges.map((item) =>
      item.status === 'completed' && item.publishedToMaktaba && !item.publishedRecordIds
        ? {
            ...item,
            publishedRecordIds: demoChallengeRecords(item, contributions).map(({ id }) => id),
          }
        : item
    ),
    auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : [],
    reviewStats:
      typeof raw.reviewStats?.reviewed === 'number' && typeof raw.reviewStats?.agreed === 'number'
        ? raw.reviewStats
        : { reviewed: 0, agreed: 0 },
  };
}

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
        ? hydrateDemoEcosystem(raw as DemoEcosystem)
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
  if (typeof indexedDB !== 'undefined')
    void clearRecordingDrafts('demo-changa').catch(() => undefined);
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
