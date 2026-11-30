// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import type { Doc } from '../convex/_generated/dataModel';
import { AI_CORRECTION_DOMAIN } from '../convex/feedbackConstants';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const claimTask = makeFunctionReference<'mutation', { taskId: string }>('changa/tasks:claimTask');
const listAvailableTasks = makeFunctionReference<
  'query',
  { languageCode?: string; limit?: number },
  Doc<'changaTasks'>[]
>('changa/tasks:listAvailableTasks');
const getTask = makeFunctionReference<'query', { taskId: string }>('changa/tasks:getTask');
const getActiveTaskClaim = makeFunctionReference<'query', { taskId: string }>(
  'changa/tasks:getActiveTaskClaim'
);
const listTaskTemplates = makeFunctionReference<'query', { activeOnly?: boolean; limit?: number }>(
  'changa/tasks:listTaskTemplates'
);
const releaseTaskClaim = makeFunctionReference<
  'mutation',
  { claimId: string; status?: 'active' | 'released' | 'submitted' | 'expired' }
>('changa/tasks:releaseTaskClaim');
const skipTask = makeFunctionReference<'mutation', { claimId: string; reason?: string }>(
  'changa/tasks:skipTask'
);
const startClaimedSubmission = makeFunctionReference<
  'mutation',
  {
    claimId: string;
    consent: {
      isGranted: boolean;
      allowTraining: boolean;
      allowResearch: boolean;
      allowPublicAttribution: boolean;
      grantedAt: number;
    };
    consentPolicyVersion: string;
    startRequestKey?: string;
  }
>('changa/submissions:startClaimedSubmission');
const submitSubmission = makeFunctionReference<
  'mutation',
  {
    submissionId: string;
    targetText: string;
    expectedDraftVersion?: number;
    submitRequestKey?: string;
  }
>('changa/submissions:submitSubmission');

const owner = 'pilot-owner';
const second = 'pilot-second';
const manager = 'pilot-manager';

