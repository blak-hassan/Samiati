// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import type { Id } from '../convex/_generated/dataModel';

const modules = import.meta.glob('../convex/**/*.ts');
const subject = 'correction-owner';
const foreign = 'correction-foreign';
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 1,
};
const save = makeFunctionReference<'mutation'>('changa/corrections:saveCorrectionDraft');
const submit = makeFunctionReference<'mutation'>('changa/corrections:submitCorrection');
const read = makeFunctionReference<'query'>('changa/corrections:getMyCorrection');
const withdraw = makeFunctionReference<'mutation'>('changa/corrections:withdrawMyContribution');

async function correctOnce(
  f: Awaited<ReturnType<typeof fixture>>,
  parentSubmissionId: Id<'changaSubmissions'>,
  revision: number,
  key: string
) {
  const scope = { ...f.scope, parentSubmissionId, expectedRevision: revision };
  await f.owner.mutation(save, {
    ...scope,
    expectedDraftVersion: 0,
    requestKey: `${key}-save`,
    targetText: `Habari ${key}`,
  });
  const args = {
    ...scope,
    expectedDraftVersion: 1,
    requestKey: `${key}-submit`,
    consent,
    consentPolicyVersion: 'changa-pilot-v1',
  };
  return { args, result: await f.owner.mutation(submit, args) };
}
const completeRun = makeFunctionReference<'mutation'>('changa/processing:completeProcessingRun');

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${subject},${foreign}`);
  const t = convexTest(schema, modules);
  const rows = await t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {
      clerkId: subject,
      email: 'correction-owner@example.test',
      name: 'Owner',
      handle: 'correction-owner',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const reviewerId = await ctx.db.insert('users', {
      clerkId: foreign,
      email: 'correction-foreign@example.test',
      name: 'Reviewer',
      handle: 'correction-foreign',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'closed',
      targetSubmissionCount: 1,
      targetValidationCount: 2,
      promptSourceText: 'A greeting',
      createdAt: 1,
    });
    const parentSubmissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'A greeting',
      targetText: 'old text',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
      license: 'internal',
      status: 'needs_fix',
      revision: 1,
      reviewRound: 0,
      submittedAt: Date.now() - 1000,
      updatedAt: 1,
    });
    const claimId = await ctx.db.insert('changaTaskClaims', {
      taskId,
      userId,
      submissionId: parentSubmissionId,
      status: 'submitted',
      claimedAt: 1,
      expiresAt: 2,
    });
    await ctx.db.patch(parentSubmissionId, { taskClaimId: claimId });
    const grantId = await ctx.db.insert('changaConsentRecords', {
      userId,
      submissionId: parentSubmissionId,
      policyVersion: 'changa-pilot-v1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    const voteId = await ctx.db.insert('changaValidationVotes', {
      submissionId: parentSubmissionId,
      validatorId: reviewerId,
      validatorRole: 'peer',
      vote: 'minor_fix',
      comment: 'Please correct the greeting.',
      createdAt: 1,
      sourceRevision: 1,
      reviewRound: 0,
    });
    return { taskId, parentSubmissionId, claimId, grantId, voteId };
  });
  const owner = t.withIdentity({ subject });
  const scope = {
    parentSubmissionId: rows.parentSubmissionId,
    expectedClerkId: subject,
    expectedRevision: 1,
    expectedReviewRound: 0,
  };
  return { t, owner, scope, ...rows };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('root acceptance: immutable Changa correction', () => {
  it.each([
    'completeAsrRun',
    'completeLanguageIdRun',
    'completeModerationRun',
    'completeInlineReviewedRun',
  ])('isolates a late legacy worker callback from the successor: %s', async (name) => {
    const f = await fixture();
    const runId = await f.t.run((ctx) =>
      ctx.db.insert('changaProcessingRuns', {
        submissionId: f.parentSubmissionId,
        processor:
          name === 'completeAsrRun'
            ? 'asr'
            : name === 'completeLanguageIdRun'
              ? 'language_id'
              : 'moderation',
        status: 'queued',
        createdAt: 1,
      })
    );
    const child = await correctOnce(f, f.parentSubmissionId, 1, 'worker');
    const childId = child.result.submissionId as Id<'changaSubmissions'>;
    const before = await f.t.run((ctx) => ctx.db.get(childId));
    await f.t.mutation(makeFunctionReference<'mutation'>(`changa/worker:${name}`), {
      runId,
      ...(name === 'completeAsrRun' ? { text: 'Late hypothesis' } : {}),
      ...(name === 'completeLanguageIdRun' ? { declaredLanguageCode: 'sw' } : {}),
    });
    await f.t.run(async (ctx) => {
      expect(await ctx.db.get(childId)).toEqual(before);
      expect((await ctx.db.get(f.parentSubmissionId))?.status).toBe('withdrawn');
      expect((await ctx.db.get(f.parentSubmissionId))?.targetText).toBe('old text');
      expect((await ctx.db.get(f.grantId))?.revokedAt).toBeDefined();
      expect((await ctx.db.get(runId))?.submissionId).toBe(f.parentSubmissionId);
    });
  });

  it.each(['submit-first', 'withdraw-first'])(
    'keeps withdrawal authoritative when racing submit: %s',
    async (order) => {
      vi.useFakeTimers();
      const f = await fixture();
      await f.owner.mutation(save, {
        ...f.scope,
        expectedDraftVersion: 0,
        requestKey: 'race-save',
        targetText: 'Habari',
      });
      const send = () =>
        f.owner.mutation(submit, {
          ...f.scope,
          expectedDraftVersion: 1,
          requestKey: 'race-submit',
          consent,
          consentPolicyVersion: 'changa-pilot-v1',
        });
      const close = () =>
        f.owner.mutation(withdraw, {
          submissionId: f.parentSubmissionId,
          expectedClerkId: subject,
        });
      const operations = order === 'submit-first' ? [send(), close()] : [close(), send()];
      const outcomes = await Promise.allSettled(operations);
      expect(outcomes[order === 'submit-first' ? 1 : 0].status).toBe('fulfilled');
      await f.t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
      await f.t.run(async (ctx) => {
        const rows = await ctx.db.query('changaSubmissions').collect();
        expect(rows.length).toBeLessThanOrEqual(2);
        expect(
          rows.every((row) => row.status === 'withdrawn' && row.withdrawnAt !== undefined)
        ).toBe(true);
        expect(
          (await ctx.db.query('changaConsentRecords').collect()).every(
            (row) => row.revokedAt !== undefined
          )
        ).toBe(true);
      });
    }
  );

  it.each(['audio', 'private-feedback'])(
    'rechecks task scope at submit after a saved draft: %s',
    async (kind) => {
      const f = await fixture();
      await f.owner.mutation(save, {
        ...f.scope,
        expectedDraftVersion: 0,
        requestKey: 'scope-save',
        targetText: 'Habari',
      });
      await f.t.run((ctx) =>
        ctx.db.patch(
          f.taskId,
          kind === 'audio' ? { promptAudioAssetId: 'legacy-audio' } : { domain: 'ai_correction' }
        )
      );
      await expect(
        f.owner.mutation(submit, {
          ...f.scope,
          expectedDraftVersion: 1,
          requestKey: 'scope-submit',
          consent,
          consentPolicyVersion: 'changa-pilot-v1',
        })
      ).rejects.toThrow();
    }
  );

  it('keeps a valid two-correction history readable, retryable and withdrawable', async () => {
    vi.useFakeTimers();
    const f = await fixture();
    const first = await correctOnce(f, f.parentSubmissionId, 1, 'first');
    const firstId = first.result.submissionId as Id<'changaSubmissions'>;
    await f.t.run((ctx) => ctx.db.patch(firstId, { status: 'needs_fix' }));
    const second = await correctOnce(f, firstId, 2, 'second');
    expect(
      (await f.owner.query(read, { submissionId: f.parentSubmissionId, expectedClerkId: subject }))
        .currentSubmissionId
    ).toBe(second.result.submissionId);
    expect(await f.owner.mutation(submit, first.args)).toEqual(first.result);
    await f.owner.mutation(withdraw, { submissionId: firstId, expectedClerkId: subject });
    await f.t.run(async (ctx) => {
      expect(
        (await ctx.db.get(second.result.submissionId as Id<'changaSubmissions'>))?.status
      ).toBe('withdrawn');
    });
    await f.t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
  });

  it.each(['before-save', 'after-save'])(
    'accepts fresh policy consent when policy changes %s',
    async (when) => {
      const f = await fixture();
      const publish = () =>
        f.t.run(async (ctx) => {
          const parent = (await ctx.db.get(f.parentSubmissionId))!;
          await ctx.db.insert('changaConsentPolicies', {
            policyVersion: 'policy-v2',
            summaryText: 'Current collection terms',
            fullText: 'Current policy text',
            requiredScopes: ['collection_storage'],
            effectiveAt: 2,
            isActive: true,
            createdBy: parent.userId!,
            createdAt: 2,
          });
        });
      if (when === 'before-save') await publish();
      await f.owner.mutation(save, {
        ...f.scope,
        expectedDraftVersion: 0,
        requestKey: 'policy-save',
        targetText: 'Habari',
      });
      if (when === 'after-save') await publish();
      const result = await f.owner.mutation(submit, {
        ...f.scope,
        expectedDraftVersion: 1,
        requestKey: 'policy-submit',
        consent,
        consentPolicyVersion: 'policy-v2',
      });
      await f.t.run(async (ctx) => {
        expect(
          (await ctx.db.get(result.submissionId as Id<'changaSubmissions'>))?.consentPolicyVersion
        ).toBe('policy-v2');
      });
    }
  );

  it.each(['disabled-collection', 'mismatched-version'])(
    'rejects an invalid source grant snapshot: %s',
    async (kind) => {
      const f = await fixture();
      await f.owner.mutation(save, {
        ...f.scope,
        expectedDraftVersion: 0,
        requestKey: 'valid-save',
        targetText: 'Habari',
      });
      await f.t.run((ctx) =>
        ctx.db.patch(
          f.parentSubmissionId,
          kind === 'disabled-collection'
            ? { consent: { ...consent, isGranted: false } }
            : { consentPolicyVersion: 'other-version' }
        )
      );
      await expect(
        f.owner.mutation(submit, {
          ...f.scope,
          expectedDraftVersion: 1,
          requestKey: 'invalid-submit',
          consent,
          consentPolicyVersion: 'changa-pilot-v1',
        })
      ).rejects.toThrow();
    }
  );

  it('uses legacy source revision one while omitting untagged review evidence', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.parentSubmissionId, { revision: undefined });
      await ctx.db.patch(f.voteId, {
        sourceRevision: undefined,
        reviewRound: undefined,
        comment: 'Unversioned note',
      });
    });
    const info = await f.owner.query(read, {
      submissionId: f.parentSubmissionId,
      expectedClerkId: subject,
    });
    expect(info.source.revision).toBe(1);
    expect(info.needsFixExplanation.voteComments).toEqual([]);
    await expect(
      f.owner.mutation(save, {
        ...f.scope,
        expectedDraftVersion: 0,
        requestKey: 'legacy-save',
        targetText: 'Habari',
      })
    ).resolves.toMatchObject({ draftVersion: 1 });
  });

  it('bounds current-round evidence independently from more than 200 historical votes', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const vote = (await ctx.db.get(f.voteId))!;
      await ctx.db.patch(f.parentSubmissionId, { reviewRound: 1 });
      for (let i = 0; i < 201; i++)
        await ctx.db.insert('changaValidationVotes', {
          submissionId: f.parentSubmissionId,
          validatorId: vote.validatorId,
          validatorRole: 'peer',
          vote: 'minor_fix',
          comment: 'Historical note',
          sourceRevision: 1,
          reviewRound: 0,
          createdAt: i,
        });
      await ctx.db.insert('changaValidationVotes', {
        submissionId: f.parentSubmissionId,
        validatorId: vote.validatorId,
        validatorRole: 'peer',
        vote: 'minor_fix',
        comment: 'Current note',
        sourceRevision: 1,
        reviewRound: 1,
        createdAt: 202,
      });
    });
    const info = await f.owner.query(read, {
      submissionId: f.parentSubmissionId,
      expectedClerkId: subject,
    });
    expect(info.needsFixExplanation.voteComments).toEqual(['Current note']);
  });

  it('closes all lineage rights immediately while cleaning at most one source inline', async () => {
    vi.useFakeTimers();
    const f = await fixture();
    const ids = await f.t.run(async (ctx) => {
      const parent = (await ctx.db.get(f.parentSubmissionId))!;
      const child = await ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: parent.userId,
        submissionType: parent.submissionType,
        languageCode: 'sw',
        targetText: 'Habari',
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
        license: 'internal',
        status: 'needs_fix',
        revision: 2,
        reviewRound: 0,
        updatedAt: 2,
        correctionPredecessorId: parent._id,
        correctionRootId: parent._id,
        correctionDepth: 1,
      });
      await ctx.db.patch(parent._id, { correctionSuccessorId: child, correctionCurrentId: child });
      for (const id of [parent._id, child])
        await ctx.db.insert('changaCuratedExamples', {
          sourceSubmissionId: id,
          exampleType: 'parallel_text',
          languageCode: 'sw',
          targetText: 'copy',
          releaseStatus: 'approved',
          createdAt: 1,
        });
      return [parent._id, child];
    });
    await f.owner.mutation(withdraw, {
      submissionId: f.parentSubmissionId,
      expectedClerkId: subject,
    });
    await f.t.run(async (ctx) => {
      for (const id of ids) expect((await ctx.db.get(id))?.status).toBe('withdrawn');
      expect(
        (await ctx.db.query('changaCuratedExamples').collect()).filter(
          (row) => row.releaseStatus === 'retired'
        )
      ).toHaveLength(1);
    });
    await f.t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
    await f.t.run(async (ctx) => {
      expect(
        (await ctx.db.query('changaCuratedExamples').collect()).every(
          (row) => row.releaseStatus === 'retired'
        )
      ).toBe(true);
    });
  });

  it.each(['audio', 'private-feedback'])(
    'blocks unsupported task scope on correction: %s',
    async (kind) => {
      const f = await fixture();
      await f.t.run((ctx) =>
        ctx.db.patch(
          f.taskId,
          kind === 'audio' ? { promptAudioAssetId: 'legacy-audio' } : { domain: 'ai_correction' }
        )
      );
      await expect(
        f.owner.mutation(save, {
          ...f.scope,
          expectedDraftVersion: 0,
          requestKey: 'bad-task-save',
          targetText: 'Habari',
        })
      ).rejects.toThrow();
    }
  );

  it('rejects a malformed submit receipt naming the predecessor rather than its immediate successor', async () => {
    const f = await fixture();
    const first = await correctOnce(f, f.parentSubmissionId, 1, 'receipt');
    await f.t.run(async (ctx) => {
      const ownerId = (await ctx.db.get(f.parentSubmissionId))!.userId!;
      const receipt = (await ctx.db
        .query('changaCorrectionOperations')
        .withIndex('by_owner_key', (q) =>
          q.eq('ownerId', ownerId).eq('requestKey', 'receipt-submit')
        )
        .unique())!;
      await ctx.db.patch(receipt._id, { successorSubmissionId: f.parentSubmissionId });
    });
    await expect(f.owner.mutation(submit, first.args)).rejects.toThrow();
  });

  it('keeps a CAS draft private and retries its full snapshot without editing the parent', async () => {
    const f = await fixture();
    const args = {
      ...f.scope,
      expectedDraftVersion: 0,
      requestKey: 'save-one',
      targetText: 'Habari',
      contextNote: 'private correction note',
      gloss: 'greeting',
      partOfSpeech: 'interjection',
    };
    const first = await f.owner.mutation(save, args);
    expect(first.draftVersion).toBe(1);
    expect(await f.owner.mutation(save, args)).toEqual(first);
    await expect(f.owner.mutation(save, { ...args, requestKey: 'stale' })).rejects.toThrow();
    await expect(f.owner.mutation(save, { ...args, targetText: 'different' })).rejects.toThrow();
    await expect(
      f.t.withIdentity({ subject: foreign }).query(read, {
        submissionId: f.parentSubmissionId,
        expectedClerkId: foreign,
      })
    ).rejects.toThrow();
    const info = await f.owner.query(read, {
      submissionId: f.parentSubmissionId,
      expectedClerkId: subject,
    });
    expect(JSON.stringify(info)).toContain('private correction note');
    expect(JSON.stringify(info)).not.toContain('correction-foreign');
    await f.t.run(async (ctx) => {
      expect((await ctx.db.get(f.parentSubmissionId))?.targetText).toBe('old text');
      expect(await ctx.db.query('changaSubmissions').collect()).toHaveLength(1);
      expect(await ctx.db.query('changaConsentRecords').collect()).toHaveLength(1);
      expect(await ctx.db.query('changaProcessingRuns').collect()).toHaveLength(0);
      expect(await ctx.db.query('changaTaskClaims').collect()).toHaveLength(1);
    });
  });

  it('creates one fresh-consent successor on a closed full task and leaves old evidence on the predecessor', async () => {
    const f = await fixture();
    vi.stubEnv('SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY', 'true');
    await f.owner.mutation(save, {
      ...f.scope,
      expectedDraftVersion: 0,
      requestKey: 'save-before-submit',
      targetText: 'Habari',
    });
    const args = {
      ...f.scope,
      expectedDraftVersion: 1,
      requestKey: 'submit-once',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    };
    for (const scope of ['allowTraining', 'allowResearch', 'allowPublicAttribution'] as const) {
      await expect(f.owner.mutation(submit, {
        ...args,
        consent: { ...args.consent, [scope]: true },
      })).rejects.toThrow('This pilot accepts private review consent only.');
    }
    const first = await f.owner.mutation(submit, args);
    expect(first.submissionId).not.toBe(f.parentSubmissionId);
    expect(await f.owner.mutation(submit, args)).toEqual(first);
    await expect(
      f.owner.mutation(submit, { ...args, requestKey: 'second-child' })
    ).rejects.toThrow();
    await f.t.run(async (ctx) => {
      const parent = await ctx.db.get(f.parentSubmissionId);
      const successor = await ctx.db.get(first.submissionId as Id<'changaSubmissions'>);
      expect(parent?.status).toBe('withdrawn');
      expect(parent?.withdrawnAt).toBeDefined();
      expect(parent?.targetText).toBe('old text');
      expect(successor).toMatchObject({
        targetText: 'Habari',
        revision: 2,
        reviewRound: 0,
        taskClaimId: f.claimId,
        consent: { allowTraining: false },
      });
      expect((await ctx.db.get(f.claimId))?.submissionId).toBe(first.submissionId);
      expect(await ctx.db.query('changaTaskClaims').collect()).toHaveLength(1);
      expect(await ctx.db.query('changaSubmissions').collect()).toHaveLength(2);
      expect((await ctx.db.get(f.grantId))?.revokedAt).toBeDefined();
      const grants = await ctx.db.query('changaConsentRecords').collect();
      expect(grants.filter((row) => row.submissionId === first.submissionId)).toHaveLength(1);
      expect((await ctx.db.get(f.voteId))?.submissionId).toBe(f.parentSubmissionId);
      expect(await ctx.db.query('changaValidationVotes').collect()).toHaveLength(1);
      const runs = await ctx.db.query('changaProcessingRuns').collect();
      expect(runs.length).toBeGreaterThan(0);
      expect(runs.every((row) => row.submissionId === first.submissionId)).toBe(true);
    });
  });

  it('withdraws the owned current lineage from an old ID while all intake and cohort controls are off', async () => {
    const f = await fixture();
    await f.owner.mutation(save, {
      ...f.scope,
      expectedDraftVersion: 0,
      requestKey: 'save-to-withdraw',
      targetText: 'Habari',
    });
    const child = await f.owner.mutation(submit, {
      ...f.scope,
      expectedDraftVersion: 1,
      requestKey: 'submit-to-withdraw',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    });
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', '');
    const args = { submissionId: f.parentSubmissionId, expectedClerkId: subject };
    await Promise.all([f.owner.mutation(withdraw, args), f.owner.mutation(withdraw, args)]);
    await f.t.run(async (ctx) => {
      expect((await ctx.db.get(child.submissionId as Id<'changaSubmissions'>))?.status).toBe(
        'withdrawn'
      );
      const grants = await ctx.db.query('changaConsentRecords').collect();
      expect(grants.every((row) => row.revokedAt !== undefined)).toBe(true);
    });
  });

  it('rejects foreign writers, stale revisions and conflicting save keys', async () => {
    const f = await fixture();
    const args = {
      ...f.scope,
      expectedDraftVersion: 0,
      requestKey: 'bound-save',
      targetText: 'Habari',
    };
    await expect(
      f.t.withIdentity({ subject: foreign }).mutation(save, { ...args, expectedClerkId: foreign })
    ).rejects.toThrow();
    await expect(f.owner.mutation(save, { ...args, expectedRevision: 2 })).rejects.toThrow();
    await expect(f.owner.mutation(save, { ...args, expectedReviewRound: 1 })).rejects.toThrow();
    const firstReceipt = await f.owner.mutation(save, args);
    await f.owner.mutation(save, {
      ...f.scope,
      expectedDraftVersion: 1,
      requestKey: 'bound-save-next',
      targetText: 'Jambo',
    });
    expect(await f.owner.mutation(save, args)).toEqual(firstReceipt);
    await expect(f.owner.mutation(save, { ...args, targetText: 'Salama' })).rejects.toThrow();
  });

  it('rejects guest identities and preserves a zero withdrawal timestamp', async () => {
    const f = await fixture();
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${subject},${foreign},correction-guest`);
    await f.t.run(async (ctx) => {
      await ctx.db.insert('users', {
        clerkId: 'correction-guest',
        email: 'guest@example.test',
        name: 'Guest',
        handle: 'guest',
        avatar: '',
        isGuest: true,
        role: 'guest',
      });
      await ctx.db.patch(f.parentSubmissionId, { withdrawnAt: 0 });
    });
    await expect(
      f.t.withIdentity({ subject: 'correction-guest' }).mutation(save, {
        ...f.scope,
        expectedDraftVersion: 0,
        requestKey: 'guest-save',
        targetText: 'Habari',
      })
    ).rejects.toThrow();
    await f.owner.mutation(withdraw, {
      submissionId: f.parentSubmissionId,
      expectedClerkId: subject,
    });
    await f.t.run(async (ctx) => {
      expect((await ctx.db.get(f.parentSubmissionId))?.withdrawnAt).toBe(0);
    });
  });

  it('requires policy configured scopes and ignores a late completion for a withdrawn predecessor', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      await ctx.db.insert('changaConsentPolicies', {
        policyVersion: 'training-required',
        effectiveAt: Date.now(),
        summaryText: 'test',
        fullText: 'test',
        requiredScopes: ['collection_storage', 'training'],
        isActive: true,
        createdBy: (await ctx.db
          .query('users')
          .withIndex('by_clerkId', (q) => q.eq('clerkId', subject))
          .unique())!._id,
        createdAt: Date.now(),
      });
      await ctx.db.patch(f.parentSubmissionId, { consentPolicyVersion: 'training-required' });
      await ctx.db.patch(f.grantId, { policyVersion: 'training-required' });
    });
    await f.owner.mutation(save, {
      ...f.scope,
      expectedDraftVersion: 0,
      requestKey: 'training-save',
      targetText: 'Habari',
    });
    const submitArgs = {
      ...f.scope,
      expectedDraftVersion: 1,
      requestKey: 'training-submit',
      consent: { ...consent, grantedAt: Date.now() },
      consentPolicyVersion: 'training-required',
    };
    await expect(f.owner.mutation(submit, submitArgs)).rejects.toThrow();

    const ordinary = await fixture();
    await ordinary.t.run(async (ctx) => {
      await ctx.db.insert('changaProcessingRuns', {
        submissionId: ordinary.parentSubmissionId,
        processor: 'moderation',
        status: 'queued',
        createdAt: 1,
      });
    });
    await ordinary.owner.mutation(save, {
      ...ordinary.scope,
      expectedDraftVersion: 0,
      requestKey: 'late-save',
      targetText: 'Habari',
    });
    const child = await ordinary.owner.mutation(submit, {
      ...ordinary.scope,
      expectedDraftVersion: 1,
      requestKey: 'late-submit',
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    });
    const oldRuns = await ordinary.t.run((ctx) =>
      ctx.db
        .query('changaProcessingRuns')
        .withIndex('by_submission', (q) => q.eq('submissionId', ordinary.parentSubmissionId))
        .collect()
    );
    expect(oldRuns).toHaveLength(1);
    await ordinary.t.mutation(completeRun, { runId: oldRuns[0]._id, result: { late: true } });
    await ordinary.t.run(async (ctx) => {
      expect((await ctx.db.get(ordinary.parentSubmissionId))?.status).toBe('withdrawn');
      expect((await ctx.db.get(child.submissionId as Id<'changaSubmissions'>))?.targetText).toBe(
        'Habari'
      );
      expect((await ctx.db.get(oldRuns[0]._id))?.result).not.toMatchObject({ late: true });
    });
  });

  it('serializes competing submit keys to one successor', async () => {
    const f = await fixture();
    await f.owner.mutation(save, {
      ...f.scope,
      expectedDraftVersion: 0,
      requestKey: 'race-save',
      targetText: 'Habari',
    });
    const base = {
      ...f.scope,
      expectedDraftVersion: 1,
      consent,
      consentPolicyVersion: 'changa-pilot-v1',
    };
    const results = await Promise.allSettled([
      f.owner.mutation(submit, { ...base, requestKey: 'race-submit-a' }),
      f.owner.mutation(submit, { ...base, requestKey: 'race-submit-b' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    await f.t.run(async (ctx) => {
      expect(await ctx.db.query('changaSubmissions').collect()).toHaveLength(2);
    });
  });

  it('continues bounded cleanup across more than 50 copies and memberships', async () => {
    vi.useFakeTimers();
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const releaseId = await ctx.db.insert('changaDatasetReleases', {
        name: 'test',
        version: 'v1',
        exampleCount: 103,
        createdAt: 1,
        createdBy: (await ctx.db
          .query('users')
          .withIndex('by_clerkId', (q) => q.eq('clerkId', subject))
          .unique())!._id,
      });
      let firstExampleId: Id<'changaCuratedExamples'> | undefined;
      for (let index = 0; index < 52; index++) {
        const exampleId = await ctx.db.insert('changaCuratedExamples', {
          sourceSubmissionId: f.parentSubmissionId,
          exampleType: 'parallel_text',
          languageCode: 'sw',
          targetText: 'copy',
          releaseStatus: 'exported',
          datasetReleaseId: releaseId,
          createdAt: index,
        });
        firstExampleId ??= exampleId;
        await ctx.db.insert('changaReleaseMembers', {
          releaseId,
          exampleId,
          split: 'dev',
          addedAt: index,
        });
      }
      for (let index = 0; index < 51; index++) {
        await ctx.db.insert('changaReleaseMembers', {
          releaseId,
          exampleId: firstExampleId!,
          split: 'dev',
          addedAt: 100 + index,
        });
      }
    });
    await f.owner.mutation(withdraw, {
      submissionId: f.parentSubmissionId,
      expectedClerkId: subject,
    });
    for (let index = 0; index < 5; index++) {
      await f.t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
    }
    await f.t.run(async (ctx) => {
      const copies = await ctx.db
        .query('changaCuratedExamples')
        .withIndex('by_sourceSubmission', (q) => q.eq('sourceSubmissionId', f.parentSubmissionId))
        .collect();
      expect(copies).toHaveLength(52);
      expect(copies.every((copy) => copy.releaseStatus === 'retired')).toBe(true);
      expect(await ctx.db.query('changaReleaseMembers').collect()).toHaveLength(0);
    });
  });

  it.each([50, 51])('enforces the exact 50-correction lineage bound at %i', async (limit) => {
    vi.useFakeTimers();
    const f = await fixture();
    await f.t.run(async (ctx) => {
      let predecessorId = f.parentSubmissionId;
      let depth = 0;
      for (let index = 1; index <= limit; index++) {
        const predecessor = await ctx.db.get(predecessorId);
        const successorId = await ctx.db.insert('changaSubmissions', {
          taskId: f.taskId,
          userId: predecessor!.userId,
          submissionType: predecessor!.submissionType,
          languageCode: predecessor!.languageCode,
          sourceText: predecessor!.sourceText,
          targetText: `child-${index}`,
          consent,
          consentPolicyVersion: 'changa-pilot-v1',
          license: 'internal',
          status: 'submitted',
          revision: (predecessor!.revision ?? 0) + 1,
          reviewRound: 0,
          updatedAt: index,
          correctionPredecessorId: predecessorId,
          correctionRootId: f.parentSubmissionId,
          correctionDepth: index,
        });
        await ctx.db.patch(predecessorId, { correctionSuccessorId: successorId });
        predecessorId = successorId;
        depth = index;
      }
      await ctx.db.patch(f.parentSubmissionId, { correctionCurrentId: predecessorId });
      expect(depth).toBe(limit);
    });
    const args = { submissionId: f.parentSubmissionId, expectedClerkId: subject };
    if (limit === 51) await expect(f.owner.mutation(withdraw, args)).rejects.toThrow();
    else {
      expect((await f.owner.query(read, args)).source.revision).toBe(51);
      await f.owner.mutation(withdraw, args);
      await f.t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
      await f.t.run(async (ctx) => {
        const rows = await ctx.db.query('changaSubmissions').collect();
        expect(rows).toHaveLength(51);
        expect(rows.every((row) => row.status === 'withdrawn')).toBe(true);
      });
    }
  });
});
