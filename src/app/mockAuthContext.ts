'use client';

import React, { createContext, useContext } from 'react';
import type {
  Challenge,
  ContributionItem,
  LanguageSkill,
  NotificationItem,
  ValidationItem,
} from '@/types';
import { signOutDemo } from '@/demo/identity';

export interface MockUser {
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

export const DEFAULT_MOCK_AVATAR = '/demo/amina.svg';

export const DEFAULT_DEMO_PROFILE: DemoProfile = {
  name: 'Amina Njeri',
  bio: 'Language learner, storyteller, and community gardener exploring East African idioms and everyday stories.',
  location: 'Nairobi, Kenya',
  culturalBackground: 'Kikuyu and Kiswahili-speaking family',
  avatar: DEFAULT_MOCK_AVATAR,
};

export interface UserContextType {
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

export const MockUserContext = createContext<UserContextType | null>(null);

const FALLBACK_CONTEXT: UserContextType = {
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
};

const DEMO_CLERK = {
  signOut: signOutDemo,
};

export const useUser = () => {
  const context = useContext(MockUserContext);
  return context || FALLBACK_CONTEXT;
};

export const useClerk = () => DEMO_CLERK;
