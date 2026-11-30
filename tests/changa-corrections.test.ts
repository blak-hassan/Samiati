// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';
import type { Id } from '../convex/_generated/dataModel';

const modules = import.meta.glob('../convex/**/*.ts');
const ownerSubject = 'correction-suite-owner';
const reviewerSubject = 'correction-suite-reviewer';
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 1,
};
const read = makeFunctionReference<'query'>('changa/corrections:getMyCorrection');
const save = makeFunctionReference<'mutation'>('changa/corrections:saveCorrectionDraft');

async function setup() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${ownerSubject},${reviewerSubject}`);
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert('users', {
      clerkId: ownerSubject,
      email: 'owner@example.test',
      name: 'Owner',
      handle: 'correction-suite-owner',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const reviewerId = await ctx.db.insert('users', {
      clerkId: reviewerSubject,
      email: 'reviewer@example.test',
      name: 'Reviewer Private Name',
      handle: 'reviewer-private-handle',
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
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: ownerId,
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
    await ctx.db.insert('changaTaskClaims', {
      taskId,
      userId: ownerId,
      submissionId,
      status: 'submitted',
      claimedAt: 1,
      expiresAt: 2,
    });
    await ctx.db.insert('changaConsentRecords', {
      userId: ownerId,
      submissionId,
      policyVersion: 'changa-pilot-v1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    return { ownerId, reviewerId, taskId, submissionId };
  });
  return { t, owner: t.withIdentity({ subject: ownerSubject }), ...ids };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('registered Changa correction handlers', () => {
  it('includes versioned current-round feedback without exposing reviewer identity', async () => {
    const f = await setup();
    await f.t.run(async (ctx) => {
      await ctx.db.insert('changaValidationVotes', {
        submissionId: f.submissionId,
        validatorId: f.reviewerId,
        validatorRole: 'peer',
        vote: 'minor_fix',
        comment: 'Please use a natural greeting.',
        createdAt: 2,
        sourceRevision: 1,
        reviewRound: 0,
      });
    });
    const result = await f.owner.query(read, {
      submissionId: f.submissionId,
      expectedClerkId: ownerSubject,
    });
    expect(result.needsFixExplanation).toMatchObject({
      voteComments: ['Please use a natural greeting.'],
      automatedPeerNeedsFixMayHaveNoDecisionReason: true,
    });
    expect(JSON.stringify(result)).not.toContain(reviewerSubject);
    expect(JSON.stringify(result)).not.toContain('reviewer-private-handle');
  });

  it('rejects a branched lineage instead of guessing which successor is current', async () => {
    const f = await setup();
    await f.t.run(async (ctx) => {
      const root = await ctx.db.get(f.submissionId);
      const children: Id<'changaSubmissions'>[] = [];
      for (let index = 1; index <= 2; index++) {
        children.push(
          await ctx.db.insert('changaSubmissions', {
            taskId: f.taskId,
            userId: f.ownerId,
            submissionType: 'phrase_translation',
            languageCode: 'sw',
            sourceText: root?.sourceText,
            targetText: `branch-${index}`,
            consent,
            consentPolicyVersion: 'changa-pilot-v1',
            license: 'internal',
            status: 'submitted',
            revision: 2,
            reviewRound: 0,
            updatedAt: index,
            correctionPredecessorId: f.submissionId,
            correctionRootId: f.submissionId,
            correctionDepth: 1,
          })
        );
      }
      await ctx.db.patch(f.submissionId, {
        correctionSuccessorId: children[0],
        correctionCurrentId: children[0],
      });
    });
    await expect(
      f.owner.query(read, { submissionId: f.submissionId, expectedClerkId: ownerSubject })
    ).rejects.toThrow();
  });

  it('denies correction writes outside cohort, supported language, or open controls', async () => {
    const f = await setup();
    const args = {
      parentSubmissionId: f.submissionId,
      expectedClerkId: ownerSubject,
      expectedRevision: 1,
      expectedReviewRound: 0,
      expectedDraftVersion: 0,
      requestKey: 'access-check',
      targetText: 'Habari',
    };
    await expect(
      f.t.withIdentity({ subject: 'outside-cohort' }).mutation(save, {
        ...args,
        expectedClerkId: 'outside-cohort',
      })
    ).rejects.toThrow();
    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.taskId, { languageCode: 'fr' });
    });
    await expect(f.owner.mutation(save, args)).rejects.toThrow();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    await expect(f.owner.mutation(save, args)).rejects.toThrow();
  });
});
