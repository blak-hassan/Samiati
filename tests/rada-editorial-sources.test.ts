import { expect, it } from 'vitest';
import {
  mixRadaPublishers,
  parseRadaEditorial,
  RADA_EDITORIAL_SOURCES,
} from '../convex/discover/editorialSources';

it('imports only dated same-publisher RSS headlines and deduplicates tracking URLs', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  const item = (url: string, date: string) =>
    '<item><title>Arts &amp; culture</title><link>' +
    url +
    '</link><pubDate>' +
    date +
    '</pubDate><description>Never import this full body</description></item>';
  const date = 'Fri, 04 Dec 2026 12:00:00 GMT';
  const items = parseRadaEditorial(
    [
      item('https://www.theelephant.info/story/?utm_source=rada', date),
      item('https://www.theelephant.info/story/#tracking', date),
      item('https://lookalike.example/story', date),
      item('https://theelephant.info/undated/', ''),
      item('https://theelephant.info/stale/', 'Fri, 04 Dec 2020 12:00:00 GMT'),
    ].join(''),
    RADA_EDITORIAL_SOURCES[0],
    now
  );
  expect(items).toEqual([
    {
      title: 'Arts & culture',
      sourceUrl: 'https://www.theelephant.info/story/',
      publishedAt: Date.parse(date),
    },
  ]);
});

it('supports a public Atom permalink ID without making up dates', () => {
  const entry =
    '<entry><id>https://africasacountry.com/2026/12/story</id><title>Essay</title>' +
    '<updated>2026-12-05T04:53:45Z</updated></entry>';
  expect(
    parseRadaEditorial(entry, RADA_EDITORIAL_SOURCES[2], Date.parse('2026-12-05T12:00:00Z'))
  ).toMatchObject([{ title: 'Essay', sourceUrl: 'https://africasacountry.com/2026/12/story' }]);
});

it('puts more than one publisher into the lead feed without dropping stories', () => {
  const a = { id: 1, sourceDomains: ['www.example.com'] };
  const duplicate = { id: 2, sourceDomains: ['example.com'] };
  const other = { id: 3, sourceDomains: ['another.example.com'] };
  expect(mixRadaPublishers([a, duplicate, other], 3)).toEqual([a, other, duplicate]);
});
