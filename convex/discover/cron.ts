import { internalAction, internalMutation } from "../_generated/server";
import { v } from "convex/values";
import { RADA_EDITORIAL_SOURCES, readRadaEditorialFeed } from "./editorialSources";
import { WRITERS } from "./writers";

const asBylineKey = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
import { internal } from "../_generated/api";
import { isCapabilityEnabled } from "../lib/capabilities";

// =============================================================================
// DISCOVER CRON — Scheduled jobs for content pipeline
// =============================================================================

// Main fetch + process job (runs every 15 min)
export const fetchAndProcess = internalAction({
  args: {},
  handler: async (ctx): Promise<{ fetched: number; stored: number; processed: number }> => {
    if (!isCapabilityEnabled("discoverWorkers")) return { fetched: 0, stored: 0, processed: 0 };
    console.log("[Discover Cron] Starting fetch and process...");

    // Step 1: Fetch from all sources
    const fetchResult: { fetched: number; stored: number } = await ctx.runAction(
      internal.discover.process.fetchAndStore,
      {}
    );
    console.log(`[Discover Cron] Fetched: ${fetchResult.fetched}, Stored: ${fetchResult.stored}`);

    // Step 2: Process raw items into normalized items
    const processResult: { processed: number } = await ctx.runAction(
      internal.discover.process.processRawItems,
      {}
    );
    console.log(`[Discover Cron] Processed: ${processResult.processed}`);

    return {
      fetched: fetchResult.fetched,
      stored: fetchResult.stored,
      processed: processResult.processed,
    };
  },
});

// Cluster + enrich job (runs every 30 min)
export const clusterAndEnrich = internalAction({
  args: {},
  handler: async (ctx): Promise<{ clustered: number; enriched: number }> => {
    if (!isCapabilityEnabled("discoverWorkers")) return { clustered: 0, enriched: 0 };
    console.log("[Discover Cron] Starting cluster and enrich...");

    // Step 1: Cluster items
    const clusterResult: { clustered: number } = await ctx.runAction(
      internal.discover.process.clusterItems,
      {}
    );
    console.log(`[Discover Cron] Clustered: ${clusterResult.clustered}`);

    // Step 2: Enrich with AI summaries
    const enrichResult: { enriched: number; total: number } = await ctx.runAction(
      internal.discover.enrich.enrichClusters,
      {}
    );
    console.log(`[Discover Cron] Enriched: ${enrichResult.enriched}/${enrichResult.total}`);

    return {
      clustered: clusterResult.clustered,
      enriched: enrichResult.enriched,
    };
  },
});

// Compute trend scores (runs every hour)
export const computeTrendScores = internalAction({
  args: {},
  handler: async (ctx): Promise<{ scored: number }> => {
    if (!isCapabilityEnabled("discoverWorkers")) return { scored: 0 };
    console.log("[Discover Cron] Computing trend scores...");

    const result: { scored: number } = await ctx.runAction(
      internal.discover.enrich.computeTrendScores,
      {}
    );
    console.log(`[Discover Cron] Scored: ${result.scored}`);

    return { scored: result.scored };
  },
});

// Daily cleanup of old content
export const cleanup = internalAction({
  args: {},
  handler: async (ctx): Promise<{ archivedItems: number; archivedClusters: number }> => {
    if (!isCapabilityEnabled("discoverWorkers")) return { archivedItems: 0, archivedClusters: 0 };
    console.log("[Discover Cron] Running daily cleanup...");

    const result: { archivedItems: number; archivedClusters: number } = await ctx.runAction(
      internal.discover.process.archiveOldItems,
      {}
    );
    console.log(`[Discover Cron] Archived: ${result.archivedItems} items, ${result.archivedClusters} clusters`);

    return result;
  },
});

// Refresh the curated sources independently of the older broad GDELT and
// deletion workers. Only public headlines, timestamps and article links enter.
export const refreshEditorial = internalAction({
  args: {},
  handler: async (ctx): Promise<{ checked: number; fetched: number; added: number }> => {
    if (process.env.SAMIATI_ENABLE_RADA_EDITORIAL_REFRESH !== 'true')
      return { checked: 0, fetched: 0, added: 0 };
    const results = await Promise.allSettled(RADA_EDITORIAL_SOURCES.map(readRadaEditorialFeed));
    let checked = 0;
    let fetched = 0;
    let added = 0;
    for (const [index, result] of results.entries()) {
      if (result.status !== 'fulfilled') continue;
      checked++;
      const source = RADA_EDITORIAL_SOURCES[index];
      for (const item of result.value) {
        fetched++;
        const created = await ctx.runMutation(internal.discover.cron.storeEditorialHeadline, {
          title: item.title, sourceUrl: item.sourceUrl, publishedAt: item.publishedAt,
          sourceName: source.name, domain: source.domain,
          publicationVerified: !item.updatedOnly,
          writerKey: item.byline
            ? WRITERS.find((writer) => asBylineKey(writer.name) === asBylineKey(item.byline!))?._id
            : undefined,
        });
        if (created) added++;
      }
    }
    await ctx.runAction(internal.discover.process.processRawItems, {});
    const clustered: { clustered: number } = await ctx.runAction(
      internal.discover.process.clusterItems, {}
    );
    if (clustered.clustered > 0) {
      await ctx.runAction(internal.discover.enrich.enrichClusters, {});
      await ctx.runAction(internal.discover.enrich.computeTrendScores, {});
    }
    // Never bump the public clock for an outage or a feed response with no parseable articles.
    if (fetched > 0) await ctx.runMutation(internal.discover.cron.stampEditorialCheck, { checked });
    return { checked, fetched, added };
  },
});

export const storeEditorialHeadline = internalMutation({
  args: { title: v.string(), sourceUrl: v.string(), publishedAt: v.number(), sourceName: v.string(), domain: v.string(), publicationVerified: v.boolean(), writerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const sourceId = 'rss:' + args.domain + ':' + args.sourceUrl;
    const prior = await ctx.db.query('discoverRawItems').withIndex('by_source_published', (q) => q.eq('sourceId', sourceId)).first();
    if (args.publicationVerified) {
      const row = await ctx.db.query('radaEditorialMeta').withIndex('by_url', (q) => q.eq('url', args.sourceUrl)).unique();
      const metadata = { url: args.sourceUrl, domain: args.domain, publishedAt: args.publishedAt, writerKey: args.writerKey };
      if (!row) await ctx.db.insert('radaEditorialMeta', metadata);
      else if (row.publishedAt !== metadata.publishedAt || row.writerKey !== metadata.writerKey)
        await ctx.db.patch(row._id, metadata);
    }
    if (prior) return false;
    await ctx.db.insert('discoverRawItems', {
      sourceId, sourceUrl: args.sourceUrl, title: args.title,
      description: 'Read the original at ' + args.sourceName + '.',
      publishedAt: args.publishedAt, ingestedAt: Date.now(), raw: '{}',
      feedName: args.sourceName, feedDomain: args.domain,
    });
    return true;
  },
});

export const stampEditorialCheck = internalMutation({
  args: { checked: v.number() },
  handler: async (ctx, { checked }) => {
    const row = await ctx.db.query('radaNewsState').withIndex('by_key', (q) => q.eq('key', 'editorial')).unique();
    const values = { checkedAt: Date.now(), feedsChecked: checked };
    if (row) await ctx.db.patch(row._id, values);
    else await ctx.db.insert('radaNewsState', { key: 'editorial', ...values });
  },
});
