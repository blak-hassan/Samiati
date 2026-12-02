import { z } from 'zod';
import {
  FEEDBACK_KINDS,
  FEEDBACK_LIMITS,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  type FeedbackBoardData,
  type FeedbackComment,
  type FeedbackFilters,
  type FeedbackKind,
  type FeedbackPost,
  type FeedbackStatus,
  type FeedbackTag,
} from './productFeedback';

// A separate entry per action lets independent tabs add feedback without overwriting one another.
const PREFIX = 'samiati:demo:product-feedback:v1:';
const CHANGE_EVENT = 'samiati-demo-feedback-change';
const LOCAL_AUTHOR = 'Demo moderator';
const id = z.string().min(1).max(128);
const text = (limit: number) => z.string().trim().min(1).max(limit);
const draft = z.object({
  title: text(FEEDBACK_LIMITS.title),
  body: text(FEEDBACK_LIMITS.body),
  kind: z.enum(Object.keys(FEEDBACK_KINDS) as FeedbackKind[]),
  tag: z.enum(Object.keys(FEEDBACK_TAGS) as FeedbackTag[]).optional(),
});
const operation = z.discriminatedUnion('type', [
  z.object({ type: z.literal('create'), postId: id, draft }),
  z.object({
    type: z.literal('reply'),
    postId: id,
    commentId: id,
    body: text(FEEDBACK_LIMITS.comment),
    parentId: id.optional(),
  }),
  z.object({ type: z.literal('vote'), postId: id, active: z.boolean(), commentId: id.optional() }),
  z.object({ type: z.literal('follow'), postId: id, active: z.boolean() }),
  z.object({
    type: z.literal('status'),
    postId: id,
    status: z.enum(Object.keys(FEEDBACK_STATUSES) as FeedbackStatus[]),
  }),
  z.object({ type: z.literal('pin'), postId: id, commentId: id, active: z.boolean() }),
  z.object({ type: z.literal('merge'), postId: id, intoId: id }),
  z.object({ type: z.literal('hide'), postId: id, commentId: id.optional() }),
]);
type Operation = z.infer<typeof operation>;
type DemoActions = Pick<
  FeedbackBoardData,
  'create' | 'reply' | 'vote' | 'follow' | 'setStatus' | 'pin' | 'merge' | 'hide'
>;
interface Board {
  posts: FeedbackPost[];
  comments: FeedbackComment[];
}

function startingBoard(): Board {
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
        id: 'demo-language-preview',
        title: 'Preview a language before adding it',
        body: 'A short sample phrase would help me choose a language for my profile.',
        kind: 'feature',
        tag: 'languages',
        status: 'planned',
      },
      {
        ...example,
        id: 'demo-mobile-label',
        title: 'Long language names wrap on small screens',
        body: 'On a narrow phone the language picker could give longer names more room.',
        kind: 'bug',
        tag: 'mobile',
        status: 'investigating',
      },
    ],
    comments: [],
  };
}

function findPost(board: Board, postId: string) {
  const post = board.posts.find((item) => item.id === postId);
  if (!post) throw new Error('This feedback is unavailable.');
  if (post.mergedInto) throw new Error('Open the linked request to participate.');
  return post;
}

function findComment(board: Board, postId: string, commentId: string) {
  const comment = board.comments.find((item) => item.postId === postId && item.id === commentId);
  if (!comment || comment.hidden) throw new Error('This comment is unavailable.');
  return comment;
}

function apply(board: Board, action: Operation, createdAt: number) {
  if (action.type === 'create') {
    board.posts.push({
      ...action.draft,
      id: action.postId,
      author: LOCAL_AUTHOR,
      team: true,
      createdAt,
      status: 'open',
      votes: 1,
      voted: true,
      commentCount: 0,
      following: true,
    });
    return;
  }
  const post = findPost(board, action.postId);
  switch (action.type) {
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
      });
      post.following = true;
      post.commentCount++;
      break;
    }
    case 'status':
      post.status = action.status;
      break;
    case 'pin':
      findComment(board, post.id, action.commentId).pinned = action.active;
      break;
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
        post.commentCount--;
      } else {
        board.posts = board.posts.filter(
          (item) => item.id !== post.id && item.mergedInto !== post.id
        );
        board.comments = board.comments.filter((item) => item.postId !== post.id);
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

export function readDemoBoard(snapshot: string): Board {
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

export const demoFeedbackActions: DemoActions = {
  async create(draft) {
    const postId = newId();
    await save({ type: 'create', postId, draft });
    return postId;
  },
  reply: (postId, body, parentId) =>
    save({ type: 'reply', postId, body, parentId, commentId: newId() }),
  vote: (postId, active, commentId) => save({ type: 'vote', postId, active, commentId }),
  follow: (postId, active) => save({ type: 'follow', postId, active }),
  setStatus: (postId, status) => save({ type: 'status', postId, status }),
  pin: (postId, commentId, active) => save({ type: 'pin', postId, commentId, active }),
  merge: (postId, intoId) => save({ type: 'merge', postId, intoId }),
  hide: (postId, commentId) => save({ type: 'hide', postId, commentId }),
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
