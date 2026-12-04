export const FEEDBACK_PATH = '/dashboard/settings/feedback';
export const FEEDBACK_PORTAL_PATH = '/feedback';
export const FEEDBACK_ROADMAP_PATH = '/feedback/roadmap';
export const FEEDBACK_CHANGELOG_PATH = '/feedback/changelog';

export const FEEDBACK_LIMITS = {
  title: 120,
  body: 4000,
  comment: 2000,
  search: 100,
  statusNote: 500,
  changelogTitle: 140,
  changelogBody: 8000,
  changelogVersion: 32,
  contextRoute: 160,
  maxAttachments: 3,
  maxAttachmentBytes: 5 * 1024 * 1024,
} as const;

export const FEEDBACK_KINDS = { feature: 'Feature request', bug: 'Bug report' } as const;

export const FEEDBACK_TONES = {
  nice: 'Nice to have',
  want: 'Would love this',
  urgent: 'Urgent — blocking my work',
} as const;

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

export const CHANGELOG_CATEGORIES = {
  new: 'New',
  improved: 'Improved',
  fixed: 'Fixed',
} as const;

export const FEEDBACK_UPDATE_TYPES = CHANGELOG_CATEGORIES;

export type FeedbackKind = keyof typeof FEEDBACK_KINDS;
export type FeedbackTone = keyof typeof FEEDBACK_TONES;
export type FeedbackTag = keyof typeof FEEDBACK_TAGS;
export type FeedbackStatus = keyof typeof FEEDBACK_STATUSES;
export type FeedbackSort = 'trending' | 'top' | 'new';
export type FeedbackView = 'board' | 'roadmap' | 'changelog' | 'following';
export type ChangelogCategory = keyof typeof CHANGELOG_CATEGORIES;
export type FeedbackUpdateType = ChangelogCategory;
export type FeedbackEventKind = 'status_changed' | 'merged' | 'category_changed';

export const ROADMAP_STATUSES: readonly FeedbackStatus[] = [
  'gathering-interest',
  'investigating',
  'planned',
  'in-progress',
  'completed',
];

export const FEEDBACK_STATUS_META: Readonly<
  Record<
    FeedbackStatus,
    {
      label: string;
      description: string;
      dotClass: string;
      badgeClass: string;
      columnAccentClass: string;
    }
  >
> = {
  open: {
    label: FEEDBACK_STATUSES.open,
    description: 'New ideas waiting for initial triage.',
    dotClass: 'bg-stone-500 dark:bg-stone-300',
    badgeClass:
      'border-stone-400/40 bg-stone-500/12 text-stone-800 dark:border-stone-400/30 dark:bg-stone-400/15 dark:text-stone-100',
    columnAccentClass: 'border-t-stone-500/60',
  },
  'gathering-interest': {
    label: FEEDBACK_STATUSES['gathering-interest'],
    description: 'Watching community demand and use cases.',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    badgeClass:
      'border-amber-600/30 bg-amber-500/12 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200',
    columnAccentClass: 'border-t-amber-500/70',
  },
  investigating: {
    label: FEEDBACK_STATUSES.investigating,
    description: 'Reproducing issues or scoping solutions.',
    dotClass: 'bg-violet-600 dark:bg-violet-400',
    badgeClass:
      'border-violet-600/30 bg-violet-500/12 text-violet-900 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-200',
    columnAccentClass: 'border-t-violet-500/70',
  },
  planned: {
    label: FEEDBACK_STATUSES.planned,
    description: 'Approved and scheduled for an upcoming cycle.',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
    badgeClass:
      'border-sky-600/30 bg-sky-500/12 text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200',
    columnAccentClass: 'border-t-sky-500/70',
  },
  'in-progress': {
    label: FEEDBACK_STATUSES['in-progress'],
    description: 'Actively being built and tested.',
    dotClass: 'bg-orange-600 dark:bg-orange-400',
    badgeClass:
      'border-orange-600/30 bg-orange-500/12 text-orange-900 dark:border-orange-400/30 dark:bg-orange-400/15 dark:text-orange-200',
    columnAccentClass: 'border-t-orange-500/80',
  },
  completed: {
    label: FEEDBACK_STATUSES.completed,
    description: 'Shipped and live in Samiati.',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    badgeClass:
      'border-emerald-600/30 bg-emerald-500/12 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200',
    columnAccentClass: 'border-t-emerald-500/75',
  },
  declined: {
    label: FEEDBACK_STATUSES.declined,
    description: 'Not planned right now.',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    badgeClass:
      'border-rose-600/30 bg-rose-500/12 text-rose-900 dark:border-rose-400/30 dark:bg-rose-400/15 dark:text-rose-200',
    columnAccentClass: 'border-t-rose-500/60',
  },
};

