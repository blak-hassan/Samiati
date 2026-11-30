import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const convex = vi.hoisted(() => ({ useConvexAuth: vi.fn(), useQuery: vi.fn() }));
vi.mock('convex/react', () => convex);

import { useConversationStats } from '../src/hooks/useConversationHistory';

function readHook<T>(read: () => T): T {
  let value: T | undefined;
  function Probe() {
    value = read();
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  return value!;
}

beforeEach(() => {
  vi.clearAllMocks();
  convex.useConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false });
  convex.useQuery.mockReturnValue({ conversationCount: 3, messageCount: 8, complete: true });
});

describe('useConversationStats account boundaries', () => {
  it('uses the current account in each query key', () => {
    readHook(() => useConversationStats('clerk_a'));
    readHook(() => useConversationStats('clerk_b'));
    expect(convex.useQuery.mock.calls.map(call => call[1])).toEqual([
      { expectedClerkId: 'clerk_a' },
      { expectedClerkId: 'clerk_b' },
    ]);
  });

  it.each([
    { accountId: 'clerk_a', isAuthenticated: true, isLoading: true },
    { accountId: 'clerk_a', isAuthenticated: false, isLoading: false },
    { accountId: null, isAuthenticated: true, isLoading: false },
  ])('skips the query and suppresses stale results while auth is not ready: %j', (auth) => {
    convex.useConvexAuth.mockReturnValue(auth);
    convex.useQuery.mockReturnValue({ conversationCount: 99, messageCount: 999, complete: false });

    const value = readHook(() => useConversationStats(auth.accountId));
    expect(convex.useQuery.mock.calls[0][1]).toBe('skip');
    expect(value.stats).toBeNull();
    expect(value.authenticated).toBe(false);
    expect(value.loading).toBe(auth.isLoading);
  });

  it('returns complete counts and preserves lower-bound status', () => {
    const complete = readHook(() => useConversationStats('clerk_a'));
    expect(complete).toEqual({
      stats: { conversationCount: 3, messageCount: 8, complete: true },
      loading: false,
      authenticated: true,
    });

    convex.useQuery.mockReturnValue({ conversationCount: 1000, messageCount: 1200, complete: false });
    const lowerBound = readHook(() => useConversationStats('clerk_a'));
    expect(lowerBound.stats).toEqual({ conversationCount: 1000, messageCount: 1200, complete: false });
  });

  it('keeps undefined query results loading only for a ready account', () => {
    convex.useQuery.mockReturnValue(undefined);
    const pending = readHook(() => useConversationStats('clerk_a'));
    expect(pending).toEqual({ stats: null, loading: true, authenticated: true });
  });
});
