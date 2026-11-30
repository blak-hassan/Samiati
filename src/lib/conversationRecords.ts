import type { Doc, Id } from '../../convex/_generated/dataModel';
import type { Conversation, Message } from '../types';

export type ConversationRecord = Doc<'conversations'>;
export type MessageRecord = Doc<'messages'>;
export type ConversationSummary = Omit<Conversation, 'messages'>;

function validDate(value: number | string, field: string): Date {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error(`Malformed conversation ${field}`);
  return date;
}

export function messageFromRecord(record: MessageRecord): Message {
  if (record.sender !== 'user' && record.sender !== 'ai') {
    throw new Error(`Unsupported persisted conversation role: ${record.sender}`);
  }
  return {
    id: record.clientMessageId ?? String(record._id),
    sender: record.sender,
    text: record.text,
    timestamp: validDate(record.timestamp, 'message timestamp'),
    ...(record.targetLanguage === undefined ? {} : { targetLanguage: record.targetLanguage }),
    ...(record.translatedText === undefined ? {} : { translatedText: record.translatedText }),
    ...(record.feedback === undefined ? {} : { feedback: record.feedback }),
    ...(record.comments === undefined ? {} : { comments: record.comments }),
  };
}

export function conversationSummaryFromRecord(record: ConversationRecord): ConversationSummary {
  if (!Number.isFinite(record.lastActive) || record.lastActive < 0)
    throw new Error('Malformed conversation activity timestamp');
  if (!Number.isInteger(record.messageCount) || record.messageCount < 0)
    throw new Error('Malformed conversation message count');
  return {
    id: String(record._id),
    title: record.title,
    date: validDate(record.date, 'date').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    messageCount: record.messageCount,
    isPinned: record.isPinned,
    lastActive: record.lastActive,
    ...(record.language === undefined ? {} : { language: record.language }),
    ...(record.languageCode === undefined ? {} : { languageCode: record.languageCode }),
    ...(['proverb', 'story', 'song', 'history', 'word', 'general'].includes(record.category ?? '')
      ? { category: record.category as Conversation['category'] }
      : {}),
  };
}

export function conversationFromRecord(
  record: ConversationRecord,
  messages: Message[]
): Conversation {
  return { ...conversationSummaryFromRecord(record), messages };
}

export interface PersistMessageInput {
  id: string;
  sender: Message['sender'];
  text: string;
  timestamp: Date | number;
  targetLanguage?: string;
}

export interface SaveConversationInput {
  clientRequestId: string;
  conversationId?: string;
  messages: PersistMessageInput[];
  title?: string;
  language?: string;
  languageCode?: string;
}

export interface ConversationTransport<ConversationId extends string = string> {
  create(args: {
    expectedClerkId: string;
    clientRequestId: string;
    title?: string;
    language?: string;
    languageCode?: string;
  }): Promise<ConversationId>;
  append(args: {
    expectedClerkId: string;
    conversationId: ConversationId;
    messages: Array<{
      clientMessageId: string;
      sender: 'user' | 'ai';
      text: string;
      timestamp: number;
      targetLanguage?: string;
    }>;
  }): Promise<unknown>;
  update(args: {
    expectedClerkId: string;
    conversationId: ConversationId;
    title?: string;
    isPinned?: boolean;
    language?: string;
    languageCode?: string;
  }): Promise<unknown>;
  delete(args: { expectedClerkId: string; conversationId: ConversationId }): Promise<unknown>;
}

export function createConversationActions<ConversationId extends string>(options: {
  accountId: string;
  getCurrentAccountId: () => string | null | undefined;
  transport: ConversationTransport<ConversationId>;
}) {
  const { accountId, getCurrentAccountId, transport } = options;
  const invoke = async <Result>(operation: () => Promise<Result>) => {
    if (getCurrentAccountId() !== accountId)
      throw new Error('Account changed; conversation action was stopped');
    const result = await operation();
    if (getCurrentAccountId() !== accountId)
      throw new Error('Account changed; conversation action was stopped');
    return result;
  };
  return {
    create: (args: Omit<Parameters<typeof transport.create>[0], 'expectedClerkId'>) =>
      invoke(() => transport.create({ ...args, expectedClerkId: accountId })),
    append: (args: Omit<Parameters<typeof transport.append>[0], 'expectedClerkId'>) =>
      invoke(() => transport.append({ ...args, expectedClerkId: accountId })),
    rename: (conversationId: ConversationId, title: string) =>
      invoke(() => transport.update({ conversationId, title, expectedClerkId: accountId })),
    pin: (conversationId: ConversationId, isPinned: boolean) =>
      invoke(() => transport.update({ conversationId, isPinned, expectedClerkId: accountId })),
    delete: (conversationId: ConversationId) =>
      invoke(() => transport.delete({ conversationId, expectedClerkId: accountId })),
  };
}

