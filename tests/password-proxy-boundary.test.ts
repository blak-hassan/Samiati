// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, type NextFetchEvent } from 'next/server';

const mocks = vi.hoisted(() => ({ protect: vi.fn() }));
vi.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware:
    (
      handler: (auth: { protect: typeof mocks.protect }, request: NextRequest) => Promise<unknown>
    ) =>
    (request: NextRequest) =>
      handler({ protect: mocks.protect }, request),
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
  vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_synthetic');
  vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'pk_test_synthetic');
  mocks.protect.mockRejectedValue(new Error('SIGN_IN_REQUIRED'));
});
afterEach(() => vi.unstubAllEnvs());

async function request(path: string) {
  const { default: proxy } = await import('../src/proxy');
  return proxy(new NextRequest(`https://samiati.example${path}`), {} as NextFetchEvent);
}

describe('signed-out recovery proxy boundary', () => {
  it.each([
    '/forgot-password',
    '/auth/forgot-password',
    '/auth/reset-link-sent',
    '/auth/set-new-password',
    '/auth/password-changed',
    '/feedback',
    '/feedback/roadmap',
    '/feedback/changelog',
    '/feedback/post_123',
  ])(
    'allows the exact recovery or public portal route %s without requiring sign-in',
    async (path) => {
      await request(path);
      expect(mocks.protect).not.toHaveBeenCalled();
    }
  );

  it.each([
    '/auth/unknown',
    '/auth/constructor',
    '/auth/forgot-password/private',
    '/private-account',
  ])('preserves sign-in protection outside the exact handoffs: %s', async (path) => {
    await expect(request(path)).rejects.toThrow('SIGN_IN_REQUIRED');
    expect(mocks.protect).toHaveBeenCalledTimes(1);
  });
});
