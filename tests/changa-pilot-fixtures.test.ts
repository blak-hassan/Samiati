// @vitest-environment node
import { makeFunctionReference } from 'convex/server';
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const seed = makeFunctionReference<
  'mutation',
  { actorUserId: Id<'users'>; languageCode: string },
  { campaignId: Id<'changaCampaigns'>; taskIds: Id<'changaTasks'>[]; created: boolean }
>('changa/pilotFixtures:seedTextPilot');

async function setup() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'manager,alternate,member,guest');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng,sw');
  const t = convexTest(schema, modules);
  const actors = await t.run(async (ctx) => {
    const actors: Record<string, Id<'users'>> = {};
    for (const subject of ['manager', 'alternate', 'member', 'guest', 'outsider']) {
      actors[subject] = await ctx.db.insert('users', {
        clerkId: subject,
        name: subject,
        handle: subject,
        avatar: '',
        isGuest: subject === 'guest',
        role: subject === 'member' ? 'member' : 'moderator',
      });
    }
    return actors;
  });
  return {
    t,
    actors,
    args: { actorUserId: actors.manager, languageCode: 'sheng' },
  };
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa fixture installation', () => {
  it.each([
    ['SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES', 'TRUE', 'Changa pilot fixtures are disabled'],
    ['SAMIATI_ENABLE_CHANGA_INTAKE', 'false', 'Feature unavailable: changaIntake'],
    ['SAMIATI_ENABLE_CHANGA_PILOT', 'false', 'Changa pilot unavailable'],
  ])('requires the %s server switch before creating anything', async (flag, value, message) => {
    const { t, args } = await setup();
    vi.stubEnv(flag, value);
    await expect(t.mutation(seed, args)).rejects.toThrow(message);
    expect(await t.run((ctx) => ctx.db.query('changaCampaigns').first())).toBeNull();
  });

  it('requires an allowed non-guest manager and a configured text language', async () => {
    const { t, actors, args } = await setup();
    for (const actorUserId of [actors.guest, actors.outsider]) {
      await expect(t.mutation(seed, { ...args, actorUserId })).rejects.toThrow(
        'Changa fixture actor unavailable'
      );
    }
    await expect(t.mutation(seed, { ...args, actorUserId: actors.member })).rejects.toThrow(
      'Changa manager access denied'
    );
    for (const languageCode of ['en', 'unsupported']) {
      await expect(t.mutation(seed, { ...args, languageCode })).rejects.toThrow(
        'Changa pilot language unavailable'
      );
    }
    await t.run((ctx) => ctx.db.patch(actors.alternate, { clerkId: 'manager' }));
    await expect(t.mutation(seed, args)).rejects.toThrow('Changa fixture actor unavailable');
    expect(await t.run((ctx) => ctx.db.query('changaPilotFixtureBatches').first())).toBeNull();
  });

  it('creates attributed text work visible and claimable through the pilot APIs', async () => {
    const { t, actors, args } = await setup();
    const result = await t.mutation(seed, { ...args, languageCode: 'sh' });
    expect(result.created).toBe(true);
    const contributor = t.withIdentity({ subject: 'member' });
    const [campaigns, tasks] = await Promise.all([
      contributor.query(api.changa.campaigns.listActiveCampaigns, { languageCode: 'sheng' }),
      contributor.query(api.changa.tasks.listAvailableTasks, { campaignId: result.campaignId }),
    ]);
    expect(campaigns).toEqual([
      expect.objectContaining({
        _id: result.campaignId,
        createdBy: actors.manager,
        currentCount: 0,
        status: 'active',
        languageCode: 'sheng',
      }),
    ]);
    expect(new Set(tasks.map((task) => task._id))).toEqual(new Set(result.taskIds));
    expect(tasks.map((task) => task.taskType).sort()).toEqual([
      'lexicon_entry',
      'phrase_translation',
      'sentence_translation',
    ]);
    for (const task of tasks) {
      expect(task).toMatchObject({
        createdBy: actors.manager,
        campaignId: result.campaignId,
        domain: 'pilot_fixture',
        languageCode: 'sheng',
        status: 'open',
        targetValidationCount: 1,
      });
      expect(task.promptSourceText).toBeTruthy();
      expect(task.promptAudioAssetId).toBeUndefined();
    }
    await expect(
      contributor.mutation(api.changa.tasks.claimTask, { taskId: result.taskIds[1] })
    ).resolves.toBeTruthy();
    await expect(
      contributor.query(api.changa.submissions.getTaskConsent, {
        taskId: result.taskIds[1],
        expectedClerkId: 'member',
      })
    ).resolves.toMatchObject({ requiredScopes: ['collection_storage'] });
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').first())).toBeNull();
    expect(await t.run((ctx) => ctx.db.query('changaConsentRecords').first())).toBeNull();
  });

  it('converges on retry across language aliases without overwriting campaign or task edits', async () => {
    const { t, args, actors } = await setup();
    const first = await t.mutation(seed, args);
    await t.run(async (ctx) => {
      await ctx.db.patch(first.campaignId, { title: 'Staff title', status: 'paused' });
      await ctx.db.patch(first.taskIds[0], { status: 'paused' });
    });
    await expect(t.mutation(seed, { ...args, actorUserId: actors.alternate })).rejects.toThrow(
      'different actor'
    );
    await expect(t.mutation(seed, { ...args, languageCode: 'sh' })).resolves.toEqual({
      ...first,
      created: false,
    });
    const stored = await t.run(async (ctx) => ({
      campaigns: await ctx.db.query('changaCampaigns').collect(),
      tasks: await ctx.db.query('changaTasks').collect(),
      batches: await ctx.db.query('changaPilotFixtureBatches').collect(),
    }));
    expect(stored.batches).toHaveLength(1);
    expect(stored.tasks).toHaveLength(3);
    expect(stored.tasks.find((task) => task._id === first.taskIds[0])?.status).toBe('paused');
    expect(stored.campaigns).toEqual([
      expect.objectContaining({ _id: first.campaignId, title: 'Staff title', status: 'paused' }),
    ]);
  });

  it('serializes overlapping installs and keeps language packs separate', async () => {
    const { t, args } = await setup();
    const [first, retry, kiswahili] = await Promise.all([
      t.mutation(seed, args),
      t.mutation(seed, { ...args, languageCode: 'sh' }),
      t.mutation(seed, { ...args, languageCode: 'sw' }),
    ]);
    expect([first.created, retry.created].sort()).toEqual([false, true]);
    expect(retry.campaignId).toBe(first.campaignId);
    expect(retry.taskIds).toEqual(first.taskIds);
    expect(kiswahili.created).toBe(true);
    expect(kiswahili.campaignId).not.toBe(first.campaignId);
    expect(await t.run((ctx) => ctx.db.query('changaPilotFixtureBatches').collect())).toHaveLength(
      2
    );
  });

  it('does not silently restore a missing fixture record', async () => {
    const { t, args } = await setup();
    const result = await t.mutation(seed, args);
    await t.run((ctx) => ctx.db.delete(result.taskIds[0]));
    await expect(t.mutation(seed, args)).rejects.toThrow('Changa fixture batch is incomplete');
    expect(await t.run((ctx) => ctx.db.query('changaTasks').collect())).toHaveLength(2);
  });

  it('retires the old actor-free seed on an empty installation', async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(internal.changa.seedSheng.seedShengData, {})).rejects.toThrow(
      'Use changa/pilotFixtures:seedTextPilot'
    );
    const counts = await t.query(internal.changa.seedSheng.countShengTasks, {});
    expect(counts).toMatchObject({ openTasks: 0, activeCampaigns: 0 });
    expect(await t.run((ctx) => ctx.db.query('users').first())).toBeNull();
  });
});