export const CHANGELOG_CATEGORY_META: Readonly<
  Record<ChangelogCategory, { label: string; badgeClass: string }>
> = {
  new: {
    label: CHANGELOG_CATEGORIES.new,
    badgeClass:
      'border-emerald-600/30 bg-emerald-500/12 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200',
  },
  improved: {
    label: CHANGELOG_CATEGORIES.improved,
    badgeClass:
      'border-sky-600/30 bg-sky-500/12 text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200',
  },
  fixed: {
    label: CHANGELOG_CATEGORIES.fixed,
    badgeClass:
      'border-amber-600/30 bg-amber-500/12 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200',
  },
};

export interface FeedbackFilters {
  sort: FeedbackSort;
  kind?: FeedbackKind;
  tag?: FeedbackTag;
  status?: FeedbackStatus;
  updateType?: FeedbackUpdateType;
  search?: string;
  following?: boolean;
}

export interface FeedbackAttachment {
  id: string;
  url: string;
}

export interface FeedbackDraft {
  title: string;
  body: string;
  kind: FeedbackKind;
  tag?: FeedbackTag;
  tone?: FeedbackTone;
  updateType?: FeedbackUpdateType;
  attachmentIds?: string[];
  contextRoute?: string;
}

export interface FeedbackPostUpdate {
  title: string;
  body: string;
  kind?: FeedbackKind;
  tag?: FeedbackTag | null;
  updateType?: FeedbackUpdateType | null;
}

export interface FeedbackPost {
  id: string;
  title: string;
  body: string;
  kind: FeedbackKind;
  tag?: FeedbackTag;
  tone?: FeedbackTone;
  updateType?: FeedbackUpdateType;
  status: FeedbackStatus;
  author: string;
  authorAvatar?: string;
  team: boolean;
  createdAt: number;
  updatedAt?: number;
  votes: number;
  commentCount: number;
  voted: boolean;
  following: boolean;
  canEdit?: boolean;
  mergedInto?: string;
  attachments?: FeedbackAttachment[];
  attachmentCount?: number;
  contextRoute?: string;
}

export interface FeedbackVoter {
  name: string;
  avatar?: string;
  team: boolean;
}

export interface FeedbackVotersPreview {
  voters: FeedbackVoter[];
  totalVotes: number;
}

export interface FeedbackComment {
  id: string;
  postId: string;
  parentId?: string;
  body: string;
  author: string;
  authorAvatar?: string;
  team: boolean;
  createdAt: number;
  editedAt?: number;
  votes: number;
  voted: boolean;
  pinned: boolean;
  hidden: boolean;
  canEdit?: boolean;
  internal?: boolean;
}

export interface FeedbackEvent {
  id: string;
  postId: string;
  kind: FeedbackEventKind;
  actor: string;
  team: boolean;
  fromValue?: string;
  toValue?: string;
  note?: string;
  createdAt: number;
}

export interface FeedbackDuplicateCandidate {
  id: string;
  title: string;
  kind: FeedbackKind;
  status: FeedbackStatus;
  votes: number;
  commentCount: number;
  voted: boolean;
}

export interface FeedbackBoardSummary {
  total: number;
  byKind: Record<FeedbackKind, number>;
  byStatus: Record<FeedbackStatus, number>;
  byTag: Record<FeedbackTag, number>;
  byUpdateType: Record<FeedbackUpdateType, number>;
  changelogCount: number;
}

export interface FeedbackRoadmapColumn {
  status: FeedbackStatus;
  posts: FeedbackPost[];
}

export interface FeedbackNotification {
  id: string;
  postId?: string;
  title: string;
  message: string;
  time: number;
  isRead: boolean;
}

export interface ChangelogLinkedPost {
  id: string;
  title: string;
  kind: FeedbackKind;
  status: FeedbackStatus;
  votes: number;
}

export interface ChangelogEntry {
  id: string;
  title: string;
  body: string;
  category?: ChangelogCategory;
  stage: FeedbackStatus;
  version?: string;
  author: string;
  publishedAt: number;
  updatedAt?: number;
  coverImageUrl?: string;
  linkedPosts: ChangelogLinkedPost[];
}

export interface ChangelogDraft {
  title: string;
  body: string;
  category?: ChangelogCategory;
  stage?: FeedbackStatus;
  version?: string;
  linkedPostIds?: string[];
  coverImageId?: string;
}