const MAX_MESSAGE_CHARS = 10_000;
const MAX_BATCH_CHARS = 100_000;
const MAX_MESSAGES = 500;
const MAX_ID_CHARS = 128;

function validate(input: SaveConversationInput) {
  if (!input.clientRequestId.trim() || input.clientRequestId.length > MAX_ID_CHARS)
    throw new Error('Invalid client request id');
  if (
    input.conversationId !== undefined &&
    (!input.conversationId.trim() || input.conversationId.length > MAX_ID_CHARS)
  )
    throw new Error('Invalid conversation id');
  if (input.messages.length > MAX_MESSAGES)
    throw new Error('Conversation may contain at most 500 messages');
  const seen = new Set<string>();
  const prepared = input.messages.map((message) => {
    if (!message.id.trim() || message.id.length > MAX_ID_CHARS || seen.has(message.id))
      throw new Error('Invalid or duplicate client message id');
    seen.add(message.id);
    if (message.sender !== 'user' && message.sender !== 'ai')
      throw new Error(`Unsupported conversation role: ${message.sender}`);
    if (typeof message.text !== 'string' || message.text.length > MAX_MESSAGE_CHARS)
      throw new Error('Message exceeds 10,000 characters');
    const timestamp =
      message.timestamp instanceof Date ? message.timestamp.getTime() : message.timestamp;
    if (!Number.isFinite(timestamp) || timestamp < 0) throw new Error('Invalid message timestamp');
    if (
      message.targetLanguage !== undefined &&
      (!message.targetLanguage.trim() || message.targetLanguage.length > 100)
    )
      throw new Error('Invalid target language');
    return {
      clientMessageId: message.id,
      sender: message.sender,
      text: message.text,
      timestamp,
      ...(message.targetLanguage === undefined ? {} : { targetLanguage: message.targetLanguage }),
    };
  });
  if (input.title !== undefined && (!input.title.trim() || input.title.length > 200))
    throw new Error('Invalid title');
  if (input.language !== undefined && (!input.language.trim() || input.language.length > 100))
    throw new Error('Invalid language');
  if (
    input.languageCode !== undefined &&
    (!input.languageCode.trim() || input.languageCode.length > 35)
  )
    throw new Error('Invalid language code');
  return prepared;
}

export function createConversationWriter<ConversationId extends string>(options: {
  accountId: string;
  getCurrentAccountId: () => string | null | undefined;
  transport: ConversationTransport<ConversationId>;
}) {
  const { accountId, getCurrentAccountId, transport } = options;
  const assertCurrent = () => {
    if (getCurrentAccountId() !== accountId)
      throw new Error('Account changed; conversation save was stopped');
  };
  const invoke = async <T>(operation: () => Promise<T>): Promise<T> => {
    assertCurrent();
    const result = await operation();
    assertCurrent();
    return result;
  };
  return {
    async save(input: SaveConversationInput): Promise<ConversationId> {
      const messages = validate(input);
      assertCurrent();
      const id =
        (input.conversationId as ConversationId | undefined) ??
        (await invoke(() =>
          transport.create({
            expectedClerkId: accountId,
            clientRequestId: input.clientRequestId,
            ...(input.title === undefined ? {} : { title: input.title }),
            ...(input.language === undefined ? {} : { language: input.language }),
            ...(input.languageCode === undefined ? {} : { languageCode: input.languageCode }),
          })
        ));
      for (let i = 0; i < messages.length;) {
        const batch: typeof messages = [];
        let chars = 0;
        while (i < messages.length && batch.length < 50) {
          const item = messages[i];
          if (batch.length && chars + item.text.length > MAX_BATCH_CHARS) break;
          batch.push(item);
          chars += item.text.length;
          i += 1;
        }
        await invoke(() =>
          transport.append({ expectedClerkId: accountId, conversationId: id, messages: batch })
        );
      }
      if (input.language !== undefined || input.languageCode !== undefined) {
        await invoke(() =>
          transport.update({
            expectedClerkId: accountId,
            conversationId: id,
            ...(input.language === undefined ? {} : { language: input.language }),
            ...(input.languageCode === undefined ? {} : { languageCode: input.languageCode }),
          })
        );
      }
      assertCurrent();
      return id;
    },
    rename(conversationId: ConversationId, title: string) {
      if (!title.trim() || title.length > 200) throw new Error('Invalid title');
      return invoke(() => transport.update({ expectedClerkId: accountId, conversationId, title }));
    },
    pin(conversationId: ConversationId, isPinned: boolean) {
      return invoke(() =>
        transport.update({ expectedClerkId: accountId, conversationId, isPinned })
      );
    },
    delete(conversationId: ConversationId) {
      return invoke(() => transport.delete({ expectedClerkId: accountId, conversationId }));
    },
  };
}

export type ConversationId = Id<'conversations'>;
