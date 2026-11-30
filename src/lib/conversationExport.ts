export const CONVERSATION_EXPORT_LIMITS = Object.freeze({
  pageSize: 50,
  maxBytes: 20 * 1024 * 1024,
  maxRecords: 20_000,
  maxRequests: 1_000,
} as const);

// Convex page lengths can vary. Bound a returned page as well as the requested size.
const MAX_RETURNED_PAGE_ROWS = 100;

export type Page<T> = {
  page: T[];
  isDone: boolean;
  continueCursor: string;
  pageStatus?: 'SplitRecommended' | 'SplitRequired' | null;
  splitCursor?: string | null;
};

export interface ConversationExportTransport {
  listConversations(args: {
    expectedClerkId: string;
    paginationOpts: { numItems: number; cursor: string | null };
  }): Promise<Page<unknown>>;
  listMessages(args: {
    expectedClerkId: string;
    conversationId: string;
    paginationOpts: { numItems: number; cursor: string | null };
  }): Promise<Page<unknown>>;
}

export type ExportProgress = {
  requests: number;
  records: number;
  conversations: number;
  messages: number;
};
export type ConversationExportResult = {
  ndjson: string;
  partial: boolean;
  reason: string;
  omittedUnknownSenders: number;
  progress: ExportProgress;
};
export type ExportOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: ExportProgress) => void;
  limits?: Partial<{ pageSize: number; maxBytes: number; maxRecords: number; maxRequests: number }>;
};

const encoder = new TextEncoder();
function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('Malformed record');
  return value as Record<string, unknown>;
}
const idOf = (row: Record<string, unknown>) => row._id ?? row.id;
function projectConversation(value: unknown) {
  const row = asRecord(value);
  const id = idOf(row);
  if (
    typeof id !== 'string' ||
    !id.trim() ||
    typeof row.title !== 'string' ||
    typeof row.date !== 'string' ||
    typeof row.isPinned !== 'boolean' ||
    typeof row.lastActive !== 'number' ||
    !Number.isFinite(row.lastActive) ||
    row.lastActive < 0 ||
    (row.messageCount !== undefined &&
      (typeof row.messageCount !== 'number' ||
        !Number.isSafeInteger(row.messageCount) ||
        row.messageCount < 0))
  )
    throw new Error('Malformed conversation record');
  return {
    type: 'conversation',
    id,
    title: row.title,
    date: row.date,
    isPinned: row.isPinned,
    lastActive: row.lastActive,
    ...(typeof row.language === 'string' ? { language: row.language } : {}),
    ...(typeof row.languageCode === 'string' ? { languageCode: row.languageCode } : {}),
    ...(typeof row.category === 'string' ? { category: row.category } : {}),
    ...(typeof row.messageCount === 'number' ? { messageCount: row.messageCount } : {}),
  };
}
function projectMessage(value: unknown, conversationId: string) {
  const row = asRecord(value);
  const id = idOf(row);
  if (
    typeof id !== 'string' ||
    !id.trim() ||
    typeof row.conversationId !== 'string' ||
    row.conversationId !== conversationId ||
    typeof row.text !== 'string' ||
    typeof row.timestamp !== 'number' ||
    !Number.isFinite(row.timestamp) ||
    row.timestamp < 0 ||
    typeof row.sender !== 'string'
  )
    throw new Error('Malformed message record');
  if (row.sender !== 'user' && row.sender !== 'ai') return null;
  return {
    type: 'message',
    id,
    conversationId,
    sender: row.sender,
    text: row.text,
    timestamp: row.timestamp,
    ...(typeof row.translatedText === 'string' ? { translatedText: row.translatedText } : {}),
    ...(typeof row.targetLanguage === 'string' ? { targetLanguage: row.targetLanguage } : {}),
  };
}

