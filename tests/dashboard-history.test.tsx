import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { Message } from '../src/types';
import {
  adoptSavedConversationView,
  ConversationSaveCoordinator,
  createConversationView,
  hydrateConversationView,
  selectConversationView,
  shouldMountConversationEditor,
  shouldLoadMoreConversationMessages,
} from '../src/lib/conversationWorkspace';

const userMessage = (id: string, text: string): Message => ({
  id,
  sender: 'user',
  text,
  timestamp: new Date(1_700_000_000_000),
  targetLanguage: 'sw',
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe('dashboard conversation save coordination', () => {
  it('pages a selected transcript through the 500-message cap before marking it complete', () => {
    expect(shouldLoadMoreConversationMessages('LoadingFirstPage', 0, 500, null)).toBe(false);
    expect(shouldLoadMoreConversationMessages('CanLoadMore', 50, 500, 50)).toBe(false);
    expect(shouldLoadMoreConversationMessages('CanLoadMore', 50, 500, null)).toBe(true);
    expect(shouldLoadMoreConversationMessages('CanLoadMore', 150, 500, 50)).toBe(true);
    expect(shouldLoadMoreConversationMessages('CanLoadMore', 500, 500, 450)).toBe(false);
    expect(shouldLoadMoreConversationMessages('CanLoadMore', 500, 501, 400)).toBe(false);
    expect(shouldLoadMoreConversationMessages('Exhausted', 150, 500, 50)).toBe(false);
  });

  it('resets account lanes and ignores a save completion after an account switch', async () => {
    const pending = deferred<string>();
    const onSaved = vi.fn();
    const persist = vi.fn(() => pending.promise);
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi
        .fn()
        .mockReturnValueOnce('draft-a')
        .mockReturnValueOnce('request-a')
        .mockReturnValue('fresh'),
      persist,
      onFeedback: vi.fn(),
      onSaved,
    });
    coordinator.save([userMessage('m1', 'hello')]);
    await flush();
    coordinator.setAccount('clerk-b');
    pending.resolve('server-a');
    await flush();
    expect(onSaved).not.toHaveBeenCalled();
    expect(coordinator.getActiveEpoch()).toBe(1);
    coordinator.dispose();
  });

  it('retries a partially completed write with the same request key and message identities', async () => {
    const feedback = vi.fn();
    const saved = vi.fn();
    const persist = vi
      .fn()
      .mockRejectedValueOnce(new Error('append failed'))
      .mockResolvedValueOnce('server-1');
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi.fn().mockReturnValueOnce('draft-1').mockReturnValueOnce('request-1'),
      persist,
      onFeedback: feedback,
      onSaved: saved,
    });
    coordinator.save([userMessage('m1', 'hello')], { name: 'Swahili', code: 'sw' });
    await flush();
    expect(feedback).toHaveBeenLastCalledWith({
      status: 'error',
      message: 'append failed',
      retryAvailable: true,
    });
    coordinator.retry();
    await flush();
    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[0][0]).toEqual(persist.mock.calls[1][0]);
    expect(persist.mock.calls[0][0]).toMatchObject({
      clientRequestId: 'request-1',
      language: 'Swahili',
      languageCode: 'sw',
      messages: [{ id: 'm1', targetLanguage: 'sw', timestamp: new Date(1_700_000_000_000) }],
    });
    expect(saved).toHaveBeenCalledWith('server-1', 0);
    coordinator.dispose();
  });

  it('survives Strict Mode cleanup replay and blocks queued work from the old generation', async () => {
    const first = deferred<string>();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue('server-new');
    const saved = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi.fn().mockReturnValue('stable-request'),
      persist,
      onFeedback: vi.fn(),
      onSaved: saved,
    });
    coordinator.save([userMessage('old-1', 'old snapshot')]);
    coordinator.save([userMessage('old-2', 'queued old snapshot')]);
    await flush();
    coordinator.suspend();
    coordinator.resume();
    first.resolve('server-old');
    await flush();
    await flush();
    expect(persist).toHaveBeenCalledTimes(1);
    expect(saved).not.toHaveBeenCalled();

    coordinator.save([userMessage('new-1', 'new generation')]);
    await flush();
    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[1][0].messages[0].id).toBe('new-1');
    expect(saved).toHaveBeenCalledWith('server-new', 1);
    coordinator.dispose();
  });

  it('keeps a fully hydrated canvas stable through refreshes and own-save URL adoption', () => {
    const loaded = {
      id: 'thread-1',
      title: 'Original title',
      date: 'today',
      messageCount: 1,
      isPinned: false,
      messages: [userMessage('m1', 'original')],
      lastActive: 1,
    };
    const waiting = createConversationView('thread-1');
    const hydrated = hydrateConversationView(waiting, 'thread-1', loaded);
    const refresh = hydrateConversationView(hydrated, 'thread-1', {
      ...loaded,
      title: 'Reactive metadata update',
      messages: [userMessage('m2', 'server refresh')],
    });
    expect(refresh).toBe(hydrated);
    expect(refresh.conversation?.messages.map(({ id }) => id)).toEqual(['m1']);

    const savedAdoption = adoptSavedConversationView(refresh, 'server-thread');
    expect(savedAdoption.token).toBe(refresh.token);
    expect(savedAdoption.conversation).toBe(refresh.conversation);
    expect(savedAdoption.ready).toBe(true);
    expect(
      shouldMountConversationEditor(
        createConversationView(null),
        'server-thread',
        'server-thread',
        true
      )
    ).toBe(true);
    expect(
      shouldMountConversationEditor(
        createConversationView('server-thread'),
        'server-thread',
        null,
        true
      )
    ).toBe(false);
    const explicitNavigation = selectConversationView(savedAdoption, 'another-thread');
    expect(explicitNavigation.token).toBe(savedAdoption.token + 1);
    expect(explicitNavigation.ready).toBe(false);
    expect(explicitNavigation.conversation).toBeNull();
    expect(selectConversationView(explicitNavigation, null)).toMatchObject({
      ready: true,
      conversation: null,
    });
  });

  it('keeps the draft save lane after its own URL adopts the created conversation', async () => {
    const persist = vi.fn().mockResolvedValue('server-created');
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi.fn().mockReturnValueOnce('draft-key').mockReturnValueOnce('request-key'),
      persist,
      onFeedback: vi.fn(),
      onSaved: vi.fn(),
    });
    coordinator.save([userMessage('m1', 'first answer')]);
    await flush();
    const view = adoptSavedConversationView(createConversationView(null), 'server-created');
    expect(shouldMountConversationEditor(view, 'server-created', null, true)).toBe(true);
    coordinator.save([userMessage('m1', 'first answer'), userMessage('m2', 'next answer')]);
    await flush();
    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[1][0]).toMatchObject({
      clientRequestId: persist.mock.calls[0][0].clientRequestId,
      conversationId: 'server-created',
    });
    coordinator.dispose();
  });

  it('does not navigate to a thread when its save finishes after selection changes', async () => {
    const pending = deferred<string>();
    const saved = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi.fn().mockReturnValue('request'),
      persist: () => pending.promise,
      onFeedback: vi.fn(),
      onSaved: saved,
    });
    coordinator.save([userMessage('m1', 'hello')]);
    await flush();
    coordinator.activateConversation('selected-thread');
    pending.resolve('late-thread');
    await flush();
    expect(saved).not.toHaveBeenCalled();
    coordinator.dispose();
  });

  it('discards completion callbacks after the workspace unmounts', async () => {
    const pending = deferred<string>();
    const saved = vi.fn();
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi.fn().mockReturnValue('request'),
      persist: () => pending.promise,
      onFeedback: vi.fn(),
      onSaved: saved,
    });
    coordinator.save([userMessage('m1', 'hello')]);
    await flush();
    coordinator.dispose();
    pending.resolve('late-thread');
    await flush();
    expect(saved).not.toHaveBeenCalled();
  });

  it('serializes two snapshots for the same active thread', async () => {
    const first = deferred<string>();
    const calls: string[][] = [];
    const persist = vi.fn((input: { messages: Array<{ id: string }> }) => {
      calls.push(input.messages.map(({ id }) => id));
      return calls.length === 1 ? first.promise : Promise.resolve('server-thread');
    });
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: vi.fn().mockReturnValue('request-thread'),
      persist: persist as never,
      onFeedback: vi.fn(),
      onSaved: vi.fn(),
    });
    coordinator.activateConversation('server-thread');
    coordinator.save([userMessage('m1', 'first')]);
    coordinator.save([userMessage('m1', 'first'), userMessage('m2', 'second')]);
    await flush();
    expect(calls).toEqual([['m1']]);
    first.resolve('server-thread');
    await flush();
    expect(calls).toEqual([['m1'], ['m1', 'm2']]);
    expect(persist.mock.calls[1][0]).toMatchObject({ conversationId: 'server-thread' });
    coordinator.dispose();
  });

  it('does not publish a partial save while a newer visible snapshot is still queued', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const feedback = vi.fn();
    const saved = vi.fn();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: () => 'request',
      persist,
      onFeedback: feedback,
      onSaved: saved,
    });
    coordinator.save([userMessage('m1', 'first')]);
    coordinator.save([userMessage('m1', 'first'), userMessage('m2', 'second')]);
    await flush();
    first.resolve('server-thread');
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    expect(saved).not.toHaveBeenCalled();
    expect(feedback).toHaveBeenLastCalledWith({ status: 'saving' });
    second.resolve('server-thread');
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    coordinator.dispose();
  });

  it('does not start queued work from an account that has been replaced', async () => {
    const first = deferred<string>();
    const persist = vi
      .fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue('server-thread');
    const coordinator = new ConversationSaveCoordinator('clerk-a', {
      createId: () => 'request',
      persist,
      onFeedback: vi.fn(),
      onSaved: vi.fn(),
    });
    coordinator.save([userMessage('m1', 'first')]);
    coordinator.save([userMessage('m1', 'first'), userMessage('m2', 'second')]);
    await flush();
    coordinator.setAccount('clerk-b');
    first.resolve('server-thread');
    await flush();
    await flush();
    expect(persist).toHaveBeenCalledTimes(1);
    coordinator.dispose();
  });
});

