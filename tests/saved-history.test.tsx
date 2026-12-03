import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Conversation } from '../src/types';

type RouteScreenProps = {
  conversations: Conversation[];
  metadataOnly: boolean;
  loadedCount: number;
  hasMore: boolean;
  setConversations: (conversations: Conversation[]) => void;
  onChatSelect: (id: string) => void;
  onStartChat: () => void;
  onLoadMore: () => void;
  onRename: (id: string, title: string) => Promise<unknown>;
  onTogglePin: (id: string, isPinned: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
};

const mocks = vi.hoisted(() => ({
  demoMode: false,
  clerkUser: vi.fn(),
  routerPush: vi.fn(),
  useList: vi.fn(),
  useActions: vi.fn(),
  screenProps: undefined as RouteScreenProps | undefined,
  actions: {
    rename: vi.fn(),
    pin: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@clerk/nextjs', () => ({ useUser: mocks.clerkUser }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.routerPush }) }));
vi.mock('../src/lib/appMode', () => ({ get isDemoMode() { return mocks.demoMode; } }));
vi.mock('../src/hooks/useConversationHistory', () => ({
  useConversationList: mocks.useList,
  useConversationActions: mocks.useActions,
}));
vi.mock('../src/components/screens/SavedConversationsScreen', () => ({
  default: (props: RouteScreenProps) => {
    mocks.screenProps = props;
    return createElement('div', { 'data-saved-screen': true });
  },
}));

import SavedConversationsPage from '../src/app/dashboard/saved-conversations/page';
import { runSavedConversationMutation } from '../src/lib/savedConversationActions';

function renderRoute() {
  return renderToStaticMarkup(createElement(SavedConversationsPage));
}

function getScreenProps(): RouteScreenProps {
  if (!mocks.screenProps) throw new Error('Saved sessions screen was not rendered');
  return mocks.screenProps;
}

const metadata = {
  id: 'owned-session',
  title: 'Kiswahili proverb',
  date: 'Nov 9, 2026',
  messageCount: 4,
  isPinned: false,
  lastActive: 1,
  language: 'Swahili',
  category: 'proverb' as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.demoMode = false;
  mocks.clerkUser.mockReturnValue({ isLoaded: true, isSignedIn: true, user: { id: 'clerk-user-a' } });
  mocks.useList.mockReturnValue({
    conversations: [metadata], loading: false, authenticated: true, status: 'CanLoadMore', loadMore: vi.fn(),
  });
  mocks.useActions.mockReturnValue(mocks.actions);
});

afterEach(() => {
  mocks.screenProps = undefined;
});

describe('saved-history route', () => {
  it('keeps provider hooks out of demo mode and gives signed-out users a sign-in state', () => {
    mocks.demoMode = true;
    expect(renderRoute()).toContain('data-saved-screen');
    expect(getScreenProps().conversations.length).toBeGreaterThan(0);
    expect(mocks.clerkUser).not.toHaveBeenCalled();
    expect(mocks.useList).not.toHaveBeenCalled();

    mocks.demoMode = false;
    mocks.clerkUser.mockReturnValue({ isLoaded: true, isSignedIn: false, user: null });
    expect(renderRoute()).toContain('Sign in to view saved sessions');
    expect(mocks.useList).not.toHaveBeenCalled();
  });

  it('binds list and mutations to the signed-in Clerk ID and opens only owned IDs', async () => {
    const loadMore = vi.fn();
    mocks.useList.mockReturnValue({ conversations: [metadata], loading: false, authenticated: true, status: 'CanLoadMore', loadMore });
    mocks.useActions.mockReturnValue(mocks.actions);
    renderRoute();

    expect(mocks.useList).toHaveBeenCalledWith('clerk-user-a');
    expect(mocks.useActions).toHaveBeenCalledWith('clerk-user-a');
    const props = getScreenProps();
    expect(props).toMatchObject({ metadataOnly: true, loadedCount: 1, hasMore: true });
    expect(props.conversations[0]).toMatchObject({ id: 'owned-session', messages: [] });
    props.onChatSelect('owned-session');
    expect(mocks.routerPush).toHaveBeenCalledWith('/dashboard?chatId=owned-session');
    props.onStartChat();
    expect(mocks.routerPush).toHaveBeenCalledWith('/dashboard');
    props.onLoadMore();
    expect(loadMore).toHaveBeenCalledWith(100);

    await props.onRename('owned-session', 'Renamed');
    await props.onTogglePin('owned-session', true);
    await props.onDelete('owned-session');
    expect(mocks.actions.rename).toHaveBeenCalledWith('owned-session', 'Renamed');
    expect(mocks.actions.pin).toHaveBeenCalledWith('owned-session', true);
    expect(mocks.actions.delete).toHaveBeenCalledWith('owned-session');
    expect(props.setConversations).toBeTypeOf('function');
  });

  it('renders a loading account state without mounting history queries', () => {
    mocks.clerkUser.mockReturnValue({ isLoaded: false, isSignedIn: false, user: null });
    expect(renderRoute()).toContain('Loading account');
    expect(mocks.useList).not.toHaveBeenCalled();
  });

  it('waits for Convex authentication instead of showing an empty saved account', () => {
    mocks.useList.mockReturnValue({ conversations: [], authenticated: false, loading: false });
    expect(renderRoute()).toContain('Connecting account history');
    expect(mocks.screenProps).toBeUndefined();
  });
});

describe('saved-history screen metadata presentation', () => {
  it('shows loaded count, paging, and metadata-only copy without transcript text', async () => {
    vi.doUnmock('../src/components/screens/SavedConversationsScreen');
    vi.doMock('../src/components/ui/button', () => ({
      Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => createElement('button', props, children),
    }));
    vi.doMock('../src/components/ui/input', async () => {
      const ReactModule = await import('react');
      return { Input: ReactModule.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>((props, ref) => createElement('input', { ...props, ref })) };
    });
    vi.doMock('../src/components/ui/dropdown-menu', () => {
      const passthrough = ({ children }: { children: React.ReactNode }) => createElement(Fragment, null, children);
      return {
        DropdownMenu: passthrough,
        DropdownMenuContent: passthrough,
        DropdownMenuItem: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => createElement('button', props, children),
        DropdownMenuSeparator: () => null,
        DropdownMenuTrigger: passthrough,
      };
    });
    const { default: SavedConversationsScreen } = await import('../src/components/screens/SavedConversationsScreen');
    const conversation: Conversation = { ...metadata, messages: [] };
    const html = renderToStaticMarkup(createElement(SavedConversationsScreen, {
      navigate: vi.fn(),
      goBack: vi.fn(),
      conversations: [conversation],
      setConversations: vi.fn(),
      onChatSelect: vi.fn(),
      onStartChat: vi.fn(),
      onRename: vi.fn(),
      onTogglePin: vi.fn(),
      onDelete: vi.fn(),
      metadataOnly: true,
      loadedCount: 25,
      hasMore: true,
      onLoadMore: vi.fn(),
    }));
    expect(html).toContain('25 sessions');
    expect(html).toContain('Load more sessions');
    expect(html).toContain('Search covers session titles, languages, and categories.');
    expect(html).toContain('Open to read saved messages');
    expect(html).not.toContain('No messages yet');
    expect(html).not.toContain('Private transcript body');
  });

  it('keeps pending mutations pending and converts failure into visible safe feedback', async () => {
    let rejectOperation!: (reason?: unknown) => void;
    const operation = vi.fn(() => new Promise<void>((_resolve, reject) => { rejectOperation = reject; }));
    const pending: boolean[] = [];
    const errors: Array<string | null> = [];
    const resultPromise = runSavedConversationMutation(operation, {
      pending: (value) => pending.push(value),
      error: (value) => errors.push(value),
    });
    expect(pending).toEqual([true]);
    rejectOperation(new Error('backend details are not shown'));
    await expect(resultPromise).resolves.toBe(false);
    expect(pending).toEqual([true, false]);
    expect(errors).toEqual([null, 'Could not update saved sessions. Please try again.']);
  });
});
