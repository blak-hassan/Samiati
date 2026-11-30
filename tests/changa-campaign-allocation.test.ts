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
const activateCampaign = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/campaigns:activateCampaign'
);
const claimTask = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/tasks:claimTask'
);
const progress = makeFunctionReference<'query', Record<string, unknown>>(
  'changa/campaigns:getCampaignProgress'
);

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

async function fixture(campaignStatus: 'draft' | 'active' = 'draft') {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const accounts: Record<string, Id<'users'>> = {};
    for (const subject of ['member', 'manager', 'guest']) {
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
    const now = Date.now();
    const campaignId = await ctx.db.insert('changaCampaigns', {
      title: 'Allocation campaign',
      description: 'Goal-enforced text collection',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 1,
      currentCount: 0,
      startAt: now - 1000,
      status: campaignStatus,
      createdBy: accounts.manager,
      createdAt: now - 1000,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      campaignId,
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'open',
      targetSubmissionCount: 10,
      targetValidationCount: 0,
      createdAt: now - 1000,
    });
    return { accounts, campaignId, taskId };
  });
  return { t, ...ids };
}

function occupyGoalSlot(
  f: Awaited<ReturnType<typeof fixture>>,
  userId?: Id<'users'>
): Promise<Id<'changaSubmissions'>> {
  return f.t.run((ctx) =>
    ctx.db.insert('changaSubmissions', {
      taskId: f.taskId,
      userId: userId ?? f.accounts.member,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'occupied source',
      targetText: 'occupied answer',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
      license: 'internal',
      status: 'validated',
      submittedAt: 1,
      updatedAt: 1,
    })
  );
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa campaign activation', () => {
  it('lets an admitted manager activate a draft campaign', async () => {
    configure();
    const f = await fixture('draft');
    await f.t.withIdentity({ subject: 'manager' }).mutation(activateCampaign, {
      campaignId: f.campaignId,
    });
    const campaign = await f.t.run((ctx) => ctx.db.get(f.campaignId));
    expect(campaign?.status).toBe('active');
  });

  it('returns the campaign id without a second write when already active', async () => {
    configure();
    const f = await fixture('active');
    const result = await f.t
      .withIdentity({ subject: 'manager' })
      .mutation(activateCampaign, { campaignId: f.campaignId });
    expect(result).toEqual(f.campaignId);
  });

  it('denies members and guests activation', async () => {
    configure();
    const f = await fixture('draft');
    await expect(
      f.t.withIdentity({ subject: 'member' }).mutation(activateCampaign, {
        campaignId: f.campaignId,
      })
    ).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: 'guest' }).mutation(activateCampaign, {
        campaignId: f.campaignId,
      })
    ).rejects.toThrow();
    const campaign = await f.t.run((ctx) => ctx.db.get(f.campaignId));
    expect(campaign?.status).toBe('draft');
  });

  it('rejects activation of a non-draft campaign', async () => {
    configure();
    const f = await fixture('draft');
    await f.t.run((ctx) => ctx.db.patch(f.campaignId, { status: 'paused' }));
    await expect(
      f.t.withIdentity({ subject: 'manager' }).mutation(activateCampaign, {
        campaignId: f.campaignId,
      })
    ).rejects.toThrow('Only draft campaigns can be activated');
  });

  it('rejects activation before the campaign start time', async () => {
    configure();
    const f = await fixture('draft');
    await f.t.run((ctx) => ctx.db.patch(f.campaignId, { startAt: Date.now() + 60_000 }));
    await expect(
      f.t.withIdentity({ subject: 'manager' }).mutation(activateCampaign, {
        campaignId: f.campaignId,
      })
    ).rejects.toThrow('before its start time');
  });

  it('rejects activation after the campaign end time', async () => {
    configure();
    const f = await fixture('draft');
    await f.t.run((ctx) => ctx.db.patch(f.campaignId, { endAt: Date.now() - 500 }));
    await expect(
      f.t.withIdentity({ subject: 'manager' }).mutation(activateCampaign, {
        campaignId: f.campaignId,
      })
    ).rejects.toThrow('after its end time');
  });

  it('rejects activation while intake is off', async () => {
    configure(false);
    const f = await fixture('draft');
    await expect(
      f.t.withIdentity({ subject: 'manager' }).mutation(activateCampaign, {
        campaignId: f.campaignId,
      })
    ).rejects.toThrow();
  });
});

describe('Changa campaign goal enforcement', () => {
  it('allows a new claim while the campaign has remaining goal slots', async () => {
    configure();
    const f = await fixture('active');
    const result = await f.t.withIdentity({ subject: 'member' }).mutation(claimTask, {
      taskId: f.taskId,
    });
    expect(result.claimId).toBeTruthy();
  });

  it('blocks a new claim once the campaign reaches its collection goal', async () => {
    configure();
    const f = await fixture('active');
    await occupyGoalSlot(f);
    await expect(
      f.t.withIdentity({ subject: 'member' }).mutation(claimTask, { taskId: f.taskId })
    ).rejects.toThrow('collection goal');
  });

  it('does not write a claim record when the over-goal claim is rejected', async () => {
    configure();
    const f = await fixture('active');
    await occupyGoalSlot(f);
    const before = await f.t.run((ctx) => ctx.db.query('changaTaskClaims').collect());
    await expect(
      f.t.withIdentity({ subject: 'member' }).mutation(claimTask, { taskId: f.taskId })
    ).rejects.toThrow('collection goal');
    const after = await f.t.run((ctx) => ctx.db.query('changaTaskClaims').collect());
    expect(after.length).toEqual(before.length);
  });

  it('reopens an owner draft in a reached campaign without consuming a new slot', async () => {
    configure();
    const f = await fixture('active');
    const existing = await f.t.run(async (ctx) => {
      const claimId = await ctx.db.insert('changaTaskClaims', {
        taskId: f.taskId,
        userId: f.accounts.member,
        status: 'active',
        claimedAt: Date.now() - 1000,
        expiresAt: Date.now() + 60_000,
      });
      const draftId = await ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.accounts.member,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'draft source',
        targetText: 'draft answer',
        consent,
        license: 'internal',
        status: 'draft',
        taskClaimId: claimId,
        updatedAt: 1,
      });
      await ctx.db.patch(claimId, { submissionId: draftId });
      return { claimId, draftId };
    });
    const result = await f.t.withIdentity({ subject: 'member' }).mutation(claimTask, {
      taskId: f.taskId,
    });
    expect(result.claimId).toEqual(existing.claimId);
  });

  it('reports truthful allocation state through the progress read model', async () => {
    configure();
    const f = await fixture('active');
    const open = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(open).toMatchObject({
      allocationOpen: true,
      allocationReason: 'open',
      occupiedSlots: 0,
      remainingGoalSlots: 1,
      overGoal: false,
    });
    await occupyGoalSlot(f);
    const reached = await f.t.withIdentity({ subject: 'member' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(reached).toMatchObject({
      allocationOpen: false,
      allocationReason: 'goal_reached',
      occupiedSlots: 1,
      remainingGoalSlots: 0,
      overGoal: false,
    });
  });

  it('reports draft campaigns as not active regardless of occupancy', async () => {
    configure();
    const f = await fixture('draft');
    const result = await f.t.withIdentity({ subject: 'manager' }).query(progress, {
      campaignId: f.campaignId,
    });
    expect(result).toMatchObject({
      allocationOpen: false,
      allocationReason: 'campaign_not_active',
    });
  });
});
