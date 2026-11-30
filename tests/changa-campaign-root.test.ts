// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import type { Doc, Id } from '../convex/_generated/dataModel';
import type { QueryCtx } from '../convex/_generated/server';
import schema from '../convex/schema';
import { getCampaignLeaderboard } from '../convex/changa/campaigns';

const modules = import.meta.glob('../convex/**/*.ts');
const create = makeFunctionReference<'mutation', Record<string, unknown>, Id<'changaCampaigns'>>(
  'changa/campaigns:createCampaign'
);
const propose = makeFunctionReference<'mutation'>('changa/campaigns:submitCampaignProposal');
const review = makeFunctionReference<'mutation'>('changa/campaigns:reviewCampaignProposal');
const campaigns = makeFunctionReference<'query'>('changa/campaigns:listActiveCampaigns');
const proposals = makeFunctionReference<'query'>('changa/campaigns:listCampaignProposals');
const base = {
  title: 'Greetings',
  description: 'Collect a greeting',
  languageCode: 'sw',
  taskTypes: ['phrase_translation'],
  goalCount: 10,
};
const badStoredProposals: Partial<Doc<'changaCampaignProposals'>>[] = [
  { languageCode: 'sh' },
  { languageCode: 'en' },
  { taskTypes: ['phrase_translation', 'audio_reading'] },
  { goalCount: 0 },
  { title: ' ' },
  { rationale: 'x'.repeat(2001) },
];

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,sheng');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'owner,manager,manager2,guest');
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (clerkId: string, role: 'member' | 'admin' | 'moderator', isGuest = false) =>
      ctx.db.insert('users', {
        clerkId,
        email: `${clerkId}@example.test`,
        name: clerkId,
        handle: clerkId,
        avatar: '',
        role,
        isGuest,
      });
    return {
      owner: await user('owner', 'member'),
      manager: await user('manager', 'moderator'),
      manager2: await user('manager2', 'admin'),
      guest: await user('guest', 'admin', true),
      outsider: await user('outsider', 'admin'),
    };
  });
  const owner = t.withIdentity({ subject: 'owner' });
  const manager = t.withIdentity({ subject: 'manager' });
  const proposalId = await owner.mutation(propose, base);
  const campaignRow = {
    ...base,
    taskTypes: ['phrase_translation'] as Doc<'changaCampaigns'>['taskTypes'],
    currentCount: 0,
    startAt: 0,
    status: 'active' as const,
    createdBy: ids.manager,
    createdAt: 1,
  };
  const snapshot = () =>
    t.run(async (ctx) => ({
      proposals: await ctx.db.query('changaCampaignProposals').collect(),
      campaigns: await ctx.db.query('changaCampaigns').collect(),
    }));
  return { t, ids, owner, manager, proposalId, campaignRow, snapshot };
}

afterEach(() => vi.unstubAllEnvs());

