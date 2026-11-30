import { describe, expect, it, vi } from 'vitest';
import {
  exportConversationText,
  type ConversationExportTransport,
  type Page,
} from '../src/lib/conversationExport';

const conversation = (id: string) => ({
  _id: id,
  title: `t-${id}`,
  date: '2026-01-01',
  isPinned: false,
  lastActive: 1,
  userId: 'private',
  clientRequestId: 'private',
  activeGenerationId: 'private',
});
const message = (id: string, conversationId: string, sender = 'user') => ({
  _id: id,
  conversationId,
  sender,
  text: 'hello \u{1F98A}',
  timestamp: 2,
  clientMessageId: 'secret',
  feedback: 'up',
  comments: ['secret'],
  image: 'secret',
});
const page = <T>(items: T[], done: boolean, cursor: string): Page<T> => ({
  page: items,
  isDone: done,
  continueCursor: cursor,
});

describe('conversation text export', () => {
  it.each(
    (['pageSize', 'maxBytes', 'maxRecords', 'maxRequests'] as const).flatMap((key) =>
      [Number.NaN, Number.POSITIVE_INFINITY, 0, -1, 1.5].map((value) => ({ key, value }))
    )
  )('rejects invalid $key=$value before transport access', async ({ key, value }) => {
    const listConversations = vi.fn(async () => page([], true, 'done'));
    await expect(
      exportConversationText(
        { listConversations, listMessages: async () => page([], true, 'done') },
        'owner',
        { limits: { [key]: value } }
      )
    ).rejects.toThrow(/Invalid export limits/);
    expect(listConversations).not.toHaveBeenCalled();
  });

  it('rejects an unexpectedly oversized returned page without consuming it', async () => {
    await expect(
      exportConversationText(
        {
          listConversations: async () =>
            page(
              Array.from({ length: 101 }, () => conversation('c')),
              true,
              'done'
            ),
          listMessages: async () => page([], true, 'done'),
        },
        'owner'
      )
    ).rejects.toThrow(/page.*limit/i);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects nonfinite source timestamps %s',
    async (value) => {
      await expect(
        exportConversationText(
          {
            listConversations: async () =>
              page([{ ...conversation('c'), lastActive: value }], true, 'done'),
            listMessages: async () => page([], true, 'done'),
          },
          'owner'
        )
      ).rejects.toThrow(/Malformed conversation/);
      await expect(
        exportConversationText(
          {
            listConversations: async () => page([conversation('c')], true, 'done'),
            listMessages: async () =>
              page([{ ...message('m', 'c'), timestamp: value }], true, 'done'),
          },
          'owner'
        )
      ).rejects.toThrow(/Malformed message/);
    }
  );

  it('pages multiple conversations and legacy message pages with allowlisted projection', async () => {
    const listConversations = vi.fn(
      async ({
        paginationOpts,
      }: {
        expectedClerkId: string;
        paginationOpts: { cursor: string | null };
      }) =>
        paginationOpts.cursor === null
          ? {
              ...page([conversation('c1'), conversation('c2')], true, 'end'),
              pageStatus: 'SplitRecommended' as const,
              splitCursor: 'split',
            }
          : page([], true, 'end')
    );
    const listMessages = vi.fn(
      async ({
        conversationId,
        paginationOpts,
      }: {
        expectedClerkId: string;
        conversationId: string;
        paginationOpts: { cursor: string | null };
      }) =>
        conversationId === 'c1' && paginationOpts.cursor === null
          ? page([message('m1', 'c1')], false, 'next')
          : conversationId === 'c1'
            ? page([message('m2', 'c1')], true, 'done')
            : page([message('m3', 'c2')], true, 'done')
    );
    const result = await exportConversationText({ listConversations, listMessages }, 'clerk-a');
    const records = result.ndjson
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(records.map((r) => r.type)).toEqual([
      'header',
      'conversation',
      'conversation',
      'message',
      'message',
      'message',
      'summary',
    ]);
    expect(records[0]).toMatchObject({ complete: false, snapshot: false });
    expect(records[1]).not.toHaveProperty('userId');
    expect(records[3]).not.toHaveProperty('clientMessageId');
    expect(records[3].text).toBe('hello \u{1F98A}');
    expect(listMessages).toHaveBeenCalledTimes(3);
    expect(listConversations.mock.calls[0][0].expectedClerkId).toBe('clerk-a');
    expect(listMessages.mock.calls.every(([args]) => args.expectedClerkId === 'clerk-a')).toBe(
      true
    );
  });

  it('reads legacy conversations beyond the 500-message write cap and ignores stored messageCount', async () => {
    const ids = Array.from({ length: 501 }, (_, index) => `m${index}`);
    const listMessages = vi.fn(
      async ({ paginationOpts }: { paginationOpts: { cursor: string | null } }) => {
        const start = paginationOpts.cursor === null ? 0 : Number(paginationOpts.cursor);
        const pageIds = ids.slice(start, start + 50);
        const end = start + pageIds.length;
        return {
          page: pageIds.map((id) => message(id, 'c')),
          isDone: end >= ids.length,
          continueCursor: String(end),
        };
      }
    );
    const result = await exportConversationText(
      {
        listConversations: async () =>
          page([{ ...conversation('c'), messageCount: 0 }], true, 'done'),
        listMessages,
      },
      'owner'
    );
    expect(result.progress.messages).toBe(501);
    expect(listMessages).toHaveBeenCalledTimes(11);
    expect(result.partial).toBe(false);
  });

  it('applies UTF-8 bytes, record and request caps with partial footer', async () => {
    const transport: ConversationExportTransport = {
      listConversations: async () => page([conversation('c')], true, 'done'),
      listMessages: async () => page([message('m', 'c')], true, 'done'),
    };
    const output = await exportConversationText(transport, 'x', { limits: { maxRecords: 1 } });
    expect(output.partial).toBe(true);
    expect(output.reason).toBe('record limit');
    expect(new TextEncoder().encode(output.ndjson).length).toBeLessThanOrEqual(20 * 1024 * 1024);
    const calls = vi.fn(async () => page([conversation('c')], false, 'n'));
    const capped = await exportConversationText({ ...transport, listConversations: calls }, 'x', {
      limits: { maxRequests: 1 },
    });
    expect(capped.reason).toBe('request limit');
    expect(calls).toHaveBeenCalledTimes(1);
    const largeMessageTransport: ConversationExportTransport = {
      ...transport,
      listMessages: async () =>
        page([{ ...message('m', 'c'), text: '\u{1F98A}'.repeat(1_000) }], true, 'done'),
    };
    const byteLimited = await exportConversationText(largeMessageTransport, 'x', {
      limits: { maxBytes: 1_700 },
    });
    expect(byteLimited.partial).toBe(true);
    expect(byteLimited.reason).toBe('byte limit');
    expect(new TextEncoder().encode(byteLimited.ndjson).length).toBeLessThanOrEqual(1_700);
  });

  it('omits unsupported senders and duplicate IDs, accepts empty advancing pages', async () => {
    let n = 0;
    const result = await exportConversationText(
      {
        listConversations: async () => page([conversation('c')], true, 'x'),
        listMessages: async ({ paginationOpts }) => {
          n++;
          return paginationOpts.cursor === null
            ? page([], false, 'next')
            : page([message('m', 'c', 'legacy'), message('m', 'c')], true, 'done');
        },
      },
      'x'
    );
    expect(n).toBe(2);
    expect(result.omittedUnknownSenders).toBe(1);
    expect(result.progress.messages).toBe(1);
    expect(result.partial).toBe(true);
  });

  it.each([
    ['stalled cursor', async () => ({ page: [], isDone: false, continueCursor: null })],
    [
      'split required',
      async () => ({
        ...page([conversation('c')], false, 'x'),
        pageStatus: 'SplitRequired' as const,
      }),
    ],
    ['malformed page', async () => ({ page: null, isDone: true, continueCursor: 'x' })],
  ])('fails without result on %s', async (_name, list) => {
    const listConversations: ConversationExportTransport['listConversations'] = async () =>
      (await list()) as unknown as Page<unknown>;
    await expect(
      exportConversationText(
        { listConversations, listMessages: async () => page([], true, 'x') },
        'x'
      )
    ).rejects.toThrow();
  });

  it('rejects repeated continuation cursors before another API request', async () => {
    let calls = 0;
    await expect(
      exportConversationText(
        {
          listConversations: async ({ paginationOpts }) => {
            calls++;
            return page([], false, paginationOpts.cursor === null ? 'next' : 'next');
          },
          listMessages: async () => page([], true, 'done'),
        },
        'owner'
      )
    ).rejects.toThrow('Pagination cursor did not advance');
    expect(calls).toBe(2);
  });

  it('fails on a mismatched conversation reference and upstream failure after partial reads', async () => {
    await expect(
      exportConversationText(
        {
          listConversations: async () => page([conversation('c')], true, 'x'),
          listMessages: async () => page([message('m', 'other')], true, 'x'),
        },
        'x'
      )
    ).rejects.toThrow('Malformed message');
    await expect(
      exportConversationText(
        {
          listConversations: async () => page([conversation('c')], true, 'x'),
          listMessages: async () => {
            throw new Error('private upstream body');
          },
        },
        'x'
      )
    ).rejects.toThrow('private upstream body');
  });
});
