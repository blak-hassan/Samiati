// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const exportReference = makeFunctionReference<'query', { expectedClerkId?: string }>(
  'users/mutations:exportUserData'
);
const deleteReference = makeFunctionReference<'mutation', Record<string, never>>(
  'users/mutations:deleteAccount'
);
const ownerSubject = 'account-boundary-owner';

async function seedUser(t: ReturnType<typeof convexTest>, clerkId = ownerSubject) {
  return t.run((ctx) =>
    ctx.db.insert('users', {
      name: 'Account Owner',
      handle: `owner-${clerkId}`,
      email: 'owner@example.test',
      avatar: '',
      bio: 'Private bio',
      isGuest: false,
      clerkId,
    })
  );
}

describe('account data boundary', () => {
  it('retains the authenticated owner-only query contract for older callers without the assertion', async () => {
    const t = convexTest(schema, modules);
    await seedUser(t);
    const otherId = await seedUser(t, 'other-owner');
    await t.run((ctx) =>
      ctx.db.insert('posts', {
        type: 'standard',
        authorId: otherId,
        content: 'foreign-private-sentinel',
        timestamp: 1,
        stats: { replies: 0, reposts: 0, likes: 0, validations: 0 },
      })
    );
    const result = await t.withIdentity({ subject: ownerSubject }).query(exportReference, {});
    expect(result.user.handle).toBe(`owner-${ownerSubject}`);
    expect(result.complete).toBe(false);
    expect(result.posts).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('foreign-private-sentinel');
    await expect(t.query(exportReference, {})).rejects.toThrow(/Unauthorized/);
  });
  it('denies anonymous and mismatched expected Clerk identities', async () => {
    const t = convexTest(schema, modules);
    await seedUser(t);

    await expect(t.query(exportReference, { expectedClerkId: ownerSubject })).rejects.toThrow(
      /Unauthorized/
    );
    await expect(
      t.withIdentity({ subject: ownerSubject }).query(exportReference, {
        expectedClerkId: 'another-account',
      })
    ).rejects.toThrow(/Unauthorized/);
  });

  it('denies export for an authenticated guest identity', async () => {
    const t = convexTest(schema, modules);
    await t.run((ctx) =>
      ctx.db.insert('users', {
        name: 'Guest',
        handle: 'guest-account',
        avatar: '',
        isGuest: true,
        clerkId: ownerSubject,
      })
    );

    await expect(
      t.withIdentity({ subject: ownerSubject }).query(exportReference, {
        expectedClerkId: ownerSubject,
      })
    ).rejects.toThrow(/Unauthorized/);
  });

  it('returns owner-bound profile data and bounded, explicitly partial coverage', async () => {
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t);
    await t.run(async (ctx) => {
      const targetPost = await ctx.db.insert('posts', {
        type: 'standard',
        authorId: ownerId,
        content: 'Target post',
        timestamp: 0,
        stats: { replies: 0, reposts: 0, likes: 0, validations: 0 },
      });
      for (let i = 0; i < 1001; i++) {
        const postId = await ctx.db.insert('posts', {
          type: 'standard',
          authorId: ownerId,
          content: `post ${i}`,
          timestamp: i + 1,
          stats: { replies: 0, reposts: 0, likes: 0, validations: 0 },
          fireplaceSpeakers: ['another-user-private-id'],
        });
        await ctx.db.insert('comments', {
          targetType: 'post',
          targetId: String(postId),
          authorId: ownerId,
          content: `comment ${i}`,
          likes: 0,
          dislikes: 0,
          timestamp: i,
        });
        await ctx.db.insert('likes', { userId: ownerId, postId: targetPost });
        await ctx.db.insert('followers', {
          followerId: ownerId,
          followingId: ownerId,
          createdAt: i,
        });
        await ctx.db.insert('notifications', {
          userId: ownerId,
          type: 'test',
          title: `notification ${i}`,
          message: 'test',
          time: i,
          isRead: false,
          targetScreen: 'test',
          metadata: { privateContent: 'other-person-private-data' },
        });
        await ctx.db.insert('bookmarks', { userId: ownerId, postId: targetPost, timestamp: i });
      }
    });

    const result = await t.withIdentity({ subject: ownerSubject }).query(exportReference, {
      expectedClerkId: ownerSubject,
    });

    expect(result.complete).toBe(false);
    expect(result.posts).toHaveLength(1000);
    expect(result.coverage.posts).toMatchObject({
      included: true,
      rowLimit: 1000,
      rowsReturned: 1000,
      truncated: true,
      redactedFields: ['fireplaceSpeakers'],
    });
    for (const table of [
      'comments',
      'likes',
      'followers',
      'following',
      'notifications',
      'bookmarks',
    ] as const) {
      expect(result.coverage[table]).toMatchObject({
        included: true,
        rowLimit: 1000,
        rowsReturned: 1000,
        truncated: true,
      });
      expect(result[table]).toHaveLength(1000);
    }
    expect(result.coverage.conversations).toEqual({ included: false });
    expect(result.coverage.messages).toEqual({ included: false });
    expect(result.coverage.generationRequests).toEqual({ included: false });
    expect(result.coverage.changa).toEqual({ included: false });
    expect(result.coverage.billing).toEqual({ included: false });
    expect(result.coverage.notifications).toMatchObject({
      redactedFields: ['userId', 'metadata'],
    });
    expect(result.user).toMatchObject({ name: 'Account Owner', bio: 'Private bio' });
    expect(result.user).not.toHaveProperty('clerkId');
    expect(JSON.stringify(result.notifications)).not.toContain('other-person-private-data');
    expect(JSON.stringify(result.posts)).not.toContain('another-user-private-id');
    expect(result.posts.every((post: { authorId: string }) => post.authorId === ownerId)).toBe(
      true
    );
    expect(result).toHaveProperty('exportedAt');
  });

  it('rejects account deletion without changing any records', async () => {
    const t = convexTest(schema, modules);
    const userId = await seedUser(t);
    const postId = await t.run((ctx) =>
      ctx.db.insert('posts', {
        type: 'standard',
        authorId: userId,
        content: 'Must remain',
        timestamp: 1,
        stats: { replies: 0, reposts: 0, likes: 0, validations: 0 },
      })
    );

    await expect(
      t.withIdentity({ subject: ownerSubject }).mutation(deleteReference, {})
    ).rejects.toThrow(/deletion is unavailable/i);
    const after = await t.run(async (ctx) => ({
      user: await ctx.db.get(userId),
      post: await ctx.db.get(postId),
      userCount: (await ctx.db.query('users').collect()).length,
      postCount: (await ctx.db.query('posts').collect()).length,
    }));
    expect(after.user?._id).toBe(userId);
    expect(after.post?._id).toBe(postId);
    expect(after.userCount).toBe(1);
    expect(after.postCount).toBe(1);
  });
});
