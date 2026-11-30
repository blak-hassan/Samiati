// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import { check } from '../convex/wiki';
import type { MutationCtx } from '../convex/_generated/server';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const checkReference = makeFunctionReference<
  'mutation',
  { bucket: string; windowMs: number; maxRequests: number }
>('wiki:check');
const registeredHandler = check as unknown as {
  _handler: (
    ctx: MutationCtx,
    args: { bucket: string; windowMs: number; maxRequests: number }
  ) => Promise<never>;
};

describe('public wiki limiter disablement', () => {
  it('rejects before touching a database context that fails on every access', async () => {
    const db = new Proxy(
      {},
      {
        get() {
          throw new Error('Database accessed');
        },
      }
    );

    await expect(
      registeredHandler._handler({ db } as unknown as MutationCtx, {
        bucket: 'any-bucket',
        windowMs: 60_000,
        maxRequests: 120,
      })
    ).rejects.toThrow('Wiki search is unavailable');
  });

  it('keeps the registered public handler and legacy arguments but rejects before any counter read or write', async () => {
    const t = convexTest(schema, modules);
    await t.run((ctx) =>
      ctx.db.insert('rateLimits', {
        key: 'wiki:existing-counter',
        windowStart: Date.now(),
        count: 7,
        updatedAt: Date.now(),
      })
    );

    await expect(
      t.mutation(checkReference, {
        bucket: 'existing-counter',
        windowMs: 60_000,
        maxRequests: 120,
      })
    ).rejects.toThrow('Wiki search is unavailable');

    const counters = await t.run((ctx) => ctx.db.query('rateLimits').collect());
    expect(counters).toHaveLength(1);
    expect(counters[0]).toMatchObject({ key: 'wiki:existing-counter', count: 7 });
  });

  it.each([
    { bucket: 'huge-window', windowMs: 9_999_999_999, maxRequests: 1_000_000 },
    { bucket: 'negative-window', windowMs: -1, maxRequests: 0 },
  ])('rejects caller-controlled limiter values without touching counters: %o', async (args) => {
    const t = convexTest(schema, modules);

    await expect(t.mutation(checkReference, args)).rejects.toThrow('Wiki search is unavailable');
    expect(await t.run((ctx) => ctx.db.query('rateLimits').collect())).toEqual([]);
  });

  it('retains the old validator and rejects malformed argument types before the handler', async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.mutation(checkReference, {
        bucket: 'bad-window-type',
        windowMs: 'one minute',
        maxRequests: 120,
      } as unknown as { bucket: string; windowMs: number; maxRequests: number })
    ).rejects.toThrow();
    expect(await t.run((ctx) => ctx.db.query('rateLimits').collect())).toEqual([]);
  });
});
