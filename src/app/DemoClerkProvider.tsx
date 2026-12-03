'use client';

import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  DEFAULT_DEMO_PROFILE,
  DEFAULT_MOCK_AVATAR,
  MockUserContext,
  type DemoProfile,
} from './mockAuthContext';
import { useDemoIdentity } from '@/demo/identity';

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
  const identity = useDemoIdentity();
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
      primaryEmailAddress: { emailAddress: identity.email },
    }),
    [demoProfile, identity.email]
  );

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

  const setMyContributions = useCallback(
    (val: React.SetStateAction<ContributionItem[]>) => {
      const profile = {
        id: mockUser.id,
        name: mockUser.fullName,
        handle: mockUser.username,
        avatar: mockUser.imageUrl,
      };
      if (typeof val === 'function') {
        globalMyContributions = val(globalMyContributions).map((item) =>
          normalizeContributionItem(item, profile)
        );
      } else {
        globalMyContributions = val.map((item) => normalizeContributionItem(item, profile));
      }
      persistStoredState(STORAGE_KEYS.contributions, globalMyContributions);
      setMyContributionsInternal(globalMyContributions);
    },
    [mockUser]
  );

  const setBaseModerationItems = useCallback((val: React.SetStateAction<ValidationItem[]>) => {
    if (typeof val === 'function') {
      globalModerationItems = val(globalModerationItems);
    } else {
      globalModerationItems = val;
    }
    persistStoredState(STORAGE_KEYS.moderationItems, globalModerationItems);
    setBaseModerationItemsInternal(globalModerationItems);
  }, []);

  const setNotifications = useCallback((val: React.SetStateAction<NotificationItem[]>) => {
    if (typeof val === 'function') {
      globalNotifications = val(globalNotifications);
    } else {
      globalNotifications = val;
    }
    persistStoredState(STORAGE_KEYS.notifications, globalNotifications);
    setNotificationsInternal(globalNotifications);
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }, [setNotifications]);

  const markAsRead = useCallback(
    (id: string) => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    },
    [setNotifications]
  );

  const saveContribution = useCallback(
    (item: ContributionItem) => {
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
    },
    [mockUser, setMyContributions]
  );

  const reviewContribution = useCallback(
    (id: string, action: 'approved' | 'critiqued' | 'rejected', comment?: string) => {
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
    },
    [mockUser, setBaseModerationItems, setMyContributions]
  );

  const voteOnModerationItem = useCallback(
    (id: string, direction: 'up' | 'down' | null) => {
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
    },
    [setBaseModerationItems, setMyContributions]
  );

  const addChallenge = useCallback((challenge: Challenge) => {
    globalChallenges = [challenge, ...globalChallenges];
    persistStoredState(STORAGE_KEYS.challenges, globalChallenges);
    setChallengesInternal(globalChallenges);
  }, []);

  const setDemoProfile = useCallback((patch: Partial<DemoProfile>) => {
    globalDemoProfile = { ...globalDemoProfile, ...patch };
    persistStoredState(STORAGE_KEYS.profile, globalDemoProfile);
    setDemoProfileInternal(globalDemoProfile);
  }, []);

  const value = useMemo(
    () => ({
      user: identity.signedIn ? mockUser : null,
      isLoaded: true,
      isSignedIn: identity.signedIn,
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
    }),
    [
      mockUser,
      identity.signedIn,
      languages,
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
    ]
  );

  return <MockUserContext.Provider value={value}>{children}</MockUserContext.Provider>;
};

export const DemoMockProviders = ({ children }: { children: ReactNode }) => {
  return <ClerkProvider>{children}</ClerkProvider>;
};
