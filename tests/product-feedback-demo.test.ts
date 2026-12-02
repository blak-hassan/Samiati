// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {
  demoFeedbackActions as actions,
  getDemoFeedbackSnapshot,
  readDemoBoard,
  selectDemoPosts,
  subscribeDemoFeedback,
} from '../src/lib/demoProductFeedback';

const board = () => readDemoBoard(getDemoFeedbackSnapshot());
const create = (title: string) =>
  actions.create({ title, kind: 'feature', body: 'Feature description' });

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

it('keeps independent local requests and reflects local and cross-tab changes', async () => {
  const network = vi.spyOn(globalThis, 'fetch');
  const notify = vi.fn();
  const unsubscribe = subscribeDemoFeedback(notify);
  try {
    const [a, b] = await Promise.all([create(' Eye contrast '), create('Language picker')]);
    expect(a).not.toBe(b);
    expect(board().posts.find((post) => post.id === a)).toMatchObject({
      title: 'Eye contrast',
      following: true,
      voted: true,
      votes: 1,
    });
    expect(board().posts.some((post) => post.id === b)).toBe(true);
    expect(notify).toHaveBeenCalledTimes(2);
    const key = window.localStorage.key(0)!;
    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }));
    expect(notify).toHaveBeenCalledTimes(2);
    window.localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent('storage', { key }));
    expect(notify).toHaveBeenCalledTimes(3);
    expect(board().posts.filter((post) => [a, b].includes(post.id))).toHaveLength(1);
    expect(network).not.toHaveBeenCalled();
  } finally {
    unsubscribe();
  }
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  expect(notify).toHaveBeenCalledTimes(3);
});

it('merges duplicate votes, followers and reply threads and keeps a link at the old ID', async () => {
  const source = await create('Original request');
  const target = await create('Canonical request');
  await actions.vote(source, true);
  await actions.follow(target, false);
  await actions.reply(source, 'First comment');
  const parent = board().comments[0].id;
  await actions.reply(source, 'Reply', parent);
  await actions.vote(source, true, parent);
  await actions.pin(source, parent, true);
  await actions.merge(source, target);

  const saved = board();
  expect(saved.posts.find((post) => post.id === source)?.mergedInto).toBe(target);
  expect(saved.posts.find((post) => post.id === target)).toMatchObject({
    votes: 1,
    following: true,
    commentCount: 2,
  });
  expect(saved.comments).toEqual([
    expect.objectContaining({ postId: target, id: parent, pinned: true, votes: 1 }),
    expect.objectContaining({ postId: target, parentId: parent }),
  ]);
  await expect(actions.vote(source, false)).rejects.toThrow();
  expect(
    selectDemoPosts(saved.posts, { sort: 'top', following: true }).map((post) => post.id)
  ).toEqual([target]);
  await actions.hide(target, parent);
  expect(board().comments[0]).toMatchObject({
    hidden: true,
    author: 'Removed',
    body: '',
    voted: false,
    pinned: false,
    votes: 0,
  });
  await expect(actions.reply(target, 'Another', parent)).rejects.toThrow();
  await actions.hide(target);
  expect(board().posts.map((post) => post.id)).not.toContain(target);
});

it('applies category, status, tag and search filters and allows voting and unfollowing', async () => {
  const postId = await actions.create({
    title: 'Offline dictionaries',
    body: 'Browse words',
    kind: 'feature',
    tag: 'languages',
  });
  await actions.setStatus(postId, 'planned');
  await actions.vote(postId, false);
  await actions.vote(postId, false);
  await actions.follow(postId, false);
  const filtered = selectDemoPosts(board().posts, {
    sort: 'new',
    kind: 'feature',
    status: 'planned',
    tag: 'languages',
    search: 'OFFLINE words',
  });
  expect(filtered).toHaveLength(1);
  expect(filtered[0]).toMatchObject({ id: postId, votes: 0, voted: false, following: false });
  expect(selectDemoPosts(board().posts, { sort: 'trending', following: true })).toHaveLength(0);
});

it('rejects invalid content, mismatched comments, and writes the browser cannot save', async () => {
  await expect(create('   ')).rejects.toThrow();
  await expect(create('x'.repeat(121))).rejects.toThrow();
  await expect(actions.follow('missing', true)).rejects.toThrow();
  expect(window.localStorage.length).toBe(0);
  const first = await create('First');
  const second = await create('Second');
  await actions.reply(first, 'A comment');
  const comment = board().comments[0].id;
  await expect(actions.pin(second, comment, true)).rejects.toThrow();
  await expect(actions.merge(first, first)).rejects.toThrow();
  const before = getDemoFeedbackSnapshot();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Quota exceeded');
  });
  await expect(create('No room')).rejects.toThrow('could not be saved');
  expect(getDemoFeedbackSnapshot()).toBe(before);
});

it('loads valid requests in the presence of malformed browser records', async () => {
  const post = await create('Saved on this device');
  const key = window.localStorage.key(0)!;
  window.localStorage.setItem(key + '-broken', 'invalid data');
  window.localStorage.setItem(key + '-unknown', '{"type":"unsupported"}');
  expect(board().posts.find((item) => item.id === post)?.title).toBe('Saved on this device');
});
