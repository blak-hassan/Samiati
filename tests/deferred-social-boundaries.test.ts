// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import type { QueryCtx, MutationCtx } from '../convex/_generated/server';
import schema from '../convex/schema';
import * as postsQueries from '../convex/posts/queries';
import * as postsMutations from '../convex/posts/mutations';
import * as commentsQueries from '../convex/comments/queries';
import * as commentsMutations from '../convex/comments/mutations';
import * as communitiesQueries from '../convex/communities/queries';
import * as communitiesMutations from '../convex/communities/mutations';
import * as repostsQueries from '../convex/reposts/queries';
import * as repostsMutations from '../convex/reposts/mutations';
import * as bookmarksQueries from '../convex/bookmarks/queries';
import * as bookmarksMutations from '../convex/bookmarks/mutations';
import * as dmsQueries from '../convex/dms/queries';
import * as dmsMutations from '../convex/dms/mutations';
import * as presenceQueries from '../convex/presence/queries';
import * as presenceMutations from '../convex/presence/mutations';
import * as discoverFeed from '../convex/discover/feed';
import * as contributionsQueries from '../convex/contributions/queries';
import * as contributionsMutations from '../convex/contributions/mutations';
import * as files from '../convex/files';
import * as usersQueries from '../convex/users/queries';
import * as usersMutations from '../convex/users/mutations';
import * as notificationsMutations from '../convex/notifications/mutations';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const registeredModules = {
  'posts/queries': postsQueries,
  'posts/mutations': postsMutations,
  'comments/queries': commentsQueries,
  'comments/mutations': commentsMutations,
  'communities/queries': communitiesQueries,
  'communities/mutations': communitiesMutations,
  'reposts/queries': repostsQueries,
  'reposts/mutations': repostsMutations,
  'bookmarks/queries': bookmarksQueries,
  'bookmarks/mutations': bookmarksMutations,
  'dms/queries': dmsQueries,
  'dms/mutations': dmsMutations,
  'presence/queries': presenceQueries,
  'presence/mutations': presenceMutations,
  'discover/feed': discoverFeed,
  'contributions/queries': contributionsQueries,
  'contributions/mutations': contributionsMutations,
  files,
  'users/queries': usersQueries,
  'users/mutations': usersMutations,
  'notifications/mutations': notificationsMutations,
} as const;

type Surface = 'social' | 'discover' | 'changa';
type ManifestEntry =
  | { exportName: string; disposition: 'closed'; surface: Surface }
  | {
      exportName: string;
      disposition: 'retained';
      reason: string;
    };

