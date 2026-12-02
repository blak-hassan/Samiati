'use client';

import React, { createContext, useContext, ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ContributionItem,
  LanguageSkill,
  ModerationReview,
  NotificationItem,
  ValidationItem,
  Challenge,
} from '@/types';
import {
  buildValidationItemFromContribution,
  getContributionStatusMeta,
  mapModerationStatusToContributionStatus,
  normalizeContributionItem,
} from '@/lib/changaModeration';
import {
  MOCK_MY_CONTRIBUTIONS,
  MOCK_BASE_MODERATION_ITEMS,
  MOCK_USER_LANGUAGES,
  MOCK_NOTIFICATIONS,
  MOCK_CHALLENGES,
} from '@/data/mockChangaData';

interface MockUser {
  id: string;
  fullName: string;
  username: string;
  imageUrl: string;
  primaryEmailAddress: {
    emailAddress: string;
  };
}

/** Demo-only copy of the editable profile fields, persisted in browser storage. */
export interface DemoProfile {
  name: string;
  bio: string;
  location: string;
  culturalBackground: string;
  avatar: string;
}

const DEFAULT_MOCK_AVATAR =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDKkfM9WqTPsqCfuM1KQIQ1QzsbiAaq2rab_EQ2MwL_8b9sbJ3-mIl3CjDCR888PPrsBNhkpl7tkden40rCqo3pJe3Sepe18k46KUvejTidyoAK941vcqejBnqRrcfC5hPZop_XFQ7S9jkteso1RvDSjv8s1JfGwGhOYE1uQ1M1J93quDxOniTqTNGD-1WZq2GOu_Z1EpzGjMzNeyvhYbuIwiqYK1TDLfGX5mpdg--_df6DoewiFO-RhrraeKpwY7MetQ94avb6spo';

const DEFAULT_DEMO_PROFILE: DemoProfile = {
  name: 'Mock User',
  bio: '',
  location: '',
  culturalBackground: '',
  avatar: DEFAULT_MOCK_AVATAR,
};

// --- Mock Clerk ---
interface UserContextType {
  user: MockUser | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  languages: LanguageSkill[];
  setLanguages: React.Dispatch<React.SetStateAction<LanguageSkill[]>>;
  myContributions: ContributionItem[];
  setMyContributions: React.Dispatch<React.SetStateAction<ContributionItem[]>>;
  saveContribution: (item: ContributionItem) => ContributionItem;
  moderationItems: ValidationItem[];
  reviewContribution: (
    id: string,
    action: 'approved' | 'critiqued' | 'rejected',
    comment?: string
  ) => void;
  voteOnModerationItem: (id: string, direction: 'up' | 'down' | null) => void;
  notifications: NotificationItem[];
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  unreadCount: number;
  markAllAsRead: () => void;
  markAsRead: (id: string) => void;
  challenges: Challenge[];
  addChallenge: (challenge: Challenge) => void;
  demoProfile: DemoProfile;
  setDemoProfile: (patch: Partial<DemoProfile>) => void;
}

const MockUserContext = createContext<UserContextType | null>(null);

const STORAGE_KEYS = {
  languages: 'samiati_demo_profile_languages',
  contributions: 'samiati_my_contributions',
  moderationItems: 'samiati_moderation_items',
  notifications: 'samiati_notifications',
  challenges: 'samiati_challenges',
  profile: 'samiati_demo_profile',
} as const;

const loadStoredState = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch (error) {
    console.error(`Failed to load ${key} from localStorage`, error);
    return fallback;
  }
};

