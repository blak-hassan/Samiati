import { z } from 'zod';
import {
  CHANGELOG_CATEGORIES,
  FEEDBACK_KINDS,
  FEEDBACK_LIMITS,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  FEEDBACK_TONES,
  ROADMAP_STATUSES,
  type ChangelogCategory,
  type ChangelogDraft,
  type ChangelogEntry,
  type FeedbackAttachment,
  type FeedbackBoardData,
  type FeedbackBoardSummary,
  type FeedbackComment,
  type FeedbackDuplicateCandidate,
  type FeedbackEvent,
  type FeedbackFilters,
  type FeedbackKind,
  type FeedbackNotification,
  type FeedbackPost,
  type FeedbackPostUpdate,
  type FeedbackRoadmapColumn,
  type FeedbackStatus,
  type FeedbackTag,
  type FeedbackTone,
  type FeedbackUpdateType,
} from './productFeedback';

// A separate entry per action lets independent tabs add feedback without overwriting one another.
const PREFIX = 'samiati:demo:product-feedback:v1:';
const CHANGE_EVENT = 'samiati-demo-feedback-change';
const LOCAL_AUTHOR = 'Demo moderator';
const id = z.string().min(1).max(128);
const text = (limit: number) => z.string().trim().min(1).max(limit);
const kindSchema = z.enum(Object.keys(FEEDBACK_KINDS) as [FeedbackKind, ...FeedbackKind[]]);
const toneSchema = z.enum(Object.keys(FEEDBACK_TONES) as [FeedbackTone, ...FeedbackTone[]]);
const tagSchema = z.enum(Object.keys(FEEDBACK_TAGS) as [FeedbackTag, ...FeedbackTag[]]);
const statusSchema = z.enum(
  Object.keys(FEEDBACK_STATUSES) as [FeedbackStatus, ...FeedbackStatus[]]
);
const changelogCategorySchema = z.enum(
  Object.keys(CHANGELOG_CATEGORIES) as [ChangelogCategory, ...ChangelogCategory[]]
);

const draft = z.object({
  title: text(FEEDBACK_LIMITS.title),
  body: text(FEEDBACK_LIMITS.body),
  kind: kindSchema,
  tag: tagSchema.optional(),
  tone: toneSchema.optional(),
  updateType: changelogCategorySchema.optional(),
  attachmentIds: z.array(id).max(FEEDBACK_LIMITS.maxAttachments).optional(),
  contextRoute: z.string().trim().max(FEEDBACK_LIMITS.contextRoute).optional(),
});

const changelogDraftSchema = z.object({
  title: text(FEEDBACK_LIMITS.changelogTitle),
  body: text(FEEDBACK_LIMITS.changelogBody),
  category: changelogCategorySchema.optional(),
  stage: statusSchema.optional(),
  version: z.string().trim().max(FEEDBACK_LIMITS.changelogVersion).optional(),
  linkedPostIds: z.array(id).max(10).optional(),
  coverImageId: id.optional(),
});

const operation = z.discriminatedUnion('type', [
  z.object({ type: z.literal('create'), postId: id, draft }),
  z.object({
    type: z.literal('updatePost'),
    postId: id,
    title: text(FEEDBACK_LIMITS.title),
    body: text(FEEDBACK_LIMITS.body),
    kind: kindSchema.optional(),
    tag: tagSchema.nullable().optional(),
    updateType: changelogCategorySchema.nullable().optional(),
  }),
  z.object({ type: z.literal('deletePost'), postId: id }),
  z.object({
    type: z.literal('reply'),
    postId: id,
    commentId: id,
    body: text(FEEDBACK_LIMITS.comment),
    parentId: id.optional(),
    internal: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('editComment'),
    postId: id,
    commentId: id,
    body: text(FEEDBACK_LIMITS.comment),
  }),
  z.object({
    type: z.literal('deleteComment'),
    postId: id,
    commentId: id,
  }),
  z.object({ type: z.literal('vote'), postId: id, active: z.boolean(), commentId: id.optional() }),
  z.object({ type: z.literal('follow'), postId: id, active: z.boolean() }),
  z.object({
    type: z.literal('status'),
    postId: id,
    status: statusSchema,
    note: z.string().trim().max(FEEDBACK_LIMITS.statusNote).optional(),
  }),
  z.object({ type: z.literal('pin'), postId: id, commentId: id, active: z.boolean() }),
  z.object({ type: z.literal('merge'), postId: id, intoId: id }),
  z.object({ type: z.literal('hide'), postId: id, commentId: id.optional() }),
  z.object({ type: z.literal('markNotificationsRead') }),
  z.object({ type: z.literal('createChangelog'), entryId: id, draft: changelogDraftSchema }),
  z.object({ type: z.literal('updateChangelog'), entryId: id, draft: changelogDraftSchema }),
  z.object({ type: z.literal('deleteChangelog'), entryId: id }),
]);

