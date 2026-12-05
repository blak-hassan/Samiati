// @vitest-environment node
import { expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import { api } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');

it('keeps follow preferences account-private, canonical, and idempotent', async () => {
  const t = convexTest(schema, modules);
  for (const subject of ['reader-a', 'reader-b'])
    await t.run((ctx) =>
      ctx.db.insert('users', {
        name: subject,
        clerkId: subject,
        handle: subject,
        avatar: '',
        isGuest: false,
      })
    );
  const a = t.withIdentity({ subject: 'reader-a' });
  const b = t.withIdentity({ subject: 'reader-b' });
  const pub = { kind: 'publisher' as const, key: 'www.theelephant.info' };
  await expect(
    t.mutation(api.discover.following.setFollow, { ...pub, following: true })
  ).rejects.toThrow('Sign in');
  await expect(
    a.mutation(api.discover.following.setFollow, { ...pub, key: 'random.invalid', following: true })
  ).rejects.toThrow();
  await a.mutation(api.discover.following.setFollow, { ...pub, following: true });
  await a.mutation(api.discover.following.setFollow, { ...pub, following: true });
  await a.mutation(api.discover.following.setFollow, {
    kind: 'writer',
    key: 'nanjala-nyabola',
    following: true,
  });
  expect(await a.query(api.discover.following.list)).toEqual([
    { kind: 'publisher', key: 'theelephant.info' },
    { kind: 'writer', key: 'nanjala-nyabola' },
  ]);
  expect(await b.query(api.discover.following.list)).toEqual([]);
  await a.mutation(api.discover.following.setFollow, { ...pub, following: false });
  expect(await a.query(api.discover.following.list)).toMatchObject([
    { kind: 'writer', key: 'nanjala-nyabola' },
  ]);
});

it('filters Following by verified byline or publisher, and orders Latest by real publication time', async () => {
  const t = convexTest(schema, modules);
  const now = Date.now();
  const writerKey = 'wandia-njoya';
  const stories = [
    {
      title: 'Verified newer',
      domain: 'theelephant.info',
      slug: 'new',
      publishedAt: now - 3_000,
      writerKey,
    },
    {
      title: 'Verified older',
      domain: 'africauncensored.online',
      slug: 'older',
      publishedAt: now - 180_000,
    },
    {
      title: 'Recently edited, publication unverified',
      domain: 'africasacountry.com',
      slug: 'edited',
    },
  ];
  await t.run(async (ctx) => {
    await ctx.db.insert('users', {
      name: 'Reader',
      clerkId: 'reader',
      handle: 'reader',
      avatar: '',
      isGuest: false,
    });
    for (const item of stories) {
      const url = 'https://' + item.domain + '/' + item.slug;
      await ctx.db.insert('discoverClusters', {
        topicTitle: item.title,
        itemIds: [],
        sourceDomains: [item.domain],
        category: 'culture',
        country: 'KE',
        newestPublishedAt: now,
        sourceCount: 1,
        status: 'active',
        trendScore: 10,
        summary: '',
        whyTrending: '',
        suggestedQuery: '',
        cachedSources: [{ domain: item.domain, url, name: item.domain, title: item.title }],
      });
      if (item.publishedAt)
        await ctx.db.insert('radaEditorialMeta', {
          url,
          domain: item.domain,
          publishedAt: item.publishedAt,
          writerKey: item.writerKey,
        });
    }
    await ctx.db.insert('radaNewsState', { key: 'editorial', checkedAt: now, feedsChecked: 4 });
  });
  expect(await t.query(api.discover.following.getNewsFreshness)).toEqual({
    lastSuccessfulCheckAt: now,
  });
  const latest = await t.query(api.discover.feed.getFeed, { category: 'latest', limit: 10 });
  expect(latest.map(({ topicTitle }) => topicTitle)).toEqual(['Verified newer', 'Verified older']);
  expect(latest[0].newestPublishedAt).toBe(now - 3_000);
  const reader = t.withIdentity({ subject: 'reader' });
  await reader.mutation(api.discover.following.setFollow, {
    kind: 'writer',
    key: writerKey,
    following: true,
  });
  await reader.mutation(api.discover.following.setFollow, {
    kind: 'publisher',
    key: 'africasacountry.com',
    following: true,
  });
  const following = await reader.query(api.discover.following.getFollowingFeed, {});
  expect(following.map(({ topicTitle }) => topicTitle)).toEqual(['Verified newer']);
});
