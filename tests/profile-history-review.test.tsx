import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const state = vi.hoisted(() => ({
  user: { id: 'clerk_a', fullName: 'Current account' } as { id: string; fullName: string } | null,
  demo: false,
  auth: { isAuthenticated: true, isLoading: false },
  query: vi.fn(),
  stats: vi.fn(),
  profile: vi.fn(),
  convexAuth: vi.fn(),
}));
vi.mock('next/dynamic', () => ({
  default: () => (props: unknown) => {
    state.profile(props);
    return null;
  },
}));
vi.mock('convex/react', () => ({ useConvexAuth: state.convexAuth, useQuery: state.query }));
vi.mock('@/hooks/useAppUser', () => ({ useAppUser: () => ({ user: state.user, languages: [] }) }));
vi.mock('@/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }),
}));
vi.mock('@/hooks/useConversationHistory', () => ({ useConversationStats: state.stats }));
vi.mock('@/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('@/components/shared/ServiceUnavailable', () => ({ ServiceUnavailable: () => null }));
import ProfilePage from '../src/app/dashboard/profile/page';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
  state.user = { id: 'clerk_a', fullName: 'Current account' };
  state.demo = false;
  state.auth = { isAuthenticated: true, isLoading: false };
  state.convexAuth.mockImplementation(() => state.auth);
  state.query.mockReturnValue(undefined);
  state.stats.mockReturnValue({ stats: null, loading: true, authenticated: true });
});
afterEach(() => vi.unstubAllEnvs());
const render = () => renderToStaticMarkup(createElement(ProfilePage));
const props = () => state.profile.mock.calls.at(-1)![0];

describe('profile account-history integration review', () => {
  it.each(['guest', 'demo', 'disconnected'])('skips protected hooks for %s', (mode) => {
    if (mode === 'guest') state.user = null;
    if (mode === 'demo') state.demo = true;
    if (mode === 'disconnected') vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
    render();
    expect(state.query).not.toHaveBeenCalled();
    expect(state.stats).not.toHaveBeenCalled();
    expect(state.convexAuth).not.toHaveBeenCalled();
  });

  it.each(['https://example.convex.cloud', ''])(
    'lets the demo profile manage local languages with Convex URL %s',
    (convexUrl) => {
      state.demo = true;
      vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', convexUrl);

      render();

      expect(props()).toMatchObject({ canManageLanguages: true, isOwnProfile: false });
      expect(state.query).not.toHaveBeenCalled();
      expect(state.stats).not.toHaveBeenCalled();
      expect(state.convexAuth).not.toHaveBeenCalled();
    }
  );

  it('keeps the language management action off the guest profile', () => {
    state.user = null;

    render();

    expect(props().canManageLanguages).not.toBe(true);
    expect(props().isOwnProfile).toBe(false);
  });

  it('keeps unknown counts unknown and binds both query families to the current account', () => {
    render();
    expect(state.query.mock.calls[0][1]).toEqual({ expectedClerkId: 'clerk_a' });
    expect(state.stats).toHaveBeenCalledWith('clerk_a');
    expect(props()).toMatchObject({ conversationCount: null, messageCount: null });
    state.user = { id: 'clerk_b', fullName: 'Second account' };
    render();
    expect(state.query.mock.calls.at(-1)![1]).toEqual({ expectedClerkId: 'clerk_b' });
    expect(state.stats).toHaveBeenLastCalledWith('clerk_b');
  });

  it('passes lower-bound status to the profile count display', () => {
    state.stats.mockReturnValue({
      stats: { conversationCount: 1000, messageCount: 2000, complete: false },
      loading: false,
      authenticated: true,
    });
    render();
    expect(props()).toMatchObject({
      conversationCount: 1000,
      messageCount: 2000,
      conversationStatsComplete: false,
    });
  });

  it('does not display cached private dashboard data when account auth is no longer ready', () => {
    state.auth = { isAuthenticated: false, isLoading: true };
    state.query.mockReturnValue({ profile: { name: 'Cached private profile', isMe: true } });
    render();
    expect(state.query.mock.calls[0][1]).toBe('skip');
    expect(state.stats).toHaveBeenCalledWith(null);
    expect(props().dashboard).toBeNull();
    expect(props().user.name).toBe('Current account');
  });
});
