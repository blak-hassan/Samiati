import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const mocks = vi.hoisted(() => ({
  screen: vi.fn(),
  searchParams: vi.fn(),
  thread: vi.fn(),
  list: vi.fn(),
  actions: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({
    isLoaded: true,
    user: { id: 'clerk-a', fullName: 'Owner', username: 'owner', imageUrl: 'avatar' },
  }),
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('../src/app/MockProviders', () => ({ useUser: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: mocks.searchParams,
}));
vi.mock('../src/hooks/useNavigation', () => ({ useNavigation: () => ({ navigate: vi.fn() }) }));
vi.mock('../src/hooks/useConversationHistory', () => ({
  useConversationList: mocks.list,
  useConversationThread: mocks.thread,
  useConversationActions: mocks.actions,
}));
vi.mock('../src/hooks/useManagedGeneration', () => ({
  useManagedGeneration: () => ({
    ready: true,
    canSubmit: false,
    capabilities: null,
    isLoadingCapabilities: false,
    request: null,
    busy: false,
    send: vi.fn(),
    recover: vi.fn(),
  }),
}));
vi.mock('../src/components/screens/HomeSearchScreen', () => ({
  default: (props: unknown) => {
    mocks.screen(props);
    return createElement('div', null, 'composer');
  },
}));

describe('connected dashboard hydration boundary', () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchParams.mockReturnValue(new URLSearchParams('chatId=selected-thread'));
    mocks.list.mockReturnValue({ conversations: [], authenticated: true, loading: false });
    mocks.actions.mockReturnValue({ save: vi.fn(), authenticated: true });
    mocks.thread.mockReturnValue({
      authenticated: true,
      loading: false,
      status: 'Exhausted',
      conversation: null,
      messages: [],
      loadMore: vi.fn(),
    });
  });

  it.each([
    { loading: true, unavailable: false, status: 'LoadingFirstPage' },
    { loading: false, unavailable: true, status: 'LoadingFirstPage' },
  ])(
    'does not mount an editable empty thread for incomplete/unavailable owned data: %j',
    async (state) => {
      vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
      if (state.unavailable) {
        mocks.list.mockReturnValue({
          conversations: [
            {
              id: 'available-thread',
              title: 'Available saved chat',
              date: 'today',
              messageCount: 1,
              isPinned: false,
              lastActive: 1,
            },
          ],
          authenticated: true,
          loading: false,
        });
      }
      mocks.thread.mockReturnValue({
        ...state,
        conversation: null,
        messages: [],
        loadMore: vi.fn(),
      });
      const { default: Workspace } =
        await import('../src/components/chat/AccountConversationWorkspace');
      const markup = renderToStaticMarkup(createElement(Workspace));
      expect(mocks.screen).not.toHaveBeenCalled();
      expect(markup).toContain('Start a new chat');
      if (state.unavailable) expect(markup).toContain('Open a saved session');
      vi.unstubAllEnvs();
    }
  );

  it('mounts the connected editor after account auth is ready for a new chat', async () => {
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
    mocks.searchParams.mockReturnValue(new URLSearchParams());
    const { default: Workspace } =
      await import('../src/components/chat/AccountConversationWorkspace');
    const markup = renderToStaticMarkup(createElement(Workspace));
    expect(mocks.screen).toHaveBeenCalledOnce();
    expect(markup).toContain('composer');
    expect(mocks.actions()).toMatchObject({ authenticated: true });
    vi.unstubAllEnvs();
  });
});
