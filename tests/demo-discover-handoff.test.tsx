// @vitest-environment jsdom
import React, { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChatHandoff, CHAT_HANDOFF_STORAGE_KEY } from '../src/lib/chatHandoff';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const state = vi.hoisted(() => ({
  url: '/dashboard',
  replace: vi.fn(),
  props: {} as Record<string, unknown>,
  signedIn: true,
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: true }));
vi.mock('../src/app/MockProviders', () => ({
  useUser: () => ({
    isLoaded: true,
    user: state.signedIn
      ? { id: 'preview-user', fullName: 'Preview', username: 'preview', imageUrl: '' }
      : null,
  }),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(state.url.split('?')[1] ?? ''),
  useRouter: () => ({ replace: state.replace }),
}));
vi.mock('../src/hooks/useNavigation', () => ({ useNavigation: () => ({ navigate: vi.fn() }) }));
vi.mock('../src/components/screens/HomeSearchScreen', () => ({
  default: (props: Record<string, unknown>) => {
    state.props = props;
    return <textarea aria-label="Restored draft" defaultValue={String(props.initialDraft ?? '')} />;
  },
}));
import DashboardContent from '../src/components/chat/AccountConversationWorkspace';

describe('Discover handoff in local preview', () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    state.props = {};
    state.signedIn = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });
  it('restores a private story draft once and removes the token without sending', async () => {
    const handoff = createChatHandoff('Help me understand this story.', {
      storage: sessionStorage,
      document: 'Publisher excerpt and original reporting: https://example.org/story',
      languageCode: 'en',
    });
    if (!handoff.ok) throw new Error('Expected a valid handoff');
    state.url = handoff.returnUrl;
    await act(async () =>
      root.render(
        <StrictMode>
          <DashboardContent />
        </StrictMode>
      )
    );
    expect(state.props.initialDraft).toBe('Help me understand this story.');
    expect(state.props.initialDocument).toBe(
      'Publisher excerpt and original reporting: https://example.org/story'
    );
    expect(state.props.initialLanguageCode).toBe('en');
    expect(state.props.demoMode).toBe(true);
    expect(state.props.initialQuery).toBeUndefined();
    expect(state.replace).toHaveBeenCalledWith('/dashboard', { scroll: false });
    expect(sessionStorage.getItem(CHAT_HANDOFF_STORAGE_KEY)).toBeNull();
  });
  it('does not restore a mismatched token or leave private draft data behind', async () => {
    createChatHandoff('Private draft', { storage: sessionStorage });
    state.url = '/dashboard?handoff_id=invalid';
    await act(async () => root.render(<DashboardContent />));
    expect(state.props.initialDraft).toBeUndefined();
    expect(sessionStorage.getItem(CHAT_HANDOFF_STORAGE_KEY)).toBeNull();
    expect(state.replace).toHaveBeenCalledWith('/dashboard', { scroll: false });
  });
  it('restores a demo guest handoff without requiring a real account', async () => {
    state.signedIn = false;
    const handoff = createChatHandoff('Guest sample question', {
      storage: sessionStorage,
      document: 'Fictional context',
    });
    if (!handoff.ok) throw new Error('Expected handoff');
    state.url = handoff.returnUrl;
    await act(async () => root.render(<DashboardContent />));
    expect(state.props.initialDraft).toBe('Guest sample question');
    expect(state.props.initialDocument).toBe('Fictional context');
  });
  it('does not carry a restored story context into a different saved conversation', async () => {
    const handoff = createChatHandoff('Sample question', {
      storage: sessionStorage,
      document: 'Fictional context',
    });
    if (!handoff.ok) throw new Error('Expected handoff');
    state.url = handoff.returnUrl;
    await act(async () => root.render(<DashboardContent />));
    state.url = '/dashboard?chatId=demo-chat-1';
    await act(async () => root.render(<DashboardContent />));
    expect(state.props.initialDraft).toBeUndefined();
    expect(state.props.initialDocument).toBeUndefined();
    expect(state.props.activeConversation).toMatchObject({ id: 'demo-chat-1' });
  });
});
