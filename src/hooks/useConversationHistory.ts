'use client';

import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { useEffect, useRef } from 'react';
import { api } from '../../convex/_generated/api';
import type { ConversationId, SaveConversationInput } from '../lib/conversationRecords';
import {
  conversationSummaryFromRecord,
  createConversationWriter,
  messageFromRecord,
} from '../lib/conversationRecords';

function accountIsReady(
  accountId: string | null | undefined,
  isAuthenticated: boolean,
  isLoading: boolean
) {
  return Boolean(accountId && isAuthenticated && !isLoading);
}

/** Requires a mounted Convex provider with Clerk auth integration. accountId must be the caller's Clerk user ID. */
export function useConversationList(accountId: string | null | undefined) {
  const auth = useConvexAuth();
  const ready = accountIsReady(accountId, auth.isAuthenticated, auth.isLoading);
  const page = usePaginatedQuery(
    api.chat.listConversations,
    ready ? { expectedClerkId: accountId! } : 'skip',
    { initialNumItems: 25 }
  );
  return {
    conversations: ready ? page.results.map(conversationSummaryFromRecord) : [],
    loading: auth.isLoading || (ready && page.isLoading),
    status: ready ? page.status : ('LoadingFirstPage' as const),
    loadMore: page.loadMore,
    authenticated: ready,
  };
}

export type ConversationStats = {
  conversationCount: number;
  messageCount: number;
  complete: boolean;
};

/** Reads only the current authenticated account's bounded conversation totals. */
export function useConversationStats(accountId: string | null | undefined): {
  stats: ConversationStats | null;
  loading: boolean;
  authenticated: boolean;
} {
  const auth = useConvexAuth();
  const ready = accountIsReady(accountId, auth.isAuthenticated, auth.isLoading);
  const result = useQuery(
    api.chat.getConversationStats,
    ready ? { expectedClerkId: accountId! } : 'skip'
  );
  return {
    stats: ready ? (result ?? null) : null,
    loading: auth.isLoading || (ready && result === undefined),
    authenticated: ready,
  };
}

/** Requires a mounted Convex provider with Clerk auth integration. */
export function useConversationThread(
  accountId: string | null | undefined,
  conversationId: ConversationId | null | undefined
) {
  const auth = useConvexAuth();
  const ready = accountIsReady(accountId, auth.isAuthenticated, auth.isLoading);
  const enabled = ready && Boolean(conversationId);
  const args = enabled
    ? { expectedClerkId: accountId!, conversationId: conversationId! }
    : ('skip' as const);
  const record = useQuery(api.chat.getConversation, args);
  // A foreign/deleted conversation resolves to null. Do not issue a message
  // query that would throw before the caller can render that unavailable state.
  const readable = enabled && Boolean(record);
  const page = usePaginatedQuery(
    api.chat.listMessages,
    readable ? { expectedClerkId: accountId!, conversationId: conversationId! } : 'skip',
    { initialNumItems: 100 }
  );
  return {
    conversation: readable && record ? conversationSummaryFromRecord(record) : null,
    messages: readable ? page.results.map(messageFromRecord) : [],
    unavailable: enabled && record === null,
    loading: auth.isLoading || (enabled && (record === undefined || (readable && page.isLoading))),
    status: readable ? page.status : ('LoadingFirstPage' as const),
    loadMore: page.loadMore,
    authenticated: ready,
  };
}

/** Requires a mounted Convex provider with Clerk auth integration. Bound mutations assert the same Clerk ID on every call. */
export function useConversationActions(accountId: string | null | undefined) {
  const auth = useConvexAuth();
  const currentAuth = useRef({
    accountId,
    isAuthenticated: auth.isAuthenticated,
    isLoading: auth.isLoading,
  });
  useEffect(() => {
    currentAuth.current = {
      accountId,
      isAuthenticated: auth.isAuthenticated,
      isLoading: auth.isLoading,
    };
    return () => {
      currentAuth.current = { accountId: null, isAuthenticated: false, isLoading: true };
    };
  }, [accountId, auth.isAuthenticated, auth.isLoading]);
  const create = useMutation(api.chat.createConversation);
  const append = useMutation(api.chat.appendMessages);
  const update = useMutation(api.chat.updateConversation);
  const remove = useMutation(api.chat.deleteConversation);
  const ready = accountIsReady(accountId, auth.isAuthenticated, auth.isLoading);
  const requireAccount = (expectedAccountId?: string) => {
    const current = currentAuth.current;
    if (
      !expectedAccountId ||
      !current.isAuthenticated ||
      current.isLoading ||
      current.accountId !== expectedAccountId
    ) {
      throw new Error('Authenticated account required to change conversation history');
    }
    return expectedAccountId;
  };
  const mutateForAccount = async <Result>(
    operation: (expectedClerkId: string) => Promise<Result>
  ) => {
    const expectedClerkId = requireAccount(accountId ?? undefined);
    const result = await operation(expectedClerkId);
    requireAccount(expectedClerkId);
    return result;
  };
  const save = async (input: SaveConversationInput) => {
    // Construct the event-driven writer when saving, not while rendering.
    const writer = createConversationWriter({
      accountId: accountId ?? '',
      getCurrentAccountId: () => {
        const current = currentAuth.current;
        return accountIsReady(current.accountId, current.isAuthenticated, current.isLoading)
          ? current.accountId
          : null;
      },
      transport: { create, append, update, delete: remove },
    });
    return writer.save(input);
  };
  return {
    loading: auth.isLoading,
    authenticated: ready,
    save,
    create: (args: {
      clientRequestId: string;
      title?: string;
      language?: string;
      languageCode?: string;
    }) => mutateForAccount((expectedClerkId) => create({ ...args, expectedClerkId })),
    append: (args: {
      conversationId: ConversationId;
      messages: Array<{
        clientMessageId: string;
        sender: 'user' | 'ai';
        text: string;
        timestamp: number;
        targetLanguage?: string;
      }>;
    }) => mutateForAccount((expectedClerkId) => append({ ...args, expectedClerkId })),
    rename: (conversationId: ConversationId, title: string) =>
      mutateForAccount((expectedClerkId) => update({ conversationId, title, expectedClerkId })),
    pin: (conversationId: ConversationId, isPinned: boolean) =>
      mutateForAccount((expectedClerkId) => update({ conversationId, isPinned, expectedClerkId })),
    delete: (conversationId: ConversationId) =>
      mutateForAccount((expectedClerkId) => remove({ conversationId, expectedClerkId })),
  };
}
