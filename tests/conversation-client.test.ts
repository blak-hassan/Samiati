import { describe, expect, it, vi } from 'vitest';
import {
  conversationFromRecord,
  conversationSummaryFromRecord,
  createConversationActions,
  createConversationWriter,
  messageFromRecord,
  type ConversationTransport,
} from '../src/lib/conversationRecords';
import type { Doc, Id } from '../convex/_generated/dataModel';

const baseConversation: Doc<'conversations'> = {
  _id: 'conversations:one' as Id<'conversations'>,
  _creationTime: 1,
  userId: 'owner',
  title: 'Saved',
  date: '2026-11-09T10:00:00.000Z',
  messageCount: 2,
  isPinned: true,
  lastActive: 100,
  language: 'Swahili',
  languageCode: 'sw',
};
const userRecord: Doc<'messages'> = {
  _id: 'messages:one' as Id<'messages'>,
  _creationTime: 1,
  conversationId: 'conversations:one' as Id<'conversations'>,
  sender: 'user',
  text: 'Habari',
  timestamp: 50,
  clientMessageId: 'client-user-1',
  targetLanguage: 'Kikuyu',
};
const aiRecord: Doc<'messages'> = {
  _id: 'messages:two' as Id<'messages'>,
  _creationTime: 2,
  conversationId: 'conversations:one' as Id<'conversations'>,
  sender: 'ai',
  text: 'Mwega',
  timestamp: 70,
  targetLanguage: 'Kikuyu',
};

function fakeTransport() {
  const calls: Array<{
    expectedClerkId: string;
    clientRequestId?: string;
    conversationId?: string;
    messages?: Array<{
      clientMessageId: string;
      sender: 'user' | 'ai';
      text: string;
      timestamp: number;
      targetLanguage?: string;
    }>;
    title?: string;
    isPinned?: boolean;
  }> = [];
  let storedId = 'conversations:stored';
  const transport: ConversationTransport<string> = {
    create: vi.fn(async (args) => {
      calls.push(args);
      return storedId;
    }),
    append: vi.fn(async (args) => {
      calls.push(args);
      return null;
    }),
    update: vi.fn(async (args) => {
      calls.push(args);
      return null;
    }),
    delete: vi.fn(async (args) => {
      calls.push(args);
      return null;
    }),
  };
  return {
    calls,
    transport,
    setId: (id: string) => {
      storedId = id;
    },
  };
}

describe('conversation records', () => {
  it('maps persisted identifiers, timestamps and metadata without inventing history', () => {
    const conversation = conversationSummaryFromRecord(baseConversation);
    expect(conversation).toMatchObject({
      id: 'conversations:one',
      title: 'Saved',
      date: 'Nov 9, 2026',
      messageCount: 2,
      isPinned: true,
      language: 'Swahili',
      languageCode: 'sw',
    });
    expect(
      conversationFromRecord(baseConversation, [messageFromRecord(userRecord)])
    ).toHaveProperty('messages', [messageFromRecord(userRecord)]);
    expect(messageFromRecord(userRecord)).toMatchObject({
      id: 'client-user-1',
      timestamp: new Date(50),
      sender: 'user',
      targetLanguage: 'Kikuyu',
    });
    expect(messageFromRecord(aiRecord)).toMatchObject({
      id: 'messages:two',
      timestamp: new Date(70),
      sender: 'ai',
      targetLanguage: 'Kikuyu',
    });
  });

  it('rejects unsupported roles and malformed dates', () => {
    expect(() => messageFromRecord({ ...userRecord, sender: 'other' })).toThrow(
      /Unsupported persisted conversation role/
    );
    expect(() =>
      conversationSummaryFromRecord({ ...baseConversation, date: 'not-a-date' })
    ).toThrow(/Malformed conversation date/);
    expect(() => messageFromRecord({ ...userRecord, timestamp: Number.NaN })).toThrow(
      /Malformed conversation message timestamp/
    );
  });
});

