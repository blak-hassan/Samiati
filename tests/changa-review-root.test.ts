// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
async function fixture(quorum = 3) {
  const subjects = [
    'review-owner',
    'review-one',
    'review-two',
    'review-three',
    'unqualified',
    'review-manager',
  ];
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', subjects.join(','));
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const users = [];
    for (const subject of subjects)
      users.push(
        await ctx.db.insert('users', {
          clerkId: subject,
          email: `${subject}@example.test`,
          name: subject,
          handle: subject,
          avatar: '',
          isGuest: false,
          role: subject === 'review-owner' || subject === 'review-manager' ? 'admin' : 'member',
        })
      );
    for (const userId of users.slice(1, 4))
      await ctx.db.insert('changaRoleGrants', {
        userId,
        languageCode: 'sw',
        role: 'community_reviewer',
        status: 'active',
        grantedBy: users[0],
        grantedAt: 1,
      });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      status: 'open',
      priority: 'normal',
      targetSubmissionCount: 1,
      targetValidationCount: quorum,
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: users[0],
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
      consentPolicyVersion: 'changa-pilot-v1',
      license: 'internal',
      status: 'in_validation',
      revision: 1,
      submittedAt: 1,
      updatedAt: 1,
    });
    const grantId = await ctx.db.insert('changaConsentRecords', {
      userId: users[0],
      submissionId,
      policyVersion: 'changa-pilot-v1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    return { taskId, submissionId, users, grantId };
  });
  return { t, ...ids };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