/** Explicit, measured manifest of every registered export in the assigned modules. */
export const deferredSocialHandlerManifest = {
  'posts/queries': [
    { exportName: 'feed', disposition: 'closed', surface: 'social' },
    { exportName: 'get', disposition: 'closed', surface: 'social' },
  ],
  'posts/mutations': [
    { exportName: 'create', disposition: 'closed', surface: 'social' },
    { exportName: 'like', disposition: 'closed', surface: 'social' },
    { exportName: 'editPost', disposition: 'closed', surface: 'social' },
    {
      exportName: 'deletePost',
      disposition: 'retained',
      reason:
        'Owner or moderator removal only; existing authentication and ownership checks remain.',
    },
  ],
  'comments/queries': [{ exportName: 'list', disposition: 'closed', surface: 'social' }],
  'comments/mutations': [
    { exportName: 'add', disposition: 'closed', surface: 'social' },
    { exportName: 'vote', disposition: 'closed', surface: 'social' },
    {
      exportName: 'deleteComment',
      disposition: 'retained',
      reason:
        'Owner or moderator removal only; existing authentication and ownership checks remain.',
    },
  ],
  'communities/queries': [
    { exportName: 'list', disposition: 'closed', surface: 'social' },
    { exportName: 'get', disposition: 'closed', surface: 'social' },
  ],
  'communities/mutations': [
    { exportName: 'create', disposition: 'closed', surface: 'social' },
    { exportName: 'join', disposition: 'closed', surface: 'social' },
    {
      exportName: 'leave',
      disposition: 'retained',
      reason: 'Authenticated caller can only remove their own membership.',
    },
  ],
  'reposts/queries': [
    { exportName: 'hasReposted', disposition: 'closed', surface: 'social' },
    { exportName: 'getUserReposts', disposition: 'closed', surface: 'social' },
  ],
  'reposts/mutations': [
    { exportName: 'repost', disposition: 'closed', surface: 'social' },
    {
      exportName: 'unrepost',
      disposition: 'retained',
      reason: 'Authenticated caller can only remove their own repost.',
    },
    { exportName: 'toggleRepost', disposition: 'closed', surface: 'social' },
  ],
  'bookmarks/queries': [
    { exportName: 'isBookmarked', disposition: 'closed', surface: 'social' },
    { exportName: 'getUserBookmarks', disposition: 'closed', surface: 'social' },
  ],
  'bookmarks/mutations': [
    { exportName: 'bookmark', disposition: 'closed', surface: 'social' },
    {
      exportName: 'unbookmark',
      disposition: 'retained',
      reason: 'Authenticated caller can only remove their own bookmark.',
    },
    { exportName: 'toggleBookmark', disposition: 'closed', surface: 'social' },
  ],
  'dms/queries': [
    { exportName: 'listConversations', disposition: 'closed', surface: 'social' },
    { exportName: 'listMessages', disposition: 'closed', surface: 'social' },
    { exportName: 'getTypingStatus', disposition: 'closed', surface: 'social' },
  ],
  'dms/mutations': [
    { exportName: 'send', disposition: 'closed', surface: 'social' },
    {
      exportName: 'markRead',
      disposition: 'retained',
      reason: 'Authenticated participant can only mark their conversation messages read.',
    },
  ],
  'presence/queries': [
    { exportName: 'getOnlineStatus', disposition: 'closed', surface: 'social' },
    { exportName: 'getUserPresence', disposition: 'closed', surface: 'social' },
  ],
  'presence/mutations': [
    { exportName: 'heartbeat', disposition: 'closed', surface: 'social' },
    { exportName: 'setTyping', disposition: 'closed', surface: 'social' },
    {
      exportName: 'goOffline',
      disposition: 'retained',
      reason: 'Authenticated caller can only clear their own presence.',
    },
  ],
  'discover/feed': [
    {
      exportName: 'getFeed',
      disposition: 'retained',
      reason: 'Read-only editorial feed with validated publisher sources.',
    },
    {
      exportName: 'getCluster',
      disposition: 'retained',
      reason: 'Read-only story details for the Discover reader.',
    },
    {
      exportName: 'getTrending',
      disposition: 'retained',
      reason: 'Read-only trending editorial stories.',
    },
    {
      exportName: 'getCategoryCounts',
      disposition: 'retained',
      reason: 'Read-only category counts.',
    },
    {
      exportName: 'trackEngagement',
      disposition: 'retained',
      reason: 'Authenticated engagement is limited to the current user.',
    },
    {
      exportName: 'saveTopic',
      disposition: 'retained',
      reason: 'Authenticated readers can only toggle their own reading list.',
    },
    {
      exportName: 'dismissTopic',
      disposition: 'retained',
      reason: 'Authenticated dismissal is limited to the current user.',
    },
    {
      exportName: 'getSavedTopics',
      disposition: 'retained',
      reason: 'Readers can only retrieve their own saved stories.',
    },
  ],
  'contributions/queries': [
    { exportName: 'getUserContributions', disposition: 'closed', surface: 'social' },
    { exportName: 'getContribution', disposition: 'closed', surface: 'social' },
    { exportName: 'getPending', disposition: 'closed', surface: 'social' },
  ],
  'contributions/mutations': [
    { exportName: 'submit', disposition: 'closed', surface: 'social' },
    { exportName: 'moderate', disposition: 'closed', surface: 'social' },
  ],
  files: [{ exportName: 'generateUploadUrl', disposition: 'closed', surface: 'changa' }],
  'users/queries': [
    {
      exportName: 'getAccountSettings',
      disposition: 'retained',
      reason: 'Core account settings remain available.',
    },
    {
      exportName: 'getProfile',
      disposition: 'retained',
      reason: 'Core user identity/profile remains available.',
    },
    { exportName: 'getFollowers', disposition: 'closed', surface: 'social' },
    { exportName: 'getFollowing', disposition: 'closed', surface: 'social' },
  ],
  'users/mutations': [
    {
      exportName: 'updateProfile',
      disposition: 'retained',
      reason: 'Core identity and profile settings remain available.',
    },
    { exportName: 'follow', disposition: 'closed', surface: 'social' },
    {
      exportName: 'unfollow',
      disposition: 'retained',
      reason: 'Authenticated caller can only remove their own follow edge.',
    },
    {
      exportName: 'store',
      disposition: 'retained',
      reason: 'Core authenticated user identity synchronization.',
    },
    {
      exportName: 'storeGuestUser',
      disposition: 'retained',
      reason: 'Core guest identity creation and synchronization.',
    },
    {
      exportName: 'updatePrivacy',
      disposition: 'retained',
      reason: 'Core user settings remain available.',
    },
    {
      exportName: 'updateNotificationPreferences',
      disposition: 'retained',
      reason: 'Core user settings remain available.',
    },
    {
      exportName: 'completeOnboarding',
      disposition: 'retained',
      reason: 'Core onboarding state remains available.',
    },
    {
      exportName: 'backfillJoinedAt',
      disposition: 'retained',
      reason: 'Moderator/admin-only bounded account housekeeping.',
    },
    {
      exportName: 'exportUserData',
      disposition: 'retained',
      reason: 'Existing bounded, partial account export boundary.',
    },
    {
      exportName: 'deleteAccount',
      disposition: 'retained',
      reason: 'Existing account deletion boundary.',
    },
  ],
  'notifications/mutations': [
    { exportName: 'create', disposition: 'closed', surface: 'social' },
    {
      exportName: 'markAsRead',
      disposition: 'retained',
      reason: 'Authenticated owner can only mark their notification read.',
    },
    {
      exportName: 'markAllAsRead',
      disposition: 'retained',
      reason: 'Authenticated owner can only mark their own notifications read.',
    },
    {
      exportName: 'deleteNotification',
      disposition: 'retained',
      reason: 'Authenticated owner can only delete their notification.',
    },
  ],
} satisfies Record<string, readonly ManifestEntry[]>;