type Operation = z.infer<typeof operation>;

type DemoActions = Pick<
  FeedbackBoardData,
  | 'create'
  | 'reply'
  | 'vote'
  | 'follow'
  | 'setStatus'
  | 'pin'
  | 'merge'
  | 'hide'
  | 'updatePost'
  | 'deletePost'
  | 'editComment'
  | 'deleteComment'
  | 'markNotificationsRead'
  | 'createChangelog'
  | 'updateChangelog'
  | 'deleteChangelog'
>;

interface DemoChangelogRecord {
  id: string;
  title: string;
  body: string;
  category?: ChangelogCategory;
  stage: FeedbackStatus;
  version?: string;
  author: string;
  publishedAt: number;
  updatedAt?: number;
  coverImageId?: string;
  linkedPostIds: string[];
}

export interface DemoBoardState {
  posts: FeedbackPost[];
  comments: FeedbackComment[];
  events: FeedbackEvent[];
  changelog: DemoChangelogRecord[];
  notifications: FeedbackNotification[];
}

// Keep ephemeral blob/data previews in-memory for demo attachments so uploads stay local.
const demoAttachmentPreviews = new Map<string, string>();

function startingBoard(): DemoBoardState {
  const example = {
    author: 'Demo member',
    createdAt: Date.UTC(2026, 9, 1),
    team: false,
    votes: 1,
    commentCount: 0,
    voted: false,
    following: false,
  };
  return {
    posts: [
      {
        ...example,
        id: 'demo-mushenee',
        title: 'Mushenee',
        body: 'I would like Mushenee to be a future feature in Samiati: a place to connect with other speakers and have community conversations in our languages.',
        kind: 'feature',
        tag: 'other',
        updateType: 'new',
        status: 'gathering-interest',
      },
      {
        ...example,
        id: 'demo-mobile-label',
        title: 'Long language names wrap on small screens',
        body: 'On a narrow phone the language picker could give longer names more room.',
        kind: 'bug',
        tag: 'mobile',
        tone: 'urgent',
        updateType: 'fixed',
        status: 'investigating',
      },
    ],
    comments: [],
    events: [
      {
        id: 'demo-event-1',
        postId: 'demo-mushenee',
        kind: 'status_changed',
        actor: 'Samiati team',
        team: true,
        fromValue: 'open',
        toValue: 'gathering-interest',
        note: 'Tracking community interest before scoping the Mushenee social beta.',
        createdAt: Date.UTC(2026, 9, 2),
      },
      {
        id: 'demo-event-2',
        postId: 'demo-mobile-label',
        kind: 'status_changed',
        actor: 'Samiati team',
        team: true,
        fromValue: 'open',
        toValue: 'investigating',
        createdAt: Date.UTC(2026, 9, 3),
      },
    ],
    changelog: [
      {
        id: 'demo-changelog-portal',
        title: 'Revamped Feedback Portal & Roadmap Timeline',
        body: 'Browse requests on the public board, track progress from Gathering interest to Completed in one unified timeline, attach screenshots to bug reports, and follow discussions for status updates.',
        category: 'new',
        stage: 'completed',
        version: 'v1.4',
        author: 'Samiati team',
        publishedAt: Date.UTC(2026, 9, 10),
        linkedPostIds: ['demo-mushenee'],
      },
      {
        id: 'demo-changelog-maktaba',
        title: 'Maktaba African Languages Library',
        body: 'Explore curated African language resources, datasets, and cultural notes right inside Samiati.',
        category: 'improved',
        stage: 'completed',
        version: 'v1.3',
        author: 'Samiati team',
        publishedAt: Date.UTC(2026, 8, 24),
        linkedPostIds: [],
      },
    ],
    notifications: [],
  };
}

function findPost(board: DemoBoardState, postId: string) {
  const post = board.posts.find((item) => item.id === postId);
  if (!post) throw new Error('This feedback is unavailable.');
  if (post.mergedInto) throw new Error('Open the linked request to participate.');
  return post;
}

