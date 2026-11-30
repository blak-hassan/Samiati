import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { convexConstructor } = vi.hoisted(() => ({ convexConstructor: vi.fn() }));

vi.mock('convex/browser', () => ({ ConvexHttpClient: convexConstructor }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function request(query = 'type=links&lang=sw&query=language&limit=6') {
  const { GET } = await import('../src/app/api/wiki/route');
  return GET(new NextRequest(`http://localhost/api/wiki?${query}`));
}

describe('disabled optional related-content route', () => {
  it.each(['', 'https://configured.example.convex.cloud'])(
    'returns an unavailable no-store response without Convex or upstream work when URL is %s',
    async (convexUrl) => {
      vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', convexUrl);
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);

      const response = await request();

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: 'Related content is unavailable' });
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(convexConstructor).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    }
  );

  it('keeps the public GET handler closed for old request shapes and arbitrary query values', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    const response = await request('type=images&query=anything&lang=invalid%2Fhost&limit=999');

    expect(response.status).toBe(503);
    expect(convexConstructor).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
