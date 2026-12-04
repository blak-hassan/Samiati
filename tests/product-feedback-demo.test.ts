// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {
  demoFeedbackActions as actions,
  getDemoFeedbackSnapshot,
  readDemoBoard,
  resolveDemoChangelog,
  searchDemoPosts,
  selectDemoPosts,
  selectDemoRoadmap,
  selectDemoSummary,
  subscribeDemoFeedback,
} from '../src/lib/demoProductFeedback';

const board = () => readDemoBoard(getDemoFeedbackSnapshot());
const create = (title: string) =>
  actions.create({ title, kind: 'feature', body: 'Feature description' });

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

it('includes Mushenee as an ordinary member feature request with voting and discussion', async () => {
  const postId = 'demo-mushenee';
  expect(board().posts[0]).toMatchObject({
    id: postId,
    title: 'Mushenee',
    kind: 'feature',
    tag: 'other',
    status: 'gathering-interest',
    author: 'Demo member',
    team: false,
    votes: 1,
    voted: false,
    following: false,
  });
  expect(
    selectDemoPosts(board().posts, { sort: 'trending', kind: 'feature', search: 'Mushenee' }).map(
      (post) => post.id
    )
  ).toEqual([postId]);
  expect(
    selectDemoPosts(board().posts, { sort: 'new', kind: 'bug' }).map((post) => post.id)
  ).not.toContain(postId);

  await actions.vote(postId, true);
  await actions.vote(postId, true);
  await actions.follow(postId, true);
  await actions.reply(postId, 'I would like to connect with other speakers here.');
  const saved = board();
  expect(saved.posts.find((post) => post.id === postId)).toMatchObject({
    author: 'Demo member',
    team: false,
    votes: 2,
    voted: true,
    following: true,
    commentCount: 1,
  });
  expect(saved.comments).toEqual([
    expect.objectContaining({ postId, body: 'I would like to connect with other speakers here.' }),
  ]);
  const newer = await create('Offline dictionary downloads');
  expect(selectDemoPosts(board().posts, { sort: 'new' })[0].id).toBe(newer);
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

it('supports editing, internal notes, Kanban roadmap, duplicate search, notifications, and changelog in demo mode', async () => {
  const postId = await create('Voice search shortcuts');
  await actions.updatePost!(postId, {
    title: 'Keyboard & voice shortcuts',
    body: 'Press / to search languages.',
    kind: 'feature',
    tag: 'accessibility',
  });
  await actions.setStatus(postId, 'planned', 'Queued for next sprint.');
  await actions.reply(postId, 'Internal sprint note', undefined, true);
  const publicReplyId = await actions.reply(postId, 'Public answer');
  expect(publicReplyId).toBeUndefined();

  const current = board();
  expect(current.posts.find((p) => p.id === postId)).toMatchObject({
    title: 'Keyboard & voice shortcuts',
    status: 'planned',
    commentCount: 1,
  });
  expect(current.notifications.some((n) => n.postId === postId && !n.isRead)).toBe(true);
  await actions.markNotificationsRead!();
  expect(board().notifications.every((n) => n.isRead)).toBe(true);

  const summary = selectDemoSummary(board());
  expect(summary.byStatus.planned).toBe(1);
  expect(summary.changelogCount).toBeGreaterThanOrEqual(2);

  const roadmap = selectDemoRoadmap(board().posts, {});
  expect(roadmap.find((c) => c.status === 'planned')?.posts.map((p) => p.id)).toEqual([postId]);
  expect(searchDemoPosts(board().posts, 'voice shortcuts').map((d) => d.id)).toEqual([postId]);

  const entryId = await actions.createChangelog!({
    title: 'Shortcuts release',
    body: 'Added keyboard shortcuts.',
    stage: 'in-progress',
    version: 'v1.6',
    linkedPostIds: [postId],
  });
  const releases = resolveDemoChangelog(board(), undefined, 'in-progress');
  expect(releases[0]).toMatchObject({ id: entryId, version: 'v1.6', stage: 'in-progress' });
  expect(releases[0].linkedPosts.map((p) => p.id)).toEqual([postId]);

  await actions.updatePost!(postId, {
    title: 'Keyboard & voice shortcuts',
    body: 'Press / to search languages.',
    updateType: 'improved',
  });
  expect(
    selectDemoPosts(board().posts, { sort: 'new', updateType: 'improved' }).map((p) => p.id)
  ).toEqual([postId]);

  await actions.deleteChangelog!(entryId);
  expect(resolveDemoChangelog(board()).some((e) => e.id === entryId)).toBe(false);
});
