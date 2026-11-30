// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import { classifyCategory, fetchAllSources } from '../convex/discover/sources';

afterEach(() => vi.unstubAllGlobals());
const modules = import.meta.glob('../convex/**/*.ts');

describe('Rada content integrity', () => {
  it('does not classify ordinary words containing ai as technology', () => {
    expect(classifyCategory('Kindiki urges counties to work with State', 'The chairman said services will improve.')).not.toBe('tech');
    expect(classifyCategory('AI startup launches new software', '')).toBe('tech');
  });

  it('keeps distinct RSS links from the same publisher and extracts embedded photos', async () => {
    const rss = '<rss><channel>' + ['one', 'two'].map(id => `<item><title>Story ${id}</title><link>https://example.org/2026/11/30/${id}</link><description><![CDATA[<img src="https://example.org/photo.jpg"/>A publisher excerpt]]></description></item>`).join('') + '</channel></rss>';
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request) => String(url).includes('gdelt') ? new Response(JSON.stringify({ articles: [] })) : new Response(rss)));
    const stories = await fetchAllSources();
    const samePublisher = stories.filter(item => item.feedDomain === stories[0].feedDomain);
    expect(samePublisher).toHaveLength(2);
    expect(samePublisher[0].sourceId).not.toBe(samePublisher[1].sourceId);
    expect(samePublisher[0].imageUrl).toBe('https://example.org/photo.jpg');
    expect(samePublisher[0].description).not.toContain('<img');
  });

  it('processes a second batch without revisiting the newest completed items', async () => {
    const t = convexTest(schema, modules);
    await t.run(async ctx => {
      for (let i = 0; i < 52; i++) await ctx.db.insert('discoverRawItems', {
        sourceId: `rss:test:${i}`, sourceUrl: `https://example.org/${i}`, title: `Article ${i}`, description: 'An excerpt',
        publishedAt: Date.now(), ingestedAt: i, raw: '',
      });
    });
    const process = makeFunctionReference<'action'>('discover/process:processRawItems');
    expect(await t.action(process, {})).toMatchObject({ processed: 50 });
    expect(await t.action(process, {})).toMatchObject({ processed: 2 });
    expect(await t.action(process, {})).toMatchObject({ processed: 0 });
    expect(await t.run(ctx => ctx.db.query('discoverItems').collect())).toHaveLength(52);
  });
});
