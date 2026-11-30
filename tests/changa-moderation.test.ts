// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'owner,mod,peer');
  const t = convexTest(schema, modules);
  const data = await t.run(async (ctx) => {
    const owner = await ctx.db.insert('users', {
      clerkId: 'owner',
      email: 'owner@test.dev',
      name: 'Owner',
      handle: 'owner',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const mod = await ctx.db.insert('users', {
      clerkId: 'mod',
      email: 'mod@test.dev',
      name: 'Mod',
      handle: 'mod',
      avatar: '',
      isGuest: false,
      role: 'admin',
    });
    const peer = await ctx.db.insert('users', {
      clerkId: 'peer',
      email: 'peer@test.dev',
      name: 'Peer',
      handle: 'peer',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const outsider = await ctx.db.insert('users', {
      clerkId: 'outsider',
      email: 'out@test.dev',
      name: 'Out',
      handle: 'out',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    await ctx.db.insert('changaRoleGrants', {
      userId: mod,
      languageCode: 'sw',
      role: 'language_moderator',
      status: 'active',
      grantedBy: owner,
      grantedAt: 1,
    });
    await ctx.db.insert('changaRoleGrants', {
      userId: peer,
      languageCode: 'sw',
      role: 'community_reviewer',
      status: 'active',
      grantedBy: owner,
      grantedAt: 1,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      status: 'open',
      priority: 'normal',
      targetSubmissionCount: 1,
      targetValidationCount: 2,
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: owner,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'Hello',
      targetText: 'Habari',
      consent: {
        isGranted: true,
        allowTraining: false,
        allowResearch: false,
        allowPublicAttribution: false,
        grantedAt: 1,
      },
      consentPolicyVersion: 'policy-1',
      license: 'internal',
      status: 'submitted',
      revision: 1,
      submittedAt: 1,
      updatedAt: 1,
      qualityFlags: ['low_audio_quality'],
    });
    await ctx.db.insert('changaConsentRecords', {
      userId: owner,
      submissionId,
      policyVersion: 'policy-1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    const runId = await ctx.db.insert('changaProcessingRuns', {
      submissionId,
      processor: 'moderation',
      status: 'failed',
      error: 'manual_review',
      createdAt: 1,
      completedAt: 2,
    });
    const storageId = await ctx.storage.store(new Blob(['fixture'], { type: 'text/plain' }));
    const assetId = await ctx.db.insert('changaSubmissionAssets', {
      submissionId,
      storageId,
      assetType: 'image',
      mimeType: 'text/plain',
      createdAt: 1,
    });
    return { owner, mod, peer, outsider, taskId, submissionId, runId, assetId };
  });
  return { t, ...data };
}
afterEach(() => vi.unstubAllEnvs());

describe('Changa explicit moderation', () => {
  it('resolves held submitted work only through an explicit assignment and preserves hard flags and processing evidence', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) =>
      ctx.db.insert('changaValidationAssignments', {
        submissionId: f.submissionId,
        roleRequired: 'moderator',
        status: 'assigned',
        assignedTo: f.mod,
        assignedAt: 1,
        sourceRevision: 1,
        reviewRound: 0,
      })
    );
    expect(
      await f.t.run((ctx) =>
        ctx.db
          .query('changaValidationAssignments')
          .withIndex('by_submission_status', (q) => q.eq('submissionId', f.submissionId))
          .collect()
      )
    ).toMatchObject([{ status: 'assigned', sourceRevision: 1, reviewRound: 0, assignedTo: f.mod }]);
    const moderatorQueue = await f.t
      .withIdentity({ subject: 'mod' })
      .query(api.changa.validation.listValidationQueue, { languageCode: 'sw' });
    expect(moderatorQueue.map((item) => item._id)).toContain(f.submissionId);
    const peerQueue = await f.t
      .withIdentity({ subject: 'peer' })
      .query(api.changa.validation.listValidationQueue, { languageCode: 'sw' });
    expect(peerQueue.map((item) => item._id)).not.toContain(f.submissionId);
    const result = await f.t
      .withIdentity({ subject: 'mod' })
      .mutation(api.changa.validation.resolveModeration, {
        submissionId: f.submissionId,
        expectedClerkId: 'mod',
        expectedRevision: 1,
        expectedReviewRound: 0,
        resolution: 'accepted',
        reason: 'Text confirmed against prompt',
        requestKey: 'decision-1',
      });
    expect(result.status).toBe('validated');
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      status: 'validated',
      qualityFlags: ['low_audio_quality'],
    });
    expect(await f.t.run((ctx) => ctx.db.get(f.runId))).toMatchObject({
      status: 'failed',
      error: 'manual_review',
    });
    const retry = await f.t
      .withIdentity({ subject: 'mod' })
      .mutation(api.changa.validation.resolveModeration, {
        submissionId: f.submissionId,
        expectedClerkId: 'mod',
        expectedRevision: 1,
        expectedReviewRound: 0,
        resolution: 'accepted',
        reason: 'Text confirmed against prompt',
        requestKey: 'decision-1',
      });
    expect(retry).toMatchObject({ receipt: true, status: 'validated' });
    const decisions = await f.t.run((ctx) =>
      ctx.db
        .query('changaDecisions')
        .withIndex('by_submission', (q) => q.eq('submissionId', f.submissionId))
        .collect()
    );
    expect(decisions).toHaveLength(1);
  });

  it('rejects mismatched assignment targets, payload keys, self assignments and missing resolution reasons', async () => {
    const f = await fixture();
    await f.t
      .withIdentity({ subject: 'mod' })
      .mutation(api.changa.validation.assignModeratorReview, {
        submissionId: f.submissionId,
        assignedTo: f.mod,
        requestKey: 'assignment-1',
      });
    await expect(
      f.t.withIdentity({ subject: 'mod' }).mutation(api.changa.validation.assignModeratorReview, {
        submissionId: f.submissionId,
        assignedTo: f.peer,
        requestKey: 'assignment-1',
      })
    ).rejects.toThrow(/conflict/i);
    await expect(
      f.t.withIdentity({ subject: 'mod' }).mutation(api.changa.validation.assignModeratorReview, {
        submissionId: f.submissionId,
        assignedTo: f.owner,
      })
    ).rejects.toThrow(/contributor/i);
    await expect(
      f.t.withIdentity({ subject: 'mod' }).mutation(api.changa.validation.resolveModeration, {
        submissionId: f.submissionId,
        expectedClerkId: 'mod',
        expectedRevision: 1,
        expectedReviewRound: 0,
        resolution: 'rejected',
        reason: '  ',
        requestKey: 'bad-reason',
      })
    ).rejects.toThrow(/reason/i);
  });

  it('closes foreign raw submission, processing, status and asset readers', async () => {
    const f = await fixture();
    await expect(
      f.t
        .withIdentity({ subject: 'peer' })
        .query(api.changa.submissions.getSubmission, { submissionId: f.submissionId })
    ).rejects.toThrow();
    await expect(
      f.t
        .withIdentity({ subject: 'peer' })
        .query(api.changa.submissions.getSubmissionProcessingRuns, { submissionId: f.submissionId })
    ).rejects.toThrow();
    await expect(
      f.t
        .withIdentity({ subject: 'owner' })
        .query(api.changa.processing.getSubmissionStatus, { submissionId: f.submissionId })
    ).rejects.toThrow(/retired/i);
    await expect(
      f.t.withIdentity({ subject: 'peer' }).query(api.changa.validation.getSubmissionAssetUrl, {
        assetId: f.assetId,
      })
    ).rejects.toThrow(/text-only/i);
  });

  it('does not provision roles to noncohort users or broaden an omitted language', async () => {
    const f = await fixture();
    await expect(
      f.t.withIdentity({ subject: 'mod' }).mutation(api.changa.reputation.grantChangaRole, {
        userId: f.outsider,
        languageCode: 'sw',
        role: 'community_reviewer',
      })
    ).rejects.toThrow(/cohort/i);
    await expect(
      f.t.withIdentity({ subject: 'mod' }).query(api.changa.reputation.getMyChangaRole, {})
    ).resolves.toBeNull();
  });

  it('fails closed at the 200-vote and 50-row assignment, decision and role-history caps', async () => {
    const roleRows = await fixture();
    await roleRows.t.run(async (ctx) => {
      for (let index = 0; index < 51; index++)
        await ctx.db.insert('changaRoleGrants', {
          userId: roleRows.peer,
          languageCode: 'sw',
          role: 'community_reviewer',
          status: 'revoked',
          grantedBy: roleRows.owner,
          grantedAt: index + 2,
        });
    });
    await expect(
      roleRows.t
        .withIdentity({ subject: 'peer' })
        .query(api.changa.validation.getValidationBundle, { submissionId: roleRows.submissionId })
    ).rejects.toThrow(/reviewer access denied/i);

    const voteRows = await fixture();
    await voteRows.t.run(async (ctx) => {
      await ctx.db.patch(voteRows.submissionId, { status: 'in_validation' });
      for (let index = 0; index < 201; index++)
        await ctx.db.insert('changaValidationVotes', {
          submissionId: voteRows.submissionId,
          validatorId: voteRows.peer,
          validatorRole: 'peer',
          vote: 'accept',
          createdAt: index + 2,
          sourceRevision: 1,
          reviewRound: 0,
        });
    });
    await expect(
      voteRows.t
        .withIdentity({ subject: 'peer' })
        .query(api.changa.validation.getValidationBundle, { submissionId: voteRows.submissionId })
    ).rejects.toThrow(/vote history exceeds/i);

    const assignmentRows = await fixture();
    await assignmentRows.t.run(async (ctx) => {
      for (let index = 0; index < 51; index++)
        await ctx.db.insert('changaValidationAssignments', {
          submissionId: assignmentRows.submissionId,
          roleRequired: 'moderator',
          status: 'open',
          assignedAt: index + 2,
          sourceRevision: 1,
          reviewRound: 0,
        });
    });
    await expect(
      assignmentRows.t
        .withIdentity({ subject: 'mod' })
        .query(api.changa.validation.getValidationBundle, {
          submissionId: assignmentRows.submissionId,
        })
    ).rejects.toThrow(/assignment history exceeds/i);

    const decisionRows = await fixture();
    await decisionRows.t.run(async (ctx) => {
      await ctx.db.insert('changaValidationAssignments', {
        submissionId: decisionRows.submissionId,
        roleRequired: 'moderator',
        status: 'open',
        assignedAt: 1,
        sourceRevision: 1,
        reviewRound: 0,
      });
      for (let index = 0; index < 51; index++)
        await ctx.db.insert('changaDecisions', {
          submissionId: decisionRows.submissionId,
          decision: 'escalated',
          resolverId: decisionRows.mod,
          createdAt: index + 2,
          sourceRevision: 1,
          reviewRound: 0,
        });
    });
    await expect(
      decisionRows.t
        .withIdentity({ subject: 'mod' })
        .mutation(api.changa.validation.resolveModeration, {
          submissionId: decisionRows.submissionId,
          expectedClerkId: 'mod',
          expectedRevision: 1,
          expectedReviewRound: 0,
          resolution: 'rejected',
          reason: 'Bounded history check',
          requestKey: 'history-cap',
        })
    ).rejects.toThrow(/decision history exceeds/i);
  });
});
