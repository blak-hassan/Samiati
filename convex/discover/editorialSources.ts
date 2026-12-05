export const RADA_EDITORIAL_SOURCES = [
  { name: 'The Elephant', domain: 'theelephant.info', url: 'https://www.theelephant.info/feed/' },
  {
    name: 'Africa Uncensored',
    domain: 'africauncensored.online',
    url: 'https://africauncensored.online/feed/',
  },
  {
    name: 'Africa Is a Country',
    domain: 'africasacountry.com',
    url: 'https://africasacountry.com/feed/',
  },
  {
    name: 'The Continent',
    domain: 'continent.substack.com',
    url: 'https://continent.substack.com/feed',
  },
] as const;

const MAX_FEED_BYTES = 2 * 1024 * 1024;
const MAX_PER_SOURCE = 7;
const MAX_AGE_MS = 30 * 86400000;
type Source = (typeof RADA_EDITORIAL_SOURCES)[number];

function content(value: string): string {
  const entities: Record<string, string> = {
    amp: '&',
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    nbsp: ' ',
  };
  return value
    .replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (token, entity: string) => {
      if (!entity.startsWith('#')) return entities[entity.toLowerCase()] ?? token;
      const hex = /^#x/i.test(entity);
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f\s]+/g, ' ')
    .trim();
}

function tag(entry: string, name: string): string {
  return content(
    new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i').exec(entry)?.[1] ??
      ''
  );
}

function safeArticle(value: string, domain: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.hostname.replace(/^www\./, '') !== domain ||
      url.pathname === '/'
    )
      return null;
    url.hash = '';
    url.search = '';
    return url.href;
  } catch {
    return null;
  }
}

export function parseRadaEditorial(xml: string, source: Source, now = Date.now()) {
  const unique = new Map<
    string,
    { sourceUrl: string; title: string; publishedAt: number; byline?: string; updatedOnly?: true }
  >();
  if (xml.length > MAX_FEED_BYTES) return [];
  for (const match of xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const entry = match[2];
    const title = tag(entry, 'title').slice(0, 220);
    const isAtom = match[1].toLowerCase() === 'entry';
    const published = isAtom ? tag(entry, 'published') : tag(entry, 'pubDate');
    const pubDate = published || (isAtom ? tag(entry, 'updated') : '');
    const publishedAt = Date.parse(pubDate);
    if (
      !title ||
      !Number.isFinite(publishedAt) ||
      publishedAt < now - MAX_AGE_MS ||
      publishedAt > now + 600_000
    )
      continue;

    const candidates = [tag(entry, 'link')];
    if (isAtom) {
      for (const link of entry.matchAll(/<link\b[^>]*>/gi)) {
        const element = link[0];
        const rel = /\brel\s*=\s*["']([^"']*)["']/i.exec(element)?.[1];
        if (!rel || rel.toLowerCase() === 'alternate') {
          candidates.push(content(/\bhref\s*=\s*["']([^"']*)["']/i.exec(element)?.[1] ?? ''));
        }
      }
      candidates.push(tag(entry, 'id'));
    }
    const sourceUrl = candidates
      .map((candidate) => safeArticle(candidate, source.domain))
      .find(Boolean);
    if (sourceUrl && !unique.has(sourceUrl)) {
      const byline = (
        tag(entry, 'dc:creator') || (isAtom ? tag(entry, 'name') : tag(entry, 'author'))
      ).slice(0, 140);
      unique.set(sourceUrl, {
        sourceUrl,
        title,
        publishedAt,
        ...(byline ? { byline } : {}),
        ...(!published ? { updatedOnly: true as const } : {}),
      });
    }
  }
  return [...unique.values()]
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, MAX_PER_SOURCE);
}

export async function readRadaEditorialFeed(source: Source) {
  const response = await fetch(source.url, {
    headers: { 'User-Agent': 'Samiati-Rada/1.0 (+https://samiati.com)' },
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok || !response.body) throw new Error('Publisher feed unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let xml = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_FEED_BYTES) {
      await reader.cancel();
      throw new Error('Publisher feed exceeded the size limit');
    }
    xml += decoder.decode(value, { stream: true });
  }
  return parseRadaEditorial(xml + decoder.decode(), source);
}

/** Give each represented publisher a lead story before repeating outlets. */
export function mixRadaPublishers<T extends { sourceDomains: string[] }>(
  items: T[],
  limit: number
): T[] {
  const seen = new Set<string>();
  const lead: T[] = [];
  const rest: T[] = [];
  for (const item of items) {
    const domains = [
      ...new Set(item.sourceDomains.map((domain) => domain.toLowerCase().replace(/^www\./, ''))),
    ];
    if (domains.length && domains.every((domain) => !seen.has(domain))) {
      for (const domain of domains) seen.add(domain);
      lead.push(item);
    } else {
      rest.push(item);
    }
  }
  return [...lead, ...rest].slice(0, limit);
}
