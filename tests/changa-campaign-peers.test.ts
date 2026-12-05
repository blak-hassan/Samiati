// @vitest-environment node
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import { afterEach, expect, it, vi } from 'vitest';
import type { Id } from '../convex/_generated/dataModel';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const get = makeFunctionReference<'query'>('changa/campaignPeers:get');
const join = makeFunctionReference<'mutation'>('changa/campaignPeers:setJoined');
const share = makeFunctionReference<'mutation'>('changa/campaignPeers:setSharing');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('shares only prospective accepted counts with explicitly joined peers, and revokes immediately', async () => {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'alice,bob');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_OPEN_ACCESS', 'false');
  vi.stubEnv('SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY', 'false');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PEER_ACTIVITY', 'false');
  let now = new Date('2026-07-05T12:00:00Z').getTime();
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const t = convexTest(schema, modules);
  const { aliceId, firstCampaign, secondCampaign, firstTask, secondTask } = await t.run(
    async (ctx) => {
      const user = async (clerkId: string) =>
        ctx.db.insert('users', {
          clerkId,
          handle: clerkId,
          name: 'Not for sharing',
          email: clerkId + '@example.test',
          avatar: 'Not for sharing',
          role: 'member',
          isGuest: false,
        });
      const aliceId = await user('alice');
      await user('bob');
      const campaign = async (title: string) =>
        ctx.db.insert('changaCampaigns', {
          title,
          description: title,
          languageCode: 'sw',
          taskTypes: ['sentence_translation'],
          status: 'active',
          startAt: now - 3_600_000,
          endAt: now + 3_600_000,
          goalCount: 8,
          currentCount: 0,
          createdBy: aliceId,
          createdAt: now - 3_600_000,
        });
      const firstCampaign = await campaign('First');
      const secondCampaign = await campaign('Second');
      const task = async (campaignId: Id<'changaCampaigns'>) =>
        ctx.db.insert('changaTasks', {
          campaignId,
          taskType: 'sentence_translation',
          languageCode: 'sw',
          domain: 'test',
          priority: 'normal',
          promptSourceText: 'Synthetic task',
          status: 'open',
          targetSubmissionCount: 8,
          targetValidationCount: 1,
          createdBy: aliceId,
          createdAt: now,
        });
      return {
        aliceId,
        firstCampaign,
        secondCampaign,
        firstTask: await task(firstCampaign),
        secondTask: await task(secondCampaign),
      };
    }
  );
  const alice = t.withIdentity({ subject: 'alice' });
  const bob = t.withIdentity({ subject: 'bob' });
  const aliceMain = { expectedClerkId: 'alice', campaignId: firstCampaign };
  const bobMain = { expectedClerkId: 'bob', campaignId: firstCampaign };
  const bobOther = { expectedClerkId: 'bob', campaignId: secondCampaign };

  await expect(t.query(get, bobMain)).rejects.toThrow('unavailable');
  await expect(alice.query(get, bobMain)).rejects.toThrow('unavailable');
  await expect(alice.mutation(join, { ...aliceMain, joined: true })).rejects.toThrow('unavailable');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PEER_ACTIVITY', 'true');
  await expect(alice.mutation(share, { ...aliceMain, sharing: true })).rejects.toThrow(
    'Join the challenge'
  );
  await expect(alice.mutation(join, { ...aliceMain, joined: true })).resolves.toEqual({
    joined: true,
    sharing: false,
  });
  await bob.mutation(join, { ...bobOther, joined: true });

  const insert = async (
    taskId: Id<'changaTasks'>,
    submittedAt: number,
    status: 'validated' | 'submitted' | 'withdrawn',
    options?: { withdrawnAt?: number }
  ) =>
    t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId,
        userId: aliceId,
        submissionType: 'sentence_translation',
        languageCode: 'sw',
        targetText: 'Raw response must not leak',
        sourceText: 'Raw prompt must not leak',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: submittedAt,
        },
        status,
        license: 'internal',
        submittedAt,
        updatedAt: submittedAt,
        ...options,
      })
    );
  await insert(firstTask, now, 'validated');
  now += 1_000;
  const optIn = await alice.mutation(share, { ...aliceMain, sharing: true });
  expect(optIn.alias).toMatch(/^Peer [0-9A-F]{8}$/);
  now += 1_000;
  const submitted = await insert(firstTask, now, 'validated');
  await insert(firstTask, now, 'submitted');
  await insert(firstTask, now, 'validated', { withdrawnAt: now });
  await insert(secondTask, now, 'validated');

  expect((await bob.query(get, bobMain)).peers).toEqual([]);
  expect((await bob.query(get, bobOther)).peers).toEqual([]);
  await bob.mutation(join, { ...bobMain, joined: true });
  const view = await bob.query(get, bobMain);
  expect(view.days).toHaveLength(7);
  expect(view.peers).toEqual([{ alias: optIn.alias, counts: [0, 0, 0, 0, 0, 0, 1] }]);
  expect(JSON.stringify(view)).not.toMatch(/alice|example\.test|must not leak|Not for sharing/);

  await t.run((ctx) => ctx.db.patch(aliceId, { showChanga: false }));
  expect((await bob.query(get, bobMain)).peers).toEqual([]);
  await t.run((ctx) => ctx.db.patch(aliceId, { showChanga: true }));
  await t.run((ctx) => ctx.db.patch(submitted, { status: 'withdrawn', withdrawnAt: now }));
  expect((await bob.query(get, bobMain)).peers).toEqual([]);
  await insert(firstTask, now, 'validated');
  expect((await bob.query(get, bobMain)).peers).toHaveLength(1);
  await alice.mutation(share, { ...aliceMain, sharing: false });
  expect((await bob.query(get, bobMain)).peers).toEqual([]);
  now += 1_000;
  await alice.mutation(share, { ...aliceMain, sharing: true });
  expect((await bob.query(get, bobMain)).peers).toEqual([]);
  now += 1_000;
  await insert(firstTask, now, 'validated');
  expect((await bob.query(get, bobMain)).peers).toHaveLength(1);
  await alice.mutation(join, { ...aliceMain, joined: false });
  expect((await bob.query(get, bobMain)).peers).toEqual([]);
  expect(await alice.mutation(join, { ...aliceMain, joined: true })).toEqual({
    joined: true,
    sharing: false,
  });
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PEER_ACTIVITY', 'false');
  await expect(alice.mutation(share, { ...aliceMain, sharing: false })).resolves.toEqual({
    joined: true,
    sharing: false,
  });
  await expect(alice.mutation(join, { ...aliceMain, joined: false })).resolves.toEqual({
    joined: false,
    sharing: false,
  });
});
