import { afterEach, expect, it, vi } from 'vitest';
import robots from '../src/app/robots';
import sitemap from '../src/app/sitemap';
import { getPublicSiteOrigin } from '../src/lib/publicSite';

afterEach(() => vi.unstubAllEnvs());

it('keeps preview robots and sitemap out of indexing even with a configured live origin', () => {
  vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://samiati.com');
  expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  expect(sitemap()).toEqual([]);
});

it('advertises only stable, public canonical pages on the production origin', () => {
  vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
  expect(getPublicSiteOrigin()).toBe('https://samiati.com');
  expect(robots().sitemap).toBe('https://samiati.com/sitemap.xml');
  expect(sitemap().map((row) => row.url)).toEqual([
    'https://samiati.com/languages',
    'https://samiati.com/pricing',
    'https://samiati.com/privacy-policy',
    'https://samiati.com/terms-of-service',
  ]);
});
