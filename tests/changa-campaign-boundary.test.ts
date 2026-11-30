// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import type { Id } from '../convex/_generated/dataModel';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const createCampaign = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/campaigns:createCampaign'
);
const submitProposal = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/campaigns:submitCampaignProposal'
);
const reviewProposal = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/campaigns:reviewCampaignProposal'
);
const listCampaigns = makeFunctionReference<'query', Record<string, unknown>>(
  'changa/campaigns:listActiveCampaigns'
);
const listProposals = makeFunctionReference<'query', Record<string, unknown>>(
  'changa/campaigns:listCampaignProposals'
);
const leaderboard = makeFunctionReference<'query', Record<string, unknown>>(
  'changa/campaigns:getCampaignLeaderboard'
);
const members = ['member', 'manager', 'other', 'guest', 'outsider'];

function configure(intake = true, languages = 'sw,sheng') {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', intake ? 'true' : 'false');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', languages);
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', members.filter((x) => x !== 'outsider').join(','));
}

async function fixture() {
  const t = convexTest(schema, modules);
  const ids: Record<string, Id<'users'>> = {};
  await t.run(async (ctx) => {
    for (const subject of members)
      ids[subject] = await ctx.db.insert('users', {
        clerkId: subject,
        email: `${subject}@example.test`,
        name: subject,
        handle: subject,
        avatar: '',
        role: subject === 'manager' ? 'moderator' : 'member',
        isGuest: subject === 'guest',
      });
  });
  return { t, ids };
}

const proposalArgs = {
  title: '  Sheng greetings  ',
  description: '  Translate a greeting  ',
  languageCode: 'sh',
  taskTypes: ['phrase_translation'],
  goalCount: 10,
  rationale: '  Community request  ',
};

afterEach(() => vi.unstubAllEnvs());

