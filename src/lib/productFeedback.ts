export const FEEDBACK_PATH = '/dashboard/settings/feedback';
export const FEEDBACK_LIMITS = { title: 120, body: 4000, comment: 2000, search: 100 } as const;
export const FEEDBACK_KINDS = { feature: 'Feature request', bug: 'Bug report' } as const;
export const FEEDBACK_TAGS = {
  chat: 'Chat',
  languages: 'Languages',
  accessibility: 'Accessibility',
  mobile: 'Mobile',
  account: 'Account',
  other: 'Other',
} as const;
export const FEEDBACK_STATUSES = {
  open: 'Open',
  'gathering-interest': 'Gathering interest',
  investigating: 'Investigating',
  planned: 'Planned',
  'in-progress': 'In progress',
  completed: 'Completed',
  declined: 'Declined',
} as const;

export type FeedbackKind = keyof typeof FEEDBACK_KINDS;
export type FeedbackTag = keyof typeof FEEDBACK_TAGS;
export type FeedbackStatus = keyof typeof FEEDBACK_STATUSES;
export type FeedbackSort = 'trending' | 'top' | 'new';
export interface FeedbackFilters {
  sort: FeedbackSort;
  kind?: FeedbackKind;
  tag?: FeedbackTag;
  status?: FeedbackStatus;
  search?: string;
  following?: boolean;
}
export interface FeedbackDraft {
  title: string;
  body: string;
  kind: FeedbackKind;
  tag?: FeedbackTag;
}
export interface FeedbackPost extends FeedbackDraft {
  id: string;
  status: FeedbackStatus;
  author: string;
  team: boolean;
  createdAt: number;
  votes: number;
  commentCount: number;
  voted: boolean;
  following: boolean;
  mergedInto?: string;
}
export interface FeedbackComment {
  id: string;
  postId: string;
  parentId?: string;
  body: string;
  author: string;
  team: boolean;
  createdAt: number;
  votes: number;
  voted: boolean;
  pinned: boolean;
  hidden: boolean;
}
export interface FeedbackBoardData {
  demo: boolean;
  canPost: boolean;
  canManage: boolean;
  posts: FeedbackPost[] | undefined;
  post: FeedbackPost | null | undefined;
  comments: FeedbackComment[] | undefined;
  morePosts: boolean;
  moreComments: boolean;
  loadPosts(): void;
  loadComments(): void;
  create(draft: FeedbackDraft): Promise<string>;
  reply(postId: string, body: string, parentId?: string): Promise<unknown>;
  vote(postId: string, active: boolean, commentId?: string): Promise<unknown>;
  follow(postId: string, active: boolean): Promise<unknown>;
  setStatus(postId: string, status: FeedbackStatus): Promise<unknown>;
  pin(postId: string, commentId: string, active: boolean): Promise<unknown>;
  merge(postId: string, intoId: string): Promise<unknown>;
  hide(postId: string, commentId?: string): Promise<unknown>;
}

export function feedbackHref(postId: string) {
  return FEEDBACK_PATH + '?post=' + encodeURIComponent(postId);
}
