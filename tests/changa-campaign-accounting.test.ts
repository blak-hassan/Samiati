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
const progress = makeFunctionReference<'query', Record<string, unknown>>(
  'changa/campaigns:getCampaignProgress'
);
const submitCorrection = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/corrections:submitCorrection'
);
const saveCorrection = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/corrections:saveCorrectionDraft'
);
const users = ['member', 'manager', 'guest', 'outsider'];
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 1,
};

function configure(intake = true) {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', intake ? 'true' : 'false');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'member,manager,guest');
}

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const accounts: Record<string, Id<'users'>> = {};
    for (const subject of users) {
      accounts[subject] = await ctx.db.insert('users', {
        clerkId: subject,
        email: `${subject}@example.test`,
        name: subject,
        handle: subject,
        avatar: '',
        role: subject === 'manager' ? 'moderator' : 'member',
        isGuest: subject === 'guest',
      });
    }
    const campaignId = await ctx.db.insert('changaCampaigns', {
      title: 'Sheng phrases',
      description: 'Collect common text phrases',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 2,
      currentCount: 987654,
      startAt: 1,
      status: 'active',
      createdBy: accounts.manager,
      createdAt: 1,
    });
    return { accounts, campaignId };
  });
  return { t, ...ids };
}

async function addTask(
  f: Awaited<ReturnType<typeof fixture>>,
  options: {
    status?: 'open' | 'paused' | 'full' | 'closed';
    templateId?: Id<'changaTaskTemplates'>;
  } = {}
) {
  return f.t.run((ctx) =>
    ctx.db.insert('changaTasks', {
      campaignId: f.campaignId,
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: options.status ?? 'open',
      targetSubmissionCount: 10,
      targetValidationCount: 0,
      createdAt: 1,
      templateId: options.templateId,
    })
  );
}

async function addSource(
  f: Awaited<ReturnType<typeof fixture>>,
  taskId: Id<'changaTasks'>,
  status:
    | 'draft'
    | 'submitted'
    | 'in_validation'
    | 'needs_fix'
    | 'validated'
    | 'curated'
    | 'rejected'
    | 'withdrawn',
  options: { userId?: Id<'users'>; withdrawnAt?: number; sourceText?: string } = {}
) {
  return f.t.run((ctx) =>
    ctx.db.insert('changaSubmissions', {
      taskId,
      userId: options.userId ?? f.accounts.member,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: options.sourceText ?? 'private body must not escape',
      targetText: 'private answer',
      consent,
      license: 'internal',
      status,
      withdrawnAt: options.withdrawnAt,
      updatedAt: 1,
    })
  );
}

