// @vitest-environment jsdom
import React, { StrictMode } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conversation, Message } from '../src/types';
import { CHAT_HANDOFF_STORAGE_KEY, createChatHandoff } from '../src/lib/chatHandoff';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const domMocks = vi.hoisted(() => ({
  url: '/dashboard',
  setUrl: undefined as undefined | ((value: string) => void),
  user: { id: 'clerk-a', fullName: 'Owner', username: 'owner', imageUrl: 'avatar' } as null | {
    id: string;
    fullName: string;
    username: string;
    imageUrl: string;
  },
  thread: undefined as unknown,
  screenMounts: 0,
  screen: vi.fn(),
  list: vi.fn(),
  actions: vi.fn(),
  threadHook: vi.fn(),
  replace: vi.fn(),
  generation: null as unknown,
}));

vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ isLoaded: true, user: domMocks.user }) }));
vi.mock('../src/app/MockProviders', () => ({ useUser: vi.fn() }));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('../src/hooks/useNavigation', () => ({ useNavigation: () => ({ navigate: vi.fn() }) }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(domMocks.url.split('?')[1] ?? ''),
  useRouter: () => ({
    replace: (href: string, options?: { scroll: boolean }) => {
      domMocks.replace(href, options);
      domMocks.url = href;
      domMocks.setUrl?.(href);
    },
  }),
}));
vi.mock('../src/hooks/useConversationHistory', () => ({
  useConversationList: domMocks.list,
  useConversationThread: domMocks.threadHook,
  useConversationActions: domMocks.actions,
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
    ...((domMocks.generation as Record<string, unknown> | null) ?? {}),
  }),
}));
vi.mock('../src/components/screens/HomeSearchScreen', async () => {
  const ReactModule = await import('react');
  const { useEffect, useRef, useState } = ReactModule;
  function HomeSearchStub(props: Record<string, unknown>) {
    domMocks.screen(props);
    const [instance] = useState(() => ++domMocks.screenMounts);
    const [draft, setDraft] = useState(String(props.initialDraft ?? ''));
    const active = props.activeConversation as Conversation | null | undefined;
    const activeId = active?.id ?? null;
    const previousId = useRef(activeId);
    const [messages, setMessages] = useState<Message[]>(active?.messages ?? []);
    useEffect(() => {
      // Mirror the existing screen's reset on prop identity, including same-ID refreshes.
      setMessages(active?.messages ?? []);
      if (previousId.current !== activeId) {
        setDraft('');
        previousId.current = activeId;
      }
    }, [activeId, active]);
    const navigate = props.navigate as (screen: string, params?: Record<string, unknown>) => void;
    const save = props.onSaveChat as (
      id: string | null,
      current: Message[],
      language?: { name: string; code: string }
    ) => void;
    return ReactModule.createElement(
      'section',
      { 'data-testid': 'composer', 'data-instance': instance },
      ReactModule.createElement('input', {
        'aria-label': 'Composer draft',
        value: draft,
        onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
          setDraft(event.currentTarget.value),
      }),
      ReactModule.createElement(
        'output',
        { 'data-testid': 'local-messages' },
        messages.map((item) => item.text).join('|')
      ),
      ReactModule.createElement(
        'button',
        {
          onClick: () =>
            setMessages((current) => [
              ...current,
              {
                id: `local-${current.length + 1}`,
                sender: 'user',
                text: `local answer ${current.length + 1}`,
                timestamp: new Date(1_700_000_000_000 + current.length),
              },
            ]),
        },
        'Add local answer'
      ),
      ReactModule.createElement(
        'button',
        { onClick: () => save(active?.id ?? null, messages, { name: 'Swahili', code: 'sw' }) },
        'Save answers'
      ),
      ReactModule.createElement(
        'button',
        { onClick: () => (props.onNewChat as () => void)() },
        'Start a new chat'
      ),
      ReactModule.createElement(
        'button',
        { onClick: () => navigate('HOME_CHAT', { chatId: 'selected-thread' }) },
        'Open another thread'
      )
    );
  }
  return {
    default: HomeSearchStub,
  };
});

