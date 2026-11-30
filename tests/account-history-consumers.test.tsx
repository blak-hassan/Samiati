import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const state = vi.hoisted(() => ({
  user: { id: 'clerk_a' } as { id: string } | null,
  demo: false,
  convexAuth: { isAuthenticated: true, isLoading: false },
  useConvexAuth: vi.fn(),
  query: vi.fn(),
  stats: {
    stats: null as null | { conversationCount: number; messageCount: number; complete: boolean },
    loading: false,
    authenticated: true,
  },
}));
vi.mock('convex/react', () => ({ useConvexAuth: state.useConvexAuth, useQuery: state.query }));
vi.mock('@/components/shared/ServiceUnavailable', () => ({ ServiceUnavailable: () => null }));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children }: { children?: ReactElement }) => children ?? null,
}));
vi.mock('@/lib/utils', () => ({
  cn: (...classes: Array<string | false | undefined>) => classes.filter(Boolean).join(' '),
}));
vi.mock('@/hooks/useAppUser', () => ({ useAppUser: () => ({ user: state.user }) }));
vi.mock('@/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('@/hooks/useConversationHistory', () => ({ useConversationStats: () => state.stats }));

import AllAchievementsScreen from '../src/components/screens/AllAchievementsScreen';

function render(node: ReactElement) {
  return renderToStaticMarkup(node);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://convex.test');
  state.user = { id: 'clerk_a' };
  state.demo = false;
  state.convexAuth = { isAuthenticated: true, isLoading: false };
  state.useConvexAuth.mockImplementation(() => state.convexAuth);
  state.query.mockReturnValue({
    contribution: { accepted: 0, voiceAccepted: 0, validationCount: 0 },
  });
  state.stats = { stats: null, loading: false, authenticated: true };
});

afterEach(() => vi.unstubAllEnvs());

describe('account-owned profile history consumers', () => {
  it('does not mount provider queries for guest identity', () => {
    state.user = null;
    render(createElement(AllAchievementsScreen, { goBack: vi.fn() }));
    expect(state.query).not.toHaveBeenCalled();
    expect(state.useConvexAuth).not.toHaveBeenCalled();
  });

  it('does not mount provider queries for demo identity', () => {
    const user = { id: 'demo-id' };
    const demo = true;
    state.user = user;
    state.demo = demo;
    render(createElement(AllAchievementsScreen, { goBack: vi.fn() }));
    expect(state.query).not.toHaveBeenCalled();
    expect(state.useConvexAuth).not.toHaveBeenCalled();
  });

  it('keys the dashboard query to the authenticated Clerk identity', () => {
    render(createElement(AllAchievementsScreen, { goBack: vi.fn() }));
    expect(state.query.mock.calls[0][1]).toEqual({ expectedClerkId: 'clerk_a' });
  });

  it('skips identity queries until Convex authentication is ready', () => {
    state.convexAuth = { isAuthenticated: false, isLoading: false };
    render(createElement(AllAchievementsScreen, { goBack: vi.fn() }));
    expect(state.query.mock.calls[0][1]).toBe('skip');
  });

  it('keeps unknown and bounded conversation counts explicit', () => {
    expect(render(createElement(AllAchievementsScreen, { goBack: vi.fn() }))).toContain('—');
    state.stats = {
      stats: { conversationCount: 0, messageCount: 0, complete: false },
      loading: false,
      authenticated: true,
    };
    const incomplete = render(createElement(AllAchievementsScreen, { goBack: vi.fn() }));
    expect(incomplete).toContain('History incomplete');
    expect(incomplete).toContain('≥0 conversations');
    state.stats = {
      stats: { conversationCount: 1000, messageCount: 4000, complete: false },
      loading: false,
      authenticated: true,
    };
    const html = render(createElement(AllAchievementsScreen, { goBack: vi.fn() }));
    expect(html).toContain('Recognized');
    expect(html).toContain('≥1000 conversations');
  });
});
