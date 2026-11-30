// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { api } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
async function setup() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'ui-root,ui-foreign');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,sheng');
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (clerkId: string) => ({
      clerkId,
      email: `${clerkId}@example.test`,
      name: clerkId,
      handle: clerkId,
      avatar: '',
      role: 'member' as const,
      isGuest: false,
    });
    const userId = await ctx.db.insert('users', user('ui-root'));
    await ctx.db.insert('users', user('ui-foreign'));
    const templateId = await ctx.db.insert('changaTaskTemplates', {
      name: 'Text',
      taskType: 'phrase_translation',
      instructions: 'Translate',
      sourceMode: 'prompted',
      inputSchema: [],
      outputSchema: [],
      requiresAudio: false,
      requiresTranslation: true,
      requiresValidationCount: 2,
      templateVersion: 1,
      requiredConsentScopes: ['collection_storage'],
      isActive: true,
      createdBy: userId,
      createdAt: 1,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      templateId,
      templateVersion: 1,
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'open',
      targetSubmissionCount: 2,
      targetValidationCount: 2,
      createdAt: 1,
    });
    return { userId, templateId, taskId };
  });
  return { t, ...ids, actor: t.withIdentity({ subject: 'ui-root' }) };
}
afterEach(() => vi.unstubAllEnvs());
describe('root UI backend projections', () => {
  it.each(['ambiguous', 'excessive', 'withdrawn-zero'] as const)(
    'keeps task receipt history safe for %s rows',
    async (kind) => {
      const f = await setup();
      await f.t.run(async (ctx) => {
        const count = kind === 'excessive' ? 101 : kind === 'ambiguous' ? 2 : 1;
        for (let i = 0; i < count; i++)
          await ctx.db.insert('changaSubmissions', {
            taskId: f.taskId,
            userId: f.userId,
            submissionType: 'phrase_translation',
            languageCode: 'sw',
            status: kind === 'excessive' ? 'withdrawn' : 'submitted',
            ...(kind !== 'ambiguous' ? { withdrawnAt: 0 } : {}),
            consent: {
              isGranted: false,
              allowTraining: false,
              allowResearch: false,
              allowPublicAttribution: false,
              grantedAt: 0,
            },
            license: 'internal',
            updatedAt: i,
          });
      });
      const result = f.actor.query(api.changa.submissions.getMyTaskReceipt, {
        taskId: f.taskId,
        expectedClerkId: 'ui-root',
      });
      if (kind === 'withdrawn-zero') await expect(result).resolves.toBeNull();
      else await expect(result).rejects.toThrow(kind === 'ambiguous' ? 'ambiguous' : 'limit');
    }
  );
  it.each(['type', 'version', 'language'] as const)(
    'denies policy projection with mismatched %s',
    async (field) => {
      const f = await setup();
      await f.t.run(async (ctx) => {
        if (field === 'type')
          await ctx.db.patch(f.templateId, { taskType: 'sentence_translation' });
        else if (field === 'version') await ctx.db.patch(f.templateId, { templateVersion: 2 });
        else await ctx.db.patch(f.taskId, { languageCode: 'sh' });
      });
      await expect(
        f.actor.query(api.changa.submissions.getTaskConsent, {
          taskId: f.taskId,
          expectedClerkId: 'ui-root',
        })
      ).rejects.toThrow();
    }
  );

  it('denies unsupported current required scopes rather than dropping permissions', async () => {
    const f = await setup();
    await f.t.run((ctx) =>
      ctx.db.insert('changaConsentPolicies', {
        policyVersion: 'unsupported',
        effectiveAt: 1,
        summaryText: 'Policy',
        fullText: 'Policy',
        requiredScopes: ['public_release'],
        isActive: true,
        createdBy: f.userId,
        createdAt: 1,
      })
    );
    await expect(
      f.actor.query(api.changa.submissions.getTaskConsent, {
        taskId: f.taskId,
        expectedClerkId: 'ui-root',
      })
    ).rejects.toThrow('unsupported');
  });

  it('looks up only an owner/task receipt despite more than100 unrelated withdrawn submissions', async () => {
    const f = await setup();
    await f.t.run(async (ctx) => {
      const unrelatedId = await ctx.db.insert('changaTasks', {
        taskType: 'phrase_translation',
        languageCode: 'sw',
        priority: 'normal',
        status: 'closed',
        targetSubmissionCount: 100,
        targetValidationCount: 2,
        createdAt: 1,
      });
      for (let i = 0; i < 101; i++)
        await ctx.db.insert('changaSubmissions', {
          taskId: unrelatedId,
          userId: f.userId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          status: 'withdrawn',
          withdrawnAt: 0,
          consent: {
            isGranted: false,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 0,
          },
          license: 'internal',
          updatedAt: i,
        });
    });
    await expect(
      f.actor.query(api.changa.submissions.listUserSubmissions, {
        limit: 100,
        expectedClerkId: 'ui-root',
      })
    ).rejects.toThrow('history');
    await expect(
      f.actor.query(api.changa.submissions.getMyTaskReceipt, {
        taskId: f.taskId,
        expectedClerkId: 'ui-root',
      })
    ).resolves.toBeNull();
    const id = await f.t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.userId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        status: 'submitted',
        targetText: 'private text',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        submittedAt: 1,
        updatedAt: 1,
      })
    );
    await expect(
      f.actor.query(api.changa.submissions.getMyTaskReceipt, {
        taskId: f.taskId,
        expectedClerkId: 'ui-root',
      })
    ).resolves.toEqual({ submissionId: id, status: 'submitted' });
    await expect(
      f.t.withIdentity({ subject: 'ui-foreign' }).query(api.changa.submissions.getMyTaskReceipt, {
        taskId: f.taskId,
        expectedClerkId: 'ui-foreign',
      })
    ).resolves.toBeNull();
    await expect(
      f.t.withIdentity({ subject: 'ui-foreign' }).query(api.changa.submissions.getMyTaskReceipt, {
        taskId: f.taskId,
        expectedClerkId: 'ui-root',
      })
    ).rejects.toThrow();
  });
});