function configure() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${owner},${second},${manager}`);
}

async function seedUser(
  t: ReturnType<typeof convexTest>,
  subject: string,
  isGuest = false,
  role: 'member' | 'moderator' | 'admin' = 'member'
) {
  return t.run((ctx) =>
    ctx.db.insert('users', {
      clerkId: subject,
      email: `${subject}@example.test`,
      name: subject,
      handle: subject,
      avatar: '',
      role,
      isGuest,
    })
  );
}

async function seedTask(
  t: ReturnType<typeof convexTest>,
  options: {
    capacity?: number;
    status?: 'open' | 'paused' | 'full' | 'closed';
    expiresAt?: number;
    languageCode?: string;
    taskType?: 'phrase_translation' | 'audio_reading';
  } = {}
) {
  return t.run((ctx) =>
    ctx.db.insert('changaTasks', {
      taskType: options.taskType ?? 'phrase_translation',
      languageCode: options.languageCode ?? 'sw',
      priority: 'normal',
      status: options.status ?? 'open',
      targetSubmissionCount: options.capacity ?? 1,
      targetValidationCount: 0,
      createdAt: 1,
      expiresAt: options.expiresAt,
    })
  );
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa task allocation lifecycle', () => {
  it('keeps a claimed draft active until submit completes it', async () => {
    configure();
    const t = convexTest(schema, modules);
    await seedUser(t, owner);
    const taskId = await seedTask(t);
    const claim = await t.withIdentity({ subject: owner }).mutation(claimTask, { taskId });
    const submissionId = await t.withIdentity({ subject: owner }).mutation(startClaimedSubmission, {
      claimId: claim.claimId,
      consent: {
        isGranted: true,
        allowTraining: true,
        allowResearch: false,
        allowPublicAttribution: false,
        grantedAt: 1,
      },
      consentPolicyVersion: 'changa-pilot-v1',
      startRequestKey: 'start-1',
    });
    const afterStart = await t.run(
      async (ctx) => (await ctx.db.get(claim.claimId as never)) as Doc<'changaTaskClaims'> | null
    );
    expect(afterStart?.status).toBe('active');
    await t.withIdentity({ subject: owner }).mutation(submitSubmission, {
      submissionId: submissionId as string,
      targetText: 'habari njema',
      expectedDraftVersion: 0,
      submitRequestKey: 'submit-1',
    });
    const afterSubmit = await t.run(
      async (ctx) => (await ctx.db.get(claim.claimId as never)) as Doc<'changaTaskClaims'> | null
    );
    expect(afterSubmit?.status).toBe('submitted');
    expect(
      (
        await t.run(
          async (ctx) =>
            (await ctx.db.get(submissionId as never)) as Doc<'changaSubmissions'> | null
        )
      )?.status
    ).toBe('in_validation');
    expect(await t.run((ctx) => ctx.db.query('changaConsentRecords').collect())).toHaveLength(1);
  });

  it('rejects caller-selected lifecycle states and releases only a live owner claim with controls off', async () => {
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, owner);
    const taskId = await seedTask(t);
    const claimId = await t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId,
        userId,
        status: 'active',
        claimedAt: 1,
        expiresAt: Date.now() + 60_000,
      })
    );
    await expect(
      t
        .withIdentity({ subject: owner })
        .mutation(releaseTaskClaim, { claimId, status: 'submitted' })
    ).rejects.toThrow('Only the released status is allowed');
    await expect(
      t.withIdentity({ subject: owner }).mutation(releaseTaskClaim, { claimId, status: 'active' })
    ).rejects.toThrow('Only the released status is allowed');
    await t.withIdentity({ subject: owner }).mutation(releaseTaskClaim, { claimId });
    expect(
      (await t.run(async (ctx) => (await ctx.db.get(claimId)) as Doc<'changaTaskClaims'> | null))
        ?.status
    ).toBe('released');

    const skipClaim = await t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId,
        userId,
        status: 'active',
        claimedAt: 1,
        expiresAt: Date.now() + 60_000,
      })
    );
    await t
      .withIdentity({ subject: owner })
      .mutation(skipTask, { claimId: skipClaim, reason: 'not suitable' });
    expect(
      (await t.run(async (ctx) => (await ctx.db.get(skipClaim)) as Doc<'changaTaskClaims'> | null))
        ?.status
    ).toBe('released');
  });

  it('reserves capacity across simultaneous owners and rejects a closed task', async () => {
    configure();
    const t = convexTest(schema, modules);
    await seedUser(t, owner);
    await seedUser(t, second);
    const taskId = await seedTask(t, { capacity: 1 });
    const results = await Promise.allSettled([
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId }),
      t.withIdentity({ subject: second }).mutation(claimTask, { taskId }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);

    const closed = await seedTask(t, { status: 'closed', capacity: 2 });
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId: closed })
    ).rejects.toThrow('This task is no longer available');
    const missing = await seedTask(t, { capacity: 2 });
    await t.run((ctx) => ctx.db.delete(missing));
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId: missing })
    ).rejects.toThrow('This task is no longer available');
  });

  it('denies disabled, guest, unconfigured-language and non-text allocation paths', async () => {
    const disabled = convexTest(schema, modules);
    await seedUser(disabled, owner);
    const disabledTask = await seedTask(disabled);
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    await expect(
      disabled.withIdentity({ subject: owner }).mutation(claimTask, { taskId: disabledTask })
    ).rejects.toThrow('Changa pilot unavailable');

    configure();
    const guest = convexTest(schema, modules);
    await seedUser(guest, owner, true);
    const guestTask = await seedTask(guest);
    await expect(
      guest.withIdentity({ subject: owner }).mutation(claimTask, { taskId: guestTask })
    ).rejects.toThrow('Changa pilot access denied');

    const scope = convexTest(schema, modules);
    await seedUser(scope, owner);
    const wrongLanguage = await seedTask(scope, { languageCode: 'en' });
    await expect(
      scope.withIdentity({ subject: owner }).mutation(claimTask, { taskId: wrongLanguage })
    ).rejects.toThrow('Changa pilot language unavailable');
    const audio = await seedTask(scope, { taskType: 'audio_reading' });
    await expect(
      scope.withIdentity({ subject: owner }).mutation(claimTask, { taskId: audio })
    ).rejects.toThrow('Changa pilot task unavailable');
    const expired = await seedTask(scope, { expiresAt: 0 });
    await expect(
      scope.withIdentity({ subject: owner }).mutation(claimTask, { taskId: expired })
    ).rejects.toThrow('This task is no longer available');
  });

  it('keeps feedback-generated work out of contributor browse and claim paths', async () => {
    configure();
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t, owner);
    await seedUser(t, second);
    const feedbackTask = await t.run((ctx) =>
      ctx.db.insert('changaTasks', {
        taskType: 'phrase_translation',
        languageCode: 'sw',
        priority: 'normal',
        status: 'open',
        targetSubmissionCount: 2,
        targetValidationCount: 0,
        createdAt: 1,
        domain: AI_CORRECTION_DOMAIN,
        promptSourceText: 'private feedback prompt',
      })
    );
    const ordinaryTask = await seedTask(t);
    await t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId: feedbackTask,
        userId: ownerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        consent: {
          isGranted: false,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        status: 'draft',
        updatedAt: 1,
      })
    );

    const browse = await t
      .withIdentity({ subject: second })
      .query(listAvailableTasks, { languageCode: 'sw' });
    expect(browse.map((task) => task._id)).toEqual([ordinaryTask]);
    await expect(
      t.withIdentity({ subject: second }).mutation(claimTask, { taskId: feedbackTask })
    ).rejects.toThrow('Feedback review tasks are not available');
    await expect(
      t.withIdentity({ subject: second }).query(getTask, { taskId: feedbackTask })
    ).rejects.toThrow('Changa reviewer access denied');
    expect(
      (await t.withIdentity({ subject: owner }).query(getTask, { taskId: feedbackTask }))
        ?.promptSourceText
    ).toBe('private feedback prompt');
  });

  it('requires persisted manager authority for template administration reads', async () => {
    configure();
    const t = convexTest(schema, modules);
    await seedUser(t, owner);
    await seedUser(t, manager, false, 'moderator');
    await t.run(async (ctx) => {
      const managerId = await ctx.db
        .query('users')
        .withIndex('by_clerkId', (q) => q.eq('clerkId', manager))
        .unique();
      await ctx.db.insert('changaTaskTemplates', {
        name: 'Text',
        taskType: 'phrase_translation',
        instructions: 'Translate the phrase',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: false,
        requiresTranslation: true,
        requiresValidationCount: 0,
        templateVersion: 1,
        isActive: true,
        createdBy: managerId!._id,
        createdAt: 1,
      });
    });
    await expect(t.withIdentity({ subject: owner }).query(listTaskTemplates, {})).rejects.toThrow(
      'Changa manager access denied'
    );
    expect(await t.withIdentity({ subject: manager }).query(listTaskTemplates, {})).toHaveLength(1);
  });

  it('fails closed when indexed task allocation history exceeds the supported bound', async () => {
    configure();
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, owner);
    const taskId = await seedTask(t, { capacity: 100 });
    await t.run(async (ctx) => {
      for (let index = 0; index < 101; index += 1) {
        await ctx.db.insert('changaSubmissions', {
          taskId,
          userId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          consent: {
            isGranted: false,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal',
          status: 'draft',
          updatedAt: index + 1,
        });
      }
    });
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId })
    ).rejects.toThrow('Task allocation history is too large to verify');
  });

  it('fails closed for duplicate active claim reads and legacy audio or stale template scope', async () => {
    configure();
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t, owner);
    const taskId = await seedTask(t, { capacity: 3 });
    await t.withIdentity({ subject: owner }).mutation(claimTask, { taskId });
    await t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId,
        userId: ownerId,
        status: 'active',
        claimedAt: 2,
        expiresAt: Date.now() + 60_000,
      })
    );
    await expect(
      t.withIdentity({ subject: owner }).query(getActiveTaskClaim, { taskId })
    ).rejects.toThrow('ambiguous');
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId })
    ).rejects.toThrow('ambiguous');

    const legacyAudioTask = await seedTask(t, { capacity: 2 });
    const audioTemplate = await t.run((ctx) =>
      ctx.db.insert('changaTaskTemplates', {
        name: 'legacy audio',
        taskType: 'phrase_translation',
        instructions: 'Audio required',
        sourceMode: 'prompted',
        inputSchema: [{ id: 'audio', label: 'Audio', inputType: 'audio', required: true }],
        outputSchema: [],
        requiresAudio: true,
        requiresTranslation: true,
        requiresValidationCount: 0,
        templateVersion: 1,
        isActive: true,
        createdBy: ownerId,
        createdAt: 1,
      })
    );
    await t.run((ctx) => ctx.db.patch(legacyAudioTask as never, { templateId: audioTemplate }));
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId: legacyAudioTask })
    ).rejects.toThrow('template is no longer available');

    const versionedTemplate = await t.run((ctx) =>
      ctx.db.insert('changaTaskTemplates', {
        name: 'versioned text',
        taskType: 'phrase_translation',
        instructions: 'Translate text',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: false,
        requiresTranslation: true,
        requiresValidationCount: 0,
        templateVersion: 2,
        isActive: true,
        createdBy: ownerId,
        createdAt: 1,
      })
    );
    const staleVersionTask = await t.run((ctx) =>
      ctx.db.insert('changaTasks', {
        taskType: 'phrase_translation',
        languageCode: 'sw',
        priority: 'normal',
        status: 'open',
        targetSubmissionCount: 2,
        targetValidationCount: 0,
        templateId: versionedTemplate,
        templateVersion: 1,
        createdAt: 1,
      })
    );
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId: staleVersionTask })
    ).rejects.toThrow('template is no longer available');
  });

  it('rejects campaign language, timing, and exhausted-goal mismatches at allocation', async () => {
    configure();
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t, owner);
    const taskId = await seedTask(t, { capacity: 2 });
    const campaignId = await t.run((ctx) =>
      ctx.db.insert('changaCampaigns', {
        title: 'wrong scope',
        description: 'campaign fixture',
        languageCode: 'en',
        taskTypes: ['phrase_translation'],
        goalCount: 2,
        currentCount: 0,
        startAt: 0,
        status: 'active',
        createdBy: ownerId,
        createdAt: 1,
      })
    );
    await t.run((ctx) => ctx.db.patch(taskId as never, { campaignId }));
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId })
    ).rejects.toThrow('campaign is no longer available');
    await t.run(async (ctx) => {
      await ctx.db.patch(campaignId as never, {
        languageCode: 'sw',
        startAt: Date.now() + 60_000,
      });
      await ctx.db.patch(taskId as never, { campaignId });
    });
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId })
    ).rejects.toThrow('campaign is no longer available');
    await t.run((ctx) =>
      ctx.db.patch(campaignId as never, { startAt: 0, endAt: Date.now(), currentCount: 0 })
    );
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId })
    ).rejects.toThrow('campaign is no longer available');
    // currentCount is a legacy cache: exhausting it must not block allocation.
    // Authoritative occupancy now enforces the collection goal instead.
    await t.run(async (ctx) => {
      await ctx.db.patch(campaignId as never, { endAt: undefined, currentCount: 2 });
      for (let i = 0; i < 2; i++) {
        await ctx.db.insert('changaSubmissions', {
          taskId: taskId as never,
          userId: ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          sourceText: `occupied ${i}`,
          targetText: `answer ${i}`,
          consent: {
            isGranted: true,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal',
          status: 'validated',
          updatedAt: 1,
        });
      }
    });
    await expect(
      t.withIdentity({ subject: owner }).mutation(claimTask, { taskId })
    ).rejects.toThrow('collection goal');
  });
});
