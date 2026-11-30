import { v } from 'convex/values';
import { query, mutation } from '../_generated/server';
import { requireBetaSurface } from '../lib/capabilities';
import type { Doc } from '../_generated/dataModel';

type Story = Doc<'discoverClusters'> & {
  sources: { domain: string; name: string; url: string; title: string }[];
};

const PUBLISHERS: Record<string, string> = {
  'capitalfm.africa': 'Capital FM',
  'africanarguments.org': 'African Arguments',
  'techcabal.com': 'TechCabal',
  'brittlepaper.com': 'Brittle Paper',
  'nation.africa': 'Nation Africa',
  'standardmedia.co.ke': 'The Standard',
  'the-star.co.ke': 'The Star',
  'businessdailyafrica.com': 'Business Daily',
  'capitalfm.co.ke': 'Capital FM',
  'theeastafrican.co.ke': 'The EastAfrican',
  'kbc.co.ke': 'KBC',
  'taifaleo.nation.co.ke': 'Taifa Leo',
};

function publisherUrl(domain: string): string | null {
  if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(domain)) return null;
  return `https://${domain}/`;
}

function publisherName(domain: string): string {
  return (
    PUBLISHERS[domain] ||
    domain
      .replace(/^www\./, '')
      .split('.')[0]
      .replace(/(^|-)(\w)/g, (_, __, letter: string) => ` ${letter.toUpperCase()}`)
      .trim()
  );
}

async function withSources(
  ctx: {
    db: {
      get: (id: Doc<'discoverClusters'>['itemIds'][number]) => Promise<Doc<'discoverItems'> | null>;
    };
  },
  cluster: Doc<'discoverClusters'>
): Promise<Story> {
  const items = await Promise.all((cluster.itemIds ?? []).map((id) => ctx.db.get(id)));
  const sources = items
    .filter((item): item is Doc<'discoverItems'> => item !== null)
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .map((item) => ({
      domain: item.sourceDomain,
      name: publisherName(item.sourceDomain),
      url: item.url || publisherUrl(item.sourceDomain) || '',
      title: item.title,
    }))
    .filter((source) => {
      try {
        return new URL(source.url).protocol === 'https:';
      } catch {
        return false;
      }
    });
  const imageUrl = items.find((item) => item?.imageUrl)?.imageUrl;
  return { ...cluster, imageUrl: cluster.imageUrl || imageUrl, sources };
}

// =============================================================================
// DISCOVER FEED — Query functions for the frontend
// =============================================================================

// Get Discover feed for a category
export const getFeed = query({
  args: {
    category: v.string(),
    limit: v.optional(v.number()),
    cursor: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const limit = Math.min(Math.max(args.limit || 20, 1), 50);
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000; // 30 days

    // Walk the score index in display order and stop once the page is full.
    // Filter before take so stale or unrelated stories do not underfill it.
    const clusters = await ctx.db
      .query('discoverClusters')
      .withIndex('by_status_trendScore', (q) => q.eq('status', 'active'))
      .order('desc')
      .filter((q) =>
        args.category === 'for_you'
          ? q.gte(q.field('newestPublishedAt'), cutoff)
          : q.and(
              q.gte(q.field('newestPublishedAt'), cutoff),
              q.eq(q.field('category'), args.category)
            )
      )
      .take(limit);
    const validClusters = clusters
      .filter((cluster) => Number.isFinite(cluster.newestPublishedAt))
      .slice(0, limit);
    return await Promise.all(validClusters.map((cluster) => withSources(ctx, cluster)));
  },
});

// Get a single cluster by ID
export const getCluster = query({
  args: { clusterId: v.string() },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const id = ctx.db.normalizeId('discoverClusters', args.clusterId);
    if (!id) return null;
    const cluster = await ctx.db.get(id);
    return cluster ? await withSources(ctx, cluster) : null;
  },
});

// Get trending topics (highest trend score in last 24h)
export const getTrending = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const limit = Math.min(Math.max(args.limit || 10, 1), 50);
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;

    const clusters = await ctx.db
      .query('discoverClusters')
      .withIndex('by_status_trendScore', (q) => q.eq('status', 'active'))
      .order('desc')
      .filter((q) => q.gte(q.field('newestPublishedAt'), cutoff))
      .take(limit);
    const validClusters = clusters
      .filter((cluster) => Number.isFinite(cluster.newestPublishedAt))
      .slice(0, limit);
    return await Promise.all(validClusters.map((cluster) => withSources(ctx, cluster)));
  },
});

// Get category counts for tab badges
export const getCategoryCounts = query({
  args: {},
  handler: async (ctx) => {
    requireBetaSurface('discover');
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;

    const clusters = await ctx.db
      .query('discoverClusters')
      .withIndex('by_status_trendScore', (q) => q.eq('status', 'active'))
      .collect();

    const counts: Record<string, number> = {
      for_you: 0,
      kenya: 0,
      africa: 0,
      tech: 0,
      trending: 0,
      culture: 0,
      world: 0,
    };

    for (const c of clusters) {
      if (c.newestPublishedAt >= cutoff) {
        counts.for_you++;
        if (counts[c.category] !== undefined) {
          counts[c.category]++;
        }
      }
    }

    return counts;
  },
});

// Track user engagement
export const trackEngagement = mutation({
  args: {
    clusterId: v.id('discoverClusters'),
    action: v.string(),
  },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return;

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
      .first();

    if (!user) return;

    await ctx.db.insert('discoverEngagement', {
      userId: user._id,
      clusterId: args.clusterId,
      action: args.action,
      timestamp: Date.now(),
    });
  },
});

// Save or remove a Discover topic from the reader's reading list.
export const saveTopic = mutation({
  args: { clusterId: v.id('discoverClusters') },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Sign in to save stories to your reading list.');

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
      .first();

    if (!user) throw new Error('Your account is still being prepared. Please try again.');

    // Check if already saved
    const existing = await ctx.db
      .query('discoverEngagement')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const alreadySaved = existing.find(
      (e) => e.clusterId === args.clusterId && e.action === 'save'
    );

    if (alreadySaved) {
      await ctx.db.delete(alreadySaved._id);
    } else {
      await ctx.db.insert('discoverEngagement', {
        userId: user._id,
        clusterId: args.clusterId,
        action: 'save',
        timestamp: Date.now(),
      });
    }
  },
});

// Dismiss a topic
export const dismissTopic = mutation({
  args: { clusterId: v.id('discoverClusters') },
  handler: async (ctx, args) => {
    requireBetaSurface('discover');
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return;

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
      .first();

    if (!user) return;

    await ctx.db.insert('discoverEngagement', {
      userId: user._id,
      clusterId: args.clusterId,
      action: 'dismiss',
      timestamp: Date.now(),
    });
  },
});

// Get user's saved topics
export const getSavedTopics = query({
  args: {},
  handler: async (ctx) => {
    requireBetaSurface('discover');
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
      .first();

    if (!user) return [];

    const engagements = await ctx.db
      .query('discoverEngagement')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const savedIds = [
      ...new Set(engagements.filter((e) => e.action === 'save').map((e) => e.clusterId)),
    ];

    const clusters = [];
    for (const id of savedIds) {
      const cluster = await ctx.db.get(id);
      if (cluster) clusters.push(await withSources(ctx, cluster));
    }

    return clusters;
  },
});