function registeredExportNames(module: Record<string, unknown>): string[] {
  return Object.entries(module)
    .filter(
      ([, value]) =>
        (typeof value === 'object' || typeof value === 'function') &&
        value !== null &&
        '_handler' in value
    )
    .map(([name]) => name)
    .sort();
}

function handlerFrom(moduleName: string, exportName: string) {
  const value = (registeredModules as Record<string, Record<string, unknown>>)[moduleName]?.[
    exportName
  ];
  if (
    (typeof value !== 'object' && typeof value !== 'function') ||
    value === null ||
    !('_handler' in value)
  ) {
    throw new Error(`Missing registered handler ${moduleName}:${exportName}`);
  }
  return (
    value as {
      _handler: (ctx: QueryCtx | MutationCtx, args: Record<string, unknown>) => Promise<unknown>;
    }
  )._handler;
}

const noContextAccess = new Proxy(
  {},
  {
    get(_target, key) {
      throw new Error(`Context access attempted: ${String(key)}`);
    },
    has(_target, key) {
      throw new Error(`Context access attempted: ${String(key)}`);
    },
  }
) as QueryCtx & MutationCtx;

const postDelete = makeFunctionReference<'mutation', { postId: string }>(
  'posts/mutations:deletePost'
);
const commentDelete = makeFunctionReference<'mutation', { commentId: string }>(
  'comments/mutations:deleteComment'
);
const communityLeave = makeFunctionReference<'mutation', { communityId: string }>(
  'communities/mutations:leave'
);
const unrepostRef = makeFunctionReference<'mutation', { postId: string }>(
  'reposts/mutations:unrepost'
);
const unbookmarkRef = makeFunctionReference<'mutation', { postId: string }>(
  'bookmarks/mutations:unbookmark'
);
const unfollowRef = makeFunctionReference<'mutation', { targetUserId: string }>(
  'users/mutations:unfollow'
);
const goOfflineRef = makeFunctionReference<'mutation', Record<string, never>>(
  'presence/mutations:goOffline'
);
const dmMarkRead = makeFunctionReference<'mutation', { conversationId: string }>(
  'dms/mutations:markRead'
);
const notificationMark = makeFunctionReference<'mutation', { notificationId: string }>(
  'notifications/mutations:markAsRead'
);
const notificationDelete = makeFunctionReference<'mutation', { notificationId: string }>(
  'notifications/mutations:deleteNotification'
);
const notificationMarkAll = makeFunctionReference<'mutation', Record<string, never>>(
  'notifications/mutations:markAllAsRead'
);
const socialCreate = makeFunctionReference<'mutation', { content: string; type: string }>(
  'posts/mutations:create'
);
const followRef = makeFunctionReference<'mutation', { targetUserId: string }>(
  'users/mutations:follow'
);
const dismissRef = makeFunctionReference<'mutation', { clusterId: string }>(
  'discover/feed:dismissTopic'
);
const notificationCreate = makeFunctionReference<
  'mutation',
  { userId: string; type: string; title: string; message: string; targetScreen: string }