let Workspace: React.ComponentType;
let root: Root | undefined;
let container: HTMLDivElement;

function readyThread(conversationId: string, text = 'saved answer') {
  const message: Message = {
    id: `${conversationId}-message`,
    sender: 'user',
    text,
    timestamp: new Date(1_700_000_000_000),
  };
  const conversation: Conversation = {
    id: conversationId,
    title: 'Saved conversation',
    date: 'today',
    messageCount: 1,
    isPinned: false,
    messages: [message],
    lastActive: 1,
  };
  return {
    authenticated: true,
    loading: false,
    status: 'Exhausted',
    conversation,
    messages: conversation.messages,
    loadMore: vi.fn(),
    unavailable: false,
  };
}

async function renderApp(options: { url?: string; userId?: string; strict?: boolean } = {}) {
  domMocks.url = options.url ?? '/dashboard';
  domMocks.user = {
    id: options.userId ?? 'clerk-a',
    fullName: 'Owner',
    username: 'owner',
    imageUrl: 'avatar',
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  domMocks.setUrl = (href) => {
    domMocks.url = href;
    root?.render(
      options.strict
        ? React.createElement(StrictMode, null, React.createElement(Workspace))
        : React.createElement(Workspace)
    );
  };
  const child = React.createElement(Workspace);
  await act(async () =>
    root?.render(options.strict ? React.createElement(StrictMode, null, child) : child)
  );
}

async function rerender(options: { userId?: string; strict?: boolean } = {}) {
  if (options.userId) {
    domMocks.user = {
      id: options.userId,
      fullName: 'Owner',
      username: 'owner',
      imageUrl: 'avatar',
    };
  }
  const child = React.createElement(Workspace);
  await act(async () =>
    root?.render(options.strict ? React.createElement(StrictMode, null, child) : child)
  );
}

async function click(label: string) {
  const button = [...container.querySelectorAll('button')].find(
    (item) => item.textContent === label
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  await act(async () => button.click());
}

async function typeIntoComposer(value: string) {
  const input = container.querySelector('input[aria-label="Composer draft"]') as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(async () => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
  vi.resetModules();
  domMocks.url = '/dashboard';
  domMocks.user = { id: 'clerk-a', fullName: 'Owner', username: 'owner', imageUrl: 'avatar' };
  domMocks.thread = undefined;
  domMocks.generation = null;
  domMocks.screenMounts = 0;
  domMocks.setUrl = undefined;
  vi.clearAllMocks();
  sessionStorage.clear();
  domMocks.list.mockReturnValue({ conversations: [], authenticated: true, loading: false });
  domMocks.actions.mockReturnValue({
    authenticated: true,
    save: vi.fn().mockResolvedValue('created-thread'),
  });
  domMocks.threadHook.mockImplementation((_account: string, conversationId: string | null) =>
    conversationId && domMocks.thread
      ? domMocks.thread
      : {
          authenticated: true,
          loading: false,
          status: 'Exhausted',
          conversation: null,
          messages: [],
          loadMore: vi.fn(),
          unavailable: false,
        }
  );
  ({ default: Workspace } = await import('../src/components/chat/AccountConversationWorkspace'));
});

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  container?.remove();
  vi.unstubAllEnvs();
});

