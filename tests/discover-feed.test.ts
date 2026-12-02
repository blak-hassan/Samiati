// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');

describe('Discover sourced reading list', () => {
  it('returns real article sources and toggles only the signed-in reader bookmark', async () => {
    const t = convexTest(schema, modules);
    const userId = await t.run((ctx) =>
      ctx.db.insert('users', {
        name: 'Reader',
        handle: 'reader',
        avatar: '',
        isGuest: false,
        clerkId: 'reader',
      })
    );
    const rawItemId = await t.run((ctx) =>
      ctx.db.insert('discoverRawItems', {
        sourceId: 'rss:story',
        sourceUrl: 'https://nation.africa/kenya/story',
        title: 'Original story',
        description: 'Story context',
        publishedAt: Date.now(),
        ingestedAt: Date.now(),
        raw: '{}',
      })
    );
    const itemId = await t.run((ctx) =>
      ctx.db.insert('discoverItems', {
        rawItemId,
        sourceDomain: 'nation.africa',
        title: 'Original story',
        description: 'Story context',
        url: 'https://nation.africa/kenya/story',
        publishedAt: Date.now(),
        language: 'en',
        country: 'KE',
        category: 'culture',
        entities: [],
        imageUrl: 'https://nation.africa/image.jpg',
        status: 'clustered',
      })
    );
    const clusterId = await t.run((ctx) =>
      ctx.db.insert('discoverClusters', {
        topicTitle: 'Original story',
        itemIds: [itemId],
        sourceDomains: ['nation.africa'],
        category: 'culture',
        country: 'KE',
        newestPublishedAt: Date.now(),
        sourceCount: 1,
        status: 'active',
        trendScore: 80,
        summary: 'Story context',
        whyTrending: '',
        suggestedQuery: 'Original story',
      })
    );
    const feed = await t.query(api.discover.feed.getFeed, { category: 'for_you', limit: 10 });
    expect(feed[0].sources).toEqual([
      {
        domain: 'nation.africa',
        name: 'Nation Africa',
        url: 'https://nation.africa/kenya/story',
        title: 'Original story',
      },
    ]);
    expect(feed[0].imageUrl).toBe('https://nation.africa/image.jpg');
    const reader = t.withIdentity({ subject: 'reader' });
    await reader.mutation(api.discover.feed.saveTopic, { clusterId });
    expect(
      (await reader.query(api.discover.feed.getSavedTopics, {})).map((story) => story._id)
    ).toEqual([clusterId]);
    await reader.mutation(api.discover.feed.saveTopic, { clusterId });
    expect(await reader.query(api.discover.feed.getSavedTopics, {})).toEqual([]);
    expect(await t.run((ctx) => ctx.db.get(userId))).toBeTruthy();
  });

  it('does not silently save for anonymous readers', async () => {
    const t = convexTest(schema, modules);
    const clusterId = await t.run((ctx) =>
      ctx.db.insert('discoverClusters', {
        topicTitle: 'Story',
        itemIds: [],
        sourceDomains: [],
        category: 'culture',
        country: 'KE',
        newestPublishedAt: Date.now(),
        sourceCount: 0,
        status: 'active',
        trendScore: 1,
        summary: '',
        whyTrending: '',
        suggestedQuery: 'Story',
      })
    );
    await expect(t.mutation(api.discover.feed.saveTopic, { clusterId })).rejects.toThrow('Sign in');
    expect(await t.run((ctx) => ctx.db.query('discoverEngagement').collect())).toEqual([]);
  });

  it('populates cachedSources during enrichment and serves cachedSources without item lookups', async () => {
    const t = convexTest(schema, modules);
    const now = Date.now();
    const rawItemId = await t.run((ctx) =>
      ctx.db.insert('discoverRawItems', {
        sourceId: 'rss:cached',
        sourceUrl: 'https://nation.africa/kenya/cached',
        title: 'Cached source story',
        description: 'Summary text from publisher',
        publishedAt: now,
        ingestedAt: now,
        raw: '{}',
      })
    );
    const itemId = await t.run((ctx) =>
      ctx.db.insert('discoverItems', {
        rawItemId,
        sourceDomain: 'nation.africa',
        title: 'Cached source story',
        description: 'Summary text from publisher',
        url: 'https://nation.africa/kenya/cached',
        publishedAt: now,
        language: 'en',
        country: 'KE',
        category: 'kenya',
        entities: [],
        imageUrl: 'https://nation.africa/photo.jpg',
        status: 'clustered',
      })
    );
    const clusterId = await t.run((ctx) =>
      ctx.db.insert('discoverClusters', {
        topicTitle: 'Cached source story',
        itemIds: [itemId],
        sourceDomains: ['nation.africa'],
        category: 'kenya',
        country: 'KE',
        newestPublishedAt: now,
        sourceCount: 1,
        status: 'active',
        trendScore: 95,
        summary: '',
        whyTrending: '',
        suggestedQuery: 'Cached source story',
      })
    );
    const enrichClusters = makeFunctionReference<'action'>('discover/enrich:enrichClusters');
    await t.action(enrichClusters, {});
    const enriched = await t.run((ctx) => ctx.db.get(clusterId));
    expect(enriched?.cachedSources).toEqual([
      {
        domain: 'nation.africa',
        name: 'Nation Africa',
        url: 'https://nation.africa/kenya/cached',
        title: 'Cached source story',
      },
    ]);

    // Remove the underlying discoverItem row to prove getFeed reads from cachedSources.
    await t.run((ctx) => ctx.db.delete(itemId));
    const feed = await t.query(api.discover.feed.getFeed, { category: 'kenya', limit: 10 });
    expect(feed[0].sources).toEqual(enriched?.cachedSources);
  });
});