function findComment(board: DemoBoardState, postId: string, commentId: string) {
  const comment = board.comments.find((item) => item.postId === postId && item.id === commentId);
  if (!comment || comment.hidden) throw new Error('This comment is unavailable.');
  return comment;
}

function resolveDemoAttachments(ids: string[] | undefined): FeedbackAttachment[] | undefined {
  if (!ids?.length) return undefined;
  const resolved = ids
    .map((attachmentId) => {
      const url = demoAttachmentPreviews.get(attachmentId);
      return url ? { id: attachmentId, url } : null;
    })
    .filter((item): item is FeedbackAttachment => item !== null);
  return resolved.length ? resolved : undefined;
}

function apply(board: DemoBoardState, action: Operation, createdAt: number) {
  if (action.type === 'create') {
    const attachments = resolveDemoAttachments(action.draft.attachmentIds);
    board.posts.push({
      title: action.draft.title,
      body: action.draft.body,
      kind: action.draft.kind,
      ...(action.draft.tag ? { tag: action.draft.tag } : {}),
      ...(action.draft.tone ? { tone: action.draft.tone } : {}),
      ...(action.draft.updateType ? { updateType: action.draft.updateType } : {}),
      ...(action.draft.contextRoute ? { contextRoute: action.draft.contextRoute } : {}),
      ...(attachments
        ? { attachments, attachmentCount: attachments.length }
        : action.draft.attachmentIds?.length
          ? { attachmentCount: action.draft.attachmentIds.length }
          : {}),
      id: action.postId,
      author: LOCAL_AUTHOR,
      team: true,
      createdAt,
      status: 'open',
      votes: 1,
      voted: true,
      commentCount: 0,
      following: true,
      canEdit: true,
    });
    return;
  }

  if (action.type === 'markNotificationsRead') {
    for (const item of board.notifications) item.isRead = true;
    return;
  }

  if (action.type === 'createChangelog') {
    board.changelog.unshift({
      id: action.entryId,
      title: action.draft.title,
      body: action.draft.body,
      ...(action.draft.category ? { category: action.draft.category } : {}),
      stage: action.draft.stage ?? 'completed',
      ...(action.draft.version ? { version: action.draft.version } : {}),
      author: LOCAL_AUTHOR,
      publishedAt: createdAt,
      ...(action.draft.coverImageId ? { coverImageId: action.draft.coverImageId } : {}),
      linkedPostIds: action.draft.linkedPostIds ?? [],
    });
    return;
  }

  if (action.type === 'updateChangelog') {
    const entry = board.changelog.find((item) => item.id === action.entryId);
    if (!entry) throw new Error('Roadmap update not found.');
    entry.title = action.draft.title;
    entry.body = action.draft.body;
    if (action.draft.category !== undefined) entry.category = action.draft.category;
    if (action.draft.stage !== undefined) entry.stage = action.draft.stage;
    entry.version = action.draft.version;
    entry.linkedPostIds = action.draft.linkedPostIds ?? [];
    if (action.draft.coverImageId) entry.coverImageId = action.draft.coverImageId;
    entry.updatedAt = createdAt;
    return;
  }

  if (action.type === 'deleteChangelog') {
    board.changelog = board.changelog.filter((item) => item.id !== action.entryId);
    return;
  }

  if (action.type === 'deletePost') {
    board.posts = board.posts.filter(
      (item) => item.id !== action.postId && item.mergedInto !== action.postId
    );
    board.comments = board.comments.filter((item) => item.postId !== action.postId);
    board.events = board.events.filter((item) => item.postId !== action.postId);
    return;
  }

  const post = findPost(board, action.postId);
  switch (action.type) {
    case 'updatePost': {
      const prevKind = post.kind;
      const prevTag = post.tag;
      post.title = action.title;
      post.body = action.body;
      if (action.kind) post.kind = action.kind;
      if (action.tag !== undefined) post.tag = action.tag === null ? undefined : action.tag;
      if (action.updateType !== undefined) {
        post.updateType = action.updateType === null ? undefined : action.updateType;
      }
      post.updatedAt = createdAt;
      if (post.kind !== prevKind || post.tag !== prevTag) {
        board.events.push({
          id: `demo-ev-${createdAt}`,
          postId: post.id,
          kind: 'category_changed',
          actor: LOCAL_AUTHOR,
          team: true,
          fromValue: [FEEDBACK_KINDS[prevKind], prevTag ? FEEDBACK_TAGS[prevTag] : null]
            .filter(Boolean)
            .join(' · '),
          toValue: [FEEDBACK_KINDS[post.kind], post.tag ? FEEDBACK_TAGS[post.tag] : null]
            .filter(Boolean)
            .join(' · '),
          createdAt,
        });
      }
      break;
    }
    case 'vote': {
      const target = action.commentId ? findComment(board, post.id, action.commentId) : post;
      target.votes += Number(action.active) - Number(target.voted);
      target.voted = action.active;
      break;
    }
    case 'follow':
      post.following = action.active;
      break;
    case 'reply': {
      if (action.parentId) findComment(board, post.id, action.parentId);
      const isInternal = Boolean(action.internal);
      board.comments.push({
        id: action.commentId,
        postId: post.id,
        parentId: action.parentId,
        body: action.body,
        author: LOCAL_AUTHOR,
        team: true,
        createdAt,
        votes: 0,
        voted: false,
        pinned: false,
        hidden: false,
        canEdit: true,
        ...(isInternal ? { internal: true } : {}),
      });
      if (!isInternal) {
        post.following = true;
        post.commentCount++;
      }
      break;
    }
    case 'editComment': {
      const comment = findComment(board, post.id, action.commentId);
      comment.body = action.body;
      comment.editedAt = createdAt;
      break;
    }
    case 'deleteComment': {
      const comment = findComment(board, post.id, action.commentId);
      Object.assign(comment, {
        hidden: true,
        author: 'Removed',
        body: '',
        team: false,
        voted: false,
        votes: 0,
        pinned: false,
        canEdit: false,
      });
      if (!comment.internal) post.commentCount = Math.max(0, post.commentCount - 1);
      break;
    }
    case 'status': {
      const previous = post.status;
      post.status = action.status;
      post.updatedAt = createdAt;
      if (previous !== action.status || action.note) {
        board.events.push({
          id: `demo-ev-${createdAt}`,
          postId: post.id,
          kind: 'status_changed',
          actor: LOCAL_AUTHOR,
          team: true,
          fromValue: previous,
          toValue: action.status,
          ...(action.note ? { note: action.note } : {}),
          createdAt,
        });
        if (post.following) {
          board.notifications.unshift({
            id: `demo-notif-${createdAt}`,
            postId: post.id,
            title: `Feedback marked ${FEEDBACK_STATUSES[action.status]}`,
            message: `"${post.title}" moved from ${FEEDBACK_STATUSES[previous]} to ${FEEDBACK_STATUSES[action.status]}.`,
            time: createdAt,
            isRead: false,
          });
        }
      }
      break;
    }
    case 'pin': {
      const comment = findComment(board, post.id, action.commentId);
      if (comment.internal) throw new Error('Internal notes cannot be pinned publicly.');
      comment.pinned = action.active;
      break;
    }
    case 'merge': {
      if (action.intoId === post.id) throw new Error('Choose a different request.');
      const target = findPost(board, action.intoId);
      target.votes += post.votes - Number(post.voted && target.voted);
      target.voted ||= post.voted;
      target.following ||= post.following;
      target.commentCount += post.commentCount;
      for (const comment of board.comments)
        if (comment.postId === post.id) comment.postId = target.id;
      for (const alias of board.posts)
        if (alias.mergedInto === post.id) alias.mergedInto = target.id;
      board.events.push({
        id: `demo-ev-${createdAt}`,
        postId: target.id,
        kind: 'merged',
        actor: LOCAL_AUTHOR,
        team: true,
        fromValue: post.title,
        toValue: target.title,
        createdAt,
      });
      Object.assign(post, {
        mergedInto: target.id,
        votes: 0,
        voted: false,
        following: false,
        commentCount: 0,
      });
      break;
    }
    case 'hide':
      if (action.commentId) {
        const comment = findComment(board, post.id, action.commentId);
        Object.assign(comment, {
          hidden: true,
          author: 'Removed',
          body: '',
          team: false,
          voted: false,
          votes: 0,
          pinned: false,
        });
        if (!comment.internal) post.commentCount = Math.max(0, post.commentCount - 1);
      } else {
        board.posts = board.posts.filter(
          (item) => item.id !== post.id && item.mergedInto !== post.id
        );
        board.comments = board.comments.filter((item) => item.postId !== post.id);
        board.events = board.events.filter((item) => item.postId !== post.id);
      }
  }
}