describe('conversation writer', () => {
  const account = 'clerk-user-a';
  const inputs = (count: number, chars = 8) =>
    Array.from({ length: count }, (_, index) => ({
      id: `message-${index}`,
      sender: index % 2 ? ('ai' as const) : ('user' as const),
      text: 'x'.repeat(chars),
      timestamp: new Date(index + 1),
      targetLanguage: index < 2 ? 'Kikuyu' : 'Luo',
    }));

  it.each([
    ['role', { sender: 'system' }],
    ['date', { timestamp: new Date(Number.NaN) }],
    ['id', { id: '' }],
    ['message length', { text: 'x'.repeat(10_001) }],
  ])('validates every message (%s) before creating anything', async (_label, patch) => {
    const { transport } = fakeTransport();
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => account,
      transport,
    });
    const messages = inputs(2);
    Object.assign(messages[1], patch);
    await expect(writer.save({ clientRequestId: 'new-chat-stable', messages })).rejects.toThrow();
    expect(transport.create).not.toHaveBeenCalled();
    expect(transport.append).not.toHaveBeenCalled();
  });

  it('preserves each message language and stable create/message keys across a retry', async () => {
    const { transport } = fakeTransport();
    let appendCount = 0;
    transport.append = vi.fn(async (args) => {
      expect(args.expectedClerkId).toBe(account);
      appendCount += 1;
      if (appendCount === 2) throw new Error('transient');
      return null;
    });
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => account,
      transport,
    });
    const payload = { clientRequestId: 'new-chat-1', messages: inputs(51) };
    await expect(writer.save(payload)).rejects.toThrow('transient');
    expect(await writer.save(payload)).toBe('conversations:stored');
    expect(transport.create).toHaveBeenCalledTimes(2);
    expect(vi.mocked(transport.create).mock.calls.map(([arg]) => arg.clientRequestId)).toEqual([
      'new-chat-1',
      'new-chat-1',
    ]);
    const sentMessages = vi.mocked(transport.append).mock.calls.flatMap(([arg]) => arg.messages);
    expect(sentMessages.map(({ clientMessageId }) => clientMessageId)).toEqual([
      ...inputs(51)
        .slice(0, 50)
        .map(({ id }) => id),
      'message-50',
      ...inputs(51)
        .slice(0, 50)
        .map(({ id }) => id),
      'message-50',
    ]);
    expect(sentMessages[0].targetLanguage).toBe('Kikuyu');
    expect(sentMessages[2].targetLanguage).toBe('Luo');
  });

  it('chunks append requests by both message and text limits', async () => {
    const { transport } = fakeTransport();
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => account,
      transport,
    });
    await writer.save({ clientRequestId: 'bulk', messages: inputs(50, 10_000) });
    const calls = vi.mocked(transport.append).mock.calls.map(([args]) => args.messages);
    expect(calls.map((batch) => batch.length)).toEqual([10, 10, 10, 10, 10]);
    expect(
      calls.every(
        (batch) =>
          batch.length <= 50 &&
          batch.reduce((sum, message) => sum + message.text.length, 0) <= 100_000
      )
    ).toBe(true);
  });

  it('persists the selected conversation language without relabeling previous messages', async () => {
    const { transport } = fakeTransport();
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => account,
      transport,
    });
    await writer.save({
      clientRequestId: 'change-language',
      conversationId: 'existing',
      messages: inputs(3),
      language: 'Dholuo',
      languageCode: 'luo',
    });
    expect(transport.update).toHaveBeenCalledWith({
      expectedClerkId: account,
      conversationId: 'existing',
      language: 'Dholuo',
      languageCode: 'luo',
    });
    expect(
      vi.mocked(transport.append).mock.calls[0][0].messages.map((message) => message.targetLanguage)
    ).toEqual(['Kikuyu', 'Kikuyu', 'Luo']);
  });

  it('stops after the account changes while create or append is pending', async () => {
    let current: string | null = account;
    let release!: (id: string) => void;
    const { transport } = fakeTransport();
    transport.create = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        })
    );
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => current,
      transport,
    });
    const saving = writer.save({ clientRequestId: 'switch-during-create', messages: inputs(1) });
    current = 'clerk-user-b';
    release('conversations:created');
    await expect(saving).rejects.toThrow(/Account changed/);
    expect(transport.append).not.toHaveBeenCalled();
    expect(transport.create).toHaveBeenCalledWith(
      expect.objectContaining({ expectedClerkId: account })
    );
  });

  it('stops before the next batch when the account changes during append', async () => {
    let current: string | null = account;
    let release!: () => void;
    const { transport } = fakeTransport();
    transport.append = vi.fn(
      async () =>
        new Promise<null>((resolve) => {
          release = () => resolve(null);
        })
    );
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => current,
      transport,
    });
    const saving = writer.save({ clientRequestId: 'switch-during-append', messages: inputs(11) });
    await vi.waitFor(() => expect(transport.append).toHaveBeenCalledTimes(1));
    current = 'clerk-user-b';
    release();
    await expect(saving).rejects.toThrow(/Account changed/);
    expect(transport.append).toHaveBeenCalledTimes(1);
    expect(vi.mocked(transport.append).mock.calls[0][0].expectedClerkId).toBe(account);
  });

  it('forwards the original account binding for save and bound metadata mutations', async () => {
    const { transport } = fakeTransport();
    const writer = createConversationWriter({
      accountId: account,
      getCurrentAccountId: () => account,
      transport,
    });
    await writer.save({ clientRequestId: 'create', messages: [], conversationId: 'existing' });
    await writer.rename('existing', 'Renamed');
    await writer.pin('existing', true);
    await writer.delete('existing');
    expect(transport.create).not.toHaveBeenCalled();
    expect(transport.update).toHaveBeenNthCalledWith(1, {
      expectedClerkId: account,
      conversationId: 'existing',
      title: 'Renamed',
    });
    expect(transport.update).toHaveBeenNthCalledWith(2, {
      expectedClerkId: account,
      conversationId: 'existing',
      isPinned: true,
    });
    expect(transport.delete).toHaveBeenCalledWith({
      expectedClerkId: account,
      conversationId: 'existing',
    });
    expect(transport.append).not.toHaveBeenCalled();
  });

  it('binds each hook action to the captured Clerk account and rejects stale completion', async () => {
    const { transport } = fakeTransport();
    const actions = createConversationActions({
      accountId: account,
      getCurrentAccountId: () => account,
      transport,
    });
    await actions.create({ clientRequestId: 'hook-new-chat' });
    await actions.append({
      conversationId: 'conversations:stored',
      messages: [{ clientMessageId: 'hook-message', sender: 'user', text: 'Hi', timestamp: 5 }],
    });
    expect(transport.create).toHaveBeenCalledWith({
      expectedClerkId: account,
      clientRequestId: 'hook-new-chat',
    });
    expect(transport.append).toHaveBeenCalledWith({
      expectedClerkId: account,
      conversationId: 'conversations:stored',
      messages: [{ clientMessageId: 'hook-message', sender: 'user', text: 'Hi', timestamp: 5 }],
    });

    let current: string | null = account;
    let release!: () => void;
    transport.update = vi.fn(
      async () =>
        new Promise<null>((resolve) => {
          release = () => resolve(null);
        })
    );
    const pendingActions = createConversationActions({
      accountId: account,
      getCurrentAccountId: () => current,
      transport,
    });
    const pending = pendingActions.pin('conversations:stored', true);
    await vi.waitFor(() => expect(transport.update).toHaveBeenCalledTimes(1));
    current = 'clerk-user-b';
    release();
    await expect(pending).rejects.toThrow(/Account changed/);
  });
});
