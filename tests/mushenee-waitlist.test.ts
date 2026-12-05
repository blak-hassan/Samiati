// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import { api } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const { joinMushenee: join } = api.waitlist.mutations;
const { getMusheneeStatus: status } = api.waitlist.queries;
const guest = { visitorId: '72e2815c-2320-4988-ab7b-8544afe837de' };
const account = { expectedClerkId: 'mushenee-reader' };

describe('Mushenee waitlist', () => {
  it('counts guests and accounts once and restores their status with the current total', async () => {
    const t = convexTest(schema, modules);
    const member = t.withIdentity({ subject: account.expectedClerkId });
    await t.run((ctx) => ctx.db.insert('waitlistStats', { key: 'global', count: 25 }));

    expect(await t.query(status, guest)).toEqual({ joined: false });
    expect(await t.mutation(join, guest)).toEqual({ count: 1 });
    expect(await member.mutation(join, account)).toEqual({ count: 2 });
    expect(await t.mutation(join, guest)).toEqual({ count: 2 });
    expect(await member.mutation(join, account)).toEqual({ count: 2 });
    expect(await t.query(status, guest)).toEqual({ joined: true, count: 2 });
    expect(await member.query(status, account)).toEqual({ joined: true, count: 2 });
    expect((await t.query(api.waitlist.queries.getCount)).count).toBe(25);
    expect(await t.query(status, account)).toEqual({ joined: false });
    await expect(t.mutation(join, account)).rejects.toThrow('INVALID_WAITLIST_IDENTITY');
    await expect(member.mutation(join, guest)).rejects.toThrow('INVALID_WAITLIST_IDENTITY');
  });

  it('rejects ambiguous and missing identities without registering a member', async () => {
    const t = convexTest(schema, modules);
    const member = t.withIdentity({ subject: account.expectedClerkId });
    const ambiguous = { ...guest, ...account };

    expect(await member.query(status, ambiguous)).toEqual({ joined: false });
    expect(await t.query(status, {})).toEqual({ joined: false });
    await expect(member.mutation(join, ambiguous)).rejects.toThrow('INVALID_WAITLIST_IDENTITY');
    await expect(t.mutation(join, {})).rejects.toThrow('INVALID_WAITLIST_IDENTITY');
    expect(await t.run((ctx) => ctx.db.query('musheneeWaitlist').collect())).toEqual([]);
  });

  it('rejects new guest registrations at the daily cap and still lets accounts join', async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(join, guest)).toEqual({ count: 1 });
    await t.run(async (ctx) => {
      const counter = await ctx.db.query('rateLimits').unique();
      await ctx.db.patch(counter!._id, { count: 1000 });
    });

    await expect(
      t.mutation(join, { visitorId: 'bb41f756-3364-4de7-a4cc-977c783eedf1' })
    ).rejects.toThrow('GUEST_LIMIT_REACHED');
    expect(await t.mutation(join, guest)).toEqual({ count: 1 });
    const member = t.withIdentity({ subject: account.expectedClerkId });
    expect(await member.mutation(join, account)).toEqual({ count: 2 });
  });
});