function readEntries(): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  const storage = window.localStorage;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    const value = storage.getItem(key);
    if (value !== null) entries.push([key.slice(PREFIX.length), value]);
  }
  return entries.sort(([a], [b]) => a.localeCompare(b));
}

export function getDemoFeedbackSnapshot() {
  try {
    return JSON.stringify(readEntries());
  } catch {
    return '[]';
  }
}

export function subscribeDemoFeedback(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(PREFIX)) notify();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGE_EVENT, notify);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGE_EVENT, notify);
  };
}

function replay(entries: Array<[string, string]>) {
  const board = startingBoard();
  let lastTime = 0;
  for (const [key, value] of entries) {
    const createdAt = Number(key.split(':', 1)[0]);
    if (!Number.isSafeInteger(createdAt) || createdAt <= 0) continue;
    try {
      const parsed = operation.safeParse(JSON.parse(value));
      if (!parsed.success) continue;
      apply(board, parsed.data, createdAt);
      lastTime = Math.max(lastTime, createdAt);
    } catch {
      // An outdated or malformed local entry cannot prevent the rest of the board loading.
    }
  }
  return { board, lastTime };
}

export function readDemoBoard(snapshot: string): DemoBoardState {
  return replay(JSON.parse(snapshot)).board;
}

function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return 'demo-' + Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