export interface FeedbackBoardData {
  demo: boolean;
  canPost: boolean;
  canManage: boolean;
  posts: FeedbackPost[] | undefined;
  post: FeedbackPost | null | undefined;
  comments: FeedbackComment[] | undefined;
  pinnedComments?: FeedbackComment[];
  events?: FeedbackEvent[];
  voters?: FeedbackVotersPreview;
  summary?: FeedbackBoardSummary;
  roadmap?: FeedbackRoadmapColumn[];
  changelog?: ChangelogEntry[];
  notifications?: FeedbackNotification[];
  unreadNotifications?: number;
  morePosts: boolean;
  moreComments: boolean;
  loadPosts(): void;
  loadComments(): void;
  create(draft: FeedbackDraft): Promise<string>;
  reply(postId: string, body: string, parentId?: string, internal?: boolean): Promise<unknown>;
  vote(postId: string, active: boolean, commentId?: string): Promise<unknown>;
  follow(postId: string, active: boolean): Promise<unknown>;
  setStatus(postId: string, status: FeedbackStatus, note?: string): Promise<unknown>;
  pin(postId: string, commentId: string, active: boolean): Promise<unknown>;
  merge(postId: string, intoId: string): Promise<unknown>;
  hide(postId: string, commentId?: string): Promise<unknown>;
  updatePost?(postId: string, patch: FeedbackPostUpdate): Promise<unknown>;
  deletePost?(postId: string): Promise<unknown>;
  editComment?(postId: string, commentId: string, body: string): Promise<unknown>;
  deleteComment?(postId: string, commentId: string): Promise<unknown>;
  searchPosts?(query: string, kind?: FeedbackKind): Promise<FeedbackDuplicateCandidate[]>;
  uploadAttachment?(file: File): Promise<FeedbackAttachment>;
  markNotificationsRead?(): Promise<unknown>;
  createChangelog?(draft: ChangelogDraft): Promise<string>;
  updateChangelog?(entryId: string, draft: ChangelogDraft): Promise<unknown>;
  deleteChangelog?(entryId: string): Promise<unknown>;
}

export function feedbackHref(postId: string) {
  return FEEDBACK_PATH + '?post=' + encodeURIComponent(postId);
}

export function feedbackPortalHref(postId: string) {
  return FEEDBACK_PORTAL_PATH + '/' + encodeURIComponent(postId);
}

/** Repo used when a feedback post is escalated to a prefilled GitHub issue. */
export const FEEDBACK_GITHUB_REPO = 'blak-hassan/Samiati';

export function feedbackGitHubIssueHref(input: {
  kind: FeedbackKind;
  title: string;
  body: string;
  postHref?: string;
}): string {
  const heading = `[${input.kind === 'bug' ? 'Bug' : 'Feature'}] ${input.title}`.slice(0, 200);
  const source = input.postHref
    ? `\n\n---\nRaised on the Samiati feedback board: ${input.postHref}`
    : '';
  return (
    `https://github.com/${FEEDBACK_GITHUB_REPO}/issues/new` +
    `?title=${encodeURIComponent(heading)}` +
    `&body=${encodeURIComponent(`${input.body}${source}`)}`
  );
}

const VALID_SORTS = new Set<FeedbackSort>(['trending', 'top', 'new']);

export function parseFeedbackFiltersFromSearchParams(
  params: Pick<URLSearchParams, 'get'>
): FeedbackFilters {
  const rawSort = params.get('sort') as FeedbackSort | null;
  const sort: FeedbackSort = rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'trending';

  const rawKind = params.get('kind');
  const kind = rawKind && rawKind in FEEDBACK_KINDS ? (rawKind as FeedbackKind) : undefined;

  const rawStatus = params.get('status');
  const status =
    rawStatus && rawStatus in FEEDBACK_STATUSES ? (rawStatus as FeedbackStatus) : undefined;

  const rawLabel = params.get('label');
  const updateType =
    rawLabel && rawLabel in FEEDBACK_UPDATE_TYPES ? (rawLabel as FeedbackUpdateType) : undefined;

  const rawTopic = params.get('topic');
  const tag = rawTopic && rawTopic in FEEDBACK_TAGS ? (rawTopic as FeedbackTag) : undefined;

  const rawSearch = params.get('q')?.slice(0, FEEDBACK_LIMITS.search);
  const search = rawSearch || undefined;

  const following =
    params.get('following') === '1' || params.get('view') === 'following' ? true : undefined;

  return {
    sort,
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
    ...(updateType ? { updateType } : {}),
    ...(tag ? { tag } : {}),
    ...(search ? { search } : {}),
    ...(following ? { following } : {}),
  };
}

export function serializeFeedbackFiltersToSearchParams(filters: FeedbackFilters): string {
  const params = new URLSearchParams();
  if (filters.sort !== 'trending') params.set('sort', filters.sort);
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.status) params.set('status', filters.status);
  if (filters.updateType) params.set('label', filters.updateType);
  if (filters.tag) params.set('topic', filters.tag);
  if (filters.search?.trim()) params.set('q', filters.search.slice(0, FEEDBACK_LIMITS.search));
  if (filters.following) params.set('following', '1');
  return params.toString();
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSeconds < 60) return 'just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo ago`;
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    timestamp
  );
}