describe('Sol campaign acceptance regressions', () => {
  it.each([-1, -8.64e15])('rejects negative campaign start %s without writes', async (startAt) => {
    const f = await fixture();
    const before = await f.snapshot();
    await expect(f.manager.mutation(create, { ...base, startAt })).rejects.toThrow();
    expect(await f.snapshot()).toEqual(before);
  });

  it.each([
    { title: ' '.repeat(201) + 'Title' },
    { description: 'Description' + ' '.repeat(2001) },
    { rationale: ' '.repeat(2001) },
  ])('rejects overlong raw proposal text before canonicalization: %j', async (patch) => {
    const f = await fixture();
    const before = await f.snapshot();
    await expect(f.owner.mutation(propose, { ...base, ...patch })).rejects.toThrow();
    expect(await f.snapshot()).toEqual(before);
  });

  it('rejects overlong blank review notes before creating a campaign', async () => {
    const f = await fixture();
    const before = await f.snapshot();
    await expect(
      f.manager.mutation(review, {
        proposalId: f.proposalId,
        decision: 'approved',
        reviewNote: ' '.repeat(2001),
      })
    ).rejects.toThrow();
    expect(await f.snapshot()).toEqual(before);
  });

  it.each([
    { startAt: -1 },
    { title: ' ' },
    { description: 'x'.repeat(2001) },
    { rewardProfile: { baseXp: -1 } },
    { currentCount: 0.5 },
  ])('omits malformed active records without repairing them: %j', async (patch) => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      await ctx.db.insert('changaCampaigns', { ...f.campaignRow, ...patch });
    });
    const before = await f.snapshot();
    expect(await f.owner.query(campaigns, {})).toEqual([]);
    expect(await f.owner.query(campaigns, { languageCode: 'sw' })).toEqual([]);
    expect(await f.snapshot()).toEqual(before);
  });

  it.each([
    'anonymous',
    'guest',
    'outsider',
    'outsider-moderator',
    'subject',
    'pilot-off',
    'bad-policy',
    'missing-policy',
  ])('denies every admitted handler for %s and preserves all campaign state', async (condition) => {
    const f = await fixture();
    const before = await f.snapshot();
    if (condition === 'outsider-moderator')
      await f.t.run((ctx) => ctx.db.patch(f.ids.outsider, { role: 'moderator' }));
    const client =
      condition === 'anonymous'
        ? f.t
        : f.t.withIdentity({
            subject:
              condition === 'outsider-moderator'
                ? 'outsider'
                : ['guest', 'outsider'].includes(condition)
                  ? condition
                  : 'manager',
          });
    const assertion = condition === 'subject' ? { expectedClerkId: 'owner' } : {};
    if (condition === 'pilot-off') vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    if (condition === 'bad-policy') vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'unknown');
    if (condition === 'missing-policy') vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', '');
    await expect(client.mutation(create, { ...base, ...assertion })).rejects.toThrow();
    await expect(client.mutation(propose, { ...base, ...assertion })).rejects.toThrow();
    await expect(
      client.mutation(review, { proposalId: f.proposalId, decision: 'approved', ...assertion })
    ).rejects.toThrow();
    await expect(client.query(campaigns, assertion)).rejects.toThrow();
    await expect(client.query(proposals, assertion)).rejects.toThrow();
    expect(await f.snapshot()).toEqual(before);
  });

  it('enforces all intake-off writes and permits both reads without changing records', async () => {
    const f = await fixture();
    const before = await f.snapshot();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    await expect(f.manager.mutation(create, base)).rejects.toThrow('changaIntake');
    await expect(f.owner.mutation(propose, base)).rejects.toThrow('changaIntake');
    await expect(
      f.manager.mutation(review, { proposalId: f.proposalId, decision: 'approved' })
    ).rejects.toThrow('changaIntake');
    expect(await f.owner.query(campaigns, {})).toEqual([]);
    expect(await f.owner.query(proposals, {})).toHaveLength(1);
    expect(await f.snapshot()).toEqual(before);
  });

  it('keeps valid direct creation canonical, actor-derived, draft-only and within exact bounds', async () => {
    const f = await fixture();
    const id = await f.manager.mutation(create, {
      ...base,
      title: 't'.repeat(200),
      description: 'd'.repeat(2000),
      languageCode: 'sh',
      goalCount: 1000,
      startAt: 0,
      endAt: 8.64e15,
      rewardProfile: {
        baseXp: 10000,
        bonusXp: 0,
        validationXp: 0,
        scarceLanguageMultiplier: 1,
        streakMultiplier: 10,
      },
    });
    const row = await f.t.run((ctx) => ctx.db.get(id));
    expect(row).toMatchObject({
      status: 'draft',
      currentCount: 0,
      createdBy: f.ids.manager,
      languageCode: 'sheng',
      startAt: 0,
      endAt: 8.64e15,
      goalCount: 1000,
    });
    const ordinaryId = await f.manager.mutation(create, base);
    const ordinary = await f.t.run((ctx) => ctx.db.get(ordinaryId));
    expect(ordinary?.startAt).toBe(ordinary?.createdAt);
    const before = await f.snapshot();
    for (const status of ['active', 'paused', 'completed', 'archived'])
      await expect(f.manager.mutation(create, { ...base, status })).rejects.toThrow('drafts');
    expect(await f.snapshot()).toEqual(before);
  });

  it('rejects unsafe limits on both private query handlers', async () => {
    const f = await fixture();
    for (const limit of [-1, 0, 0.5, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(f.owner.query(campaigns, { limit })).rejects.toThrow();
      await expect(f.owner.query(proposals, { limit })).rejects.toThrow();
    }
  });

  it.each(['owner', 'manager', 'active', 'language'] as const)(
    'accepts exactly 200 indexed rows and rejects row 201 for the %s window',
    async (lane) => {
      const f = await fixture();
      const proposal = (await f.snapshot()).proposals[0];
      const { _id: discardedId, _creationTime: discardedTime, ...proposalRow } = proposal;
      void discardedId;
      void discardedTime;
      await f.t.run(async (ctx) => {
        if (lane === 'owner' || lane === 'manager') {
          for (let i = 1; i < 200; i++)
            await ctx.db.insert('changaCampaignProposals', { ...proposalRow, createdAt: i });
        } else {
          for (let i = 0; i < 200; i++)
            await ctx.db.insert('changaCampaigns', { ...f.campaignRow, createdAt: i });
        }
      });
      const client = lane === 'manager' ? f.manager : f.owner;
      const ref = lane === 'owner' || lane === 'manager' ? proposals : campaigns;
      const args = lane === 'language' ? { languageCode: 'sw' } : {};
      expect(await client.query(ref, { ...args, limit: 1 })).toHaveLength(1);
      expect(await client.query(ref, { ...args, limit: 100 })).toHaveLength(100);
      await f.t.run(async (ctx) => {
        if (lane === 'owner' || lane === 'manager')
          await ctx.db.insert('changaCampaignProposals', proposalRow);
        else await ctx.db.insert('changaCampaigns', f.campaignRow);
      });
      await expect(client.query(ref, { ...args, limit: 1 })).rejects.toThrow('200');
    }
  );

  it('does not scan unrelated proposal owners before selecting private history', async () => {
    const f = await fixture();
    const { _id, _creationTime, ...row } = (await f.snapshot()).proposals[0];
    void _id;
    void _creationTime;
    await f.t.run(async (ctx) => {
      for (let i = 0; i < 201; i++)
        await ctx.db.insert('changaCampaignProposals', { ...row, proposedBy: f.ids.manager2 });
    });
    expect(await f.owner.query(proposals, {})).toHaveLength(1);
    await expect(f.manager.query(proposals, {})).rejects.toThrow('200');
  });

  it.each(badStoredProposals)(
    'revalidates stored proposal before any approval: %j',
    async (patch) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.proposalId, patch));
      const before = await f.snapshot();
      await expect(
        f.manager.mutation(review, { proposalId: f.proposalId, decision: 'approved' })
      ).rejects.toThrow();
      expect(await f.snapshot()).toEqual(before);
    }
  );

  it('binds exact approval retry to note, manager, current language and intake', async () => {
    const f = await fixture();
    const args = { proposalId: f.proposalId, decision: 'approved', reviewNote: 'Reviewed' };
    await f.manager.mutation(review, args);
    const before = await f.snapshot();
    expect(await f.manager.mutation(review, { ...args, reviewNote: ' Reviewed ' })).toBe(
      f.proposalId
    );
    await expect(f.manager.mutation(review, { ...args, reviewNote: 'Changed' })).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: 'manager2' }).mutation(review, args)
    ).rejects.toThrow();
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng');
    await expect(f.manager.mutation(review, args)).rejects.toThrow();
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,sheng');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    await expect(f.manager.mutation(review, args)).rejects.toThrow();
    expect(await f.snapshot()).toEqual(before);
  });

  it('never accesses any context property in the retired leaderboard handler', async () => {
    const touched = vi.fn(() => {
      throw new Error('Context accessed');
    });
    const ctx = new Proxy({}, { get: touched });
    const registered = getCampaignLeaderboard as unknown as {
      _handler: (context: QueryCtx, args: Record<string, unknown>) => Promise<unknown>;
    };
    await expect(registered._handler(ctx as QueryCtx, {})).rejects.toThrow(
      'leaderboard unavailable'
    );
    expect(touched).not.toHaveBeenCalled();
  });
});
