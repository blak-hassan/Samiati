// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import type { Doc } from '../convex/_generated/dataModel';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
const promote = makeFunctionReference<
  'mutation',
  {
    feedbackId: string;
    expectedClerkId?: string;
    correctedText?: string;
    sourceExcerpt?: string;
    consent: {
      isGranted: boolean;
      allowTraining: boolean;
      allowResearch: boolean;
      allowPublicAttribution: boolean;
      grantedAt: number;
    };
    consentPolicyVersion: string;
  }
>('feedback:promoteToChanga');
const submitFeedback = makeFunctionReference<
  'mutation',
  {
    type: 'up' | 'down';
    contextType: 'chat' | 'translate' | 'voice' | 'tts' | 'search';
    language?: string;
    correction?: string;
  }
>('feedback:submit');

const consent = {
  isGranted: true,
  allowTraining: true,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 1,
};

function configure(
  options: { intake?: string; pilot?: string; languages?: string; subjects?: string } = {}
) {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', options.intake ?? 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', options.pilot ?? 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', options.languages ?? 'sheng,sw,en');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', options.subjects ?? 'pilot-owner,pilot-manager');
}

async function seedUser(
  t: ReturnType<typeof convexTest>,
  options: {
    subject?: string;
    role?: 'admin' | 'moderator' | 'member';
    isGuest?: boolean;
  } = {}
) {
  const subject = options.subject ?? 'pilot-owner';
  const userId = await t.run((ctx) =>
    ctx.db.insert('users', {
      clerkId: subject,
      email: `${subject}@example.test`,
      name: 'Pilot user',
      handle: subject.replace(/-/g, '_'),
      avatar: '',
      role: options.role ?? 'member',
      isGuest: options.isGuest ?? false,
    })
  );
  return { userId, subject };
}

async function seedFeedback(
  t: ReturnType<typeof convexTest>,
  userId: string,
  options: {
    language?: string;
    correction?: string;
    contextType?: 'chat' | 'translate' | 'voice' | 'tts' | 'search';
    originalText?: string;
    reason?: string;
  } = {}
) {
  return t.run((ctx) =>
    ctx.db.insert('feedback', {
      userId: userId as never,
      type: 'down',
      correction: options.correction ?? 'habari njema',
      contextType: options.contextType ?? 'translate',
      language: options.language,
      originalText: options.originalText,
      reason: options.reason,
      timestamp: Date.now(),
    })
  );
}

async function runPromotion(t: ReturnType<typeof convexTest>, subject: string, feedbackId: string) {
  return t.withIdentity({ subject }).mutation(promote, {
    feedbackId,
    consent,
    consentPolicyVersion: 'changa-pilot-v1',
  });
}

afterEach(() => vi.unstubAllEnvs());

