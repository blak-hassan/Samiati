/* eslint-disable @typescript-eslint/no-explicit-any -- compact controlled Convex database/auth doubles */
import { describe, expect, it } from 'vitest';
import * as chat from '../convex/chat';

type Row = Record<string, any> & { _id: string };

function harness(actor: Row | null, conversations: Row[] = [], resolveActor = true) {
  const calls: { table: string; index?: string; take?: number; collect?: boolean }[] = [];
  const users = actor && resolveActor ? [actor] : [];
  const db: any = {
    query(table: string) {
      const call: { table: string; index?: string; take?: number; collect?: boolean } = { table };
      calls.push(call);
      let selected = table === 'users' ? [...users] : [...conversations];
      const query: any = {
        withIndex(index: string, callback: (q: any) => any) {
          call.index = index;
          const filters: Array<[string, unknown]> = [];
          callback({ eq: (field: string, value: unknown) => { filters.push([field, value]); return query; } });
          selected = selected.filter(row => filters.every(([field, value]) => row[field] === value));
          return query;
        },
        async unique() { return selected[0] ?? null; },
        async take(limit: number) { call.take = limit; return selected.slice(0, limit); },
        async collect() { call.collect = true; return selected; },
      };
      return query;
    },
  };
  return {
    calls,
    ctx: { db, auth: { getUserIdentity: async () => actor ? { subject: actor.clerkId } : null } },
  };
}

const invoke = (args: any, ctx: any) => (chat.getConversationStats as any)._handler(ctx, args);
const account = (id: string, isGuest = false): Row => ({ _id: id, clerkId: `clerk_${id}`, isGuest });
const conversation = (id: string, userId: string, messageCount: number): Row => ({
  _id: id,
  userId,
  messageCount,
  // Message bodies must never be read to compute these metadata totals.
  text: 'private transcript body',
});

describe('getConversationStats', () => {
  it('rejects anonymous, unresolved, guest, and mismatched account calls', async () => {
    const anonymous = harness(null);
    await expect(invoke({}, anonymous.ctx)).rejects.toThrow('Authenticated account required');

    const guest = account('guest', true);
    await expect(invoke({}, harness(guest).ctx)).rejects.toThrow('Authenticated account required');

    const owner = account('owner');
    const unresolved = harness(owner, [], false);
    await expect(invoke({}, unresolved.ctx)).rejects.toThrow('Authenticated account required');

    const resolved = harness(owner);
    await expect(invoke({ expectedClerkId: 'clerk_other' }, resolved.ctx)).rejects.toThrow('Account changed');
    expect(resolved.calls.some(call => call.table === 'conversations')).toBe(false);
  });

  it('returns exact metadata totals for only the resolved owner, including an empty owner', async () => {
    const owner = account('owner');
    const h = harness(owner, [
      conversation('own-1', 'owner', 2),
      conversation('foreign', 'other', 900),
      conversation('own-2', 'owner', 3),
    ]);
    await expect(invoke({ expectedClerkId: owner.clerkId }, h.ctx)).resolves.toEqual({
      conversationCount: 2,
      messageCount: 5,
      complete: true,
    });
    expect(h.calls).toContainEqual({ table: 'conversations', index: 'by_user', take: 1001 });
    expect(h.calls.some(call => call.table === 'messages')).toBe(false);
    expect(h.calls.some(call => call.collect)).toBe(false);

    await expect(invoke({}, harness(owner).ctx)).resolves.toEqual({
      conversationCount: 0,
      messageCount: 0,
      complete: true,
    });
  });

  it('reads at most 1001 owned metadata rows and reports a 1000-row lower bound', async () => {
    const owner = account('owner');
    const conversations = Array.from({ length: 1005 }, (_, index) =>
      conversation(`own-${index}`, 'owner', index + 1)
    );
    conversations.push(conversation('foreign', 'other', 500_000));
    const h = harness(owner, conversations);

    await expect(invoke({}, h.ctx)).resolves.toEqual({
      conversationCount: 1000,
      messageCount: Array.from({ length: 1000 }, (_, index) => index + 1).reduce((sum, n) => sum + n, 0),
      complete: false,
    });
    expect(h.calls).toContainEqual({ table: 'conversations', index: 'by_user', take: 1001 });
    expect(h.calls.some(call => call.table === 'messages' || call.collect)).toBe(false);
  });

  it('marks exactly 1000 conversations complete when the bounded probe finds no extra row', async () => {
    const owner = account('owner');
    const conversations = Array.from({ length: 1000 }, (_, index) =>
      conversation(`own-${index}`, 'owner', 2)
    );
    const h = harness(owner, conversations);

    await expect(invoke({}, h.ctx)).resolves.toEqual({
      conversationCount: 1000,
      messageCount: 2000,
      complete: true,
    });
    expect(h.calls).toContainEqual({ table: 'conversations', index: 'by_user', take: 1001 });
  });
});
