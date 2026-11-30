// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';

const modules = import.meta.glob('../convex/**/*.ts');
async function fixture(
  options: { quorum?: number; ownerWithdrawnAt?: number; revision?: number; round?: number } = {}
) {
  const subjects = ['owner', 'peer1', 'peer2', 'peer3', 'moderator', 'outsider', 'guest'];
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', subjects.join(','));
  const t = convexTest(schema, modules);
  const result = await t.run(async (ctx) => {
    const users: Record<string, Id<'users'>> = {};
    for (const subject of subjects)
      users[subject] = await ctx.db.insert('users', {
        clerkId: subject,
        email: `${subject}@example.test`,
        name: subject,
        handle: subject,
        avatar: '',
        isGuest: subject === 'guest',
        role: subject === 'owner' || subject === 'moderator' ? 'admin' : 'member',
      });
    for (const subject of ['peer1', 'peer2', 'peer3'])
      await ctx.db.insert('changaRoleGrants', {
        userId: users[subject],
        languageCode: 'sw',
        role: subject === 'peer3' ? 'verified_expert' : 'community_reviewer',
        status: 'active',
        grantedBy: users.owner,
        grantedAt: 1,
      });
    await ctx.db.insert('changaRoleGrants', {
      userId: users.moderator,
      languageCode: 'sw',
      role: 'language_moderator',
      status: 'active',
      grantedBy: users.owner,
      grantedAt: 1,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      status: 'open',
      priority: 'normal',
      targetSubmissionCount: 1,
      targetValidationCount: options.quorum ?? 2,
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: users.owner,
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
      status: 'in_validation',
      revision: options.revision,
      reviewRound: options.round,
      withdrawnAt: options.ownerWithdrawnAt,
      submittedAt: 1,
      updatedAt: 1,
    });
    await ctx.db.insert('changaConsentRecords', {
      userId: users.owner,
      submissionId,
      policyVersion: 'policy-1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    return { users, taskId, submissionId };
  });
  return { t, ...result };
}
afterEach(() => vi.unstubAllEnvs());

describe('Changa private text review', () => {
  it('denies guests, outsiders, self review and withdrawnAt zero', async () => {
    const f = await fixture();
    await expect(
      f.t
        .withIdentity({ subject: 'outsider' })
        .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId })
    ).rejects.toThrow();
    await expect(
      f.t
        .withIdentity({ subject: 'guest' })
        .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId })
    ).rejects.toThrow();
    await expect(
      f.t
        .withIdentity({ subject: 'owner' })
        .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId })
    ).rejects.toThrow();
    const withdrawn = await fixture({ ownerWithdrawnAt: 0 });
    await expect(
      withdrawn.t
        .withIdentity({ subject: 'peer1' })
        .query(api.changa.validation.getValidationBundle, { submissionId: withdrawn.submissionId })
    ).rejects.toThrow();
  });

  it('denies a reviewer grant whose expiry is zero and a missing collection grant', async () => {
    const expired = await fixture();
    await expired.t.run(async (ctx) => {
      const grant = await ctx.db
        .query('changaRoleGrants')
        .withIndex('by_user_language', (q) =>
          q.eq('userId', expired.users.peer1).eq('languageCode', 'sw')
        )
        .first();
      if (grant) await ctx.db.patch(grant._id, { expiresAt: 0 });
    });
    await expect(
      expired.t
        .withIdentity({ subject: 'peer1' })
        .query(api.changa.validation.getValidationBundle, { submissionId: expired.submissionId })
    ).rejects.toThrow();

    const noCollection = await fixture();
    await noCollection.t.run(async (ctx) => {
      const grant = await ctx.db
        .query('changaConsentRecords')
        .withIndex('by_user_submission', (q) =>
          q.eq('userId', noCollection.users.owner).eq('submissionId', noCollection.submissionId)
        )
        .first();
      if (grant) await ctx.db.patch(grant._id, { scopes: [] });
    });
    await expect(
      noCollection.t
        .withIdentity({ subject: 'peer1' })
        .query(api.changa.validation.getValidationBundle, {
          submissionId: noCollection.submissionId,
        })
    ).rejects.toThrow();
  });

  it('returns only blind allowlisted text and empty typed evidence to peers', async () => {
    const f = await fixture();
    const bundle = await f.t
      .withIdentity({ subject: 'peer1' })
      .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId });
    expect(bundle).toMatchObject({
      sourceText: 'Hello',
      targetText: 'Habari',
      votes: [],
      assets: [],
    });
    for (const field of [
      'userId',
      'consent',
      'consentPolicyVersion',
      'speakerProfile',
      'taskClaimId',
      'clientIdempotencyKey',
    ])
      expect(bundle).not.toHaveProperty(field);
  });

  it('requires a selected permitted queue language and returns neutral peer counters', async () => {
    const f = await fixture();
    await expect(
      f.t.withIdentity({ subject: 'peer1' }).query(api.changa.validation.listValidationQueue, {})
    ).rejects.toThrow(/select a permitted review language/i);
    await expect(
      f.t
        .withIdentity({ subject: 'peer1' })
        .query(api.changa.validation.listValidationQueue, { languageCode: 'sw', limit: 0 })
    ).rejects.toThrow(/limit/i);
    const queue = await f.t
      .withIdentity({ subject: 'peer1' })
      .query(api.changa.validation.listValidationQueue, { languageCode: 'sw', limit: 10 });
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ voteCount: 0, acceptCount: 0, rejectCount: 0 });
    expect(queue[0]).not.toHaveProperty('userId');
  });

  it('counts only current distinct votes, honors quorum three and exact retry receipts', async () => {
    const f = await fixture({ quorum: 3 });
    const vote = (subject: string, requestKey: string) =>
      f.t.withIdentity({ subject }).mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
        requestKey,
      });
    const first = await vote('peer1', 'peer1-key');
    expect(await vote('peer1', 'peer1-key')).toMatchObject({ receipt: true });
    await expect(
      f.t.withIdentity({ subject: 'peer1' }).mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'reject',
        requestKey: 'peer1-key',
      })
    ).rejects.toThrow(/request key was reused/i);
    await f.t
      .withIdentity({ subject: 'peer1' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'minor_fix',
        requestKey: 'peer1-edit',
      });
    expect(
      await f.t.run((ctx) =>
        ctx.db
          .query('changaValidationVotes')
          .withIndex('by_submission_revision_round', (q) =>
            q.eq('submissionId', f.submissionId).eq('sourceRevision', 1).eq('reviewRound', 0)
          )
          .collect()
      )
    ).toHaveLength(1);
    await f.t
      .withIdentity({ subject: 'peer1' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
        requestKey: 'peer1-edit-final',
      });
    await vote('peer2', 'peer2-key');
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      status: 'in_validation',
    });
    await vote('peer3', 'peer3-key');
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      status: 'validated',
    });
    for (const reviewerId of [f.users.peer1, f.users.peer2, f.users.peer3]) {
      expect(
        await f.t.run((ctx) =>
          ctx.db
            .query('changaUserStats')
            .withIndex('by_user', (q) => q.eq('userId', reviewerId))
            .first()
        )
      ).toBeNull();
    }
    expect(first.status).toBe('in_validation');
    const decisions = await f.t.run((ctx) =>
      ctx.db
        .query('changaDecisions')
        .withIndex('by_submission', (q) => q.eq('submissionId', f.submissionId))
        .collect()
    );
    expect(decisions).toHaveLength(1);
    await expect(vote('peer3', 'peer3-key')).resolves.toMatchObject({ receipt: true });
  });

  it('routes any conflicting verdict families to moderation, including expert conflict', async () => {
    const f = await fixture();
    await f.t
      .withIdentity({ subject: 'peer1' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
      });
    const result = await f.t
      .withIdentity({ subject: 'peer3' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'minor_fix',
      });
    expect(result).toMatchObject({ escalated: true, status: 'in_validation' });
    const assignments = await f.t.run((ctx) =>
      ctx.db
        .query('changaValidationAssignments')
        .withIndex('by_submission_status', (q) =>
          q.eq('submissionId', f.submissionId).eq('status', 'open')
        )
        .collect()
    );
    expect(assignments).toHaveLength(1);
  });

  it('requires explicit current revision and round after a resume decision; resumes without altering processing evidence', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) =>
      ctx.db.insert('changaValidationAssignments', {
        submissionId: f.submissionId,
        roleRequired: 'moderator',
        status: 'open',
        assignedAt: 1,
        sourceRevision: 1,
        reviewRound: 0,
      })
    );
    const resolved = await f.t
      .withIdentity({ subject: 'moderator' })
      .mutation(api.changa.validation.resolveModeration, {
        submissionId: f.submissionId,
        expectedClerkId: 'moderator',
        expectedRevision: 1,
        expectedReviewRound: 0,
        resolution: 'resume_peer_review',
        reason: 'Need independent fresh opinions',
        requestKey: 'resolve-1',
      });
    expect(resolved).toMatchObject({ reviewRound: 1 });
    await expect(
      f.t.withIdentity({ subject: 'moderator' }).mutation(api.changa.validation.resolveModeration, {
        submissionId: f.submissionId,
        expectedClerkId: 'moderator',
        expectedRevision: 1,
        expectedReviewRound: 0,
        resolution: 'resume_peer_review',
        reason: 'Need independent fresh opinions',
        requestKey: 'resolve-1',
      })
    ).resolves.toMatchObject({ receipt: true, reviewRound: 1 });
    await expect(
      f.t.withIdentity({ subject: 'peer1' }).mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
      })
    ).rejects.toThrow(/revision and review round/i);
    await expect(
      f.t.withIdentity({ subject: 'peer1' }).mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
        expectedRevision: 1,
        expectedReviewRound: 0,
      })
    ).rejects.toThrow(/stale/i);
    await f.t
      .withIdentity({ subject: 'peer1' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
        expectedRevision: 1,
        expectedReviewRound: 1,
      });
  });
});
