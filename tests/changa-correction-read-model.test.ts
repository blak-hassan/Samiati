// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';
import type { QueryCtx } from '../convex/_generated/server';
import { getCorrectionWriteContext } from '../convex/changa/corrections';

const modules = import.meta.glob('../convex/**/*.ts');
const ownerSubject = 'read-model-owner';
const foreignSubject = 'read-model-foreign';
const guestSubject = 'read-model-guest';
type CorrectionContext =
  | {
      status: 'ready';
      currentSubmissionId: Id<'changaSubmissions'>;
      taskId: Id<'changaTasks'>;
      revision: number;
      reviewRound: number;
      policy: {
        policyVersion: string;
        requiredScopes: ('collection_storage' | 'training' | 'research')[];
        summaryText?: string;
        fullText?: string;
      };
    }
  | {
      status: 'blocked';
      currentSubmissionId: Id<'changaSubmissions'>;
      reason:
        | 'intake_closed'
        | 'pilot_unavailable'
        | 'source_unavailable'
        | 'scope_unavailable'
        | 'grant_unavailable'
        | 'claim_unavailable'
        | 'policy_unavailable';
    };
const contextRef = makeFunctionReference<
  'query',
  { submissionId: Id<'changaSubmissions'>; expectedClerkId: string },
  CorrectionContext
>('changa/corrections:getCorrectionWriteContext');
const readRef = makeFunctionReference<
  'query',
  { submissionId: Id<'changaSubmissions'>; expectedClerkId: string },
  unknown
>('changa/corrections:getMyCorrection');
const withdrawRef = makeFunctionReference<
  'mutation',
  { submissionId: Id<'changaSubmissions'>; expectedClerkId: string },
  Id<'changaSubmissions'>
>('changa/corrections:withdrawMyContribution');
type ActivityItem = {
  _id: string;
  taskId: string;
  submissionType: string;
  languageCode: string;
  status: string;
  revision: number;
  reviewRound: number;
  updatedAt: number;
  submittedAt?: number;
  previewText?: string;
  correctionSuccessorId?: string;
};
const activityRef = makeFunctionReference<
  'query',
  { expectedClerkId: string; paginationOpts: { numItems: number; cursor: string | null } },
  { page: ActivityItem[]; continueCursor: string; isDone: boolean }
