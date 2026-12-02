// @vitest-environment node
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const board = api.productFeedback;
const page = { numItems: 30, cursor: null };
const draft = {
  title: 'Support Kiswahili speech',
  body: 'Read responses aloud.',
  kind: 'feature',
  tag: 'languages',
} as const;

async function setup() {
  const t = convexTest(schema, modules);
  for (const [subject, role] of [
    ['a', 'member'],
    ['b', 'member'],
    ['c', 'admin'],
    ['g', 'guest'],
  ] as const) {
    await t.run((ctx) =>
      ctx.db.insert('users', {
        clerkId: subject,
        name: 'Private name',
        email: `${subject}@example.org`,
        avatar: '',
        handle: `handle_${subject}`,
        isGuest: role === 'guest',
        role,
        profileVisible: subject !== 'a',
      })
    );
  }
  return {
    t,
    member: t.withIdentity({ subject: 'a' }),
    other: t.withIdentity({ subject: 'b' }),
    admin: t.withIdentity({ subject: 'c' }),
    guest: t.withIdentity({ subject: 'g' }),
  };
}

describe('product feedback', () => {
  it('uses account permissions for writes and projects private profiles safely on reads', async () => {
    const { t, member, admin, guest } = await setup();
    for (const client of [t, guest]) {
      expect(await client.query(board.viewer, {})).toEqual({ canPost: false, canManage: false });
      await expect(client.mutation(board.create, draft)).rejects.toThrow('Sign in');
    }
    expect(await admin.query(board.viewer, {})).toEqual({ canPost: true, canManage: true });
    await expect(member.mutation(board.create, { ...draft, title: '   ' })).rejects.toThrow(
      'Title'
    );
    const postId = await member.mutation(board.create, draft);
    expect(await member.query(board.get, { postId })).toMatchObject({
      votes: 1,
      voted: true,
      following: true,
    });
    const publicPost = await t.query(board.get, { postId });
    expect(publicPost).toMatchObject({
      author: 'Samiati member',
      team: false,
      voted: false,
      following: false,
    });
    expect(JSON.stringify(publicPost)).not.toMatch(
      /clerkId|handle_a|authorId|Private name|@example/
    );
    expect(await t.query(board.get, { postId: 'unknown' })).toBeNull();
    await expect(member.mutation(board.setStatus, { postId, status: 'planned' })).rejects.toThrow(
      'team'
    );
    await expect(member.mutation(board.hide, { postId })).rejects.toThrow('team');
  });

  it('searches body and filters topic, kind, following and status with stable paginated rankings', async () => {
    const { member, admin, other } = await setup();
    const first = await member.mutation(board.create, draft);
    const second = await other.mutation(board.create, {
      kind: 'bug',
      tag: 'mobile',
      title: 'Small screen',
      body: 'The keyboard covers the Send button.',
    });
    await admin.mutation(board.setStatus, { postId: first, status: 'planned' });
    await admin.mutation(board.vote, { postId: first, active: true });
    await admin.mutation(board.vote, { postId: first, active: true });
    for (const sort of ['trending', 'top'] as const) {
      const result = await member.query(board.list, {
        sort,
        paginationOpts: { numItems: 1, cursor: null },
      });
      expect(result.page[0]).toMatchObject({ id: first, votes: 2 });
      expect(
        (
          await member.query(board.list, {
            sort,
            paginationOpts: { numItems: 1, cursor: result.continueCursor },
          })
        ).page[0].id
      ).toBe(second);
    }
    const filtered = await admin.query(board.list, {
      sort: 'new',
      kind: 'feature',
      status: 'planned',
      tag: 'languages',
      paginationOpts: page,
    });
    expect(filtered.page.map((x) => x.id)).toEqual([first]);
    const search = await member.query(board.list, {
      sort: 'top',
      search: 'keyboard',
      tag: 'mobile',
      paginationOpts: page,
    });
    expect(search.page.map((x) => x.id)).toEqual([second]);
    await member.mutation(board.follow, { postId: second, active: true });
    await member.mutation(board.follow, { postId: first, active: false });
    expect(
      (
        await member.query(board.list, { sort: 'new', following: true, paginationOpts: page })
      ).page.map((x) => x.id)
    ).toEqual([second]);
  });

  it('keeps replies, votes, following and moderation scoped to the request and authenticated viewer', async () => {
    const { t, member, other, admin } = await setup();
    const postId = await member.mutation(board.create, draft);
    const second = await member.mutation(board.create, { ...draft, title: 'Another request' });
    const id = await admin.mutation(board.reply, { postId, body: 'We are investigating.' });
    const replyId = await other.mutation(board.reply, {
      postId,
      parentId: id,
      body: 'I can reproduce this.',
    });
    await expect(
      member.mutation(board.reply, { postId: second, parentId: id, body: 'Cross thread' })
    ).rejects.toThrow('unavailable');
    await expect(
      member.mutation(board.vote, { postId: second, commentId: id, active: true })
    ).rejects.toThrow('unavailable');
    await expect(
      member.mutation(board.pin, { postId, commentId: id, active: true })
    ).rejects.toThrow('team');
    await member.mutation(board.vote, { postId, commentId: id, active: true });
    await member.mutation(board.vote, { postId, commentId: id, active: true });
    await admin.mutation(board.pin, { postId, commentId: id, active: true });
    expect(
      (await member.query(board.comments, { postId, paginationOpts: page })).page[0]
    ).toMatchObject({
      id,
      team: true,
      pinned: true,
      votes: 1,
      voted: true,
      author: '@handle_c',
    });
    expect(await other.query(board.get, { postId })).toMatchObject({
      commentCount: 2,
      following: true,
    });
    await admin.mutation(board.hide, { postId, commentId: id });
    const comments = await member.query(board.comments, { postId, paginationOpts: page });
    expect(comments.page[0]).toMatchObject({
      body: '',
      author: 'Removed',
      hidden: true,
      pinned: false,
      team: false,
      voted: false,
    });
    expect(comments.page[1]).toMatchObject({ id: replyId, parentId: id });
    await expect(
      member.mutation(board.reply, { postId, parentId: id, body: 'Hidden parent' })
    ).rejects.toThrow('unavailable');
    expect(await t.query(board.get, { postId })).toMatchObject({ commentCount: 1 });
    await admin.mutation(board.hide, { postId });
    expect(await member.query(board.get, { postId })).toBeNull();
    expect((await t.query(board.comments, { postId, paginationOpts: page })).page).toEqual([]);
    expect(
      (await member.query(board.list, { sort: 'new', paginationOpts: page })).page.map((x) => x.id)
    ).toEqual([second]);
  });

  it('atomically merges duplicate voters and followers, retaining discussion, votes and the old link', async () => {
    const { t, other, member, admin } = await setup();
    const canonical = await member.mutation(board.create, draft);
    const duplicate = await member.mutation(board.create, draft);
    await other.mutation(board.vote, { postId: duplicate, active: true });
    const commentId = await other.mutation(board.reply, { postId: duplicate, body: 'Same here.' });
    await member.mutation(board.vote, { postId: duplicate, commentId, active: true });
    await expect(
      member.mutation(board.merge, { postId: duplicate, intoId: canonical })
    ).rejects.toThrow('team');
    await expect(
      admin.mutation(board.merge, { postId: canonical, intoId: canonical })
    ).rejects.toThrow('different');
    await admin.mutation(board.merge, { postId: duplicate, intoId: canonical });
    expect(await other.query(board.get, { postId: canonical })).toMatchObject({
      votes: 2,
      voted: true,
      following: true,
      commentCount: 1,
    });
    expect(await t.query(board.get, { postId: duplicate })).toMatchObject({
      mergedInto: canonical,
    });
    expect(
      (await member.query(board.comments, { postId: canonical, paginationOpts: page })).page[0]
    ).toMatchObject({ id: commentId, votes: 1, voted: true });
    await expect(
      other.mutation(board.reply, { postId: duplicate, body: 'Lost reply' })
    ).rejects.toThrow('unavailable');
    expect(
      (await t.query(board.list, { sort: 'top', paginationOpts: page })).page.map((x) => x.id)
    ).toEqual([canonical]);
    await other.mutation(board.vote, { postId: canonical, active: false });
    await other.mutation(board.vote, { postId: canonical, active: false });
    expect(await t.query(board.get, { postId: canonical })).toMatchObject({ votes: 1 });
  });
});