describe('Changa campaign admission boundary', () => {
  it('requires admitted account, subject match and intake before mutations, preserving rows on denial', async () => {
    configure();
    const { t } = await fixture();
    const p = await t.withIdentity({ subject: 'member' }).mutation(submitProposal, proposalArgs);
    const before = await t.run((ctx) => ctx.db.query('changaCampaignProposals').collect());
    await expect(t.mutation(submitProposal, proposalArgs)).rejects.toThrow();
    await expect(
      t.withIdentity({ subject: 'guest' }).mutation(submitProposal, proposalArgs)
    ).rejects.toThrow();
    await expect(
      t.withIdentity({ subject: 'outsider' }).mutation(submitProposal, proposalArgs)
    ).rejects.toThrow();
    await expect(
      t
        .withIdentity({ subject: 'member' })
        .mutation(submitProposal, { ...proposalArgs, expectedClerkId: 'other' })
    ).rejects.toThrow();
    await expect(
      t.withIdentity({ subject: 'member' }).mutation(createCampaign, {
        title: proposalArgs.title,
        description: proposalArgs.description,
        languageCode: proposalArgs.languageCode,
        taskTypes: proposalArgs.taskTypes,
        goalCount: proposalArgs.goalCount,
        status: 'draft',
      })
    ).rejects.toThrow('Changa manager access denied');
    await expect(
      t.withIdentity({ subject: 'manager' }).mutation(createCampaign, {
        title: proposalArgs.title,
        description: proposalArgs.description,
        languageCode: 'en',
        taskTypes: proposalArgs.taskTypes,
        goalCount: proposalArgs.goalCount,
        status: 'draft',
      })
    ).rejects.toThrow();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    await expect(
      t.withIdentity({ subject: 'manager' }).mutation(createCampaign, {
        title: proposalArgs.title,
        description: proposalArgs.description,
        languageCode: proposalArgs.languageCode,
        taskTypes: proposalArgs.taskTypes,
        goalCount: proposalArgs.goalCount,
        status: 'draft',
      })
    ).rejects.toThrow('Feature unavailable: changaIntake');
    await expect(
      t.withIdentity({ subject: 'member' }).mutation(submitProposal, proposalArgs)
    ).rejects.toThrow('Feature unavailable: changaIntake');
    expect(await t.run((ctx) => ctx.db.query('changaCampaignProposals').collect())).toEqual(before);
    expect(p).toBeTruthy();
  });

  it('normalizes Sheng alias input, trims canonical text, and approves only to draft with exact retry', async () => {
    configure();
    const { t } = await fixture();
    const proposalId = await t
      .withIdentity({ subject: 'member' })
      .mutation(submitProposal, proposalArgs);
    const proposal = await t.run((ctx) => ctx.db.get(proposalId as Id<'changaCampaignProposals'>));
    expect(proposal?.languageCode).toBe('sheng');
    expect(proposal?.title).toBe('Sheng greetings');
    const first = await t
      .withIdentity({ subject: 'manager' })
      .mutation(reviewProposal, { proposalId, decision: 'approved', reviewNote: '  Looks good  ' });
    const afterFirst = await t.run(async (ctx) => ({
      proposal: await ctx.db.get(proposalId as Id<'changaCampaignProposals'>),
      campaigns: await ctx.db.query('changaCampaigns').collect(),
    }));
    expect(afterFirst.proposal?.status).toBe('approved');
    expect(afterFirst.proposal?.reviewNote).toBe('Looks good');
    expect(afterFirst.campaigns).toHaveLength(1);
    expect(afterFirst.campaigns[0].status).toBe('draft');
    expect(
      await t
        .withIdentity({ subject: 'manager' })
        .mutation(reviewProposal, { proposalId, decision: 'approved', reviewNote: 'Looks good' })
    ).toBe(first);
    await expect(
      t
        .withIdentity({ subject: 'manager' })
        .mutation(reviewProposal, { proposalId, decision: 'rejected', reviewNote: 'Looks good' })
    ).rejects.toThrow();
    await expect(
      t
        .withIdentity({ subject: 'other' })
        .mutation(reviewProposal, { proposalId, decision: 'approved', reviewNote: 'Looks good' })
    ).rejects.toThrow();
    await expect(
      t.withIdentity({ subject: 'manager' }).mutation(createCampaign, {
        title: proposalArgs.title,
        description: proposalArgs.description,
        languageCode: proposalArgs.languageCode,
        taskTypes: proposalArgs.taskTypes,
        goalCount: proposalArgs.goalCount,
        status: 'active',
      })
    ).rejects.toThrow('New campaigns must be drafts');
    expect(await t.run((ctx) => ctx.db.query('changaCampaigns').collect())).toHaveLength(1);
  });

  it('keeps adapted and rejected terminal decisions truthful and serializes concurrent reviews', async () => {
    configure();
    const { t } = await fixture();
    const owner = t.withIdentity({ subject: 'member' });
    const manager = t.withIdentity({ subject: 'manager' });
    const adaptedId = await owner.mutation(submitProposal, proposalArgs);
    const rejectedId = await owner.mutation(submitProposal, {
      ...proposalArgs,
      title: 'Rejected idea',
    });
    const concurrentId = await owner.mutation(submitProposal, {
      ...proposalArgs,
      title: 'Concurrent idea',
    });
    await manager.mutation(reviewProposal, {
      proposalId: adaptedId,
      decision: 'adapted',
      reviewNote: 'Needs edits',
    });
    await manager.mutation(reviewProposal, { proposalId: rejectedId, decision: 'rejected' });
    const outcomes = await Promise.allSettled([
      manager.mutation(reviewProposal, { proposalId: concurrentId, decision: 'approved' }),
      manager.mutation(reviewProposal, { proposalId: concurrentId, decision: 'rejected' }),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const state = await t.run(async (ctx) => ({
      proposals: await Promise.all(
        [adaptedId, rejectedId, concurrentId].map((id) =>
          ctx.db.get(id as Id<'changaCampaignProposals'>)
        )
      ),
      campaigns: await ctx.db.query('changaCampaigns').collect(),
    }));
    expect(state.proposals.map((item) => item?.status)).toEqual([
      'adapted',
      'rejected',
      expect.stringMatching(/^(approved|rejected)$/),
    ]);
    expect(state.campaigns).toHaveLength(state.proposals[2]?.status === 'approved' ? 1 : 0);
    expect(state.campaigns.every((campaign) => campaign.status === 'draft')).toBe(true);
  });

  it('rejects malformed values before writes and never admits nontext media or unsafe rewards', async () => {
    configure();
    const { t } = await fixture();
    const manager = t.withIdentity({ subject: 'manager' });
    const invalid = [
      { ...proposalArgs, title: '   ' },
      { ...proposalArgs, description: 'x'.repeat(2001) },
      { ...proposalArgs, languageCode: undefined },
      { ...proposalArgs, languageCode: 'en' },
      {
        ...proposalArgs,
        languageCode: 'sh',
        taskTypes: ['phrase_translation', 'phrase_translation'],
      },
      { ...proposalArgs, taskTypes: ['phrase_translation', 'audio_reading'] },
      { ...proposalArgs, goalCount: 0 },
      { ...proposalArgs, goalCount: 1.5 },
      { ...proposalArgs, goalCount: 1001 },
      { ...proposalArgs, rationale: 'r'.repeat(2001) },
    ];
    for (const args of invalid)
      await expect(
        t.withIdentity({ subject: 'member' }).mutation(submitProposal, args)
      ).rejects.toThrow();
    const base = { ...proposalArgs, languageCode: 'sw', taskTypes: ['phrase_translation'] };
    for (const args of [
      { ...base, rewardProfile: { baseXp: -1 } },
      { ...base, rewardProfile: { baseXp: 10001 } },
      { ...base, rewardProfile: { baseXp: 1.5 } },
      { ...base, rewardProfile: { baseXp: 1, streakMultiplier: 11 } },
      { ...base, startAt: 1.5 },
      { ...base, startAt: -8640000000000001 },
      { ...base, startAt: 1000, endAt: 1000 },
      { ...base, startAt: 1000, endAt: Number.POSITIVE_INFINITY },
    ])
      await expect(
        manager.mutation(createCampaign, { ...args, status: 'draft' })
      ).rejects.toThrow();
    expect(await t.run((ctx) => ctx.db.query('changaCampaignProposals').collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query('changaCampaigns').collect())).toEqual([]);
  });

  it('keeps private proposal reads owner-indexed, permits reads with intake off, validates limits, and fails on 201', async () => {
    configure();
    const { t } = await fixture();
    const owner = t.withIdentity({ subject: 'member' });
    const other = t.withIdentity({ subject: 'other' });
    const manager = t.withIdentity({ subject: 'manager' });
    const owned = await owner.mutation(submitProposal, proposalArgs);
    await other.mutation(submitProposal, { ...proposalArgs, title: 'Other proposal' });
    expect(await owner.query(listProposals, {})).toHaveLength(1);
    expect((await owner.query(listProposals, {}))[0]._id).toBe(owned);
    expect(await manager.query(listProposals, {})).toHaveLength(2);
    await expect(owner.query(listProposals, { limit: 0 })).rejects.toThrow();
    await expect(owner.query(listProposals, { limit: 1.5 })).rejects.toThrow();
    await expect(owner.query(listProposals, { limit: 101 })).rejects.toThrow();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    expect(await owner.query(listProposals, {})).toHaveLength(1);
    expect(await owner.query(listCampaigns, {})).toEqual([]);
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
    await t.run(async (ctx) => {
      for (let i = 0; i < 200; i++)
        await ctx.db.insert('changaCampaignProposals', {
          title: `Extra ${i}`,
          description: 'Valid',
          languageCode: 'sw',
          taskTypes: ['phrase_translation'],
          goalCount: 1,
          status: 'pending',
          proposedBy: (await ctx.db
            .query('users')
            .withIndex('by_clerkId', (q) => q.eq('clerkId', 'member'))
            .unique())!._id,
          createdAt: i,
        });
    });
    await expect(owner.query(listProposals, { limit: 1 })).rejects.toThrow('window exceeds 200');
    await expect(manager.query(listProposals, { limit: 1 })).rejects.toThrow('window exceeds 200');
  });

  it('detects the 201st active campaign row and closes leaderboard before touching context', async () => {
    configure();
    const { t } = await fixture();
    await t.run(async (ctx) => {
      const manager = (await ctx.db
        .query('users')
        .withIndex('by_clerkId', (q) => q.eq('clerkId', 'manager'))
        .unique())!;
      for (let i = 0; i < 201; i++)
        await ctx.db.insert('changaCampaigns', {
          title: `Campaign ${i}`,
          description: 'Valid campaign',
          languageCode: 'sheng',
          taskTypes: ['phrase_translation'],
          goalCount: 1,
          currentCount: 0,
          startAt: 1,
          status: 'active',
          createdBy: manager._id,
          createdAt: i,
        });
    });
    await expect(t.withIdentity({ subject: 'member' }).query(listCampaigns, {})).rejects.toThrow(
      'window exceeds 200'
    );
    await expect(
      t.withIdentity({ subject: 'member' }).query(listCampaigns, { languageCode: 'sh' })
    ).rejects.toThrow('window exceeds 200');
    const campaignId = await t.run(
      async (ctx) => (await ctx.db.query('changaCampaigns').first())!._id
    );
    await expect(t.query(leaderboard, { campaignId })).rejects.toThrow('leaderboard unavailable');
  });
});
