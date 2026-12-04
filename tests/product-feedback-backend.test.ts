// @vitest-environment node
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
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

  it('powers summary, Kanban roadmap, duplicate suggestions, pinned responses, and following index', async () => {
    const { t, member, other, admin } = await setup();
    await expect(
      member.mutation(board.create, {
        title: 'Unauthorized label attempt',
        body: 'Members should not assign Fixed directly.',
        kind: 'bug',
        updateType: 'fixed',
      })
    ).rejects.toThrow('team');

    const first = await member.mutation(board.create, {
      title: 'Offline Swahili voice pack',
      body: 'Download audio phrases for travel.',
      kind: 'feature',
      tag: 'languages',
    });
    const second = await other.mutation(board.create, {
      title: 'Voice input freezes on Android',
      body: 'Microphone icon stays stuck.',
      kind: 'bug',
      tag: 'mobile',
    });
    await expect(
      member.mutation(board.updatePost, {
        postId: first,
        title: 'Offline Swahili voice pack',
        body: 'Download audio phrases for travel.',
        updateType: 'new',
      })
    ).rejects.toThrow('team');
    await admin.mutation(board.updatePost, {
      postId: first,
      title: 'Offline Swahili voice pack',
      body: 'Download audio phrases for travel.',
      updateType: 'new',
    });
    await admin.mutation(board.updatePost, {
      postId: second,
      title: 'Voice input freezes on Android',
      body: 'Microphone icon stays stuck.',
      updateType: 'fixed',
    });
    await admin.mutation(board.setStatus, {
      postId: first,
      status: 'planned',
      note: 'Scheduled for next language release.',
    });
    await admin.mutation(board.setStatus, { postId: second, status: 'in-progress' });

    // Privacy-safe voters query excludes private-profile voter (`member` a) while keeping totalVotes accurate.
    await other.mutation(board.vote, { postId: first, active: true });
    const votersPreview = await t.query(board.voters, { postId: first });
    expect(votersPreview.totalVotes).toBe(2);
    expect(votersPreview.voters.map((v) => v.name)).toEqual(['@handle_b']);
    expect(JSON.stringify(votersPreview)).not.toMatch(/handle_a|@example|Private name/);

    const stats = await t.query(board.summary, {});
    expect(stats).toMatchObject({
      total: 2,
      byKind: { feature: 1, bug: 1 },
      byStatus: { planned: 1, 'in-progress': 1, open: 0 },
      byTag: { languages: 1, mobile: 1 },
      byUpdateType: { new: 1, improved: 0, fixed: 1 },
      changelogCount: 0,
    });

    const filteredByLabel = await member.query(board.list, {
      sort: 'new',
      updateType: 'fixed',
      paginationOpts: page,
    });
    expect(filteredByLabel.page.map((p) => p.id)).toEqual([second]);

    const columns = await member.query(board.roadmap, {});
    expect(columns.find((c) => c.status === 'planned')?.posts.map((p) => p.id)).toEqual([first]);
    expect(columns.find((c) => c.status === 'in-progress')?.posts.map((p) => p.id)).toEqual([
      second,
    ]);

    const duplicates = await member.query(board.suggestDuplicates, {
      query: 'Swahili voice',
      kind: 'feature',
    });
    expect(duplicates.map((d) => d.id)).toEqual([first]);
    expect(duplicates[0].voted).toBe(true);

    // Pinned official responses are fetched directly via dedicated index.
    const c1 = await other.mutation(board.reply, { postId: first, body: 'Regular comment.' });
    const c2 = await admin.mutation(board.reply, {
      postId: first,
      body: 'Official roadmap answer.',
    });
    await admin.mutation(board.pin, { postId: first, commentId: c2, active: true });
    const pinned = await t.query(board.pinnedComments, { postId: first });
    expect(pinned.map((c) => c.id)).toEqual([c2]);
    expect(pinned[0]).toMatchObject({ pinned: true, team: true });

    // Following query works directly via by_user index.
    await other.mutation(board.follow, { postId: second, active: false });
    const followed = await other.query(board.list, {
      sort: 'top',
      following: true,
      paginationOpts: { numItems: 1, cursor: null },
    });
    expect(followed.page.map((p) => p.id)).toEqual([first]);

    // Clean up unused variable warning
    expect(c1).toBeTruthy();
  });

  it('supports author edit/delete, team-only internal notes, activity timeline, notifications, attachments, and changelog', async () => {
    const { t, member, other, admin } = await setup();

    // Pause notifications for `other` to verify preferences are honored.
    await t.run(async (ctx) => {
      const otherUser = await ctx.db
        .query('users')
        .withIndex('by_clerkId', (q) => q.eq('clerkId', 'b'))
        .unique();
      if (otherUser) {
        await ctx.db.patch(otherUser._id, { notificationPreferences: { pauseAll: true } });
      }
    });

    // Upload a valid image attachment into Convex storage and attach on post creation.
    const uploadUrl = await member.mutation(board.generateUploadUrl, {});
    expect(typeof uploadUrl).toBe('string');
    const storageId = await t.run(async (ctx) =>
      ctx.storage.store(new Blob(['fake-png'], { type: 'image/png' }))
    );

    const postId = await member.mutation(board.create, {
      title: 'Dark mode contrast on cards',
      body: 'Make borders slightly clearer.',
      kind: 'feature',
      tag: 'accessibility',
      attachmentIds: [storageId],
      contextRoute: '/dashboard (1440x900)',
    });

    const created = await member.query(board.get, { postId });
    expect(created).toMatchObject({
      canEdit: true,
      attachmentCount: 1,
      contextRoute: '/dashboard (1440x900)',
    });
    expect(created?.attachments).toHaveLength(1);

    // Author can edit their own post; unrelated member cannot.
    await expect(
      other.mutation(board.updatePost, {
        postId,
        title: 'Hijacked',
        body: 'Nope',
      })
    ).rejects.toThrow('author');
    await member.mutation(board.updatePost, {
      postId,
      title: 'Dark mode card contrast',
      body: 'Make card borders slightly clearer.',
    });
    expect(await t.query(board.get, { postId })).toMatchObject({
      title: 'Dark mode card contrast',
    });

    // Admin re-categorizing logs a category_changed event.
    await admin.mutation(board.updatePost, {
      postId,
      title: 'Dark mode card contrast',
      body: 'Make card borders slightly clearer.',
      kind: 'bug',
      tag: 'accessibility',
    });

    // Both member and other follow the post.
    await other.mutation(board.follow, { postId, active: true });

    // Status change records timeline event and notifies unpaused followers (member), not paused (other).
    await admin.mutation(board.setStatus, {
      postId,
      status: 'completed',
      note: 'Shipped improved border contrast.',
    });
    const timeline = await t.query(board.events, { postId });
    expect(timeline.map((e) => e.kind)).toEqual(['category_changed', 'status_changed']);
    expect(timeline[1]).toMatchObject({
      fromValue: 'open',
      toValue: 'completed',
      note: 'Shipped improved border contrast.',
    });

    const memberNotifs = await member.query(board.notifications, {});
    expect(memberNotifs.unreadCount).toBe(1);
    expect(memberNotifs.items[0].title).toContain('Completed');
    expect((await other.query(board.notifications, {})).unreadCount).toBe(0);

    await member.mutation(board.markNotificationsRead, {});
    expect((await member.query(board.notifications, {})).unreadCount).toBe(0);

    // Internal team-only notes require admin, stay hidden from non-admins, and don't bump commentCount.
    await expect(
      member.mutation(board.reply, { postId, body: 'Sneaky internal', internal: true })
    ).rejects.toThrow('team');
    const noteId = await admin.mutation(board.reply, {
      postId,
      body: 'Internal QA verification passed.',
      internal: true,
    });
    await expect(
      admin.mutation(board.pin, { postId, commentId: noteId, active: true })
    ).rejects.toThrow('Internal notes');
    expect(await t.query(board.get, { postId })).toMatchObject({ commentCount: 0 });
    expect((await member.query(board.comments, { postId, paginationOpts: page })).page).toEqual([]);
    expect((await t.query(board.comments, { postId, paginationOpts: page })).page).toEqual([]);
    expect(
      (await admin.query(board.comments, { postId, paginationOpts: page })).page.map((c) => ({
        id: c.id,
        internal: c.internal,
      }))
    ).toEqual([{ id: noteId, internal: true }]);

    // Author can edit and delete their own comment.
    const commentId = await member.mutation(board.reply, { postId, body: 'Initial comment' });
    await expect(
      other.mutation(board.editComment, { postId, commentId, body: 'Other edit' })
    ).rejects.toThrow('author');
    await member.mutation(board.editComment, { postId, commentId, body: 'Edited comment' });
    expect(
      (await member.query(board.comments, { postId, paginationOpts: page })).page[0]
    ).toMatchObject({ body: 'Edited comment' });
    await member.mutation(board.deleteComment, { postId, commentId });
    expect(await t.query(board.get, { postId })).toMatchObject({ commentCount: 0 });

    // Changelog CRUD (admin-only) + linked feedback notification.
    await expect(
      member.mutation(board.createChangelog, {
        title: 'Unauthorized',
        body: 'No',
        category: 'new',
      })
    ).rejects.toThrow('team');

    const entryId = await admin.mutation(board.createChangelog, {
      title: 'Accessible Dark Mode Polish',
      body: 'Improved contrast on feedback cards.',
      category: 'improved',
      version: 'v1.5',
      linkedPostIds: [postId],
    });
    const releases = await t.query(board.changelog, { category: 'improved' });
    expect(releases).toHaveLength(1);
    expect(releases[0]).toMatchObject({
      id: entryId,
      version: 'v1.5',
      category: 'improved',
    });
    expect(releases[0].linkedPosts.map((p) => p.id)).toEqual([postId]);
    expect((await member.query(board.notifications, {})).unreadCount).toBe(1);

    await admin.mutation(board.updateChangelog, {
      entryId,
      title: 'Accessible Dark Mode Polish v2',
      body: 'Updated details.',
      category: 'fixed',
      version: 'v1.5.1',
      linkedPostIds: [postId],
    });
    expect((await t.query(board.changelog, { category: 'fixed' }))[0].title).toBe(
      'Accessible Dark Mode Polish v2'
    );
    await admin.mutation(board.deleteChangelog, { entryId });
    expect(await t.query(board.changelog, {})).toEqual([]);

    // Author can delete their own post.
    await member.mutation(board.deletePost, { postId });
    expect(await t.query(board.get, { postId })).toBeNull();
  });

  it('sends escaped Resend shipment emails only for opted-in followers when RESEND_API_KEY is configured', async () => {
    const { t } = await setup();
    vi.stubEnv('RESEND_API_KEY', 're_test_synthetic');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://samiati.ai');
    const fetchMock = vi.fn(async () => new Response('{"id":"email_1"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await t.action(internal.productFeedback.sendShipmentEmails, {
        recipients: ['a@example.org'],
        subject: 'Shipped on Samiati: Voice <pack>',
        heading: 'Request <Completed>',
        message: 'Your "Voice & Audio" request shipped.',
        postPath: '/feedback/post_1',
      });
      expect(result).toEqual({ sent: 1 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe('https://api.resend.com/emails');
      const payload = JSON.parse(String(init.body)) as { to: string[]; html: string };
      expect(payload.to).toEqual(['a@example.org']);
      expect(payload.html).toContain('Request &lt;Completed&gt;');
      expect(payload.html).toContain('https://samiati.ai/feedback/post_1');
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