const routeMocks = vi.hoisted(() => ({
  user: vi.fn(),
  searchParams: vi.fn(),
  navigate: vi.fn(),
  screen: vi.fn(),
  accountHooks: {
    useConversationActions: vi.fn(),
    useConversationList: vi.fn(),
    useConversationThread: vi.fn(),
  },
  history: {
    getConversation: vi.fn(),
    getConversations: vi.fn(),
    getActiveConversationId: vi.fn(),
  },
}));
vi.mock('../src/app/MockProviders', () => ({ useUser: routeMocks.user }));
vi.mock('../src/components/screens/HomeSearchScreen', () => ({
  default: (props: Record<string, unknown>) => {
    routeMocks.screen(props);
    return createElement('div', { 'data-testid': 'home-search' });
  },
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: true, clerkPublishableKey: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: routeMocks.searchParams,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: routeMocks.navigate }),
}));
vi.mock('../src/services/localConversationService', () => ({
  localConversationService: routeMocks.history,
}));
vi.mock('../src/hooks/useConversationHistory', () => ({
  useConversationActions: routeMocks.accountHooks.useConversationActions,
  useConversationList: routeMocks.accountHooks.useConversationList,
  useConversationThread: routeMocks.accountHooks.useConversationThread,
}));

import DashboardPage from '../src/app/dashboard/page';

describe('dashboard guest route boundary', () => {
  afterEach(() => vi.clearAllMocks());

  it('keeps guest query and draft behavior and makes no legacy history reads', () => {
    routeMocks.user.mockReturnValue({ user: null, isLoaded: true });
    routeMocks.searchParams.mockReturnValue(new URLSearchParams('q=maasai&draft=private'));
    renderToStaticMarkup(createElement(DashboardPage));
    expect(routeMocks.screen).toHaveBeenCalledWith(
      expect.objectContaining({ initialQuery: 'maasai', initialDraft: 'private' })
    );
    expect(routeMocks.history.getConversation).not.toHaveBeenCalled();
    expect(routeMocks.history.getConversations).not.toHaveBeenCalled();
    expect(routeMocks.history.getActiveConversationId).not.toHaveBeenCalled();
    expect(routeMocks.accountHooks.useConversationActions).not.toHaveBeenCalled();
    expect(routeMocks.accountHooks.useConversationList).not.toHaveBeenCalled();
    expect(routeMocks.accountHooks.useConversationThread).not.toHaveBeenCalled();
  });
});
