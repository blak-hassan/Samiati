// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'alice,bob,manager');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_LANGUAGE_REQUESTS', 'true');
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    for (const subject of ['alice', 'bob', 'manager']) {
      await ctx.db.insert('users', {
        clerkId: subject,
        name: subject,
        handle: subject,
        avatar: '',
        isGuest: false,
        role: subject === 'manager' ? 'admin' : 'member',
      });
    }
  });
  return {
    t,
    alice: t.withIdentity({ subject: 'alice' }),
    bob: t.withIdentity({ subject: 'bob' }),
    manager: t.withIdentity({ subject: 'manager' }),
  };
}
const send = api.changa.languageRequests.submit;
const mine = api.changa.languageRequests.mine;
const withdraw = api.changa.languageRequests.withdraw;
const counts = api.changa.languageRequests.recentForTeam;
const args = { name: 'Dholuo', variety: '', role: 'both' as const };
afterEach(() => vi.unstubAllEnvs());

describe('Changa language request intake', () => {
  it('is closed by default and cannot add a capability', async () => {
    const { alice } = await fixture();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_LANGUAGE_REQUESTS', undefined);
    await expect(alice.mutation(send, { expectedClerkId: 'alice', ...args })).rejects.toThrow(
      /not open/
    );
    await expect(alice.query(mine, { expectedClerkId: 'alice' })).resolves.toEqual({
      enabled: false,
      requests: [],
    });
  });
  it('deduplicates per account, separates varieties, and returns anonymous totals to managers', async () => {
    const { alice, bob, manager } = await fixture();
    await expect(alice.mutation(send, { expectedClerkId: 'alice', ...args })).resolves.toEqual({
      status: 'created',
    });
    await expect(
      alice.mutation(send, { expectedClerkId: 'alice', ...args, name: '   dholuo ' })
    ).resolves.toEqual({ status: 'existing' });
    await bob.mutation(send, { expectedClerkId: 'bob', ...args, role: 'contributor' });
    await bob.mutation(send, { expectedClerkId: 'bob', ...args, variety: 'Alego', role: 'none' });
    expect((await alice.query(mine, { expectedClerkId: 'alice' })).requests).toHaveLength(1);
    await expect(alice.query(counts, { expectedClerkId: 'alice' })).rejects.toThrow(/manager/);
    const result = await manager.query(counts, { expectedClerkId: 'manager' });
    expect(result.candidates).toEqual([
      { name: 'Dholuo', variety: '', contributors: 2, reviewers: 1, requests: 2 },
      { name: 'Dholuo', variety: 'Alego', contributors: 0, reviewers: 0, requests: 1 },
    ]);
  });
  it('uses the vetted catalog identity and updates volunteer interest without duplicating the request', async () => {
    const { alice } = await fixture();
    const catalog = {
      ...args,
      expectedClerkId: 'alice',
      catalogId: 'yoru1245',
      name: 'untrusted@not-an-official-name.test',
    };
    await expect(alice.mutation(send, { ...catalog, catalogId: 'made-up' })).rejects.toThrow(
      /from the catalog/
    );
    await expect(alice.mutation(send, catalog)).resolves.toEqual({ status: 'created' });
    await expect(alice.mutation(send, { ...catalog, role: 'reviewer' })).resolves.toEqual({
      status: 'existing',
    });
    const rows = (await alice.query(mine, { expectedClerkId: 'alice' })).requests;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Yoruba', role: 'reviewer' });
  });
  it('rejects guest and impersonation, contact info, and allows owner withdrawal even after closure', async () => {
    const { t, alice, bob } = await fixture();
    await expect(t.mutation(send, { expectedClerkId: 'alice', ...args })).rejects.toThrow(
      /access denied/
    );
    await expect(bob.mutation(send, { expectedClerkId: 'alice', ...args })).rejects.toThrow(
      /access denied/
    );
    await expect(
      alice.mutation(send, { expectedClerkId: 'alice', ...args, name: 'someone@example.test' })
    ).rejects.toThrow(/not contact details/);
    await alice.mutation(send, { expectedClerkId: 'alice', ...args });
    const requestId = (await alice.query(mine, { expectedClerkId: 'alice' })).requests[0]._id;
    await expect(bob.mutation(withdraw, { expectedClerkId: 'bob', requestId })).rejects.toThrow(
      /not found/
    );
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_LANGUAGE_REQUESTS', 'false');
    await alice.mutation(withdraw, { expectedClerkId: 'alice', requestId });
    expect((await alice.query(mine, { expectedClerkId: 'alice' })).requests).toEqual([]);
  });
});