describe('dashboard DOM lifecycle', () => {
  it.each([true, false])(
    'recovers from duplicate handoff parameters with provider=%s',
    async (hasProvider) => {
      if (!hasProvider) vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
      await renderApp({ url: '/dashboard?handoff_id=one&handoff_id=two' });
      expect(container.querySelector('[data-testid="composer"]')).not.toBeNull();
      expect(domMocks.url).toBe('/dashboard');
      expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBeUndefined();
    }
  );
  it('keeps no-provider handoff state scoped to one account across A to B to A', async () => {
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
    const result = createChatHandoff('Account A private draft', {
      storage: sessionStorage,
      createId: () => 'b12a1f07-1f8a-4da0-a001-000000000010',
    });
    if (!result.ok) throw new Error('Expected handoff creation to succeed');
    await renderApp({ url: result.returnUrl, userId: 'clerk-a' });
    await vi.waitFor(() =>
      expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBe('Account A private draft')
    );

    await rerender({ userId: 'clerk-b' });
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBeUndefined();
    expect(container.querySelector('input[aria-label="Composer draft"]')).toHaveProperty(
      'value',
      ''
    );

    await rerender({ userId: 'clerk-a' });
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBeUndefined();
    expect(container.querySelector('input[aria-label="Composer draft"]')).toHaveProperty(
      'value',
      ''
    );
  });

  it('handles a changed opaque token in the same mounted route exactly once', async () => {
    const first = createChatHandoff('First private draft', {
      storage: sessionStorage,
      createId: () => 'b12a1f07-1f8a-4da0-a001-000000000011',
    });
    if (!first.ok) throw new Error('Expected first handoff creation to succeed');
    await renderApp({ url: first.returnUrl, strict: true });
    await vi.waitFor(() =>
      expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBe('First private draft')
    );
    await click('Start a new chat');
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBeUndefined();

    const second = createChatHandoff('Second private draft', {
      storage: sessionStorage,
      createId: () => 'b12a1f07-1f8a-4da0-a001-000000000012',
    });
    if (!second.ok) throw new Error('Expected second handoff creation to succeed');
    domMocks.url = second.returnUrl;
    await rerender({ strict: true });
    await vi.waitFor(() =>
      expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBe('Second private draft')
    );
  });

  it('restores a tab handoff once in the ready account, strips the token, and isolates a later account', async () => {
    const result = createChatHandoff('Private restored draft', {
      storage: sessionStorage,
      createId: () => 'b12a1f07-1f8a-4da0-a001-000000000001',
      document: 'Private publisher excerpt https://example.org/report',
      languageCode: 'luo',
    });
    if (!result.ok) throw new Error('Expected handoff creation to succeed');
    const remove = vi.spyOn(Storage.prototype, 'removeItem');
    await renderApp({ url: result.returnUrl, strict: true });
    await vi.waitFor(() => expect(domMocks.screen).toHaveBeenCalled());
    expect(domMocks.screen.mock.calls.at(-1)?.[0]).toMatchObject({
      initialDraft: 'Private restored draft',
      initialDocument: 'Private publisher excerpt https://example.org/report',
      initialLanguageCode: 'luo',
    });
    expect(domMocks.replace).toHaveBeenCalledWith('/dashboard', { scroll: false });
    expect(sessionStorage.getItem(CHAT_HANDOFF_STORAGE_KEY)).toBeNull();
    expect(remove.mock.calls.filter(([key]) => key === CHAT_HANDOFF_STORAGE_KEY)).toHaveLength(1);

    await typeIntoComposer('edited private draft');
    await rerender({ userId: 'clerk-b', strict: true });
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBeUndefined();
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDocument).toBeUndefined();
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialLanguageCode).toBeUndefined();
    expect(container.querySelector('input[aria-label="Composer draft"]')).toHaveProperty(
      'value',
      ''
    );
  });

  it('waits for protected account readiness before consuming a handoff', async () => {
    const result = createChatHandoff('Wait for account readiness', {
      storage: sessionStorage,
      createId: () => 'b12a1f07-1f8a-4da0-a001-000000000002',
    });
    if (!result.ok) throw new Error('Expected handoff creation to succeed');
    domMocks.list.mockReturnValue({ conversations: [], authenticated: false, loading: true });
    await renderApp({ url: result.returnUrl });
    expect(domMocks.screen).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CHAT_HANDOFF_STORAGE_KEY)).not.toBeNull();
    domMocks.list.mockReturnValue({ conversations: [], authenticated: true, loading: false });
    await rerender();
    await vi.waitFor(() => expect(domMocks.screen).toHaveBeenCalled());
    expect(domMocks.screen.mock.calls.at(-1)?.[0].initialDraft).toBe('Wait for account readiness');
  });

  it('keeps a selected thread read-only until hydrated history arrives, then mounts the editor', async () => {
    domMocks.thread = {
      authenticated: true,
      loading: true,
      status: 'LoadingFirstPage',
      conversation: null,
      messages: [],
      loadMore: vi.fn(),
      unavailable: false,
    };
    await renderApp({ url: '/dashboard?chatId=selected-thread' });
    expect(container.querySelector('[data-testid="composer"]')).toBeNull();
    expect(container.textContent).toContain('Loading saved conversation');
    domMocks.thread = readyThread('selected-thread', 'hydrated answer');
    await rerender();
    expect(container.querySelector('[data-testid="composer"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="local-messages"]')?.textContent).toBe(
      'hydrated answer'
    );
  });

  it('adopts its saved URL without remounting the draft editor or losing local input/messages', async () => {
    await renderApp({ url: '/dashboard?draft=initial%20draft' });
    const editor = container.querySelector('[data-testid="composer"]') as HTMLElement;
    const instance = editor.dataset.instance;
    await typeIntoComposer('typed after the draft URL');
    await click('Add local answer');
    await click('Save answers');
    await vi.waitFor(() =>
      expect(domMocks.replace).toHaveBeenCalledWith('/dashboard?chatId=created-thread', {
        scroll: false,
      })
    );
    await vi.waitFor(() =>
      expect(
        (container.querySelector('[data-testid="composer"]') as HTMLElement | null)?.dataset
          .instance
      ).toBe(instance)
    );
    expect(container.querySelector('input[aria-label="Composer draft"]')).toHaveProperty(
      'value',
      'typed after the draft URL'
    );
    expect(container.querySelector('[data-testid="local-messages"]')?.textContent).toBe(
      'local answer 1'
    );
    await click('Save answers');
    const save = domMocks.actions().save as ReturnType<typeof vi.fn>;
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0].clientRequestId).toBe(save.mock.calls[0][0].clientRequestId);
    expect(save.mock.calls[1][0].conversationId).toBe('created-thread');
  });

  it('keeps local messages through reactive refreshes while a save is pending', async () => {
    let finishSave!: (id: string) => void;
    const save = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          finishSave = resolve;
        })
    );
    domMocks.actions.mockReturnValue({ authenticated: true, save });
    domMocks.thread = readyThread('selected-thread', 'initial server message');
    await renderApp({ url: '/dashboard?chatId=selected-thread' });
    await click('Add local answer');
    const instance = container
      .querySelector('[data-testid="composer"]')
      ?.getAttribute('data-instance');
    await click('Save answers');
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    domMocks.thread = readyThread('selected-thread', 'new reactive message');
    await rerender();
    expect(container.querySelector('[data-testid="composer"]')?.getAttribute('data-instance')).toBe(
      instance
    );
    expect(container.querySelector('[data-testid="local-messages"]')?.textContent).toBe(
      'initial server message|local answer 2'
    );
    expect(container.textContent).toContain('Saving conversation');
    await act(async () => finishSave('selected-thread'));
    await vi.waitFor(() => expect(container.textContent).toContain('Conversation saved.'));
  });

  it('keeps both server-persisted turns through a complete refresh and overlays the second request once', async () => {
    const messages: Message[] = [
      { id: 'before', sender: 'user', text: 'Earlier question', timestamp: new Date(1) },
      { id: 'u_request-1', sender: 'user', text: 'First turn', timestamp: new Date(2) },
      { id: 'a_request-1', sender: 'ai', text: 'First answer', timestamp: new Date(3) },
      { id: 'u_request-2', sender: 'user', text: 'Second turn', timestamp: new Date(4) },
      { id: 'a_request-2', sender: 'ai', text: 'Second answer', timestamp: new Date(5) },
    ];
    const summary = {
      id: 'selected-thread',
      title: 'Two turns',
      date: 'today',
      messageCount: 3,
      isPinned: false,
      lastActive: 5,
    };
    domMocks.thread = {
      authenticated: true,
      loading: false,
      status: 'Exhausted',
      conversation: { ...summary, messages: messages.slice(0, 3) },
      messages: messages.slice(0, 3),
      loadMore: vi.fn(),
      unavailable: false,
    };
    await renderApp({ url: '/dashboard?chatId=selected-thread' });
    domMocks.thread = {
      ...((domMocks.thread as Record<string, unknown> | null) ?? {}),
      conversation: { ...summary, messageCount: 5, messages },
      messages,
    };
    domMocks.generation = {
      request: {
        requestId: 'request-2',
        conversationId: 'selected-thread',
        status: 'succeeded',
        createdAt: 4,
        languageCode: 'sw',
        userMessage: {
          id: 'u_request-2',
          text: 'Second turn',
          timestamp: 4,
          sender: 'user',
          targetLanguage: 'sw',
        },
        assistantMessage: {
          id: 'a_request-2',
          text: 'Second answer',
          timestamp: 5,
          sender: 'ai',
          targetLanguage: 'sw',
        },
      },
    };
    await rerender();
    const props = domMocks.screen.mock.calls.at(-1)?.[0] as {
      activeConversation: Conversation;
      managedGeneration: { request: { assistantMessage: { id: string } } };
    };
    expect(props.activeConversation.messages.map(({ id }) => id)).toEqual(
      messages.map(({ id }) => id)
    );
    expect(container.textContent).toContain(
      'Earlier question|First turn|First answer|Second turn|Second answer'
    );
    expect(props.managedGeneration.request.assistantMessage.id).toBe('a_request-2');
    expect(domMocks.actions().save).not.toHaveBeenCalled();
  });

  it('resets the canvas on explicit thread and New Chat navigation', async () => {
    await renderApp();
    const initial = container
      .querySelector('[data-testid="composer"]')
      ?.getAttribute('data-instance');
    await click('Open another thread');
    expect(container.querySelector('[data-testid="composer"]')).toBeNull();
    domMocks.thread = readyThread('selected-thread');
    await rerender();
    const selected = container
      .querySelector('[data-testid="composer"]')
      ?.getAttribute('data-instance');
    expect(selected).not.toBe(initial);
    await click('Start a new chat');
    const fresh = container
      .querySelector('[data-testid="composer"]')
      ?.getAttribute('data-instance');
    expect(fresh).not.toBe(selected);
  });

  it('unmounts account-private composer state when the account changes', async () => {
    await renderApp();
    await typeIntoComposer('private account draft');
    const firstInstance = container
      .querySelector('[data-testid="composer"]')
      ?.getAttribute('data-instance');
    await rerender({ userId: 'clerk-b' });
    expect(
      container.querySelector('[data-testid="composer"]')?.getAttribute('data-instance')
    ).not.toBe(firstInstance);
    expect(container.querySelector('input[aria-label="Composer draft"]')).toHaveProperty(
      'value',
      ''
    );
  });

  it('remains usable when Strict Mode replays provider lifecycle effects', async () => {
    await renderApp({ strict: true });
    await click('Add local answer');
    await click('Save answers');
    await vi.waitFor(() => expect(domMocks.actions().save).toHaveBeenCalledOnce());
    expect(container.querySelector('[data-testid="local-messages"]')?.textContent).toBe(
      'local answer 1'
    );
  });
});
