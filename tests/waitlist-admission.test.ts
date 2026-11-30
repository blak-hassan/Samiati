// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import { join } from '../convex/waitlist/mutations';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const joinRef = makeFunctionReference<'mutation', { visitorId?: string; expectedClerkId?: string }>(
  'waitlist/mutations:join'
);
const countRef = makeFunctionReference<'query', Record<string, never>>('waitlist/queries:getCount');
const statusRef = makeFunctionReference<'query', { visitorId?: string; expectedClerkId?: string }>(
  'waitlist/queries:getStatus'
);
const owner = 'waitlist-owner';

function enable(limit = '2') {
  vi.stubEnv('SAMIATI_ENABLE_WAITLIST', 'true');
  vi.stubEnv('SAMIATI_WAITLIST_DAILY_JOIN_LIMIT', limit);
}

async function seedUser(t: ReturnType<typeof convexTest>, clerkId: string, isGuest = false) {
  await t.run((ctx) =>
    ctx.db.insert('users', {
      name: 'Synthetic user',
      handle: `synthetic-${clerkId}`,
      avatar: '',
      isGuest,
      clerkId,
    })
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('registered waitlist admission handlers', () => {
  it('rejects closed policy with a context that fails on any access', async () => {
    const access = vi.fn(() => {
      throw new Error('Context accessed before policy denial');
    });
    const context = new Proxy({}, { get: access });
    const handler = (
      join as unknown as {
        _handler: (ctx: unknown, args: Record<string, unknown>) => Promise<unknown>;
      }
    )._handler;
    for (const [flag, limit] of [
      ['false', '2'],
      ['TRUE', '2'],
      ['true', '1001'],
    ]) {
      vi.stubEnv('SAMIATI_ENABLE_WAITLIST', flag);
      vi.stubEnv('SAMIATI_WAITLIST_DAILY_JOIN_LIMIT', limit);
      await expect(handler(context, {})).rejects.toThrow(/closed/i);
    }
    expect(access).not.toHaveBeenCalled();
  });

  it('rejects disabled and malformed policy before auth or database access', async () => {
    const t = convexTest(schema, modules);
    for (const limit of ['2.5', '0', '1001', ' 2', '']) {
      enable(limit);
      await expect(t.mutation(joinRef, { visitorId: 'forged-visitor-id' })).rejects.toThrow(
        /closed/i
      );
      expect(await t.run((ctx) => ctx.db.query('waitlist').collect())).toEqual([]);
    }
    vi.stubEnv('SAMIATI_ENABLE_WAITLIST', 'false');
    vi.stubEnv('SAMIATI_WAITLIST_DAILY_JOIN_LIMIT', '2');
    await expect(t.mutation(joinRef, {})).rejects.toThrow(/closed/i);
  });

  it('requires an authenticated nonguest database owner and matching expected subject', async () => {
    enable();
    const t = convexTest(schema, modules);
    await expect(t.mutation(joinRef, { visitorId: 'forged-visitor-id' })).rejects.toThrow(
      /sign in/i
    );
    await seedUser(t, owner, true);
    await expect(
      t.withIdentity({ subject: owner }).mutation(joinRef, { visitorId: 'forged-visitor-id' })
    ).rejects.toThrow(/full account/i);
    await seedUser(t, 'full-account');
    await expect(
      t.withIdentity({ subject: 'full-account' }).mutation(joinRef, { expectedClerkId: owner })
    ).rejects.toThrow(/changed/i);
    const status = await t
      .withIdentity({ subject: owner })
      .query(statusRef, { expectedClerkId: 'other' });
    expect(status).toEqual({ joined: false, position: null, requiresSignIn: true });
    expect(await t.run((ctx) => ctx.db.query('waitlist').collect())).toEqual([]);
  });

  it('ignores forged visitor IDs, keeps legacy anonymous rows unassigned, and is idempotent', async () => {
    enable();
    const t = convexTest(schema, modules);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-11T12:00:00Z'));
    await seedUser(t, owner);
    const legacyId = await t.run((ctx) =>
      ctx.db.insert('waitlist', {
        joinedVia: 'guest',
        visitorId: 'legacy-visitor',
        position: 1,
        joinedAt: 1,
      })
    );
    await t.run((ctx) => ctx.db.insert('waitlistStats', { key: 'global', count: 1 }));
    const first = await t.withIdentity({ subject: owner }).mutation(joinRef, {
      visitorId: 'attacker-chosen-identity',
      expectedClerkId: owner,
    });
    expect(first).toEqual({ alreadyJoined: false, position: 2 });
    const second = await t.withIdentity({ subject: owner }).mutation(joinRef, {
      visitorId: 'different-forged-id',
      expectedClerkId: owner,
    });
    expect(second).toEqual({ alreadyJoined: true, position: 2 });
    const rows = await t.run((ctx) => ctx.db.query('waitlist').collect());
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row._id === legacyId)).toMatchObject({
      joinedVia: 'guest',
      visitorId: 'legacy-visitor',
    });
    expect(rows.find((row) => row.clerkId === owner)).toMatchObject({
      joinedVia: 'clerk',
      position: 2,
    });
    const counters = await t.run((ctx) => ctx.db.query('rateLimits').collect());
    expect(counters).toHaveLength(1);
    expect(counters[0]).toMatchObject({
      key: 'waitlist:daily-joins:v1',
      count: 1,
      windowStart: Date.parse('2026-11-11T00:00:00Z'),
    });
  });

  it('enforces the bounded server-owned UTC-day volume ceiling atomically', async () => {
    enable('2');
    const t = convexTest(schema, modules);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-11T23:59:59Z'));
    await seedUser(t, 'limit-one');
    await seedUser(t, 'limit-two');
    await seedUser(t, 'limit-three');
    await t
      .withIdentity({ subject: 'limit-one' })
      .mutation(joinRef, { expectedClerkId: 'limit-one' });
    await t
      .withIdentity({ subject: 'limit-two' })
      .mutation(joinRef, { expectedClerkId: 'limit-two' });
    await expect(
      t
        .withIdentity({ subject: 'limit-three' })
        .mutation(joinRef, { expectedClerkId: 'limit-three' })
    ).rejects.toThrow(/limit/i);
    const counter = await t.run((ctx) => ctx.db.query('rateLimits').collect());
    expect(counter.map(({ key, count }) => ({ key, count }))).toEqual([
      { key: 'waitlist:daily-joins:v1', count: 2 },
    ]);
    expect(await t.run((ctx) => ctx.db.query('waitlist').collect())).toHaveLength(2);

    vi.setSystemTime(new Date('2026-11-12T00:00:01Z'));
    const nextDay = await t
      .withIdentity({ subject: 'limit-three' })
      .mutation(joinRef, { expectedClerkId: 'limit-three' });
    expect(nextDay.alreadyJoined).toBe(false);
    expect((await t.run((ctx) => ctx.db.query('rateLimits').collect()))[0].count).toBe(1);
  });

  it('projects only safe public policy and keeps status owner-only', async () => {
    enable('17');
    const t = convexTest(schema, modules);
    await seedUser(t, owner);
    expect(await t.query(countRef, {})).toEqual({
      count: 0,
      registrationEnabled: true,
      requiresSignIn: true,
    });
    expect(await t.query(statusRef, { visitorId: 'forged-visitor-id' })).toEqual({
      joined: false,
      position: null,
      requiresSignIn: true,
    });
    const joined = await t
      .withIdentity({ subject: owner })
      .query(statusRef, { expectedClerkId: owner, visitorId: 'forged-visitor-id' });
    expect(joined).toEqual({ joined: false, position: null, requiresSignIn: false });
    await t.withIdentity({ subject: owner }).mutation(joinRef, { expectedClerkId: owner });
    await seedUser(t, 'status-foreign');
    expect(
      await t.withIdentity({ subject: owner }).query(statusRef, { expectedClerkId: owner })
    ).toMatchObject({ joined: true, position: 1, requiresSignIn: false });
    expect(
      await t.withIdentity({ subject: 'status-foreign' }).query(statusRef, {
        expectedClerkId: 'status-foreign',
        visitorId: owner,
      })
    ).toEqual({ joined: false, position: null, requiresSignIn: false });
  });
});