describe('feedback Changa admission', () => {
  it('keeps ordinary feedback submission available with Changa controls disabled', async () => {
    configure({ intake: 'false', pilot: 'false' });
    const t = convexTest(schema, modules);
    const { subject } = await seedUser(t);
    const result = await t.withIdentity({ subject }).mutation(submitFeedback, {
      type: 'down',
      contextType: 'translate',
      language: 'sw',
      correction: 'habari njema',
    });
    expect(result.action).toBe('created');
    expect(result.code).toMatch(/^FB-/);
    expect(await t.run((ctx) => ctx.db.query('feedback').collect())).toHaveLength(1);
  });

  it('blocks promotion at handler entry while intake is disabled, before auth or database work', async () => {
    configure({ intake: 'false' });
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t);
    const feedbackId = await seedFeedback(t, userId);
    await expect(
      t.mutation(promote, {
        feedbackId,
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Feature unavailable: changaIntake');
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toEqual([]);
  });

  it('blocks disabled or malformed pilot configuration before feedback reads', async () => {
    const t = convexTest(schema, modules);
    const { userId, subject } = await seedUser(t);
    const feedbackId = await seedFeedback(t, userId);
    await t.run((ctx) => ctx.db.delete(feedbackId as never));
    configure({ pilot: 'TRUE' });
    await expect(runPromotion(t, subject, feedbackId)).rejects.toThrow('Changa pilot unavailable');
    configure({ subjects: '' });
    await expect(runPromotion(t, subject, feedbackId)).rejects.toThrow('Changa pilot unavailable');
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toEqual([]);
  });

  it.each([
    { isGuest: true, role: 'member' as const, identity: 'pilot-owner', error: /access denied/ },
    { isGuest: false, role: 'member' as const, identity: 'outside-cohort', error: /access denied/ },
    { isGuest: false, role: 'admin' as const, identity: 'outside-cohort', error: /access denied/ },
  ])('denies guest and noncohort accounts even when globally privileged (%o)', async (options) => {
    configure();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { ...options, subject: options.identity });
    const feedbackId = await seedFeedback(t, userId, { language: 'en' });
    await expect(runPromotion(t, options.identity, feedbackId)).rejects.toThrow(options.error);
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toEqual([]);
  });

  it('rejects an identity without a matching stored clerkId account', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { userId } = await seedUser(t, { subject: 'stored-other' });
    const feedbackId = await seedFeedback(t, userId);
    await expect(runPromotion(t, 'pilot-owner', feedbackId)).rejects.toThrow(
      'Changa pilot access denied'
    );
  });

  it('denies ambiguous account identities without returning their document IDs', async () => {
    configure();
    const t = convexTest(schema, modules);
    const first = await seedUser(t);
    const second = await seedUser(t);
    const feedbackId = await seedFeedback(t, first.userId, { language: 'en' });
    const failure = await runPromotion(t, first.subject, feedbackId).then(
      () => null,
      (error: unknown) => error
    );
    expect(failure).toBeInstanceOf(Error);
    const message = (failure as Error).message;
    expect(message).toContain('Changa pilot access denied');
    expect(message).not.toContain(first.userId);
    expect(message).not.toContain(second.userId);
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toEqual([]);
  });

  it.each([
    { language: undefined, languages: 'en' },
    { language: 'fr', languages: 'en' },
    { language: 'sw', languages: 'sheng' },
  ])(
    'rejects missing, unknown, and unconfigured stored languages before consent or writes (%o)',
    async ({ language, languages }) => {
      configure({ languages });
      const t = convexTest(schema, modules);
      const { userId, subject } = await seedUser(t);
      const feedbackId = await seedFeedback(t, userId, { language });
      await expect(runPromotion(t, subject, feedbackId)).rejects.toThrow(
        'Changa pilot language unavailable'
      );
      expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toEqual([]);
    }
  );

  it('preserves feedback ownership and non-text context checks', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { userId: ownerId } = await seedUser(t, { subject: 'pilot-manager', role: 'admin' });
    const foreignFeedback = await seedFeedback(t, ownerId, { language: 'en' });
    const { subject } = await seedUser(t);
    await expect(runPromotion(t, subject, foreignFeedback)).rejects.toThrow(
      'only promote your own feedback'
    );
    const ownFeedback = await seedFeedback(
      t,
      await t.run(
        async (ctx) =>
          (await ctx.db
            .query('users')
            .withIndex('by_clerkId', (q) => q.eq('clerkId', subject))
            .unique())!._id
      ),
      { language: 'en', contextType: 'voice' }
    );
    await expect(runPromotion(t, subject, ownFeedback)).rejects.toThrow('cannot be promoted');
  });

  it('promotes an admitted alias-language correction using canonical sheng and existing processing', async () => {
    configure({ languages: 'sh' });
    const t = convexTest(schema, modules);
    const { userId, subject } = await seedUser(t);
    const feedbackId = await seedFeedback(t, userId, { language: 'sh', correction: 'mugithi' });
    const result = await runPromotion(t, subject, feedbackId);
    const stored = await t.run(async (ctx) => ({
      feedback: (await ctx.db.get(feedbackId as never)) as Doc<'feedback'> | null,
      task: (await ctx.db.get(result.taskId as never)) as Doc<'changaTasks'> | null,
      submission: (await ctx.db.get(
        result.submissionId as never
      )) as Doc<'changaSubmissions'> | null,
      consent: await ctx.db.query('changaConsentRecords').first(),
      runs: await ctx.db.query('changaProcessingRuns').collect(),
    }));
    expect(result.status).toBe('in_validation');
    expect(stored.feedback?.changaSubmissionId).toBe(result.submissionId);
    expect(stored.task?.languageCode).toBe('sheng');
    expect(stored.submission).toMatchObject({
      languageCode: 'sheng',
      submissionType: 'lexicon_entry',
      status: 'in_validation',
    });
    expect(stored.consent).toMatchObject({
      policyVersion: 'changa-pilot-v1',
      scopes: ['collection_storage', 'training'],
    });
    expect(stored.runs.length).toBeGreaterThan(0);
    expect(stored.runs.every((run) => run.status === 'completed')).toBe(true);
  });

  it('keeps explicit consent, current version, and velocity errors intact', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { userId, subject } = await seedUser(t);
    const feedbackId = await seedFeedback(t, userId, { language: 'en' });
    await expect(
      t.withIdentity({ subject }).mutation(promote, {
        feedbackId,
        consent: { ...consent, isGranted: false, allowTraining: false },
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Consent to collection and review is required');
    await expect(
      t.withIdentity({ subject }).mutation(promote, {
        feedbackId,
        consent,
        consentPolicyVersion: 'stale-policy',
      })
    ).rejects.toThrow('latest consent policy');

    await t.run(async (ctx) => {
      const templateId = await ctx.db.insert('changaTaskTemplates', {
        name: 'Velocity seed',
        taskType: 'lexicon_entry',
        instructions: 'text',
        sourceMode: 'freeform',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: false,
        requiresTranslation: true,
        requiresValidationCount: 1,
        templateVersion: 1,
        riskTier: 'low',
        isActive: true,
        createdBy: userId as never,
        createdAt: 1,
      });
      const taskId = await ctx.db.insert('changaTasks', {
        templateId,
        taskType: 'lexicon_entry',
        languageCode: 'en',
        domain: 'test',
        difficulty: 'beginner',
        priority: 'normal',
        status: 'open',
        targetSubmissionCount: 1,
        targetValidationCount: 1,
        createdAt: 1,
      });
      for (let index = 0; index < 50; index++) {
        await ctx.db.insert('changaSubmissions', {
          taskId,
          userId: userId as never,
          submissionType: 'lexicon_entry',
          languageCode: 'en',
          consent,
          license: 'internal',
          status: 'submitted',
          submittedAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
    });
    await expect(runPromotion(t, subject, feedbackId)).rejects.toThrow('submission limit');
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toHaveLength(50);
  });
});
