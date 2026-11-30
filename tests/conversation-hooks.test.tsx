import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Doc, Id } from '../convex/_generated/dataModel';

const convex = vi.hoisted(() => ({
  useConvexAuth: vi.fn(),
  useQuery: vi.fn(),
  usePaginatedQuery: vi.fn(),
  useMutation: vi.fn(),
}));
vi.mock('convex/react', () => convex);

import {
  useConversationActions,
  useConversationList,
  useConversationThread,
} from '../src/hooks/useConversationHistory';

const record: Doc<'conversations'> = {
  _id: 'conversation' as Id<'conversations'>,
  _creationTime: 1,
  userId: 'private_owner',
  title: 'Private title',
  date: '2026-11-09',
  messageCount: 1,
  isPinned: false,
  lastActive: 1,
};
const message: Doc<'messages'> = {
  _id: 'message' as Id<'messages'>,
  _creationTime: 1,
  conversationId: record._id,
  sender: 'user',
  text: 'Private message',
  timestamp: 1,
};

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
  convex.useQuery.mockReturnValue(record);
  convex.usePaginatedQuery.mockReturnValue({
    results: [],
    status: 'Exhausted',
    isLoading: false,
    loadMore: vi.fn(),
  });
  convex.useMutation.mockReturnValue(vi.fn(async () => null));
});

describe('conversation hook account boundaries', () => {
  it.each([
    { accountId: null, isAuthenticated: true, isLoading: false },
    { accountId: 'clerk_b', isAuthenticated: false, isLoading: false },
    { accountId: 'clerk_b', isAuthenticated: true, isLoading: true },
  ])('hides cached list records when the account is not ready: %j', (state) => {
    convex.useConvexAuth.mockReturnValue(state);
    convex.usePaginatedQuery.mockReturnValue({
      results: [record],
      status: 'Exhausted',
      isLoading: false,
      loadMore: vi.fn(),
    });
    const value = readHook(() => useConversationList(state.accountId));
    expect(value.conversations).toEqual([]);
    expect(value.authenticated).toBe(false);
    expect(convex.usePaginatedQuery.mock.calls[0][1]).toBe('skip');
  });

  it('separates account query keys using the expected Clerk identity', () => {
    readHook(() => useConversationList('clerk_a'));
    readHook(() => useConversationList('clerk_b'));
    expect(convex.usePaginatedQuery.mock.calls.map((call) => call[1])).toEqual([
      { expectedClerkId: 'clerk_a' },
      { expectedClerkId: 'clerk_b' },
    ]);
  });

  it.each([undefined, null])(
    'does not query messages before ownership is confirmed: %s',
    (metadata) => {
      convex.useQuery.mockReturnValue(metadata);
      convex.usePaginatedQuery.mockReturnValue({
        results: [message],
        status: 'Exhausted',
        isLoading: false,
        loadMore: vi.fn(),
      });
      const value = readHook(() => useConversationThread('clerk_a', record._id));
      expect(convex.usePaginatedQuery.mock.calls[0][1]).toBe('skip');
      expect(value.messages).toEqual([]);
      expect(value.conversation).toBeNull();
      expect(value.loading).toBe(metadata === undefined);
      expect(value.unavailable).toBe(metadata === null);
    }
  );

  it('only reads owned messages and preserves the account in both query keys', () => {
    convex.usePaginatedQuery.mockReturnValue({
      results: [message],
      status: 'Exhausted',
      isLoading: false,
      loadMore: vi.fn(),
    });
    const value = readHook(() => useConversationThread('clerk_a', record._id));
    const args = { expectedClerkId: 'clerk_a', conversationId: record._id };
    expect(convex.useQuery.mock.calls[0][1]).toEqual(args);
    expect(convex.usePaginatedQuery.mock.calls[0][1]).toEqual(args);
    expect(value.messages[0].text).toBe('Private message');
  });

  it('hides cached thread records and messages when auth is lost', () => {
    convex.useConvexAuth.mockReturnValue({ isAuthenticated: false, isLoading: false });
    convex.usePaginatedQuery.mockReturnValue({
      results: [message],
      status: 'Exhausted',
      isLoading: false,
      loadMore: vi.fn(),
    });
    const value = readHook(() => useConversationThread('clerk_b', record._id));
    expect(value.conversation).toBeNull();
    expect(value.messages).toEqual([]);
    expect(convex.useQuery.mock.calls[0][1]).toBe('skip');
  });

  it("forwards account binding through the actual hook's mutations", async () => {
    const mutate = vi.fn(async () => null);
    convex.useMutation.mockReturnValue(mutate);
    const actions = readHook(() => useConversationActions('clerk_a'));
    await actions.pin(record._id, true);
    expect(mutate).toHaveBeenCalledWith({
      expectedClerkId: 'clerk_a',
      conversationId: record._id,
      isPinned: true,
    });
  });

  it('saves through the real hook using the validated writer and account binding', async () => {
    const mutate = vi.fn(async () => null);
    convex.useMutation.mockReturnValue(mutate);
    const actions = readHook(() => useConversationActions('clerk_a'));
    await actions.save({
      clientRequestId: 'thread',
      conversationId: record._id,
      messages: [{ id: 'client_message', sender: 'user', text: 'Hello', timestamp: new Date(1) }],
    });
    expect(mutate).toHaveBeenCalledWith({
      expectedClerkId: 'clerk_a',
      conversationId: record._id,
      messages: [
        { clientMessageId: 'client_message', sender: 'user', text: 'Hello', timestamp: 1 },
      ],
    });
  });
});
