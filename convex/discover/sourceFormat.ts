export interface DiscoverSource {
  domain: string;
  name: string;
  url: string;
  title: string;
}

export const PUBLISHERS: Record<string, string> = {
  'theelephant.info': 'The Elephant',
  'africauncensored.online': 'Africa Uncensored',
  'africasacountry.com': 'Africa Is a Country',
  'continent.substack.com': 'The Continent',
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

export function publisherUrl(domain: string): string | null {
  if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(domain)) return null;
  return `https://${domain}/`;
}

export function publisherName(domain: string): string {
  return (
    PUBLISHERS[domain] ||
    domain
      .replace(/^www\./, '')
      .split('.')[0]
      .replace(/(^|-)(\w)/g, (_, __, letter: string) => ` ${letter.toUpperCase()}`)
      .trim()
  );
}

export function formatClusterSources<
  T extends { sourceDomain: string; url?: string; title: string; publishedAt: number },
>(items: Array<T | null | undefined>): DiscoverSource[] {
  return items
    .filter((item): item is T => item !== null && item !== undefined)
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
}