const manager = (f: Fixture) => f.t.withIdentity({ subject: 'review-manager' });
async function another(f: Fixture) {
  return f.t.run(async (ctx) => {
    const { _id, _creationTime, ...doc } = (await ctx.db.get(f.submissionId))!;
    void _id;
    void _creationTime;
    const id = await ctx.db.insert('changaSubmissions', doc);
    await ctx.db.insert('changaConsentRecords', {
      userId: f.users[0],
      submissionId: id,
      policyVersion: 'changa-pilot-v1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    return id;
  });
}
async function assign(f: Fixture, submissionId = f.submissionId, requestKey?: string) {
  return manager(f).mutation(api.changa.validation.assignModeratorReview, {
    submissionId,
    assignedTo: f.users[5],
    requestKey,
  });
}
function resolve(
  f: Fixture,
  submissionId = f.submissionId,
  requestKey = 'resolve',
  resolution: 'accepted' | 'resume_peer_review' = 'accepted'
) {
  return manager(f).mutation(api.changa.validation.resolveModeration, {
    submissionId,
    requestKey,
    expectedClerkId: 'review-manager',
    expectedRevision: 1,
    expectedReviewRound: 0,
    resolution,
    reason: 'Reviewed the current text and stored evidence',
  });
}
afterEach(() => vi.unstubAllEnvs());
describe('root private text review regressions', () => {
  it('denies a real admitted but unqualified reviewer before returning a bundle', async () => {
    const f = await fixture();
    await expect(
      f.t
        .withIdentity({ subject: 'unqualified' })
        .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId })
    ).rejects.toThrow();
  });
  it('allowlists the blind bundle instead of returning owner identity and consent', async () => {
    const f = await fixture();
    const bundle = await f.t
      .withIdentity({ subject: 'review-one' })
      .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId });
    expect(bundle).toMatchObject({ sourceText: 'Hello', targetText: 'Habari' });
    for (const key of [
      'userId',
      'consent',
      'consentPolicyVersion',
      'speakerProfile',
      'clientIdempotencyKey',
      'taskClaimId',
    ])
      expect(bundle).not.toHaveProperty(key);
    expect(bundle?.votes).toEqual([]);
    expect(bundle?.assets).toEqual([]);
  });
  it('requires all three configured independent votes without requiring training permission', async () => {
    const f = await fixture();
    for (const subject of ['review-one', 'review-two'])
      await f.t.withIdentity({ subject }).mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
      });
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      status: 'in_validation',
    });
    await f.t
      .withIdentity({ subject: 'review-three' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
      });
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      status: 'validated',
    });
  });

  it('honors an explicitly configured quorum of one', async () => {
    const f = await fixture(1);
    await f.t
      .withIdentity({ subject: 'review-one' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
      });
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      status: 'validated',
    });
  });

  it.each([51, 100])(
    'supports the configured quorum %i within the bounded cohort',
    async (quorum) => {
      const f = await fixture(quorum);
      const subjects = Array.from({ length: quorum - 1 }, (_, i) => `past-reviewer-${i}`);
      vi.stubEnv(
        'SAMIATI_CHANGA_PILOT_SUBJECTS',
        ['review-owner', 'review-one', ...subjects].join(',')
      );
      await f.t.run(async (ctx) => {
        for (const [i, subject] of subjects.entries()) {
          const validatorId = await ctx.db.insert('users', {
            clerkId: subject,
            email: `${subject}@example.test`,
            name: subject,
            handle: subject,
            avatar: '',
            isGuest: false,
            role: 'member',
          });
          await ctx.db.insert('changaRoleGrants', {
            userId: validatorId,
            languageCode: 'sw',
            role: 'community_reviewer',
            status: 'active',
            grantedBy: f.users[0],
            grantedAt: 1,
          });
          await ctx.db.insert('changaValidationVotes', {
            submissionId: f.submissionId,
            validatorId,
            validatorRole: 'peer',
            vote: 'accept',
            sourceRevision: 1,
            reviewRound: 0,
            requestKey: `seed-${i}`,
            createdAt: 1,
          });
        }
      });
      await expect(
        f.t
          .withIdentity({ subject: 'review-one' })
          .mutation(api.changa.validation.submitValidationVote, {
            submissionId: f.submissionId,
            vote: 'accept',
          })
      ).resolves.toMatchObject({ status: 'validated' });
    }
  );

  it.each(['assign', 'resolve'] as const)(
    'denies %s when collection permission has been revoked at zero',
    async (operation) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.submissionId, { status: 'submitted' }));
      if (operation === 'resolve') await assign(f);
      await f.t.run((ctx) => ctx.db.patch(f.grantId, { revokedAt: 0 }));
      await expect(operation === 'assign' ? assign(f) : resolve(f)).rejects.toThrow();
      expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
        status: 'submitted',
      });
      expect(await f.t.run((ctx) => ctx.db.query('changaDecisions').collect())).toEqual([]);
    }
  );

  it('keeps assigned moderation work visible after that moderator cast an earlier vote', async () => {
    const f = await fixture();
    await manager(f).mutation(api.changa.validation.submitValidationVote, {
      submissionId: f.submissionId,
      vote: 'accept',
    });
    await f.t
      .withIdentity({ subject: 'review-one' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'reject',
      });
    await assign(f);
    const queue = await manager(f).query(api.changa.validation.listValidationQueue, {
      languageCode: 'sw',
    });
    expect(queue.map((row) => row._id)).toContain(f.submissionId);
  });

  it.each(['vote', 'assign', 'resolve'] as const)(
    'binds the same actor %s request key across targets',
    async (operation) => {
      const f = await fixture();
      const other = await another(f);
      const call = (id: typeof f.submissionId) =>
        operation === 'vote'
          ? f.t
              .withIdentity({ subject: 'review-one' })
              .mutation(api.changa.validation.submitValidationVote, {
                submissionId: id,
                vote: 'accept',
                requestKey: 'same-logical-request',
              })
          : operation === 'assign'
            ? assign(f, id, 'same-logical-request')
            : resolve(f, id, 'same-logical-request');
      if (operation === 'resolve') {
        await assign(f);
        await assign(f, other);
      }
      await call(f.submissionId);
      await expect(call(other)).rejects.toThrow();
    }
  );

  it('namespaces vote keys by actor and keeps mutation counts blind', async () => {
    const f = await fixture();
    for (const subject of ['review-one', 'review-two']) {
      const result = await f.t
        .withIdentity({ subject })
        .mutation(api.changa.validation.submitValidationVote, {
          submissionId: f.submissionId,
          vote: 'accept',
          requestKey: 'actor-local-key',
        });
      expect(result).toMatchObject({ voteCount: 0, acceptCount: 0, rejectCount: 0 });
    }
    expect(await f.t.run((ctx) => ctx.db.query('changaValidationVotes').collect())).toHaveLength(2);
  });

  it('rejects an assignment receipt from an earlier moderation round', async () => {
    const f = await fixture();
    await assign(f, f.submissionId, 'old-round');
    await resolve(f, f.submissionId, 'resume', 'resume_peer_review');
    await expect(assign(f, f.submissionId, 'old-round')).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({ reviewRound: 1 });
  });

  it('prevents role-history row51 while retaining a safe exact-role retry at row50', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let i = 0; i < 49; i++)
        await ctx.db.insert('changaRoleGrants', {
          userId: f.users[1],
          languageCode: 'sw',
          role: 'community_reviewer',
          status: 'revoked',
          grantedBy: f.users[0],
          grantedAt: i,
        });
    });
    await expect(
      manager(f).mutation(api.changa.reputation.grantChangaRole, {
        userId: f.users[1],
        languageCode: 'sw',
        role: 'verified_expert',
      })
    ).rejects.toThrow();
    await expect(
      manager(f).mutation(api.changa.reputation.grantChangaRole, {
        userId: f.users[1],
        languageCode: 'sw',
        role: 'community_reviewer',
      })
    ).resolves.toBeDefined();
    expect(
      await f.t.run((ctx) =>
        ctx.db
          .query('changaRoleGrants')
          .withIndex('by_user_language', (q) => q.eq('userId', f.users[1]).eq('languageCode', 'sw'))
          .collect()
      )
    ).toHaveLength(50);
  });

  it.each(['legacy-audio', 'grantless-held'] as const)(
    'excludes %s without poisoning otherwise valid peer work',
    async (kind) => {
      const f = await fixture();
      const other = await another(f);
      await f.t.run(async (ctx) => {
        if (kind === 'legacy-audio') await ctx.db.patch(other, { submissionType: 'audio_reading' });
        else {
          await ctx.db.patch(other, { status: 'submitted' });
          const grant = await ctx.db
            .query('changaConsentRecords')
            .withIndex('by_user_submission', (q) =>
              q.eq('userId', f.users[0]).eq('submissionId', other)
            )
            .unique();
          await ctx.db.patch(grant!._id, { revokedAt: 0 });
        }
      });
      const queue = await f.t
        .withIdentity({ subject: 'review-one' })
        .query(api.changa.validation.listValidationQueue, { languageCode: 'sw' });
      expect(queue.map((row) => row._id)).toEqual([f.submissionId]);
    }
  );

  it('uses a bounded candidate window independently of the requested return count', async () => {
    const f = await fixture();
    await another(f);
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .query(api.changa.validation.listValidationQueue, { languageCode: 'sw', limit: 1 })
    ).resolves.toHaveLength(1);
  });

  it('rejects a text-type template requiring unavailable audio evidence', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const templateId = await ctx.db.insert('changaTaskTemplates', {
        name: 'Audio legacy',
        taskType: 'phrase_translation',
        instructions: 'Speak',
        sourceMode: 'prompted',
        inputSchema: [],
        outputSchema: [],
        requiresAudio: true,
        requiresTranslation: true,
        requiresValidationCount: 3,
        templateVersion: 1,
        isActive: true,
        createdBy: f.users[0],
        createdAt: 1,
      });
      await ctx.db.patch(f.taskId, { templateId, templateVersion: 1 });
    });
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .query(api.changa.validation.getValidationBundle, { submissionId: f.submissionId })
    ).rejects.toThrow();
  });

  it('does not return a prior vote receipt for a withdrawn-at-zero record', async () => {
    const f = await fixture();
    const actor = f.t.withIdentity({ subject: 'review-one' });
    const args = {
      submissionId: f.submissionId,
      vote: 'accept' as const,
      requestKey: 'before-withdrawal',
    };
    await actor.mutation(api.changa.validation.submitValidationVote, args);
    await f.t.run((ctx) => ctx.db.patch(f.submissionId, { withdrawnAt: 0 }));
    await expect(
      actor.mutation(api.changa.validation.submitValidationVote, args)
    ).rejects.toThrow();
  });

  it('fails closed on another reviewers conflicting duplicate current vote rows', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (const vote of ['accept', 'reject'] as const)
        await ctx.db.insert('changaValidationVotes', {
          submissionId: f.submissionId,
          validatorId: f.users[2],
          validatorRole: 'peer',
          vote,
          createdAt: 1,
          sourceRevision: 1,
          reviewRound: 0,
        });
    });
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .mutation(api.changa.validation.submitValidationVote, {
          submissionId: f.submissionId,
          vote: 'accept',
        })
    ).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.query('changaValidationVotes').collect())).toHaveLength(2);
  });

  it('rejects ambiguous actor request-key history rather than returning the first target', async () => {
    const f = await fixture();
    const other = await another(f);
    await f.t.run(async (ctx) => {
      for (const submissionId of [f.submissionId, other])
        await ctx.db.insert('changaValidationVotes', {
          submissionId,
          validatorId: f.users[1],
          validatorRole: 'peer',
          vote: 'accept',
          requestKey: 'ambiguous-key',
          createdAt: 1,
          sourceRevision: 1,
          reviewRound: 0,
        });
    });
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .mutation(api.changa.validation.submitValidationVote, {
          submissionId: f.submissionId,
          vote: 'accept',
          requestKey: 'ambiguous-key',
        })
    ).rejects.toThrow();
  });

  it('does not acknowledge an old moderation decision against a newer source revision', async () => {
    const f = await fixture();
    await assign(f);
    await resolve(f);
    await f.t.run((ctx) =>
      ctx.db.patch(f.submissionId, { revision: 2, status: 'submitted', reviewRound: 0 })
    );
    await expect(resolve(f)).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.get(f.submissionId))).toMatchObject({
      revision: 2,
      status: 'submitted',
    });
  });

  it('prioritizes assigned held work over ordinary peer items in a limited moderator queue', async () => {
    const f = await fixture();
    const held = await another(f);
    await f.t.run((ctx) => ctx.db.patch(held, { status: 'submitted' }));
    await assign(f, held);
    const queue = await manager(f).query(api.changa.validation.listValidationQueue, {
      languageCode: 'sw',
      limit: 1,
    });
    expect(queue.map((row) => row._id)).toEqual([held]);
  });

  it('supersedes conflicting active grants when reusing the requested role row', async () => {
    const f = await fixture();
    await f.t.run((ctx) =>
      ctx.db.insert('changaRoleGrants', {
        userId: f.users[1],
        languageCode: 'sw',
        role: 'verified_expert',
        status: 'active',
        grantedBy: f.users[0],
        grantedAt: 2,
      })
    );
    const args = { userId: f.users[1], languageCode: 'sw', role: 'community_reviewer' as const };
    const id = await manager(f).mutation(api.changa.reputation.grantChangaRole, args);
    expect(await manager(f).mutation(api.changa.reputation.grantChangaRole, args)).toBe(id);
    const rows = await f.t.run((ctx) =>
      ctx.db
        .query('changaRoleGrants')
        .withIndex('by_user_language', (q) => q.eq('userId', f.users[1]).eq('languageCode', 'sw'))
        .collect()
    );
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.status === 'active').map((row) => row.role)).toEqual([
      'community_reviewer',
    ]);
  });

  it('reports moderator precedence consistently with the accepted reviewer authority helper', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (const role of ['language_moderator', 'verified_expert'] as const)
        await ctx.db.insert('changaRoleGrants', {
          userId: f.users[1],
          languageCode: 'sw',
          role,
          status: 'active',
          grantedBy: f.users[0],
          grantedAt: 2,
        });
    });
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .query(api.changa.reputation.getMyChangaRole, { languageCode: 'sw' })
    ).resolves.toBe('language_moderator');
  });

  it('preserves the optional role-query argument without inferring authority for an omitted language', async () => {
    const f = await fixture();
    await expect(manager(f).query(api.changa.reputation.getMyChangaRole, {})).resolves.toBeNull();
  });

  it('rejects a delayed legacy escalation after moderation advances the review round', async () => {
    const f = await fixture();
    await assign(f);
    await resolve(f, f.submissionId, 'resume-round', 'resume_peer_review');
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .mutation(api.changa.validation.escalateSubmission, {
          submissionId: f.submissionId,
          expectedClerkId: 'review-one',
          reason: 'From the previous review screen',
        })
    ).rejects.toThrow();
    const rows = await f.t.run((ctx) => ctx.db.query('changaValidationAssignments').collect());
    expect(rows.filter((row) => row.status === 'open' || row.status === 'assigned')).toHaveLength(
      0
    );
  });

  it('records fresh current-round escalation context once and rejects explicit stale escalation targets', async () => {
    const f = await fixture();
    await assign(f);
    await resolve(f, f.submissionId, 'resume-round', 'resume_peer_review');
    const actor = f.t.withIdentity({ subject: 'review-one' });
    const args = {
      submissionId: f.submissionId,
      expectedClerkId: 'review-one',
      expectedRevision: 1,
      expectedReviewRound: 1,
      reason: 'Specific current text needs moderator attention',
    };
    await expect(
      actor.mutation(api.changa.validation.escalateSubmission, { ...args, expectedReviewRound: 0 })
    ).rejects.toThrow();
    await expect(actor.mutation(api.changa.validation.escalateSubmission, args)).resolves.toBe(
      f.submissionId
    );
    await expect(actor.mutation(api.changa.validation.escalateSubmission, args)).resolves.toBe(
      f.submissionId
    );
    const decisions = await f.t.run((ctx) =>
      ctx.db
        .query('changaDecisions')
        .withIndex('by_submission_revision_round', (q) =>
          q.eq('submissionId', f.submissionId).eq('sourceRevision', 1).eq('reviewRound', 1)
        )
        .collect()
    );
    expect(decisions).toHaveLength(1);
    expect(decisions[0].reason).toBe(args.reason);
    expect(
      (await f.t.run((ctx) => ctx.db.query('changaValidationAssignments').collect())).filter(
        (row) => row.status === 'open'
      )
    ).toHaveLength(1);
  });

  it('rejects an oversized escalation reason without creating review work', async () => {
    const f = await fixture();
    await expect(
      f.t
        .withIdentity({ subject: 'review-one' })
        .mutation(api.changa.validation.escalateSubmission, {
          submissionId: f.submissionId,
          reason: 'x'.repeat(1001),
        })
    ).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.query('changaValidationAssignments').collect())).toEqual(
      []
    );
    expect(await f.t.run((ctx) => ctx.db.query('changaDecisions').collect())).toEqual([]);
  });
});