async function save(input: Operation) {
  const parsed = operation.safeParse(input);
  if (!parsed.success) throw new Error('Check the feedback fields and their character limits.');
  const write = () => {
    let state;
    try {
      state = replay(readEntries());
    } catch {
      throw new Error('Allow browser storage to save demo feedback.');
    }
    const time = Math.max(Date.now(), state.lastTime + 1);
    apply(state.board, parsed.data, time);
    try {
      window.localStorage.setItem(
        PREFIX + String(time).padStart(16, '0') + ':' + newId(),
        JSON.stringify(parsed.data)
      );
    } catch {
      throw new Error('Demo feedback could not be saved on this device.');
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  if (navigator.locks) await navigator.locks.request(PREFIX, write);
  else write();
}

export async function uploadDemoAttachment(file: File): Promise<FeedbackAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.size > FEEDBACK_LIMITS.maxAttachmentBytes) {
    throw new Error('Images must be 5 MB or smaller.');
  }
  const attachmentId = newId();
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
  demoAttachmentPreviews.set(attachmentId, url);
  return { id: attachmentId, url };
}

export const demoFeedbackActions: DemoActions = {
  async create(draftInput) {
    const postId = newId();
    await save({ type: 'create', postId, draft: draftInput });
    return postId;
  },
  updatePost: (postId, patch: FeedbackPostUpdate) => save({ type: 'updatePost', postId, ...patch }),
  deletePost: (postId) => save({ type: 'deletePost', postId }),
  reply: (postId, body, parentId, internal) =>
    save({ type: 'reply', postId, body, parentId, internal, commentId: newId() }),
  editComment: (postId, commentId, body) => save({ type: 'editComment', postId, commentId, body }),
  deleteComment: (postId, commentId) => save({ type: 'deleteComment', postId, commentId }),
  vote: (postId, active, commentId) => save({ type: 'vote', postId, active, commentId }),
  follow: (postId, active) => save({ type: 'follow', postId, active }),
  setStatus: (postId, status, note) => save({ type: 'status', postId, status, note }),
  pin: (postId, commentId, active) => save({ type: 'pin', postId, commentId, active }),
  merge: (postId, intoId) => save({ type: 'merge', postId, intoId }),
  hide: (postId, commentId) => save({ type: 'hide', postId, commentId }),
  markNotificationsRead: () => save({ type: 'markNotificationsRead' }),
  async createChangelog(changelogDraft: ChangelogDraft) {
    const entryId = newId();
    await save({ type: 'createChangelog', entryId, draft: changelogDraft });
    return entryId;
  },
  updateChangelog: (entryId, changelogDraft: ChangelogDraft) =>
    save({ type: 'updateChangelog', entryId, draft: changelogDraft }),
  deleteChangelog: (entryId) => save({ type: 'deleteChangelog', entryId }),
};