>('changa/activity:listMyContributionHistory');
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 1,
};

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${ownerSubject},${foreignSubject}`);
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert('users', {
      clerkId: ownerSubject,
      email: 'owner@test.invalid',
      name: 'Owner',
      handle: 'read-owner',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const foreignId = await ctx.db.insert('users', {
      clerkId: foreignSubject,
      email: 'foreign@test.invalid',
      name: 'Private Foreign Name',
      handle: 'private-foreign-handle',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const guestId = await ctx.db.insert('users', {
      clerkId: guestSubject,
      email: 'guest@test.invalid',
      name: 'Guest',
      handle: 'read-guest',
      avatar: '',
      isGuest: true,
      role: 'member',
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'closed',
      targetSubmissionCount: 1,
      targetValidationCount: 1,
      promptSourceText: 'Hello',
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: ownerId,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'Hello',
      targetText: 'Habari',
      consent,
      consentPolicyVersion: 'old-policy',
      license: 'internal',
      status: 'needs_fix',
      revision: 1,
      reviewRound: 0,
      submittedAt: 10,
      updatedAt: 10,
    });
    const claimId = await ctx.db.insert('changaTaskClaims', {
      taskId,
      userId: ownerId,
      submissionId,
      status: 'submitted',
      claimedAt: 1,
      expiresAt: 2,
    });
    await ctx.db.patch(submissionId, { taskClaimId: claimId });
    const grantId = await ctx.db.insert('changaConsentRecords', {
      userId: ownerId,
      submissionId,
      policyVersion: 'old-policy',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    const policyId = await ctx.db.insert('changaConsentPolicies', {
      policyVersion: 'current-policy',
      effectiveAt: 100,
      summaryText: 'Current summary',
      fullText: 'Current complete terms',
      requiredScopes: ['collection_storage', 'training', 'training'],
      isActive: true,
      createdBy: ownerId,
      createdAt: 100,
    });
    return { ownerId, foreignId, guestId, taskId, submissionId, claimId, grantId, policyId };
  });
  return { t, ids, owner: t.withIdentity({ subject: ownerSubject }) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('correction read model', () => {
  it('shows recorded training permission only for the signed-in history owner', async () => {
    const { t, ids, owner } = await fixture();
    await t.run((ctx) => ctx.db.patch(ids.grantId, { scopes: ['collection_storage', 'training'] }));
    const args = { expectedClerkId: ownerSubject, paginationOpts: { numItems: 10, cursor: null } };
    const result = await owner.query(api.changa.activity.profileHistory, args);
    expect(result.page).toMatchObject([
      { id: ids.submissionId, status: 'needs_fix', training: true },
    ]);
    await expect(
      t.withIdentity({ subject: foreignSubject }).query(api.changa.activity.profileHistory, args)
    ).rejects.toThrow();
  });

  it.each(['changaConsentRecords', 'changaTaskClaims', 'changaConsentPolicies'] as const)(
    'propagates an unexpected read failure from %s',
    async (tableName) => {
      const f = await fixture();
      const handler = (
        getCorrectionWriteContext as unknown as {
          _handler: (
            ctx: QueryCtx,
            args: { submissionId: Id<'changaSubmissions'>; expectedClerkId: string }
          ) => Promise<unknown>;
        }
      )._handler;
      await expect(
        f.t.run(async (ctx) => {
          const db = new Proxy(ctx.db, {
            get(target, key) {
              if (key === 'query')
                return (table: Parameters<typeof target.query>[0]) => {
                  if (table === tableName) throw new Error('synthetic-storage-outage');
                  return target.query(table);
                };
              const value = Reflect.get(target, key, target);
              return typeof value === 'function' ? value.bind(target) : value;
            },
          });
          return handler(
            {
              ...ctx,
              db,
              auth: {
                getUserIdentity: async () => ({
                  subject: ownerSubject,
                  tokenIdentifier: `test|${ownerSubject}`,
                  issuer: 'https://test.invalid',
                }),
              },
            },
            {
              submissionId: f.ids.submissionId,
              expectedClerkId: ownerSubject,
            }
          );
        })
      ).rejects.toThrow('synthetic-storage-outage');
    }
  );
  it.each(['sh', 'sheng'])('agrees with writes about persisted language %s', async (language) => {
    const f = await fixture();
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng');
    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.ids.taskId, { languageCode: language });
      await ctx.db.patch(f.ids.submissionId, { languageCode: language });
    });
    const context = await f.owner.query(contextRef, {
      submissionId: f.ids.submissionId,
      expectedClerkId: ownerSubject,
    });
    expect(context.status).toBe(language === 'sheng' ? 'ready' : 'blocked');
    const saved = f.owner.mutation(
      makeFunctionReference<'mutation'>('changa/corrections:saveCorrectionDraft'),
      {
        parentSubmissionId: f.ids.submissionId,
        expectedClerkId: ownerSubject,
        expectedRevision: 1,
        expectedReviewRound: 0,
        expectedDraftVersion: 0,
        requestKey: 'canonical-language-save',
        targetText: 'Shughuli',
      }
    );
    if (language === 'sheng') await expect(saved).resolves.toMatchObject({ draftVersion: 1 });
    else await expect(saved).rejects.toThrow();
  });

  it('returns owner-ready current policy projection without changing data, despite closed task and historical grant policy', async () => {
    const f = await fixture();
    const before = await f.t.run(async (ctx) => ({
      submissions: (await ctx.db.query('changaSubmissions').collect()).length,
      claims: (await ctx.db.query('changaTaskClaims').collect()).length,
      grants: (await ctx.db.query('changaConsentRecords').collect()).length,
      drafts: (await ctx.db.query('changaCorrectionDrafts').collect()).length,
      operations: (await ctx.db.query('changaCorrectionOperations').collect()).length,
    }));
    const result = await f.owner.query(contextRef, {
      submissionId: f.ids.submissionId,
      expectedClerkId: ownerSubject,
    });
    expect(result).toEqual({
      status: 'ready',
      currentSubmissionId: f.ids.submissionId,
      taskId: f.ids.taskId,
      revision: 1,
      reviewRound: 0,
      policy: {
        policyVersion: 'current-policy',
        requiredScopes: ['collection_storage', 'training'],
        summaryText: 'Current summary',
        fullText: 'Current complete terms',
      },
    });
    const after = await f.t.run(async (ctx) => ({
      submissions: (await ctx.db.query('changaSubmissions').collect()).length,
      claims: (await ctx.db.query('changaTaskClaims').collect()).length,
      grants: (await ctx.db.query('changaConsentRecords').collect()).length,
      drafts: (await ctx.db.query('changaCorrectionDrafts').collect()).length,
      operations: (await ctx.db.query('changaCorrectionOperations').collect()).length,
    }));
    expect(after).toEqual(before);
  });

  it('binds auth before denials and rejects anonymous, guest, foreign, duplicate and mismatched subjects', async () => {
    const f = await fixture();
    const args = { submissionId: f.ids.submissionId, expectedClerkId: ownerSubject };
    await expect(f.t.query(contextRef, args)).rejects.toThrow();
    await expect(
      f.t
        .withIdentity({ subject: guestSubject })
        .query(contextRef, { ...args, expectedClerkId: guestSubject })
    ).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: foreignSubject }).query(contextRef, args)
    ).rejects.toThrow();
    await expect(
      f.owner.query(contextRef, { ...args, expectedClerkId: foreignSubject })
    ).rejects.toThrow();
    await f.t.run((ctx) =>
      ctx.db.insert('users', {
        clerkId: ownerSubject,
        email: 'duplicate@test.invalid',
        name: 'Duplicate',
        handle: 'duplicate-read-owner',
        avatar: '',
        isGuest: false,
        role: 'member',
      })
    );
    await expect(f.owner.query(contextRef, args)).rejects.toThrow();
  });

  it('returns controlled expected denials and keeps owner history/read/withdraw available when intake closes', async () => {
    const f = await fixture();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    await expect(
      f.owner.query(contextRef, { submissionId: f.ids.submissionId, expectedClerkId: ownerSubject })
    ).resolves.toMatchObject({ status: 'blocked', reason: 'intake_closed' });
    await expect(
      f.owner.query(readRef, { submissionId: f.ids.submissionId, expectedClerkId: ownerSubject })
    ).resolves.toMatchObject({ currentSubmissionId: f.ids.submissionId });
    await expect(
      f.owner.query(activityRef, {
        expectedClerkId: ownerSubject,
        paginationOpts: { numItems: 10, cursor: null },
      })
    ).resolves.toMatchObject({ page: [{ _id: f.ids.submissionId }] });
    await expect(
      f.owner.mutation(withdrawRef, {
        submissionId: f.ids.submissionId,
        expectedClerkId: ownerSubject,
      })
    ).resolves.toBe(f.ids.submissionId);
  });

  it('classifies source, task, grant, claim, policy, pilot, audio and depth readiness states', async () => {
    const f = await fixture();
    const args = { submissionId: f.ids.submissionId, expectedClerkId: ownerSubject };
    await f.t.run((ctx) => ctx.db.patch(f.ids.grantId, { revokedAt: 0 }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'grant_unavailable',
    });
    await f.t.run((ctx) => ctx.db.patch(f.ids.grantId, { revokedAt: undefined }));
    await f.t.run((ctx) => ctx.db.patch(f.ids.claimId, { status: 'expired' }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'claim_unavailable',
    });
    await f.t.run((ctx) => ctx.db.patch(f.ids.claimId, { status: 'submitted' }));
    await f.t.run((ctx) => ctx.db.patch(f.ids.taskId, { promptAudioAssetId: 'synthetic-audio' }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'scope_unavailable',
    });
    await f.t.run((ctx) => ctx.db.patch(f.ids.taskId, { promptAudioAssetId: undefined }));
    await f.t.run((ctx) => ctx.db.patch(f.ids.policyId, { requiredScopes: ['voice_use'] }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'policy_unavailable',
    });
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.policyId, {
        requiredScopes: ['collection_storage'],
        summaryText: 'x'.repeat(4001),
      })
    );
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'policy_unavailable',
    });
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'pilot_unavailable',
    });
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.submissionId, { status: 'withdrawn', withdrawnAt: 0 })
    );
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'source_unavailable',
    });
  });

  it('projects changed policy definitions and rejects mismatched source authority, ambiguous claims, and exhausted depth', async () => {
    const f = await fixture();
    const args = { submissionId: f.ids.submissionId, expectedClerkId: ownerSubject };
    const templateId = await f.t.run(async (ctx) => {
      await ctx.db.patch(f.ids.policyId, {
        requiredScopes: ['research'],
        summaryText: 'Changed summary, same version',
        fullText: 'Changed full text, same version',
      });
      return ctx.db.insert('changaTaskTemplates', {
        name: 'Read model template',
        taskType: 'phrase_translation',
        instructions: 'Translate the phrase.',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiredConsentScopes: ['training', 'research'],
        requiresAudio: false,
        requiresTranslation: true,
        requiresValidationCount: 1,
        isActive: true,
        templateVersion: 1,
        createdBy: f.ids.ownerId,
        createdAt: 1,
      });
    });
    await f.t.run((ctx) => ctx.db.patch(f.ids.taskId, { templateId, templateVersion: 1 }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'ready',
      policy: {
        policyVersion: 'current-policy',
        requiredScopes: ['collection_storage', 'training', 'research'],
        summaryText: 'Changed summary, same version',
        fullText: 'Changed full text, same version',
      },
    });
    await f.t.run((ctx) => ctx.db.patch(templateId, { isActive: false }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'scope_unavailable',
    });
    await f.t.run((ctx) => ctx.db.patch(templateId, { isActive: true }));
    await f.t.run((ctx) => ctx.db.patch(f.ids.grantId, { policyVersion: 'mismatched-snapshot' }));
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'grant_unavailable',
    });
    await f.t.run((ctx) => ctx.db.patch(f.ids.grantId, { policyVersion: 'old-policy' }));
    await f.t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId: f.ids.taskId,
        userId: f.ids.ownerId,
        submissionId: f.ids.submissionId,
        status: 'submitted',
        claimedAt: 2,
        expiresAt: 3,
      })
    );
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'claim_unavailable',
    });
    await f.t.run(async (ctx) => {
      const claims = await ctx.db
        .query('changaTaskClaims')
        .withIndex('by_user_task', (q) => q.eq('userId', f.ids.ownerId).eq('taskId', f.ids.taskId))
        .collect();
      await ctx.db.delete(claims[1]._id);
      await ctx.db.patch(f.ids.taskId, { languageCode: 'en' });
    });
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'scope_unavailable',
    });
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.taskId, { languageCode: 'sw', domain: 'ai_correction' })
    );
    await expect(f.owner.query(contextRef, args)).resolves.toMatchObject({
      status: 'blocked',
      reason: 'scope_unavailable',
    });
    await f.t.run((ctx) => ctx.db.patch(f.ids.taskId, { domain: undefined }));

    const deepestId = await f.t.run(async (ctx) => {
      let previous = f.ids.submissionId;
      for (let depth = 1; depth <= 50; depth++) {
        const id = await ctx.db.insert('changaSubmissions', {
          taskId: f.ids.taskId,
          userId: f.ids.ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          sourceText: 'Hello',
          targetText: `Revision ${depth + 1}`,
          consent,
          consentPolicyVersion: 'old-policy',
          license: 'internal',
          status: depth === 50 ? 'needs_fix' : 'submitted',
          revision: depth + 1,
          reviewRound: 0,
          submittedAt: depth + 10,
          updatedAt: depth + 10,
          correctionPredecessorId: previous,
          correctionRootId: f.ids.submissionId,
          correctionDepth: depth,
          taskClaimId: f.ids.claimId,
        });
        await ctx.db.patch(previous, {
          correctionSuccessorId: id,
          status: 'withdrawn',
          withdrawnAt: 0,
        });
        previous = id;
      }
      await ctx.db.patch(f.ids.submissionId, { correctionCurrentId: previous });
      await ctx.db.patch(f.ids.claimId, { submissionId: previous });
      await ctx.db.insert('changaConsentRecords', {
        userId: f.ids.ownerId,
        submissionId: previous,
        policyVersion: 'old-policy',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 50,
      });
      return previous;
    });
    await expect(
      f.owner.query(contextRef, { ...args, submissionId: deepestId })
    ).resolves.toMatchObject({
      status: 'blocked',
      reason: 'source_unavailable',
      currentSubmissionId: deepestId,
    });
  });

  it('pages all owner records once, preserves page bounds, and exposes only safe metadata and links', async () => {
    const f = await fixture();
    const { ownerSuccessor, foreignSubmission, unsafeParent } = await f.t.run(async (ctx) => {
      const ownerSuccessor = await ctx.db.insert('changaSubmissions', {
        taskId: f.ids.taskId,
        userId: f.ids.ownerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        targetText: 'next',
        consent,
        license: 'internal',
        status: 'submitted',
        revision: 2,
        reviewRound: 0,
        updatedAt: 1000,
      });
      await ctx.db.patch(f.ids.submissionId, { correctionSuccessorId: ownerSuccessor });
      await ctx.db.patch(ownerSuccessor, { correctionPredecessorId: f.ids.submissionId });
      const foreignSubmission = await ctx.db.insert('changaSubmissions', {
        taskId: f.ids.taskId,
        userId: f.ids.foreignId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        targetText: 'FOREIGN PRIVATE TEXT',
        consent,
        license: 'internal',
        status: 'submitted',
        updatedAt: 1001,
      });
      const unsafeParent = await ctx.db.insert('changaSubmissions', {
        taskId: f.ids.taskId,
        userId: f.ids.ownerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        targetText: 'parent with unsafe link',
        consent,
        license: 'internal',
        status: 'withdrawn',
        updatedAt: 1002,
        correctionSuccessorId: foreignSubmission,
      });
      await ctx.db.patch(foreignSubmission, { correctionPredecessorId: unsafeParent });
      await ctx.db.patch(ownerSuccessor, { withdrawnAt: 0 });
      for (let index = 0; index < 137; index++) {
        await ctx.db.insert('changaSubmissions', {
          taskId: f.ids.taskId,
          userId: f.ids.ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          targetText: `owner preview ${index}`,
          consent,
          license: 'internal',
          status: 'submitted',
          updatedAt: index + 20,
        });
        await ctx.db.insert('changaSubmissions', {
          taskId: f.ids.taskId,
          userId: f.ids.foreignId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          targetText: `foreign sentinel ${index}`,
          consent,
          license: 'internal',
          status: 'submitted',
          updatedAt: index + 20,
        });
      }
      return { ownerSuccessor, foreignSubmission, unsafeParent };
    });
    const seen = new Set<string>();
    let cursor: string | null = null;
    let firstOwnerCursor: string | null = null;
    let pages = 0;
    let successorRow: ActivityItem | undefined;
    let unsafeParentRow: ActivityItem | undefined;
    let previousUpdatedAt = Number.POSITIVE_INFINITY;
    do {
      const result: { page: ActivityItem[]; continueCursor: string; isDone: boolean } =
        await f.owner.query(activityRef, {
          expectedClerkId: ownerSubject,
          paginationOpts: { numItems: 37, cursor },
        });
      pages++;
      if (pages === 1) firstOwnerCursor = result.continueCursor;
      expect(result.page.length).toBeLessThanOrEqual(37);
      for (const row of result.page) {
        expect(row.updatedAt).toBeLessThanOrEqual(previousUpdatedAt);
        previousUpdatedAt = row.updatedAt;
        expect(seen.has(String(row._id))).toBe(false);
        seen.add(String(row._id));
        expect(Object.keys(row).sort()).toEqual(
          [
            '_id',
            'languageCode',
            'revision',
            'reviewRound',
            'status',
            'submissionType',
            'taskId',
            'updatedAt',
            ...(row.previewText !== undefined ? ['previewText'] : []),
            ...(row.submittedAt !== undefined ? ['submittedAt'] : []),
            ...(row.correctionSuccessorId !== undefined ? ['correctionSuccessorId'] : []),
          ].sort()
        );
        expect(JSON.stringify(row)).not.toContain('FOREIGN');
        if (row._id === f.ids.submissionId) successorRow = row;
        if (row._id === unsafeParent) unsafeParentRow = row;
        if (row._id === ownerSuccessor) expect(row.status).toBe('withdrawn');
        if (row.previewText !== undefined)
          expect(String(row.previewText).length).toBeLessThanOrEqual(160);
      }
      cursor = result.continueCursor;
      if (!result.isDone && pages > 10) throw new Error('pagination did not terminate');
      if (result.isDone) break;
    } while (true);
    expect(pages).toBeGreaterThan(1);
    expect(seen.size).toBe(140);
    expect(seen.has(String(foreignSubmission))).toBe(false);
    expect(successorRow?.correctionSuccessorId).toBe(ownerSuccessor);
    expect(unsafeParentRow?.correctionSuccessorId).toBeUndefined();
    await expect(
      f.owner.query(activityRef, {
        expectedClerkId: ownerSubject,
        paginationOpts: { numItems: 100, cursor: null },
      })
    ).resolves.toMatchObject({ page: expect.any(Array) });
    await expect(
      f.owner.query(activityRef, {
        expectedClerkId: ownerSubject,
        paginationOpts: { numItems: 0, cursor: null },
      })
    ).rejects.toThrow();
    await expect(
      f.owner.query(activityRef, {
        expectedClerkId: ownerSubject,
        paginationOpts: { numItems: 101, cursor: null },
      })
    ).rejects.toThrow();
    const switchedAccountPage = await f.t
      .withIdentity({ subject: foreignSubject })
      .query(activityRef, {
        expectedClerkId: foreignSubject,
        paginationOpts: { numItems: 10, cursor: firstOwnerCursor },
      });
    const foreignIds = await f.t.run(async (ctx) =>
      (
        await ctx.db
          .query('changaSubmissions')
          .withIndex('by_user_updatedAt', (q) => q.eq('userId', f.ids.foreignId))
          .collect()
      ).map((row) => String(row._id))
    );
    expect(switchedAccountPage.page.every((row) => foreignIds.includes(String(row._id)))).toBe(
      true
    );
    expect(switchedAccountPage.page.some((row) => seen.has(String(row._id)))).toBe(false);
  });
});
