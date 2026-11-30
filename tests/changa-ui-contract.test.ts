// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}
const modules = import.meta.glob('../convex/**/*.ts');
const accessRef = makeFunctionReference<'query', { expectedClerkId: string }>(
  'changa/tasks:getPilotAccess'
);
const consentRef = makeFunctionReference<'query', { taskId: string; expectedClerkId: string }>(
  'changa/submissions:getTaskConsent'
);
const subject = 'ui-contract-subject';

afterEach(() => vi.unstubAllEnvs());

describe('Changa UI contract projections', () => {
  it('returns only canonical admitted access and denies stale identity assertions', async () => {
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', subject);
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,en');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert('users', {
        clerkId: subject,
        email: 'ui@example.test',
        name: 'UI',
        handle: 'ui',
        avatar: '',
        role: 'member',
        isGuest: false,
      });
    });
    const value = await t.withIdentity({ subject }).query(accessRef, { expectedClerkId: subject });
    expect(value).toEqual({
      status: 'ready',
      languages: ['sw', 'en'],
      taskTypes: ['lexicon_entry', 'phrase_translation', 'sentence_translation'],
      canWrite: false,
      canManage: false,
    });
    await expect(
      t.withIdentity({ subject }).query(accessRef, { expectedClerkId: 'other' })
    ).resolves.toEqual({ status: 'unavailable' });
    expect(JSON.stringify(value)).not.toMatch(/cohort|account|clerkId|environment|role/i);
  });

  it('returns bounded current task consent and rejects unsupported scopes', async () => {
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', subject);
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
    const t = convexTest(schema, modules);
    const taskId = await t.run(async (ctx) => {
      await ctx.db.insert('users', {
        clerkId: subject,
        email: 'ui@example.test',
        name: 'UI',
        handle: 'ui',
        avatar: '',
        role: 'member',
        isGuest: false,
      });
      return ctx.db.insert('changaTasks', {
        taskType: 'phrase_translation',
        languageCode: 'sw',
        priority: 'normal',
        status: 'closed',
        targetSubmissionCount: 1,
        targetValidationCount: 0,
        createdAt: 1,
      });
    });
    await expect(
      t.withIdentity({ subject }).query(consentRef, { taskId, expectedClerkId: subject })
    ).resolves.toMatchObject({
      policyVersion: expect.any(String),
      requiredScopes: ['collection_storage'],
    });
    await expect(
      t.withIdentity({ subject }).query(consentRef, { taskId, expectedClerkId: 'other' })
    ).rejects.toThrow();
    await t.run(async (ctx) => {
      const owner = await ctx.db
        .query('users')
        .withIndex('by_clerkId', (q) => q.eq('clerkId', subject))
        .unique();
      const policyOwner = owner!._id;
      const templateId = await ctx.db.insert('changaTaskTemplates', {
        name: 'Text only',
        taskType: 'phrase_translation',
        instructions: 'translate',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: false,
        requiresTranslation: true,
        requiresValidationCount: 0,
        templateVersion: 1,
        requiredConsentScopes: ['training'],
        isActive: true,
        createdBy: policyOwner,
        createdAt: 1,
      });
      await ctx.db.patch(taskId, { templateId });
      await ctx.db.insert('changaConsentPolicies', {
        policyVersion: 'current-v2',
        effectiveAt: 20,
        summaryText: 'Current summary',
        fullText: 'Current full text',
        requiredScopes: ['collection_storage', 'research'],
        isActive: true,
        createdBy: policyOwner,
        createdAt: 20,
      });
    });
    await expect(
      t.withIdentity({ subject }).query(consentRef, { taskId, expectedClerkId: subject })
    ).resolves.toEqual({
      policyVersion: 'current-v2',
      summaryText: 'Current summary',
      fullText: 'Current full text',
      requiredScopes: ['collection_storage', 'research', 'training'],
    });
  });
});