export async function exportConversationText(
  transport: ConversationExportTransport,
  expectedClerkId: string,
  options: ExportOptions = {}
): Promise<ConversationExportResult> {
  if (!expectedClerkId) throw new Error('Authenticated account required');
  const limits = { ...CONVERSATION_EXPORT_LIMITS, ...options.limits };
  for (const k of ['pageSize', 'maxBytes', 'maxRecords', 'maxRequests'] as const)
    if (
      !Number.isSafeInteger(limits[k]) ||
      limits[k] > CONVERSATION_EXPORT_LIMITS[k] ||
      limits[k] < 1
    )
      throw new Error('Invalid export limits');
  const progress: ExportProgress = { requests: 0, records: 0, conversations: 0, messages: 0 };
  const header = {
    type: 'header',
    format: 'samiati-conversation-text',
    version: 1,
    complete: false,
    snapshot: false,
    scope: 'conversation text only',
    limits: { ...limits, maxReturnedPageRows: MAX_RETURNED_PAGE_ROWS },
    note: 'Concurrent edits, deletion, or index movement can change results while paging. Other account data and device/provider copies are excluded.',
  };
  const footerReserve = 512;
  const lines = [JSON.stringify(header)];
  let bytes = encoder.encode(lines[0] + '\n').length;
  if (bytes + footerReserve > limits.maxBytes) throw new Error('Export byte limit is too small');
  let reason = 'complete';
  let partial = false;
  let omittedUnknownSenders = 0;
  const ensureActive = () => {
    if (options.signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
  };
  const progressUpdate = () => {
    ensureActive();
    options.onProgress?.({ ...progress });
  };
  const request = async <T>(call: () => Promise<Page<T>>): Promise<Page<T>> => {
    ensureActive();
    if (progress.records >= limits.maxRecords) throw new LimitReached('record limit');
    if (progress.requests >= limits.maxRequests) throw new LimitReached('request limit');
    progress.requests++;
    const page = await call();
    ensureActive();
    if (
      !page ||
      !Array.isArray(page.page) ||
      typeof page.isDone !== 'boolean' ||
      typeof page.continueCursor !== 'string' ||
      (page.splitCursor !== undefined &&
        page.splitCursor !== null &&
        typeof page.splitCursor !== 'string') ||
      (page.pageStatus !== undefined &&
        page.pageStatus !== null &&
        page.pageStatus !== 'SplitRecommended' &&
        page.pageStatus !== 'SplitRequired')
    )
      throw new Error('Malformed page response');
    if (page.page.length > MAX_RETURNED_PAGE_ROWS)
      throw new Error('Export page exceeds the safe row limit');
    if (page.pageStatus === 'SplitRequired') throw new Error('Page requires splitting');
    return page;
  };
  class LimitReached extends Error {}
  const append = (record: object) => {
    ensureActive();
    if (progress.records >= limits.maxRecords) throw new LimitReached('record limit');
    const line = JSON.stringify(record);
    const size = encoder.encode(line + '\n').length;
    if (bytes + size + footerReserve > limits.maxBytes) throw new LimitReached('byte limit');
    lines.push(line);
    bytes += size;
    progress.records++;
    if ((record as { type: string }).type === 'conversation') progress.conversations++;
    else progress.messages++;
  };
  const seenConversations = new Set<string>();
  const seenMessages = new Set<string>();
  const walk = async <T>(
    call: (cursor: string | null) => Promise<Page<T>>,
    consume: (item: T) => void
  ) => {
    let cursor: string | null = null;
    const cursors = new Set<string>();
    while (true) {
      const page = await request(() => call(cursor));
      for (const item of page.page) consume(item);
      progressUpdate();
      if (page.isDone) return;
      if (
        !page.continueCursor ||
        page.continueCursor === cursor ||
        cursors.has(page.continueCursor)
      )
        throw new Error('Pagination cursor did not advance');
      cursors.add(page.continueCursor);
      cursor = page.continueCursor;
    }
  };
  try {
    await walk(
      (c) =>
        transport.listConversations({
          expectedClerkId,
          paginationOpts: { numItems: limits.pageSize, cursor: c },
        }),
      (row) => {
        const record = projectConversation(row);
        if (seenConversations.has(record.id)) return;
        seenConversations.add(record.id);
        append(record);
      }
    );
    // Message paging follows conversation paging from the emitted conversation order.
    for (const line of [...lines].slice(1)) {
      ensureActive();
      const conversation = JSON.parse(line);
      if (conversation.type !== 'conversation') continue;
      await walk(
        (c) =>
          transport.listMessages({
            expectedClerkId,
            conversationId: conversation.id,
            paginationOpts: { numItems: limits.pageSize, cursor: c },
          }),
        (row) => {
          const record = projectMessage(row, conversation.id);
          if (!record) {
            omittedUnknownSenders++;
            return;
          }
          if (seenMessages.has(record.id)) return;
          seenMessages.add(record.id);
          append(record);
        }
      );
    }
  } catch (error) {
    if (error instanceof LimitReached) {
      partial = true;
      reason = error.message;
    } else throw error;
  }
  ensureActive();
  const finalReason = partial
    ? reason
    : omittedUnknownSenders > 0
      ? 'unsupported sender values omitted'
      : 'complete';
  const footer = {
    type: 'summary',
    complete: false,
    snapshot: false,
    paginationFinished: reason === 'complete',
    stopReason: finalReason,
    partial: partial || omittedUnknownSenders > 0,
    records: progress.records,
    conversations: progress.conversations,
    messages: progress.messages,
    omittedUnknownSenders,
    excluded: [
      'profile and social data',
      'generation records',
      'Changa',
      'feedback',
      'billing',
      'device/local history',
      'provider and external-system data',
    ],
  };
  const footerLine = JSON.stringify(footer);
  if (bytes + encoder.encode(footerLine + '\n').length > limits.maxBytes)
    throw new Error('Unable to fit truthful export summary');
  lines.push(footerLine);
  progressUpdate();
  return {
    ndjson: lines.join('\n') + '\n',
    partial: partial || omittedUnknownSenders > 0,
    reason: finalReason,
    omittedUnknownSenders,
    progress,
  };
}
