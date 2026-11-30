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
const claimTask = makeFunctionReference<'mutation', { taskId: string }>('changa/tasks:claimTask');
const getMyTaskDraft = makeFunctionReference<'query', { taskId: string; expectedClerkId: string }>(
  'changa/submissions:getMyTaskDraft'
);
const saveTaskDraft = makeFunctionReference<
  'mutation',
  {
    claimId: string;
    expectedClerkId: string;
    expectedDraftVersion: number;
    requestKey: string;
    targetText: string;
    contextNote?: string;
    gloss?: string;
    partOfSpeech?: string;
  }
>('changa/submissions:saveTaskDraft');
const submitSubmission = makeFunctionReference<
  'mutation',
  {
    submissionId: string;
    targetText?: string;
    expectedDraftVersion?: number;
    submitRequestKey?: string;
    consent?: {
      isGranted: boolean;
      allowTraining: boolean;
      allowResearch: boolean;
      allowPublicAttribution: boolean;
      grantedAt: number;
    };
    consentPolicyVersion?: string;
  }
>('changa/submissions:submitSubmission');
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

const subject = 'pilot-owner';
const foreignSubject = 'pilot-foreign';
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 10,
};

function configure() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${subject},${foreignSubject}`);
}

async function seed(
  t: ReturnType<typeof convexTest>,
  options: { taskStatus?: 'open' | 'paused' | 'full' | 'closed' } = {}
) {
  return t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {
      clerkId: subject,
      email: 'owner@example.test',
      name: 'Owner',
      handle: 'owner',
      avatar: '',
      role: 'member',
      isGuest: false,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: options.taskStatus ?? 'open',
      targetSubmissionCount: 2,
      targetValidationCount: 0,
      createdAt: 1,
      promptSourceText: 'server prompt',
    });
    return { userId, taskId };
  });
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa private text drafts', () => {
  it('saves complete snapshots with CAS and a bounded latest-request retry receipt', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId } = await seed(t);
    const claim = await t.withIdentity({ subject }).mutation(claimTask, { taskId });
    expect(
      await t.withIdentity({ subject }).query(getMyTaskDraft, { taskId, expectedClerkId: subject })
    ).toBeNull();
    const firstArgs = {
      claimId: claim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-a',
      targetText: 'habari njema',
      contextNote: 'morning greeting',
      gloss: 'good news',
      partOfSpeech: 'phrase',
    };
    const first = await t.withIdentity({ subject }).mutation(saveTaskDraft, firstArgs);
    expect(first).toMatchObject({ draftVersion: 1 });
    expect(await t.withIdentity({ subject }).mutation(saveTaskDraft, firstArgs)).toEqual(first);
    await expect(
      t
        .withIdentity({ subject })
        .mutation(saveTaskDraft, { ...firstArgs, targetText: 'changed payload' })
    ).rejects.toThrow('different content');

    const secondSave = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      ...firstArgs,
      expectedDraftVersion: 1,
      requestKey: 'draft-b',
      contextNote: 'edited context',
    });
    expect(secondSave.draftVersion).toBe(2);
    await expect(t.withIdentity({ subject }).mutation(saveTaskDraft, firstArgs)).rejects.toThrow(
      'changed elsewhere'
    );

    const draft = await t
      .withIdentity({ subject })
      .query(getMyTaskDraft, { taskId, expectedClerkId: subject });
    expect(draft).toMatchObject({
      submissionId: first.submissionId,
      taskId,
      claimId: claim.claimId,
      targetText: 'habari njema',
      contextNote: 'edited context',
      gloss: 'good news',
      partOfSpeech: 'phrase',
      draftVersion: 2,
    });
    expect(draft).not.toHaveProperty('consent');
    const stored = await t.run(
      async (ctx) =>
        (await ctx.db.get(first.submissionId as never)) as Doc<'changaSubmissions'> | null
    );
    expect(stored?.consent).toMatchObject({
      isGranted: false,
      allowTraining: false,
      allowResearch: false,
    });
    expect(await t.run((ctx) => ctx.db.query('changaConsentRecords').collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query('changaProcessingRuns').collect())).toEqual([]);
  });

  it('requires current explicit consent to submit a grantless draft and runs submission processing once', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId } = await seed(t);
    const claim = await t.withIdentity({ subject }).mutation(claimTask, { taskId });
    const draft = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-first',
      targetText: 'habari njema',
    });
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: draft.submissionId,
        expectedDraftVersion: 1,
      })
    ).rejects.toThrow('Current explicit consent is required');
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: draft.submissionId,
        expectedDraftVersion: 1,
        consent: { ...consent, isGranted: false },
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Explicit consent is required');

    const submitted = await t.withIdentity({ subject }).mutation(submitSubmission, {
      submissionId: draft.submissionId,
      expectedDraftVersion: 1,
      submitRequestKey: 'submit-a',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    });
    expect(submitted).toBe(draft.submissionId);
    await t.withIdentity({ subject }).mutation(submitSubmission, {
      submissionId: draft.submissionId,
      expectedDraftVersion: 1,
      submitRequestKey: 'submit-a',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    });
    expect(await t.run((ctx) => ctx.db.query('changaConsentRecords').collect())).toHaveLength(1);
    const runs = await t.run((ctx) => ctx.db.query('changaProcessingRuns').collect());
    expect(runs).toHaveLength(4);
    expect(new Set(runs.map((run) => run.processor)).size).toBe(4);
    expect(
      (
        await t.run(
          async (ctx) =>
            (await ctx.db.get(claim.claimId as never)) as Doc<'changaTaskClaims'> | null
        )
      )?.status
    ).toBe('submitted');
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: draft.submissionId,
        targetText: 'different content',
        expectedDraftVersion: 1,
        submitRequestKey: 'submit-a',
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('different content');
    expect(await t.run((ctx) => ctx.db.query('changaProcessingRuns').collect())).toHaveLength(4);
  });

  it('preserves owner text across an expired lease and a later closed task', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId } = await seed(t);
    const claim = await t.withIdentity({ subject }).mutation(claimTask, { taskId });
    const draft = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'before-expiry',
      targetText: 'saved answer',
    });
    await t.run((ctx) => ctx.db.patch(claim.claimId as never, { expiresAt: 0 }));
    expect(
      await t.withIdentity({ subject }).query(getMyTaskDraft, { taskId, expectedClerkId: subject })
    ).toMatchObject({
      submissionId: draft.submissionId,
      targetText: 'saved answer',
      draftVersion: 1,
    });
    const edited = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 1,
      requestKey: 'after-expiry',
      targetText: 'saved answer with edit',
    });
    expect(edited.draftVersion).toBe(2);
    await t.run((ctx) => ctx.db.patch(taskId as never, { status: 'closed' }));
    expect(
      await t.withIdentity({ subject }).query(getMyTaskDraft, { taskId, expectedClerkId: subject })
    ).toMatchObject({
      submissionId: draft.submissionId,
      targetText: 'saved answer with edit',
      draftVersion: 2,
    });
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: draft.submissionId,
        targetText: 'saved answer with edit',
        expectedDraftVersion: 2,
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('This task is no longer available');
  });

  it('treats withdrawnAt zero as authoritative and rejects oversize snapshots and identity assertion mismatches', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId, userId } = await seed(t);
    const claim = await t.withIdentity({ subject }).mutation(claimTask, { taskId });
    await t.run((ctx) =>
      ctx.db.insert('users', {
        clerkId: foreignSubject,
        email: 'foreign@example.test',
        name: 'Foreign',
        handle: 'foreign',
        avatar: '',
        role: 'member',
        isGuest: false,
      })
    );
    await expect(
      t.withIdentity({ subject }).mutation(saveTaskDraft, {
        claimId: claim.claimId,
        expectedClerkId: 'someone-else',
        expectedDraftVersion: 0,
        requestKey: 'bad-identity',
        targetText: 'answer',
      })
    ).rejects.toThrow('Changa pilot access denied');
    await expect(
      t.withIdentity({ subject: foreignSubject }).mutation(saveTaskDraft, {
        claimId: claim.claimId,
        expectedClerkId: foreignSubject,
        expectedDraftVersion: 0,
        requestKey: 'foreign-claim',
        targetText: 'answer',
      })
    ).rejects.toThrow('Task claim not found');
    const draft = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-first',
      targetText: 'answer',
    });
    await expect(
      t.withIdentity({ subject }).mutation(saveTaskDraft, {
        claimId: claim.claimId,
        expectedClerkId: subject,
        expectedDraftVersion: 1,
        requestKey: 'too-long',
        targetText: 'x'.repeat(5001),
      })
    ).rejects.toThrow('5000 characters or fewer');
    await t.run((ctx) => ctx.db.patch(draft.submissionId as never, { withdrawnAt: 0 }));
    await expect(
      t.withIdentity({ subject }).mutation(saveTaskDraft, {
        claimId: claim.claimId,
        expectedClerkId: subject,
        expectedDraftVersion: 1,
        requestKey: 'after-withdrawal',
        targetText: 'answer',
      })
    ).rejects.toThrow('Withdrawn drafts cannot be reopened');
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: draft.submissionId,
        targetText: 'answer',
        expectedDraftVersion: 1,
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Withdrawn drafts cannot be submitted');
    expect(userId).toBeTruthy();
  });

  it('fails closed for stale explicit consent and revoked or ambiguous legacy grants', async () => {
    configure();
    const stale = convexTest(schema, modules);
    const staleSeed = await seed(stale);
    const staleClaim = await stale
      .withIdentity({ subject })
      .mutation(claimTask, { taskId: staleSeed.taskId });
    const staleDraft = await stale.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: staleClaim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-stale',
      targetText: 'answer',
    });
    await expect(
      stale.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: staleDraft.submissionId,
        consent,
        consentPolicyVersion: 'old-policy',
      })
    ).rejects.toThrow('latest consent policy');

    const revoked = convexTest(schema, modules);
    const revokedSeed = await seed(revoked);
    const revokedClaim = await revoked
      .withIdentity({ subject })
      .mutation(claimTask, { taskId: revokedSeed.taskId });
    const revokedDraft = await revoked.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: revokedClaim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-revoked',
      targetText: 'answer',
    });
    await revoked.run(async (ctx) => {
      const user = await ctx.db.query('users').first();
      await ctx.db.patch(revokedDraft.submissionId as never, {
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      });
      const recordId = await ctx.db.insert('changaConsentRecords', {
        userId: user!._id,
        submissionId: revokedDraft.submissionId as never,
        policyVersion: 'changa-pilot-v1',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 10,
      });
      const record = await ctx.db.get(recordId);
      await ctx.db.patch(record!._id, { revokedAt: 15 });
    });
    await expect(
      revoked.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: revokedDraft.submissionId,
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Revoked consent');

    const ambiguous = convexTest(schema, modules);
    const ambiguousSeed = await seed(ambiguous);
    const ambiguousClaim = await ambiguous
      .withIdentity({ subject })
      .mutation(claimTask, { taskId: ambiguousSeed.taskId });
    const ambiguousDraft = await ambiguous.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: ambiguousClaim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-ambiguous',
      targetText: 'answer',
    });
    await ambiguous.run(async (ctx) => {
      const user = await ctx.db.query('users').first();
      await ctx.db.patch(ambiguousDraft.submissionId as never, {
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      });
      for (const grantedAt of [10, 20])
        await ctx.db.insert('changaConsentRecords', {
          userId: user!._id,
          submissionId: ambiguousDraft.submissionId as never,
          policyVersion: 'changa-pilot-v1',
          scopes: ['collection_storage'],
          attributionPreference: 'private',
          grantedAt,
        });
    });
    await expect(
      ambiguous.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: ambiguousDraft.submissionId,
        targetText: 'answer',
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Consent history is ambiguous');
  });

  it('binds start and submit request keys to one owner operation and target', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId: firstTask } = await seed(t);
    const secondTask = await t.run((ctx) =>
      ctx.db.insert('changaTasks', {
        taskType: 'phrase_translation',
        languageCode: 'sw',
        priority: 'normal',
        status: 'open',
        targetSubmissionCount: 2,
        targetValidationCount: 0,
        createdAt: 2,
      })
    );
    const firstClaim = await t.withIdentity({ subject }).mutation(claimTask, { taskId: firstTask });
    const secondClaim = await t
      .withIdentity({ subject })
      .mutation(claimTask, { taskId: secondTask });
    const trainingConsent = { ...consent, allowTraining: true };
    const firstSubmission = await t.withIdentity({ subject }).mutation(startClaimedSubmission, {
      claimId: firstClaim.claimId,
      consent: trainingConsent,
      consentPolicyVersion: 'changa-pilot-v1',
      startRequestKey: 'start-shared',
    });
    await expect(
      t.withIdentity({ subject }).mutation(startClaimedSubmission, {
        claimId: secondClaim.claimId,
        consent: trainingConsent,
        consentPolicyVersion: 'changa-pilot-v1',
        startRequestKey: 'start-shared',
      })
    ).rejects.toThrow('another target');
    await t.withIdentity({ subject }).mutation(submitSubmission, {
      submissionId: firstSubmission as string,
      targetText: 'first answer',
      submitRequestKey: 'submit-shared',
    });

    const secondDraft = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: secondClaim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-second',
      targetText: 'second answer',
    });
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: secondDraft.submissionId,
        targetText: 'second answer',
        submitRequestKey: 'submit-shared',
        expectedDraftVersion: 1,
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('another target');
  });

  it('recovers expired legacy start leases only when scope and capacity are still available', async () => {
    configure();
    const available = convexTest(schema, modules);
    const availableSeed = await seed(available);
    const availableClaim = await available
      .withIdentity({ subject })
      .mutation(claimTask, { taskId: availableSeed.taskId });
    await available.run((ctx) => ctx.db.patch(availableClaim.claimId as never, { expiresAt: 0 }));
    const recovered = await available.withIdentity({ subject }).mutation(startClaimedSubmission, {
      claimId: availableClaim.claimId,
      consent: { ...consent, allowTraining: true },
      consentPolicyVersion: 'changa-pilot-v1',
      startRequestKey: 'legacy-recovery',
    });
    expect(await available.run((ctx) => ctx.db.get(availableClaim.claimId as never))).toMatchObject(
      {
        status: 'active',
      }
    );
    expect(await available.run((ctx) => ctx.db.get(recovered as never))).toMatchObject({
      status: 'draft',
      taskClaimId: availableClaim.claimId,
    });

    const occupied = convexTest(schema, modules);
    const occupiedSeed = await seed(occupied);
    const occupiedClaim = await occupied
      .withIdentity({ subject })
      .mutation(claimTask, { taskId: occupiedSeed.taskId });
    await occupied.run((ctx) =>
      ctx.db.patch(occupiedSeed.taskId as never, { targetSubmissionCount: 1 })
    );
    await occupied.run((ctx) => ctx.db.patch(occupiedClaim.claimId as never, { expiresAt: 0 }));
    await occupied.run(async (ctx) => {
      await ctx.db.insert('users', {
        clerkId: foreignSubject,
        email: 'foreign@example.test',
        name: 'Foreign',
        handle: 'foreign',
        avatar: '',
        role: 'member',
        isGuest: false,
      });
    });
    const foreignClaim = await occupied
      .withIdentity({ subject: foreignSubject })
      .mutation(claimTask, {
        taskId: occupiedSeed.taskId,
      });
    expect(foreignClaim.claimId).toBeTruthy();
    await expect(
      occupied.withIdentity({ subject }).mutation(startClaimedSubmission, {
        claimId: occupiedClaim.claimId,
        consent: { ...consent, allowTraining: true },
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('capacity');
    expect(await occupied.run((ctx) => ctx.db.query('changaSubmissions').collect())).toHaveLength(
      0
    );
  });

  it('does not let legacy start choose or duplicate an unlinked historical draft', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId, userId } = await seed(t);
    const claim = await t.withIdentity({ subject }).mutation(claimTask, { taskId });
    await t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId,
        userId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        targetText: 'legacy unsent text',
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
    await expect(
      t.withIdentity({ subject }).mutation(startClaimedSubmission, {
        claimId: claim.claimId,
        consent: { ...consent, allowTraining: true },
        consentPolicyVersion: 'changa-pilot-v1',
        startRequestKey: 'legacy-unlinked',
      })
    ).rejects.toThrow('link is missing or ambiguous');
    expect(await t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toHaveLength(1);
  });

  it('never reopens a released claim through claim, legacy start, or direct submit', async () => {
    configure();
    const t = convexTest(schema, modules);
    const { taskId } = await seed(t);
    const claim = await t.withIdentity({ subject }).mutation(claimTask, { taskId });
    const draft = await t.withIdentity({ subject }).mutation(saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: subject,
      expectedDraftVersion: 0,
      requestKey: 'draft-before-release',
      targetText: 'private answer',
    });
    await t.run((ctx) => ctx.db.patch(claim.claimId as never, { status: 'released' }));
    await expect(t.withIdentity({ subject }).mutation(claimTask, { taskId })).rejects.toThrow(
      'Released claims cannot be reopened'
    );
    await expect(
      t.withIdentity({ subject }).mutation(startClaimedSubmission, {
        claimId: claim.claimId,
        consent: { ...consent, allowTraining: true },
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Released claims cannot be reopened');
    await expect(
      t.withIdentity({ subject }).mutation(submitSubmission, {
        submissionId: draft.submissionId,
        expectedDraftVersion: 1,
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      })
    ).rejects.toThrow('Released claims cannot be reopened');
    expect(await t.run((ctx) => ctx.db.get(claim.claimId as never))).toMatchObject({
      status: 'released',
    });
    expect(await t.run((ctx) => ctx.db.get(draft.submissionId as never))).toMatchObject({
      status: 'draft',
      targetText: 'private answer',
    });
  });
});