>('notifications/mutations:create');
const uploadRef = makeFunctionReference<'mutation', Record<string, never>>(
  'files:generateUploadUrl'
);

async function seedUser(t: ReturnType<typeof convexTest>, clerkId: string) {
  return t.run((ctx) =>
    ctx.db.insert('users', {
      name: clerkId,
      handle: clerkId,
      avatar: '',
      isGuest: false,
      clerkId,
    })
  );
}

describe('deferred social registered-handler boundary', () => {
  it('measures the manifest against every actual registered export in assigned modules', () => {
    expect(Object.keys(deferredSocialHandlerManifest).sort()).toEqual(
      Object.keys(registeredModules).sort()
    );
    for (const [moduleName, module] of Object.entries(registeredModules)) {
      const manifestNames = deferredSocialHandlerManifest[
        moduleName as keyof typeof deferredSocialHandlerManifest
      ]
        .map((entry) => entry.exportName)
        .sort();
      expect(manifestNames, moduleName).toEqual(
        registeredExportNames(module as Record<string, unknown>)
      );
    }
    const all = Object.values(deferredSocialHandlerManifest).flat();
    expect(all.filter((entry) => entry.disposition === 'closed')).toHaveLength(38);
    expect(all.filter((entry) => entry.disposition === 'retained')).toHaveLength(30);
    expect(
      all
        .filter((entry) => entry.disposition === 'retained')
        .every((entry) => Boolean(entry.reason))
    ).toBe(true);
  });

  it('blocks every closed registered handler before any context access, even with admin and enable flags', async () => {
    const keys = [
      'SAMIATI_ENABLE_SOCIAL',
      'SAMIATI_ENABLE_DISCOVER',
      'SAMIATI_ENABLE_CHANGA',
      'SAMIATI_ENABLE_TEXT_AI',
      'SAMIATI_ENABLE_LEGACY_AI',
      'SAMIATI_ENABLE_CHANGA_INTAKE',
      'SAMIATI_ENABLE_DATASET_RELEASE',
      'SAMIATI_ENABLE_VOICE',
      'SAMIATI_ENABLE_SMS',
      'SAMIATI_ENABLE_BILLING',
      'SAMIATI_ENABLE_CHANGA_WORKER',
      'SAMIATI_ENABLE_DISCOVER_WORKERS',
    ];
    const previous = new Map(keys.map((key) => [key, process.env[key]]));
    for (const key of keys) process.env[key] = 'true';
    const adminContext = {
      auth: { getUserIdentity: vi.fn(async () => ({ subject: 'mock-admin', role: 'admin' })) },
      db: new Proxy(
        {},
        {
          get(_target, key) {
            throw new Error(`Database access attempted: ${String(key)}`);
          },
        }
      ),
      storage: new Proxy(
        {},
        {
          get(_target, key) {
            throw new Error(`Storage access attempted: ${String(key)}`);
          },
        }
      ),
      scheduler: new Proxy(
        {},
        {
          get(_target, key) {
            throw new Error(`Scheduler access attempted: ${String(key)}`);
          },
        }
      ),
    } as unknown as QueryCtx & MutationCtx;
    try {
      for (const [moduleName, entries] of Object.entries(deferredSocialHandlerManifest)) {
        for (const entry of entries) {
          if (entry.disposition !== 'closed') continue;
          await expect(
            handlerFrom(moduleName, entry.exportName)(noContextAccess, {})
          ).rejects.toThrow(`Feature unavailable: ${entry.surface}`);
          await expect(handlerFrom(moduleName, entry.exportName)(adminContext, {})).rejects.toThrow(
            `Feature unavailable: ${entry.surface}`
          );
        }
      }
    } finally {
      for (const [key, value] of previous) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('rejects schema-valid public calls without changing records or counters', async () => {
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t, 'boundary-owner');
    const otherId = await seedUser(t, 'boundary-other');
    const postId = await t.run((ctx) =>
      ctx.db.insert('posts', {
        type: 'standard',
        authorId: ownerId,
        content: 'seed',
        timestamp: 1,
        stats: { replies: 0, reposts: 0, likes: 0, validations: 0 },
      })
    );
    const clusterId = await t.run((ctx) =>
      ctx.db.insert('discoverClusters', {
        topicTitle: 'seed',
        itemIds: [],
        sourceDomains: [],
        category: 'kenya',
        country: 'KE',
        newestPublishedAt: 1,
        sourceCount: 1,
        status: 'active',
        trendScore: 1,
        summary: 'seed',
        whyTrending: 'seed',
        suggestedQuery: 'seed',
      })
    );
    await t.run((ctx) =>
      ctx.db.insert('rateLimits', {
        key: 'boundary-existing',
        windowStart: 1,
        count: 9,
        updatedAt: 1,
      })
    );

    await expect(
      t
        .withIdentity({ subject: 'boundary-owner' })
        .mutation(socialCreate, { content: 'blocked', type: 'standard' })
    ).rejects.toThrow('Feature unavailable: social');
    await expect(
      t.withIdentity({ subject: 'boundary-owner' }).mutation(followRef, { targetUserId: otherId })
    ).rejects.toThrow('Feature unavailable: social');
    await t.withIdentity({ subject: 'boundary-owner' }).mutation(dismissRef, { clusterId });
    await expect(
      t.withIdentity({ subject: 'boundary-owner' }).mutation(notificationCreate, {
        userId: otherId,
        type: 'admin',
        title: 'blocked',
        message: 'blocked',
        targetScreen: 'PROFILE',
      })
    ).rejects.toThrow('Feature unavailable: social');
    await expect(t.mutation(uploadRef, {})).rejects.toThrow('Feature unavailable: changa');

    expect(await t.run((ctx) => ctx.db.query('posts').collect())).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query('followers').collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query('discoverEngagement').collect())).toMatchObject([
      { action: 'dismiss', clusterId },
    ]);
    expect(await t.run((ctx) => ctx.db.query('notifications').collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query('rateLimits').collect())).toMatchObject([
      { key: 'boundary-existing', count: 9 },
    ]);
    expect(postId).toBeTruthy();
    expect(clusterId).toBeTruthy();
  });

  it('keeps cleanup auth and ownership checks for anonymous, foreign, and owner calls', async () => {
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t, 'cleanup-owner');
    const foreignId = await seedUser(t, 'cleanup-foreign');
    const targetId = await seedUser(t, 'cleanup-target');
    const postId = await t.run((ctx) =>
      ctx.db.insert('posts', {
        type: 'standard',
        authorId: ownerId,
        content: 'owner post',
        timestamp: 1,
        stats: { replies: 0, reposts: 0, likes: 0, validations: 0 },
      })
    );
    const commentId = await t.run((ctx) =>
      ctx.db.insert('comments', {
        targetType: 'post',
        targetId: postId,
        authorId: ownerId,
        content: 'owner comment',
        likes: 0,
        dislikes: 0,
        timestamp: 1,
      })
    );
    const communityId = await t.run((ctx) =>
      ctx.db.insert('communities', {
        name: 'Cleanup',
        description: 'test',
        memberCount: 2,
        isPrivate: false,
        category: 'test',
        createdBy: ownerId,
        createdAt: 1,
      })
    );
    await t.run(async (ctx) => {
      await ctx.db.insert('communityMembers', {
        communityId,
        userId: ownerId,
        role: 'member',
        joinedAt: 1,
      });
      await ctx.db.insert('communityMembers', {
        communityId,
        userId: foreignId,
        role: 'member',
        joinedAt: 1,
      });
      await ctx.db.insert('reposts', { userId: ownerId, postId, timestamp: 1 });
      await ctx.db.insert('reposts', { userId: foreignId, postId, timestamp: 1 });
      await ctx.db.insert('bookmarks', { userId: ownerId, postId, timestamp: 1 });
      await ctx.db.insert('bookmarks', { userId: foreignId, postId, timestamp: 1 });
      await ctx.db.insert('followers', {
        followerId: ownerId,
        followingId: targetId,
        createdAt: 1,
      });
      await ctx.db.insert('followers', {
        followerId: foreignId,
        followingId: targetId,
        createdAt: 1,
      });
      await ctx.db.patch(ownerId, { isOnline: true, lastSeen: 1 });
      await ctx.db.patch(foreignId, { isOnline: true, lastSeen: 1 });
    });
    const conversationId = await t.run((ctx) =>
      ctx.db.insert('dmConversations', {
        participant1: ownerId,
        participant2: targetId,
        lastMessage: 'hello',
        lastMessageTime: 1,
        unreadCountP1: 3,
        unreadCountP2: 4,
      })
    );

    await expect(t.mutation(postDelete, { postId })).rejects.toThrow(/Unauthorized/);
    await expect(
      t.withIdentity({ subject: 'cleanup-foreign' }).mutation(postDelete, { postId })
    ).rejects.toThrow(/Unauthorized/);
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(postDelete, { postId });
    expect(await t.run((ctx) => ctx.db.get(postId))).toBeNull();

    await expect(t.mutation(commentDelete, { commentId })).rejects.toThrow(/Unauthorized/);
    await expect(
      t.withIdentity({ subject: 'cleanup-foreign' }).mutation(commentDelete, { commentId })
    ).rejects.toThrow(/Unauthorized/);
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(commentDelete, { commentId });
    expect(await t.run((ctx) => ctx.db.get(commentId))).toBeNull();

    await expect(t.mutation(communityLeave, { communityId })).rejects.toThrow(/Unauthorized/);
    await t.withIdentity({ subject: 'cleanup-foreign' }).mutation(communityLeave, { communityId });
    expect(
      await t.run((ctx) =>
        ctx.db
          .query('communityMembers')
          .withIndex('by_community_user', (q) =>
            q.eq('communityId', communityId).eq('userId', ownerId)
          )
          .first()
      )
    ).not.toBeNull();
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(communityLeave, { communityId });
    expect(
      await t.run((ctx) =>
        ctx.db
          .query('communityMembers')
          .withIndex('by_community_user', (q) =>
            q.eq('communityId', communityId).eq('userId', ownerId)
          )
          .first()
      )
    ).toBeNull();

    await expect(t.mutation(unrepostRef, { postId })).rejects.toThrow(/Unauthorized/);
    await expect(t.mutation(unbookmarkRef, { postId })).rejects.toThrow(/Unauthorized/);
    await expect(t.mutation(unfollowRef, { targetUserId: targetId })).rejects.toThrow(
      /Unauthorized/
    );
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(unrepostRef, { postId });
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(unbookmarkRef, { postId });
    await t
      .withIdentity({ subject: 'cleanup-owner' })
      .mutation(unfollowRef, { targetUserId: targetId });
    expect(
      await t.run((ctx) =>
        ctx.db
          .query('reposts')
          .withIndex('by_user_post', (q) => q.eq('userId', foreignId).eq('postId', postId))
          .first()
      )
    ).not.toBeNull();
    expect(
      await t.run((ctx) =>
        ctx.db
          .query('bookmarks')
          .withIndex('by_user_post', (q) => q.eq('userId', foreignId).eq('postId', postId))
          .first()
      )
    ).not.toBeNull();
    expect(
      await t.run((ctx) =>
        ctx.db
          .query('followers')
          .withIndex('by_follower_following', (q) =>
            q.eq('followerId', foreignId).eq('followingId', targetId)
          )
          .first()
      )
    ).not.toBeNull();

    await expect(t.mutation(dmMarkRead, { conversationId })).rejects.toThrow(/Unauthorized/);
    await expect(
      t.withIdentity({ subject: 'cleanup-foreign' }).mutation(dmMarkRead, { conversationId })
    ).rejects.toThrow(/Unauthorized/);
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(dmMarkRead, { conversationId });
    expect(await t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
      unreadCountP1: 0,
      unreadCountP2: 4,
    });

    await t.mutation(goOfflineRef, {});
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(goOfflineRef, {});
    expect(await t.run((ctx) => ctx.db.get(ownerId))).toMatchObject({ isOnline: false });
    expect(await t.run((ctx) => ctx.db.get(foreignId))).toMatchObject({ isOnline: true });

    const notificationId = await t.run((ctx) =>
      ctx.db.insert('notifications', {
        userId: ownerId,
        type: 'test',
        title: 'test',
        message: 'test',
        time: 1,
        isRead: false,
        targetScreen: 'PROFILE',
      })
    );
    const foreignNotificationId = await t.run((ctx) =>
      ctx.db.insert('notifications', {
        userId: foreignId,
        type: 'test',
        title: 'test',
        message: 'test',
        time: 1,
        isRead: false,
        targetScreen: 'PROFILE',
      })
    );
    await expect(
      t.withIdentity({ subject: 'cleanup-foreign' }).mutation(notificationMark, { notificationId })
    ).rejects.toThrow(/Unauthorized/);
    await expect(t.mutation(notificationDelete, { notificationId })).rejects.toThrow(
      /Unauthorized/
    );
    await expect(
      t
        .withIdentity({ subject: 'cleanup-foreign' })
        .mutation(notificationDelete, { notificationId })
    ).rejects.toThrow(/Unauthorized/);
    await t
      .withIdentity({ subject: 'cleanup-owner' })
      .mutation(notificationMark, { notificationId });
    expect(await t.run((ctx) => ctx.db.get(notificationId))).toMatchObject({ isRead: true });
    await t.withIdentity({ subject: 'cleanup-owner' }).mutation(notificationMarkAll, {});
    expect(await t.run((ctx) => ctx.db.get(foreignNotificationId))).toMatchObject({
      isRead: false,
    });
    await expect(
      t
        .withIdentity({ subject: 'cleanup-owner' })
        .mutation(notificationDelete, { notificationId: foreignNotificationId })
    ).rejects.toThrow(/Unauthorized/);
    await t
      .withIdentity({ subject: 'cleanup-owner' })
      .mutation(notificationDelete, { notificationId });
    expect(await t.run((ctx) => ctx.db.get(notificationId))).toBeNull();
  });
});