const persistStoredState = <T,>(key: string, value: T) => {
  if (typeof window === 'undefined') return;

  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Failed to persist ${key} to localStorage`, error);
  }
};

// --- Mock Global State (Singleton pattern for persistence across remounts) ---
let globalMyContributions: ContributionItem[] = [];
let globalModerationItems: ValidationItem[] = [];
let globalNotifications: NotificationItem[] = [];
let globalChallenges: Challenge[] = [];
let globalLanguages: LanguageSkill[] = [];
let globalDemoProfile: DemoProfile = { ...DEFAULT_DEMO_PROFILE };
let globalInitialized = false;

function initializeGlobalState() {
  if (globalInitialized) return;
  globalInitialized = true;

  globalLanguages = loadStoredState<LanguageSkill[]>(STORAGE_KEYS.languages, MOCK_USER_LANGUAGES);
  globalDemoProfile = {
    ...DEFAULT_DEMO_PROFILE,
    ...loadStoredState<Partial<DemoProfile>>(STORAGE_KEYS.profile, {}),
  };
  const storedContributions = loadStoredState<ContributionItem[]>(STORAGE_KEYS.contributions, []);
  globalMyContributions =
    storedContributions.length > 0 ? storedContributions : MOCK_MY_CONTRIBUTIONS;

  const storedModeration = loadStoredState<ValidationItem[]>(STORAGE_KEYS.moderationItems, []);
  globalModerationItems =
    storedModeration.length > 0 ? storedModeration : MOCK_BASE_MODERATION_ITEMS;

  const storedNotifications = loadStoredState<NotificationItem[]>(STORAGE_KEYS.notifications, []);
  globalNotifications = storedNotifications.length > 0 ? storedNotifications : MOCK_NOTIFICATIONS;

  const storedChallenges = loadStoredState<Challenge[]>(STORAGE_KEYS.challenges, []);
  globalChallenges = storedChallenges.length > 0 ? storedChallenges : MOCK_CHALLENGES;
}

export const ClerkProvider = ({ children }: { children: ReactNode }) => {
  const [demoProfile, setDemoProfileInternal] = useState<DemoProfile>(() => {
    initializeGlobalState();
    return globalDemoProfile;
  });
  const mockUser = useMemo(
    () => ({
      id: 'u_current',
      fullName: demoProfile.name || DEFAULT_DEMO_PROFILE.name,
      username: 'you',
      imageUrl: demoProfile.avatar || DEFAULT_MOCK_AVATAR,
      primaryEmailAddress: { emailAddress: 'mock@example.com' },
    }),
    [demoProfile]
  );

  // Lazy state initialization — restores persisted user data from localStorage
  const [languages, setLanguages] = useState<LanguageSkill[]>(() => {
    initializeGlobalState();
    return globalLanguages;
  });
  useEffect(() => {
    if (globalLanguages === languages) return;
    globalLanguages = languages;
    persistStoredState(STORAGE_KEYS.languages, languages);
  }, [languages]);
  const [myContributions, setMyContributionsInternal] = useState<ContributionItem[]>(
    () => globalMyContributions
  );
  const [baseModerationItems, setBaseModerationItemsInternal] = useState<ValidationItem[]>(
    () => globalModerationItems
  );
  const [notifications, setNotificationsInternal] = useState<NotificationItem[]>(
    () => globalNotifications
  );
  const [challenges, setChallengesInternal] = useState<Challenge[]>(() => globalChallenges);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const moderationItems = useMemo(() => {
    const derivedItems = myContributions.map(buildValidationItemFromContribution);
    const derivedIds = new Set(derivedItems.map((item) => item.id));
    const preservedBase = baseModerationItems.filter((item) => !derivedIds.has(item.id));

    return [...derivedItems, ...preservedBase];
  }, [baseModerationItems, myContributions]);

  // Sync internal state with global singleton
  const setMyContributions = (val: React.SetStateAction<ContributionItem[]>) => {
    if (typeof val === 'function') {
      globalMyContributions = val(globalMyContributions).map((item) =>
        normalizeContributionItem(item, {
          id: mockUser.id,
          name: mockUser.fullName,
          handle: mockUser.username,
          avatar: mockUser.imageUrl,
        })
      );
    } else {
      globalMyContributions = val.map((item) =>
        normalizeContributionItem(item, {
          id: mockUser.id,
          name: mockUser.fullName,
          handle: mockUser.username,
          avatar: mockUser.imageUrl,
        })
      );
    }
    persistStoredState(STORAGE_KEYS.contributions, globalMyContributions);
    setMyContributionsInternal(globalMyContributions);
  };

  const setBaseModerationItems = (val: React.SetStateAction<ValidationItem[]>) => {
    if (typeof val === 'function') {
      globalModerationItems = val(globalModerationItems);
    } else {
      globalModerationItems = val;
    }
    persistStoredState(STORAGE_KEYS.moderationItems, globalModerationItems);
    setBaseModerationItemsInternal(globalModerationItems);
  };

  const setNotifications = (val: React.SetStateAction<NotificationItem[]>) => {
    if (typeof val === 'function') {
      globalNotifications = val(globalNotifications);
    } else {
      globalNotifications = val;
    }
    persistStoredState(STORAGE_KEYS.notifications, globalNotifications);
    setNotificationsInternal(globalNotifications);
  };

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const markAsRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const saveContribution = (item: ContributionItem) => {
    try {
      const normalized = normalizeContributionItem(item, {
        id: mockUser.id,
        name: mockUser.fullName,
        handle: mockUser.username,
        avatar: mockUser.imageUrl,
      });

      setMyContributions((prev) => {
        const index = prev.findIndex((contribution) => contribution.id === normalized.id);
        if (index === -1) return [normalized, ...prev];

        const updated = [...prev];
        updated[index] = normalized;
        return updated;
      });

      return normalized;
    } catch (error) {
      console.error('Error saving contribution:', error);
      return item;
    }
  };

  const reviewContribution = (
    id: string,
    action: 'approved' | 'critiqued' | 'rejected',
    comment?: string
  ) => {
    const review: ModerationReview = {
      moderator: {
        id: mockUser.id,
        name: mockUser.fullName,
        avatar: mockUser.imageUrl,
        handle: mockUser.username,
      },
      action,
      comment,
      timestamp: Date.now(),
    };

    const nextModerationStatus =
      action === 'approved' ? 'approved' : action === 'critiqued' ? 'needs_revision' : 'rejected';
    const mappedStatus = mapModerationStatusToContributionStatus(nextModerationStatus);
    const meta = getContributionStatusMeta(mappedStatus);

    const contributionExists = globalMyContributions.some((item) => item.id === id);

    if (contributionExists) {
      setMyContributions((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                moderationStatus: nextModerationStatus,
                status: mappedStatus,
                statusColor: meta.statusColor,
                dotColor: meta.dotColor,
                reviewHistory: [...(item.reviewHistory || []), review],
                moderatorNotes: comment || item.moderatorNotes,
                reviewedAt: review.timestamp,
              }
            : item
        )
      );
      return;
    }

    setBaseModerationItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: nextModerationStatus,
              reviews: [...item.reviews, review],
            }
          : item
      )
    );
  };

  const voteOnModerationItem = (id: string, direction: 'up' | 'down' | null) => {
    const contributionExists = globalMyContributions.some((item) => item.id === id);

    const getVoteState = (
      currentVote: 'up' | 'down' | null | undefined,
      likes: number,
      dislikes: number
    ) => {
      let nextLikes = likes;
      let nextDislikes = dislikes;
      let nextVote = currentVote ?? null;

      if (currentVote === direction) {
        nextVote = null;
        if (direction === 'up') nextLikes -= 1;
        if (direction === 'down') nextDislikes -= 1;
      } else {
        if (currentVote === 'up') nextLikes -= 1;
        if (currentVote === 'down') nextDislikes -= 1;
        if (direction === 'up') nextLikes += 1;
        if (direction === 'down') nextDislikes += 1;
        nextVote = direction;
      }

      return { nextLikes, nextDislikes, nextVote };
    };

    if (contributionExists) {
      setMyContributions((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const { nextLikes, nextDislikes, nextVote } = getVoteState(
            item.userVote,
            item.likes,
            item.dislikes
          );
          return { ...item, likes: nextLikes, dislikes: nextDislikes, userVote: nextVote };
        })
      );
      return;
    }

    setBaseModerationItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const { nextLikes, nextDislikes, nextVote } = getVoteState(
          item.sentiment.userVote,
          item.sentiment.upvotes,
          item.sentiment.downvotes
        );
        return {
          ...item,
          sentiment: {
            ...item.sentiment,
            upvotes: nextLikes,
            downvotes: nextDislikes,
            userVote: nextVote,
          },
        };
      })
    );
  };

  const addChallenge = (challenge: Challenge) => {
    globalChallenges = [challenge, ...globalChallenges];
    persistStoredState(STORAGE_KEYS.challenges, globalChallenges);
    setChallengesInternal(globalChallenges);
  };

  const setDemoProfile = (patch: Partial<DemoProfile>) => {
    globalDemoProfile = { ...globalDemoProfile, ...patch };
    persistStoredState(STORAGE_KEYS.profile, globalDemoProfile);
    setDemoProfileInternal(globalDemoProfile);
  };

  return (
    <MockUserContext.Provider
      value={{
        user: mockUser,
        isLoaded: true,
        isSignedIn: true,
        languages,
        setLanguages,
        myContributions,
        setMyContributions,
        saveContribution,
        moderationItems,
        reviewContribution,
        voteOnModerationItem,
        notifications,
        setNotifications,
        unreadCount,
        markAllAsRead,
        markAsRead,
        challenges,
        addChallenge,
        demoProfile,
        setDemoProfile,
      }}
    >
      {children}
    </MockUserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(MockUserContext);
  return (
    context || {
      user: null,
      isLoaded: true,
      isSignedIn: false,
      languages: [],
      setLanguages: () => {},
      myContributions: [],
      setMyContributions: () => {},
      saveContribution: (item: ContributionItem) => item,
      moderationItems: [],
      reviewContribution: () => {},
      voteOnModerationItem: () => {},
      notifications: [],
      setNotifications: () => {},
      unreadCount: 0,
      markAllAsRead: () => {},
      markAsRead: () => {},
      challenges: [],
      addChallenge: () => {},
      demoProfile: { ...DEFAULT_DEMO_PROFILE },
      setDemoProfile: () => {},
    }
  );
};

export const useClerk = () => ({
  signOut: (cb?: () => void) => {
    cb?.();
  },
});

export const MockProviders = ({ children }: { children: ReactNode }) => {
  return <ClerkProvider>{children}</ClerkProvider>;
};