export function selectDemoPosts(posts: FeedbackPost[], filters: FeedbackFilters) {
  const words = (filters.search ?? '')
    .slice(0, FEEDBACK_LIMITS.search)
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const scores = posts
    .filter(
      (post) =>
        !post.mergedInto &&
        (!filters.kind || post.kind === filters.kind) &&
        (!filters.tag || post.tag === filters.tag) &&
        (!filters.status || post.status === filters.status) &&
        (!filters.updateType || post.updateType === filters.updateType) &&
        (!filters.following || post.following)
    )
    .map((post) => {
      const title = post.title.toLowerCase();
      const body = post.body.toLowerCase();
      const relevance = words.map((word) =>
        title.includes(word) ? 2 : Number(body.includes(word))
      );
      const rank =
        filters.sort === 'top'
          ? post.votes
          : filters.sort === 'new'
            ? post.createdAt
            : post.createdAt + 86_400_000 * Math.log2(1 + post.votes + post.commentCount * 2);
      return {
        post,
        matches: relevance.every(Boolean),
        score: relevance.reduce((sum, n) => sum + n, 0),
        rank,
      };
    });
  return scores
    .filter((item) => item.matches)
    .sort((a, b) => b.score - a.score || b.rank - a.rank || b.post.createdAt - a.post.createdAt)
    .map((item) => item.post);
}

export function selectDemoSummary(board: DemoBoardState): FeedbackBoardSummary {
  const activePosts = board.posts.filter((post) => !post.mergedInto);
  const byKind: Record<FeedbackKind, number> = { feature: 0, bug: 0 };
  const byStatus: Record<FeedbackStatus, number> = {
    open: 0,
    'gathering-interest': 0,
    investigating: 0,
    planned: 0,
    'in-progress': 0,
    completed: 0,
    declined: 0,
  };
  const byTag: Record<FeedbackTag, number> = {
    chat: 0,
    languages: 0,
    accessibility: 0,
    mobile: 0,
    account: 0,
    other: 0,
  };
  const byUpdateType: Record<FeedbackUpdateType, number> = {
    new: 0,
    improved: 0,
    fixed: 0,
  };
  for (const post of activePosts) {
    byKind[post.kind]++;
    byStatus[post.status]++;
    if (post.tag) byTag[post.tag]++;
    if (post.updateType) byUpdateType[post.updateType]++;
  }
  return {
    total: activePosts.length,
    byKind,
    byStatus,
    byTag,
    byUpdateType,
    changelogCount: board.changelog.length,
  };
}

export function selectDemoRoadmap(
  posts: FeedbackPost[],
  filters: Pick<FeedbackFilters, 'kind' | 'tag' | 'search'>
): FeedbackRoadmapColumn[] {
  const filtered = selectDemoPosts(posts, {
    sort: 'top',
    kind: filters.kind,
    tag: filters.tag,
    search: filters.search,
  });
  return ROADMAP_STATUSES.map((status) => ({
    status,
    posts: filtered.filter((post) => post.status === status),
  }));
}

export function searchDemoPosts(
  posts: FeedbackPost[],
  query: string,
  kind?: FeedbackKind
): FeedbackDuplicateCandidate[] {
  if (query.trim().length < 2) return [];
  return selectDemoPosts(posts, { sort: 'top', kind, search: query })
    .slice(0, 6)
    .map((post) => ({
      id: post.id,
      title: post.title,
      kind: post.kind,
      status: post.status,
      votes: post.votes,
      commentCount: post.commentCount,
      voted: post.voted,
    }));
}

export function resolveDemoChangelog(
  board: DemoBoardState,
  category?: ChangelogCategory,
  stage?: FeedbackStatus
): ChangelogEntry[] {
  const postsById = new Map(board.posts.map((post) => [post.id, post]));
  return board.changelog
    .filter(
      (entry) => (!category || entry.category === category) && (!stage || entry.stage === stage)
    )
    .map((entry) => ({
      id: entry.id,
      title: entry.title,
      body: entry.body,
      ...(entry.category ? { category: entry.category } : {}),
      stage: entry.stage,
      ...(entry.version ? { version: entry.version } : {}),
      author: entry.author,
      publishedAt: entry.publishedAt,
      ...(entry.updatedAt ? { updatedAt: entry.updatedAt } : {}),
      ...(entry.coverImageId && demoAttachmentPreviews.get(entry.coverImageId)
        ? { coverImageUrl: demoAttachmentPreviews.get(entry.coverImageId) }
        : {}),
      linkedPosts: entry.linkedPostIds
        .map((linkedId) => postsById.get(linkedId))
        .filter((post): post is FeedbackPost => Boolean(post && !post.mergedInto))
        .map((post) => ({
          id: post.id,
          title: post.title,
          kind: post.kind,
          status: post.status,
          votes: post.votes,
        })),
    }));
}
