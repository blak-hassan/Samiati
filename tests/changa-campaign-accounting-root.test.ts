// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import type { Doc } from '../convex/_generated/dataModel';

const modules = import.meta.glob('../convex/**/*.ts');
const progress = makeFunctionReference<'query'>('changa/campaigns:getCampaignProgress');
const save = makeFunctionReference<'mutation'>('changa/corrections:saveCorrectionDraft');
const submit = makeFunctionReference<'mutation'>('changa/corrections:submitCorrection');
const createTask = makeFunctionReference<'mutation'>('changa/tasks:createTask');
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 1,
};

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'root-owner,root-manager,root-guest');
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const account = (clerkId: string, role: 'member' | 'admin', isGuest = false) =>
      ctx.db.insert('users', {
        clerkId,
        email: `${clerkId}@example.test`,
        name: clerkId,
        handle: clerkId,
        avatar: '',
        role,
        isGuest,
      });
    const ownerId = await account('root-owner', 'member');
    const managerId = await account('root-manager', 'admin');
    const foreignId = await account('root-outsider', 'admin');
    await account('root-guest', 'admin', true);
    const campaignId = await ctx.db.insert('changaCampaigns', {
      title: 'Private text campaign',
      description: 'Collect text',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 2,
      currentCount: 0,
      status: 'active',
      createdBy: managerId,
      createdAt: 1,
      startAt: 0,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      campaignId,
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'closed',
      targetSubmissionCount: 10,
      targetValidationCount: 2,
      createdAt: 1,
    });
    return { ownerId, managerId, foreignId, campaignId, taskId };
  });
  const owner = t.withIdentity({ subject: 'root-owner' });
  const source = (patch: Partial<Doc<'changaSubmissions'>> = {}) =>
    t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId: ids.taskId,
        userId: ids.ownerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'private source',
        targetText: 'private answer',
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
        license: 'internal',
        status: 'submitted',
        submittedAt: 1,
        updatedAt: 1,
        ...patch,
      })
    );
  const claim = (patch: Partial<Doc<'changaTaskClaims'>> = {}) =>
    t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId: ids.taskId,
        userId: ids.ownerId,
        status: 'active',
        claimedAt: Date.now() - 1000,
        expiresAt: Date.now() + 60_000,
        ...patch,
      })
    );
  const read = () => owner.query(progress, { campaignId: ids.campaignId });
  const snapshot = () =>
    t.run(async (ctx) => ({
      sources: await ctx.db.query('changaSubmissions').collect(),
      claims: await ctx.db.query('changaTaskClaims').collect(),
      tasks: await ctx.db.query('changaTasks').collect(),
      campaigns: await ctx.db.query('changaCampaigns').collect(),
    }));
  return { t, ...ids, owner, source, claim, read, snapshot };
}

afterEach(() => vi.unstubAllEnvs());

describe('Sol campaign accounting regressions', () => {
  it('counts actual legacy revision-less correction output with the accepted revision-one default', async () => {
    const f = await fixture();
    const parent = await f.source({ status: 'needs_fix' });
    const claimId = await f.claim({ status: 'submitted', submissionId: parent });
    await f.t.run(async (ctx) => {
      await ctx.db.patch(parent, { taskClaimId: claimId });
      await ctx.db.insert('changaConsentRecords', {
        userId: f.ownerId,
        submissionId: parent,
        policyVersion: 'changa-pilot-v1',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 1,
      });
    });
    const scope = {
      parentSubmissionId: parent,
      expectedClerkId: 'root-owner',
      expectedRevision: 1,
      expectedReviewRound: 0,
    };
    await f.owner.mutation(save, {
      ...scope,
      expectedDraftVersion: 0,
      requestKey: 'root-account-save',
      targetText: 'corrected answer',
    });
    await f.owner.mutation(submit, {
      ...scope,
      expectedDraftVersion: 1,
      requestKey: 'root-account-submit',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    });
    expect(await f.read()).toMatchObject({
      contributionCount: 1,
      goalContributionCount: 1,
      occupiedSlots: 1,
      liveReservationCount: 0,
    });
  });

  it.each([0, -1, 0.5])('rejects invalid explicit source revision %s', async (revision) => {
    const f = await fixture();
    await f.source({ revision });
    await expect(f.read()).rejects.toThrow();
  });

  it('rejects a submitted claim still pointing at a private draft instead of reporting free capacity', async () => {
    const f = await fixture();
    const draft = await f.source({ status: 'draft' });
    const claimId = await f.claim({ status: 'submitted', submissionId: draft });
    await f.t.run((ctx) => ctx.db.patch(draft, { taskClaimId: claimId }));
    const before = await f.snapshot();
    await expect(f.read()).rejects.toThrow('ambiguous');
    expect(await f.snapshot()).toEqual(before);
  });

  it.each(['future-start', 'inverted-live-interval'] as const)(
    'rejects malformed live claim chronology: %s',
    async (shape) => {
      const f = await fixture();
      const now = Date.now();
      await f.claim({
        claimedAt: now + 60_000,
        expiresAt: now + (shape === 'future-start' ? 120_000 : 30_000),
      });
      await expect(f.read()).rejects.toThrow('ambiguous');
    }
  );

  it('rejects a task quorum beyond the accepted pilot bound', async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.taskId, { targetValidationCount: 101 }));
    await expect(f.read()).rejects.toThrow();
  });

  it.each(['fractional', 'large-finite'] as const)(
    'counts task expiry produced by the accepted writer: %s',
    async (kind) => {
      const f = await fixture();
      await f.t.withIdentity({ subject: 'root-manager' }).mutation(createTask, {
        campaignId: f.campaignId,
        taskType: 'phrase_translation',
        languageCode: 'sw',
        targetSubmissionCount: 10,
        targetValidationCount: 2,
        expiresAt: kind === 'fractional' ? Date.now() + 60_000.5 : 1e100,
      });
      expect(await f.read()).toMatchObject({ complete: true, taskCount: 2 });
    }
  );

  it.each(['live-ancestor', 'draft-successor'] as const)(
    'rejects impossible correction lifecycle: %s',
    async (shape) => {
      const f = await fixture();
      const parent = await f.source({
        status: shape === 'live-ancestor' ? 'validated' : 'withdrawn',
        withdrawnAt: shape === 'live-ancestor' ? undefined : 0,
        revision: 1,
      });
      const child = await f.source({
        status: shape === 'draft-successor' ? 'draft' : 'submitted',
        revision: 2,
        correctionRootId: parent,
        correctionPredecessorId: parent,
        correctionDepth: 1,
      });
      await f.t.run((ctx) =>
        ctx.db.patch(parent, { correctionSuccessorId: child, correctionCurrentId: child })
      );
      if (shape === 'draft-successor') {
        const claimId = await f.claim({ submissionId: child });
        await f.t.run((ctx) => ctx.db.patch(child, { taskClaimId: claimId }));
      }
      await expect(f.read()).rejects.toThrow('ambiguous');
    }
  );

  it.each(['draft', 'paused', 'completed', 'archived'] as const)(
    'permits %s inspection only for an admitted manager',
    async (status) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.campaignId, { status }));
      await expect(f.read()).rejects.toThrow();
      expect(
        await f.t
          .withIdentity({ subject: 'root-manager' })
          .query(progress, { campaignId: f.campaignId })
      ).toMatchObject({ complete: true, taskCount: 1, allocationOpen: false });
      await expect(
        f.t.withIdentity({ subject: 'root-outsider' }).query(progress, { campaignId: f.campaignId })
      ).rejects.toThrow();
    }
  );
});