async function addClaim(
  f: Awaited<ReturnType<typeof fixture>>,
  taskId: Id<'changaTasks'>,
  options: {
    status?: 'active' | 'released' | 'submitted' | 'expired';
    userId?: Id<'users'>;
    submissionId?: Id<'changaSubmissions'>;
    expiresAt?: number;
  } = {}
) {
  return f.t.run((ctx) =>
    ctx.db.insert('changaTaskClaims', {
      taskId,
      userId: options.userId ?? f.accounts.member,
      submissionId: options.submissionId,
      status: options.status ?? 'active',
      claimedAt: 1,
      expiresAt: options.expiresAt ?? Date.now() + 60_000,
    })
  );
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa campaign accounting read model', () => {
  it('admits only pilot readers, permits manager draft inspection and reads while intake is off', async () => {
    configure(false);
    const f = await fixture();
    const taskId = await addTask(f, { status: 'closed' });
    const activeRead = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(activeRead).toMatchObject({ taskCount: 1, complete: true });
    const draftId = await f.t.run((ctx) => ctx.db.patch(f.campaignId, { status: 'draft' }));
    void draftId;
    await expect(f.t.query(progress, { campaignId: f.campaignId })).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: 'guest' }).query(progress, { campaignId: f.campaignId })
    ).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: 'outsider' }).query(progress, { campaignId: f.campaignId })
    ).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: 'member' }).query(progress, {
        campaignId: f.campaignId,
        expectedClerkId: 'manager',
      })
    ).rejects.toThrow();
    const managerResult = await f.t
      .withIdentity({ subject: 'manager' })
      .query(progress, { campaignId: f.campaignId });
    expect(managerResult).toMatchObject({ taskCount: 1, allocationOpen: false });
    expect(taskId).toBeTruthy();
  });

  it('derives status totals, excludes withdrawnAt zero and ignores poisoned currentCount without exposing source fields or writing', async () => {
    configure();
    const f = await fixture();
    const taskId = await addTask(f);
    await addSource(f, taskId, 'submitted');
    await addSource(f, taskId, 'in_validation', { userId: f.accounts.manager });
    await addSource(f, taskId, 'needs_fix', { userId: f.accounts.outsider });
    await addSource(f, taskId, 'validated');
    await addSource(f, taskId, 'curated', { withdrawnAt: 0 });
    await addSource(f, taskId, 'rejected');
    const draftId = await addSource(f, taskId, 'draft', { userId: f.accounts.manager });
    const draftClaimId = await addClaim(f, taskId, {
      submissionId: draftId,
      userId: f.accounts.manager,
    });
    await f.t.run((ctx) => ctx.db.patch(draftId, { taskClaimId: draftClaimId }));
    await addSource(f, taskId, 'withdrawn', { userId: f.accounts.outsider });
    await f.t.run((ctx) => ctx.db.patch(f.campaignId, { currentCount: -11 }));
    const before = await f.t.run(async (ctx) => ({
      campaigns: await ctx.db.query('changaCampaigns').collect(),
      tasks: await ctx.db.query('changaTasks').collect(),
      sources: await ctx.db.query('changaSubmissions').collect(),
      claims: await ctx.db.query('changaTaskClaims').collect(),
    }));
    const result = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(result).toMatchObject({
      taskCount: 1,
      contributionCount: 5,
      goalContributionCount: 4,
      acceptedCount: 1,
      inReviewCount: 2,
      needsFixCount: 1,
      rejectedCount: 1,
      draftCount: 1,
      liveReservationCount: 1,
      occupiedSlots: 5,
      remainingGoalSlots: 0,
      overGoal: true,
      complete: true,
      allocationOpen: false,
      allocationReason: 'goal_reached',
    });
    expect(result).not.toHaveProperty('currentCount');
    const text = JSON.stringify(result);
    expect(text).not.toContain('private body');
    expect(text).not.toContain('private answer');
    expect(text).not.toContain(String(f.accounts.member));
    expect(text).not.toContain('claimId');
    for (const currentCount of [-1, 1.5, 9_000_000, Number.NaN]) {
      await f.t.run((ctx) => ctx.db.patch(f.campaignId, { currentCount }));
      const poisoned = await f.t.withIdentity({ subject: 'member' }).query(progress, {
        campaignId: f.campaignId,
      });
      expect(poisoned).toMatchObject({ contributionCount: 5, occupiedSlots: 5 });
    }
    await f.t.run((ctx) => ctx.db.patch(f.campaignId, { currentCount: -11 }));
    expect(
      await f.t.run(async (ctx) => ({
        campaigns: await ctx.db.query('changaCampaigns').collect(),
        tasks: await ctx.db.query('changaTasks').collect(),
        sources: await ctx.db.query('changaSubmissions').collect(),
        claims: await ctx.db.query('changaTaskClaims').collect(),
      }))
    ).toEqual(before);
  });

  it('counts active reservations once, links private drafts, and ignores expired or released claims', async () => {
    configure();
    const f = await fixture();
    const taskId = await addTask(f);
    const draftId = await addSource(f, taskId, 'draft');
    const submittedId = await addSource(f, taskId, 'submitted', { userId: f.accounts.manager });
    const legacySubmittedId = await addSource(f, taskId, 'submitted', {
      userId: f.accounts.outsider,
    });
    const draftClaim = await addClaim(f, taskId, { submissionId: draftId });
    await f.t.run((ctx) => ctx.db.patch(draftId, { taskClaimId: draftClaim }));
    const submittedClaim = await addClaim(f, taskId, {
      status: 'active',
      submissionId: submittedId,
      userId: f.accounts.manager,
    });
    await f.t.run((ctx) => ctx.db.patch(submittedId, { taskClaimId: submittedClaim }));
    await addClaim(f, taskId, {
      status: 'submitted',
      submissionId: legacySubmittedId,
      userId: f.accounts.outsider,
    });
    await addClaim(f, taskId, { userId: f.accounts.outsider });
    await addClaim(f, taskId, { status: 'active', expiresAt: 1, userId: f.accounts.guest });
    await addClaim(f, taskId, { status: 'released', userId: f.accounts.guest });
    const result = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(result).toMatchObject({
      contributionCount: 2,
      draftCount: 1,
      goalContributionCount: 2,
      liveReservationCount: 2,
      occupiedSlots: 4,
    });
  });

  it('counts a real correction API lineage once and keeps its transferred submitted claim singular', async () => {
    configure();
    const f = await fixture();
    const taskId = await addTask(f, { status: 'closed' });
    const parentId = await f.t.run(async (ctx) => {
      const parent = await ctx.db.insert('changaSubmissions', {
        taskId,
        userId: f.accounts.member,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'source body',
        targetText: 'old answer',
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
        license: 'internal',
        status: 'needs_fix',
        revision: 1,
        reviewRound: 0,
        submittedAt: Date.now() - 1000,
        updatedAt: 1,
      });
      const claim = await ctx.db.insert('changaTaskClaims', {
        taskId,
        userId: f.accounts.member,
        submissionId: parent,
        status: 'submitted',
        claimedAt: 1,
        expiresAt: 2,
      });
      await ctx.db.patch(parent, { taskClaimId: claim });
      await ctx.db.insert('changaConsentRecords', {
        userId: f.accounts.member,
        submissionId: parent,
        policyVersion: 'changa-pilot-v1',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 1,
      });
      return parent;
    });
    const owner = f.t.withIdentity({ subject: 'member' });
    const scope = { parentSubmissionId: parentId, expectedClerkId: 'member', expectedRevision: 1 };
    await owner.mutation(saveCorrection, {
      ...scope,
      expectedReviewRound: 0,
      expectedDraftVersion: 0,
      requestKey: 'accounting-save',
      targetText: 'new answer',
    });
    await owner.mutation(submitCorrection, {
      ...scope,
      expectedReviewRound: 0,
      expectedDraftVersion: 1,
      requestKey: 'accounting-submit',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    });
    const result = await owner.query(progress, { campaignId: f.campaignId });
    expect(result).toMatchObject({
      contributionCount: 1,
      inReviewCount: 1,
      goalContributionCount: 1,
      liveReservationCount: 0,
      occupiedSlots: 1,
    });
  });

  it('counts closed tasks with compatible inactive templates and rejects incompatible template or task scope', async () => {
    configure();
    const f = await fixture();
    const templateId = await f.t.run((ctx) =>
      ctx.db.insert('changaTaskTemplates', {
        name: 'Historical phrase template',
        taskType: 'phrase_translation',
        instructions: 'Translate text',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: false,
        requiresTranslation: false,
        requiresValidationCount: 0,
        templateVersion: 1,
        requiredConsentScopes: ['collection_storage'],
        isActive: false,
        createdBy: f.accounts.manager,
        createdAt: 1,
      })
    );
    await addTask(f, { status: 'closed', templateId });
    await addTask(f, { status: 'closed', templateId });
    const historical = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(historical).toMatchObject({ taskCount: 2, contributionCount: 0 });

    const audio = await fixture();
    const audioTemplateId = await audio.t.run((ctx) =>
      ctx.db.insert('changaTaskTemplates', {
        name: 'Audio template',
        taskType: 'phrase_translation',
        instructions: 'Audio not allowed',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: true,
        requiresTranslation: false,
        requiresValidationCount: 0,
        templateVersion: 1,
        isActive: false,
        createdBy: audio.accounts.manager,
        createdAt: 1,
      })
    );
    await addTask(audio, { templateId: audioTemplateId });
    await expect(
      audio.t.withIdentity({ subject: 'member' }).query(progress, { campaignId: audio.campaignId })
    ).rejects.toThrow('text task contract');
  });

  it('fails closed on foreign, dangling, duplicate reverse, and duplicate live claim links', async () => {
    configure();
    const foreign = await fixture();
    const foreignTask = await addTask(foreign);
    const foreignSource = await addSource(foreign, foreignTask, 'submitted');
    await addClaim(foreign, foreignTask, {
      status: 'submitted',
      submissionId: foreignSource,
      userId: foreign.accounts.outsider,
    });
    await expect(
      foreign.t
        .withIdentity({ subject: 'member' })
        .query(progress, { campaignId: foreign.campaignId })
    ).rejects.toThrow('ambiguous');

    const dangling = await fixture();
    const danglingTask = await addTask(dangling);
    const deletedSource = await addSource(dangling, danglingTask, 'submitted');
    await addClaim(dangling, danglingTask, {
      status: 'submitted',
      submissionId: deletedSource,
    });
    await dangling.t.run((ctx) => ctx.db.delete(deletedSource));
    await expect(
      dangling.t
        .withIdentity({ subject: 'member' })
        .query(progress, { campaignId: dangling.campaignId })
    ).rejects.toThrow('ambiguous');

    const duplicateReverse = await fixture();
    const reverseTask = await addTask(duplicateReverse);
    const reverseSource = await addSource(duplicateReverse, reverseTask, 'submitted');
    await addClaim(duplicateReverse, reverseTask, {
      status: 'submitted',
      submissionId: reverseSource,
    });
    await addClaim(duplicateReverse, reverseTask, {
      status: 'released',
      submissionId: reverseSource,
      userId: duplicateReverse.accounts.manager,
    });
    await expect(
      duplicateReverse.t
        .withIdentity({ subject: 'member' })
        .query(progress, { campaignId: duplicateReverse.campaignId })
    ).rejects.toThrow('ambiguous');

    const duplicateLive = await fixture();
    const liveTask = await addTask(duplicateLive);
    await addClaim(duplicateLive, liveTask);
    await addClaim(duplicateLive, liveTask);
    await expect(
      duplicateLive.t
        .withIdentity({ subject: 'member' })
        .query(progress, { campaignId: duplicateLive.campaignId })
    ).rejects.toThrow('ambiguous');

    const danglingBacklink = await fixture();
    const backlinkTask = await addTask(danglingBacklink);
    const withdrawnSource = await addSource(danglingBacklink, backlinkTask, 'withdrawn');
    const unlinkedClaim = await addClaim(danglingBacklink, backlinkTask);
    await danglingBacklink.t.run((ctx) =>
      ctx.db.patch(withdrawnSource, { taskClaimId: unlinkedClaim })
    );
    await expect(
      danglingBacklink.t
        .withIdentity({ subject: 'member' })
        .query(progress, { campaignId: danglingBacklink.campaignId })
    ).rejects.toThrow('ambiguous');
  });

  it('fails closed at the global source budget across task histories', async () => {
    configure();
    const f = await fixture();
    const firstTask = await addTask(f);
    const secondTask = await addTask(f, { status: 'closed' });
    await f.t.run(async (ctx) => {
      for (const [taskId, count] of [
        [firstTask, 1000],
        [secondTask, 1000],
      ] as const) {
        for (let i = 0; i < count; i++) {
          await ctx.db.insert('changaSubmissions', {
            taskId,
            userId: f.accounts.member,
            submissionType: 'phrase_translation',
            languageCode: 'sw',
            consent,
            license: 'internal',
            status: 'rejected',
            updatedAt: i,
          });
        }
      }
    });
    const full = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(full).toMatchObject({ contributionCount: 2000, rejectedCount: 2000 });
    await f.t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId: secondTask,
        userId: f.accounts.member,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        consent,
        license: 'internal',
        status: 'rejected',
        updatedAt: 2001,
      })
    );
    await expect(
      f.t.withIdentity({ subject: 'member' }).query(progress, { campaignId: f.campaignId })
    ).rejects.toThrow('submission budget');
  });

  it('uses the task window sentinel and a global claim budget spanning tasks', async () => {
    configure();
    const many = await fixture();
    await many.t.run(async (ctx) => {
      for (let i = 0; i < 101; i++) {
        await ctx.db.insert('changaTasks', {
          campaignId: many.campaignId,
          taskType: 'phrase_translation',
          languageCode: 'sw',
          priority: 'normal',
          status: 'closed',
          targetSubmissionCount: 1,
          targetValidationCount: 0,
          createdAt: i,
        });
      }
    });
    await expect(
      many.t.withIdentity({ subject: 'member' }).query(progress, { campaignId: many.campaignId })
    ).rejects.toThrow('task budget');

    const hundred = await fixture();
    await hundred.t.run(async (ctx) => {
      for (let i = 0; i < 100; i++) {
        await ctx.db.insert('changaTasks', {
          campaignId: hundred.campaignId,
          taskType: 'phrase_translation',
          languageCode: 'sw',
          priority: 'normal',
          status: 'closed',
          targetSubmissionCount: 1,
          targetValidationCount: 0,
          createdAt: i,
        });
      }
    });
    const hundredResult = await hundred.t
      .withIdentity({ subject: 'member' })
      .query(progress, { campaignId: hundred.campaignId });
    expect(hundredResult).toMatchObject({ taskCount: 100, contributionCount: 0 });

    const claimsFixture = await fixture();
    const firstTask = await addTask(claimsFixture);
    const secondTask = await addTask(claimsFixture, { status: 'closed' });
    await claimsFixture.t.run(async (ctx) => {
      for (const [taskId, count] of [
        [firstTask, 1000],
        [secondTask, 1000],
      ] as const) {
        for (let i = 0; i < count; i++) {
          await ctx.db.insert('changaTaskClaims', {
            taskId,
            userId: claimsFixture.accounts.member,
            status: 'released',
            claimedAt: 1,
            expiresAt: 2,
          });
        }
      }
    });
    const full = await claimsFixture.t
      .withIdentity({ subject: 'member' })
      .query(progress, { campaignId: claimsFixture.campaignId });
    expect(full).toMatchObject({ taskCount: 2, liveReservationCount: 0 });
    await claimsFixture.t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId: secondTask,
        userId: claimsFixture.accounts.member,
        status: 'released',
        claimedAt: 1,
        expiresAt: 2,
      })
    );
    await expect(
      claimsFixture.t
        .withIdentity({ subject: 'member' })
        .query(progress, { campaignId: claimsFixture.campaignId })
    ).rejects.toThrow('claim budget');
  }, 120_000);

  it('validates a 50-edge correction chain while rejecting 51 edges', async () => {
    configure();
    const f = await fixture();
    const taskId = await addTask(f);
    const seedChain = async (edges: number) =>
      f.t.run(async (ctx) => {
        let parentId: Id<'changaSubmissions'> | undefined;
        let rootId: Id<'changaSubmissions'> | undefined;
        for (let depth = 0; depth <= edges; depth++) {
          const rowId = await ctx.db.insert('changaSubmissions', {
            taskId,
            userId: f.accounts.member,
            submissionType: 'phrase_translation',
            languageCode: 'sw',
            consent,
            license: 'internal',
            status: depth === edges ? 'submitted' : 'withdrawn',
            withdrawnAt: depth === edges ? undefined : 0,
            revision: depth + 1,
            correctionPredecessorId: parentId,
            correctionRootId: depth === 0 ? undefined : rootId,
            correctionDepth: depth === 0 ? undefined : depth,
            updatedAt: depth,
          });
          if (parentId) await ctx.db.patch(parentId, { correctionSuccessorId: rowId });
          if (depth === 0) rootId = rowId;
          parentId = rowId;
        }
        if (rootId && parentId) await ctx.db.patch(rootId, { correctionCurrentId: parentId });
      });
    await seedChain(50);
    const accepted = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(accepted).toMatchObject({ contributionCount: 1, goalContributionCount: 1 });

    const g = await fixture();
    const otherTask = await addTask(g);
    await g.t.run(async (ctx) => {
      let parentId: Id<'changaSubmissions'> | undefined;
      let rootId: Id<'changaSubmissions'> | undefined;
      for (let depth = 0; depth <= 51; depth++) {
        const rowId = await ctx.db.insert('changaSubmissions', {
          taskId: otherTask,
          userId: g.accounts.member,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          consent,
          license: 'internal',
          status: depth === 51 ? 'submitted' : 'withdrawn',
          withdrawnAt: depth === 51 ? undefined : 0,
          revision: depth + 1,
          correctionPredecessorId: parentId,
          correctionRootId: depth === 0 ? undefined : rootId,
          correctionDepth: depth === 0 ? undefined : depth,
          updatedAt: depth,
        });
        if (parentId) await ctx.db.patch(parentId, { correctionSuccessorId: rowId });
        if (depth === 0) rootId = rowId;
        parentId = rowId;
      }
      if (rootId && parentId) await ctx.db.patch(rootId, { correctionCurrentId: parentId });
    });
    await expect(
      g.t.withIdentity({ subject: 'member' }).query(progress, { campaignId: g.campaignId })
    ).rejects.toThrow('correction lineage limit');
  }, 30_000);
});
