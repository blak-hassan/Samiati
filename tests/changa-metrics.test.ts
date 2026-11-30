// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const ownerSubject = 'metrics-owner';
const reviewerSubject = 'metrics-reviewer';
const outsiderSubject = 'metrics-outsider';
const managerSubject = 'metrics-manager';
const guestSubject = 'metrics-guest';
const readStats = makeFunctionReference<'query'>('changa/stats:getUserContributionStats');
const languageStats = makeFunctionReference<'query'>('changa/stats:getLanguageProgressStats');
const recompute = makeFunctionReference<'mutation'>('changa/stats:recomputeTrustScore');
const calibration = makeFunctionReference<'query'>('changa/reputation:getReviewerCalibration');
const retiredWriter = makeFunctionReference<'mutation'>(
  'changa/reputation:updateUserStatsAfterVote'
);

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv(
    'SAMIATI_CHANGA_PILOT_SUBJECTS',
    `${ownerSubject},${reviewerSubject},${managerSubject},${guestSubject}`
  );
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = async (
      clerkId: string,
      role: 'member' | 'moderator' = 'member',
      isGuest = false
    ) =>
      ctx.db.insert('users', {
        clerkId,
        email: `${clerkId}@example.test`,
        name: clerkId,
        handle: clerkId,
        avatar: '',
        isGuest,
        role,
      });
    const ownerId = await user(ownerSubject);
    const reviewerId = await user(reviewerSubject);
    const outsiderId = await user(outsiderSubject, 'moderator');
    const managerId = await user(managerSubject, 'moderator');
    await user(guestSubject, 'member', true);
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'closed',
      targetSubmissionCount: 10,
      targetValidationCount: 2,
      createdAt: 1,
    });
    const acceptedId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: ownerId,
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
      license: 'internal',
      status: 'validated',
      revision: 1,
      reviewRound: 0,
      submittedAt: 0,
      updatedAt: 1,
    });
    const peerSourceId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: reviewerId,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'Good morning',
      targetText: 'Habari za asubuhi',
      consent: {
        isGranted: true,
        allowTraining: false,
        allowResearch: false,
        allowPublicAttribution: false,
        grantedAt: 1,
      },
      license: 'internal',
      status: 'rejected',
      revision: 2,
      reviewRound: 3,
      submittedAt: 10,
      updatedAt: 10,
    });
    await ctx.db.insert('changaValidationVotes', {
      submissionId: peerSourceId,
      validatorId: ownerId,
      validatorRole: 'peer',
      vote: 'accept',
      createdAt: 11,
      sourceRevision: 2,
      reviewRound: 3,
      requestKey: 'review-one',
    });
    await ctx.db.insert('changaDecisions', {
      submissionId: peerSourceId,
      decision: 'rejected',
      resolverId: reviewerId,
      evidenceVersion: 'review-v1',
      createdAt: 12,
      sourceRevision: 2,
      reviewRound: 3,
    });
    return { ownerId, reviewerId, outsiderId, managerId, taskId, acceptedId, peerSourceId };
  });
  return {
    t,
    owner: t.withIdentity({ subject: ownerSubject }),
    reviewer: t.withIdentity({ subject: reviewerSubject }),
    outsider: t.withIdentity({ subject: outsiderSubject }),
    manager: t.withIdentity({ subject: managerSubject }),
    guest: t.withIdentity({ subject: guestSubject }),
    ...ids,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe('C04A private bounded metrics', () => {
  it('counts a correction actually submitted through the accepted correction APIs', async () => {
    const f = await fixture();
    const consent = {
      isGranted: true,
      allowTraining: false,
      allowResearch: false,
      allowPublicAttribution: false,
      grantedAt: 1,
    };
    await f.t.run(async (ctx) => {
      const claimId = await ctx.db.insert('changaTaskClaims', {
        taskId: f.taskId,
        userId: f.ownerId,
        submissionId: f.acceptedId,
        status: 'submitted',
        claimedAt: 1,
        expiresAt: 2,
      });
      await ctx.db.patch(f.acceptedId, {
        status: 'needs_fix',
        consentPolicyVersion: 'changa-pilot-v1',
        taskClaimId: claimId,
      });
      await ctx.db.insert('changaConsentRecords', {
        userId: f.ownerId,
        submissionId: f.acceptedId,
        policyVersion: 'changa-pilot-v1',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 1,
      });
    });
    const scope = {
      parentSubmissionId: f.acceptedId,
      expectedClerkId: ownerSubject,
      expectedRevision: 1,
      expectedReviewRound: 0,
    };
    await f.owner.mutation(
      makeFunctionReference<'mutation'>('changa/corrections:saveCorrectionDraft'),
      {
        ...scope,
        expectedDraftVersion: 0,
        requestKey: 'metrics-save',
        targetText: 'Habari iliyosahihishwa',
      }
    );
    await f.owner.mutation(
      makeFunctionReference<'mutation'>('changa/corrections:submitCorrection'),
      {
        ...scope,
        expectedDraftVersion: 1,
        requestKey: 'metrics-submit',
        consent,
        consentPolicyVersion: 'changa-pilot-v1',
      }
    );
    const stats = await f.owner.query(readStats, {});
    expect(stats).toMatchObject({ contributionCount: 1, acceptedCount: 0, inReviewCount: 1 });
  });

  it('enforces correction depth per lineage rather than across unrelated contributions', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let chain = 0; chain < 26; chain++) {
        const base = {
          taskId: f.taskId,
          userId: f.ownerId,
          submissionType: 'phrase_translation' as const,
          languageCode: 'sw',
          consent: {
            isGranted: true,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal' as const,
          submittedAt: 1,
          updatedAt: 1,
        };
        const root = await ctx.db.insert('changaSubmissions', {
          ...base,
          status: 'withdrawn',
          withdrawnAt: 0,
          revision: 1,
          reviewRound: 0,
        });
        const middle = await ctx.db.insert('changaSubmissions', {
          ...base,
          status: 'withdrawn',
          withdrawnAt: 0,
          revision: 2,
          reviewRound: 0,
          correctionRootId: root,
          correctionPredecessorId: root,
          correctionDepth: 1,
        });
        const leaf = await ctx.db.insert('changaSubmissions', {
          ...base,
          status: 'validated',
          revision: 3,
          reviewRound: 0,
          correctionRootId: root,
          correctionPredecessorId: middle,
          correctionDepth: 2,
        });
        await ctx.db.patch(root, {
          correctionRootId: root,
          correctionSuccessorId: middle,
          correctionCurrentId: leaf,
        });
        await ctx.db.patch(middle, { correctionSuccessorId: leaf });
      }
    });
    expect(await f.owner.query(readStats, {})).toMatchObject({
      contributionCount: 27,
      acceptedCount: 27,
    });
  });

  it.each([50, 51])('enforces the per-contribution correction bound at %i edges', async (edges) => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      let previous = f.acceptedId;
      for (let depth = 1; depth <= edges; depth++) {
        const parent = (await ctx.db.get(previous))!;
        const child = await ctx.db.insert('changaSubmissions', {
          taskId: f.taskId,
          userId: f.ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          consent: parent.consent,
          license: 'internal',
          status: 'validated',
          revision: depth + 1,
          reviewRound: 0,
          submittedAt: 1,
          updatedAt: 1,
          correctionRootId: f.acceptedId,
          correctionPredecessorId: previous,
          correctionDepth: depth,
        });
        await ctx.db.patch(previous, {
          status: 'withdrawn',
          withdrawnAt: 0,
          correctionSuccessorId: child,
        });
        previous = child;
      }
      await ctx.db.patch(f.acceptedId, { correctionCurrentId: previous });
    });
    const result = f.owner.query(readStats, {});
    if (edges === 50)
      await expect(result).resolves.toMatchObject({ contributionCount: 1, acceptedCount: 1 });
    else await expect(result).rejects.toThrow(/correction lineage/);
  });

  it.each(['owner', 'manager'] as const)(
    'denies %s recompute and performs zero writes when intake is closed',
    async (actor) => {
      const f = await fixture();
      vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
      await expect(f[actor].mutation(recompute, { userId: f.ownerId })).rejects.toThrow();
      expect(await f.t.run((ctx) => ctx.db.query('changaUserStats').collect())).toHaveLength(0);
    }
  );

  it.each(['feedback', 'audio-prompt', 'audio-field', 'audio-template'] as const)(
    'excludes text-typed %s tasks consistently from every metric',
    async (kind) => {
      const f = await fixture();
      await f.t.run(async (ctx) => {
        await ctx.db.patch(f.taskId, { status: 'open' });
        if (kind === 'feedback') await ctx.db.patch(f.taskId, { domain: 'ai_correction' });
        if (kind === 'audio-prompt')
          await ctx.db.patch(f.taskId, { promptAudioAssetId: 'legacy-audio' });
        if (kind === 'audio-field')
          await ctx.db.patch(f.taskId, {
            promptFields: [{ id: 'audio', label: 'Audio', inputType: 'audio', required: true }],
          });
        if (kind === 'audio-template') {
          const templateId = await ctx.db.insert('changaTaskTemplates', {
            name: 'Audio-backed text',
            taskType: 'phrase_translation',
            instructions: 'Listen',
            sourceMode: 'prompted',
            inputSchema: [],
            outputSchema: [],
            requiresAudio: true,
            requiresTranslation: true,
            requiresValidationCount: 2,
            templateVersion: 1,
            isActive: true,
            createdBy: f.ownerId,
            createdAt: 1,
          });
          await ctx.db.patch(f.taskId, { templateId, templateVersion: 1 });
        }
        await ctx.db.insert('changaCuratedExamples', {
          sourceSubmissionId: f.acceptedId,
          exampleType: 'parallel_text',
          languageCode: 'sw',
          targetText: 'private copy',
          releaseStatus: 'approved',
          createdAt: 1,
        });
      });
      expect(await f.owner.query(readStats, {})).toMatchObject({
        contributionCount: 0,
        validationCount: 0,
      });
      expect(await f.owner.query(languageStats, { languageCode: 'sw' })).toMatchObject({
        openTasks: 0,
        submissions: 0,
        curatedExamples: 0,
      });
    }
  );

  it.each(['private-draft', 'replaced-source', 'ownerless-source'] as const)(
    'does not count reviewer evidence from a %s',
    async (kind) => {
      const f = await fixture();
      await f.t.run((ctx) =>
        ctx.db.patch(
          f.peerSourceId,
          kind === 'private-draft'
            ? { status: 'draft' }
            : kind === 'ownerless-source'
              ? { userId: undefined }
              : { correctionSuccessorId: f.acceptedId }
        )
      );
      expect(await f.owner.query(readStats, {})).toMatchObject({
        validationCount: 0,
        reviewAgreementSampleSize: 0,
      });
    }
  );

  it('excludes a mixed audio/text campaign from text-pilot progress', async () => {
    const f = await fixture();
    await f.t.run((ctx) =>
      ctx.db.insert('changaCampaigns', {
        title: 'Mixed',
        description: 'Contains unsupported media',
        languageCode: 'sw',
        taskTypes: ['phrase_translation', 'audio_reading'],
        goalCount: 1,
        currentCount: 0,
        startAt: 1,
        status: 'active',
        createdBy: f.managerId,
        createdAt: 1,
      })
    );
    expect(await f.owner.query(languageStats, { languageCode: 'sw' })).toMatchObject({
      activeCampaigns: 0,
    });
  });

  it.each([1e300, Date.now() + 86_400_000])(
    'reports unavailable timing for an invalid or future timestamp %s',
    async (timestamp) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.acceptedId, { submittedAt: timestamp }));
      expect(await f.owner.query(readStats, {})).toMatchObject({
        contributionCount: 1,
        timingAvailable: false,
        lastActiveAt: null,
        lastActiveDate: null,
        streakDays: 0,
      });
    }
  );

  it('requires an admitted owner and rejects foreign selection even from an app moderator', async () => {
    const f = await fixture();
    await expect(f.t.query(readStats, {})).rejects.toThrow();
    await expect(f.guest.query(readStats, {})).rejects.toThrow();
    await expect(f.owner.query(readStats, { userId: f.reviewerId })).rejects.toThrow(
      /authenticated owner/
    );
    await expect(f.outsider.query(readStats, { userId: f.ownerId })).rejects.toThrow();
    await expect(f.manager.query(readStats, { userId: f.ownerId })).rejects.toThrow(
      /authenticated owner/
    );
    await expect(f.owner.query(readStats, { expectedClerkId: 'wrong-subject' })).rejects.toThrow();
    await expect(f.owner.query(languageStats, { languageCode: 'en' })).rejects.toThrow();
  });

  it('counts current logical work and distinguishes accept-vote frequency from terminal outcome agreement', async () => {
    const f = await fixture();
    const result = await f.owner.query(readStats, { expectedClerkId: ownerSubject });
    expect(result).toMatchObject({
      contributionCount: 1,
      acceptedCount: 1,
      validationCount: 1,
      acceptRate: 1,
      reviewAcceptVoteRate: 1,
      reviewAgreementRate: 0,
      reviewAgreementSampleSize: 1,
      lastActiveAt: 0,
      complete: true,
      metricBasis: 'changa-pilot-current-v1',
      trustScoreFormulaVersion: 'pilot-heuristic-v1',
    });
    expect(result.denominators.acceptRate.denominator).toBe(1);
    expect(result.denominators.reviewAgreementRate.denominator).toBe(1);
  });

  it('recomputes from source records, ignores poisoned cache values, and is idempotent', async () => {
    const f = await fixture();
    const cacheId = await f.t.run((ctx) =>
      ctx.db.insert('changaUserStats', {
        userId: f.ownerId,
        contributionCount: 999,
        validationCount: 999,
        acceptRate: 0.99,
        reviewAgreementRate: 0.99,
        trustScore: 999,
        streakDays: 999,
        lastActiveDate: '2099-01-01',
        topLanguages: ['xx'],
        badges: ['invented'],
      })
    );
    const first = await f.owner.mutation(recompute, { userId: f.ownerId });
    const afterFirst = await f.t.run((ctx) => ctx.db.get(cacheId));
    const second = await f.owner.mutation(recompute, { userId: f.ownerId });
    const managerRepeat = await f.manager.mutation(recompute, { userId: f.ownerId });
    const afterSecond = await f.t.run((ctx) => ctx.db.get(cacheId));
    expect(first).toBe(cacheId);
    expect(second).toBe(cacheId);
    expect(managerRepeat).toBe(cacheId);
    expect(afterFirst?.contributionCount).toBe(1);
    expect(afterFirst?.trustScore).toBe(afterSecond?.trustScore);
    expect(afterFirst?.lastActiveDate).toBe('1970-01-01T00:00:00.000Z');
    expect(afterFirst?.badges).toEqual(['invented']);
    await expect(f.manager.mutation(recompute, { userId: f.outsiderId })).rejects.toThrow(
      /cohort member/
    );
    expect((await f.t.run((ctx) => ctx.db.get(cacheId)))?.contributionCount).toBe(1);
  });

  it('returns calibration unavailable without scanning evidence and retires boolean writers without writes', async () => {
    const f = await fixture();
    await expect(
      f.owner.query(calibration, { languageCode: 'sw', expectedClerkId: ownerSubject })
    ).resolves.toEqual({
      sampleSize: 0,
      goldAccuracy: null,
      available: false,
      reason: 'no_revision_bound_gold_evidence',
    });
    await expect(f.owner.query(calibration, { userId: f.reviewerId })).rejects.toThrow();
    const before = await f.t.run((ctx) => ctx.db.query('changaUserStats').collect());
    await expect(
      f.reviewer.mutation(retiredWriter, {
        userId: f.ownerId,
        voteAccepted: true,
        agreesWithOutcome: true,
      })
    ).rejects.toThrow(/retired/);
    const after = await f.t.run((ctx) => ctx.db.query('changaUserStats').collect());
    expect(after).toEqual(before);
  });

  it('fails explicitly at owner history limit plus one instead of returning a capped total', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const taskId = await ctx.db.insert('changaTasks', {
        taskType: 'phrase_translation',
        languageCode: 'sw',
        priority: 'normal',
        status: 'closed',
        targetSubmissionCount: 1,
        targetValidationCount: 1,
        createdAt: 1,
      });
      for (let index = 0; index < 1001; index++)
        await ctx.db.insert('changaSubmissions', {
          taskId,
          userId: f.ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          consent: {
            isGranted: true,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal',
          status: 'draft',
          updatedAt: index,
        });
    });
    await expect(f.owner.query(readStats, {})).rejects.toThrow(/owned source rows/);
  });

  it('counts an immutable correction lineage once at its current leaf', async () => {
    const f = await fixture();
    const rootId = await f.t.run(async (ctx) => {
      const rootId = await ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.ownerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'Thanks',
        targetText: 'old',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        status: 'needs_fix',
        revision: 1,
        reviewRound: 0,
        correctionDepth: 0,
        submittedAt: 20,
        updatedAt: 20,
      });
      const leafId = await ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.ownerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'Thanks',
        targetText: 'asante',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        status: 'validated',
        revision: 2,
        reviewRound: 0,
        correctionDepth: 1,
        correctionPredecessorId: rootId,
        correctionRootId: rootId,
        submittedAt: 30,
        updatedAt: 30,
      });
      await ctx.db.patch(rootId, {
        correctionSuccessorId: leafId,
        correctionRootId: rootId,
        correctionCurrentId: leafId,
      });
      return rootId;
    });
    const result = await f.owner.query(readStats, {});
    expect(result.contributionCount).toBe(2);
    expect(result.acceptedCount).toBe(2);
    await f.t.run((ctx) => ctx.db.patch(rootId, { correctionCurrentId: undefined }));
    await expect(f.owner.query(readStats, {})).rejects.toThrow(/correction lineage is ambiguous/);
  });

  it('excludes drafts, timestamp-zero withdrawals, and unsupported media while exposing missing timing', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const make = (
        status: 'draft' | 'submitted',
        fields: { submittedAt?: number; withdrawnAt?: number } = {}
      ) =>
        ctx.db.insert('changaSubmissions', {
          taskId: f.taskId,
          userId: f.ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          sourceText: 'Thanks',
          targetText: 'asante',
          consent: {
            isGranted: true,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal',
          status,
          updatedAt: 50,
          ...fields,
        });
      await make('draft');
      await make('submitted', { submittedAt: 40, withdrawnAt: 0 });
      const audioTask = await ctx.db.insert('changaTasks', {
        taskType: 'audio_reading',
        languageCode: 'sw',
        priority: 'normal',
        status: 'closed',
        targetSubmissionCount: 1,
        targetValidationCount: 1,
        createdAt: 1,
      });
      await ctx.db.insert('changaSubmissions', {
        taskId: audioTask,
        userId: f.ownerId,
        submissionType: 'audio_reading',
        languageCode: 'sw',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        status: 'validated',
        submittedAt: 45,
        updatedAt: 45,
      });
      await make('submitted');
    });
    const result = await f.owner.query(readStats, {});
    expect(result.contributionCount).toBe(2);
    expect(result.acceptedCount).toBe(1);
    expect(result.inReviewCount).toBe(1);
    expect(result.draftCount).toBe(1);
    expect(result.timingAvailable).toBe(false);
    expect(result.lastActiveAt).toBeNull();
    expect(result.streakDays).toBe(0);
  });

  it('excludes duplicate current votes and stale-round or untagged legacy votes', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (const vote of [
        { vote: 'accept' as const, sourceRevision: 2, reviewRound: 3, requestKey: 'duplicate-key' },
        {
          vote: 'accept' as const,
          sourceRevision: 2,
          reviewRound: 3,
          requestKey: 'duplicate-retry',
        },
        { vote: 'accept' as const, sourceRevision: 1, reviewRound: 3, requestKey: 'old-revision' },
        { vote: 'reject' as const, requestKey: 'legacy-untagged' },
      ])
        await ctx.db.insert('changaValidationVotes', {
          submissionId: f.peerSourceId,
          validatorId: f.ownerId,
          validatorRole: 'peer',
          createdAt: 20,
          ...vote,
        });
    });
    const result = await f.owner.query(readStats, {});
    expect(result.validationCount).toBe(0);
    expect(result.reviewAgreementSampleSize).toBe(0);
    expect(result.reviewAgreementRate).toBe(0);
  });

  it('treats a retry/edit row once and excludes unresolved or contradictory decisions from agreement', async () => {
    const f = await fixture();
    const voteId = await f.t.run((ctx) =>
      ctx.db
        .query('changaValidationVotes')
        .withIndex('by_validator', (q) => q.eq('validatorId', f.ownerId))
        .first()
    );
    await f.t.run(async (ctx) => {
      if (!voteId) throw new Error('fixture vote missing');
      await ctx.db.patch(voteId._id, { vote: 'reject', requestKey: 'review-one-edited' });
      await ctx.db.insert('changaDecisions', {
        submissionId: f.peerSourceId,
        decision: 'accepted',
        resolverId: f.reviewerId,
        createdAt: 13,
        sourceRevision: 2,
        reviewRound: 3,
      });
    });
    const result = await f.owner.query(readStats, {});
    expect(result.validationCount).toBe(1);
    expect(result.reviewAcceptVoteRate).toBe(0);
    expect(result.reviewAgreementSampleSize).toBe(0);
    expect(result.reviewAgreementRate).toBe(0);
  });

  it('rejects reviewer vote overflow above 200', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let index = 0; index < 200; index++)
        await ctx.db.insert('changaValidationVotes', {
          submissionId: f.peerSourceId,
          validatorId: f.ownerId,
          validatorRole: 'peer',
          vote: 'accept',
          createdAt: index,
          sourceRevision: 2,
          reviewRound: 3,
          requestKey: `overflow-${index}`,
        });
    });
    await expect(f.owner.query(readStats, {})).rejects.toThrow(/reviewer votes/);
  });

  it('accepts each exact 1,000 row and 200 vote bound', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let index = 0; index < 999; index++)
        await ctx.db.insert('changaSubmissions', {
          taskId: f.taskId,
          userId: f.ownerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          consent: {
            isGranted: true,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal',
          status: 'draft',
          updatedAt: index,
        });
      for (let index = 0; index < 199; index++)
        await ctx.db.insert('changaValidationVotes', {
          submissionId: f.peerSourceId,
          validatorId: f.ownerId,
          validatorRole: 'peer',
          vote: 'accept',
          createdAt: index,
          sourceRevision: 2,
          reviewRound: 3,
          requestKey: `exact-${index}`,
        });
    });
    const result = await f.owner.query(readStats, {});
    expect(result.draftCount).toBe(999);
    expect(result.contributionCount).toBe(1);
    expect(result.validationCount).toBe(0);
  });

  it('accepts an exact 1,000 record language task category', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let index = 0; index < 1000; index++)
        await ctx.db.insert('changaTasks', {
          taskType: 'phrase_translation',
          languageCode: 'sw',
          priority: 'normal',
          status: 'open',
          targetSubmissionCount: 1,
          targetValidationCount: 1,
          createdAt: index,
        });
    });
    const language = await f.owner.query(languageStats, { languageCode: 'sw' });
    expect(language.openTasks).toBe(1000);
    expect(language.complete).toBe(true);
  });

  it('keeps unresolved current votes in the vote denominator but out of agreement', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const unresolvedId = await ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.reviewerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'Unresolved source',
        targetText: 'Text',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        status: 'in_validation',
        revision: 4,
        reviewRound: 1,
        submittedAt: 20,
        updatedAt: 20,
      });
      await ctx.db.insert('changaValidationVotes', {
        submissionId: unresolvedId,
        validatorId: f.ownerId,
        validatorRole: 'peer',
        vote: 'minor_fix',
        createdAt: 21,
        sourceRevision: 4,
        reviewRound: 1,
        requestKey: 'unresolved-current',
      });
    });
    const result = await f.owner.query(readStats, {});
    expect(result.validationCount).toBe(2);
    expect(result.reviewAcceptVoteRate).toBe(0.5);
    expect(result.reviewAgreementSampleSize).toBe(1);
    expect(result.reviewAgreementRate).toBe(0);
  });

  it('matches a moderator-resolved needs-fix outcome using immutable decision evidence', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const sourceId = await ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.reviewerId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        sourceText: 'Please correct this',
        targetText: 'text',
        consent: {
          isGranted: true,
          allowTraining: false,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: 1,
        },
        license: 'internal',
        status: 'needs_fix',
        revision: 5,
        reviewRound: 2,
        submittedAt: 25,
        updatedAt: 25,
      });
      await ctx.db.insert('changaValidationVotes', {
        submissionId: sourceId,
        validatorId: f.ownerId,
        validatorRole: 'peer',
        vote: 'minor_fix',
        createdAt: 26,
        sourceRevision: 5,
        reviewRound: 2,
        requestKey: 'resolved-needs-fix',
      });
      await ctx.db.insert('changaDecisions', {
        submissionId: sourceId,
        decision: 'needs_fix',
        resolution: 'needs_fix',
        resolverId: f.reviewerId,
        createdAt: 27,
        sourceRevision: 5,
        reviewRound: 2,
      });
    });
    const result = await f.owner.query(readStats, {});
    expect(result.validationCount).toBe(2);
    expect(result.reviewAgreementSampleSize).toBe(2);
    expect(result.reviewAgreementRate).toBe(0.5);
  });

  it('fails on per-source decision overflow before a cache write', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let index = 0; index < 201; index++)
        await ctx.db.insert('changaDecisions', {
          submissionId: f.peerSourceId,
          decision: 'rejected',
          resolverId: f.reviewerId,
          createdAt: index,
          sourceRevision: 2,
          reviewRound: 3,
        });
    });
    await expect(f.owner.mutation(recompute, { userId: f.ownerId })).rejects.toThrow(
      /current decision evidence/
    );
    expect(await f.t.run((ctx) => ctx.db.query('changaUserStats').collect())).toEqual([]);
  });

  it('rejects duplicate cache rows before recomputation writes', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const cache = {
        userId: f.ownerId,
        contributionCount: 8,
        validationCount: 0,
        acceptRate: 0,
        reviewAgreementRate: 0,
        trustScore: 0,
        streakDays: 0,
      };
      await ctx.db.insert('changaUserStats', cache);
      await ctx.db.insert('changaUserStats', cache);
    });
    await expect(f.owner.mutation(recompute, { userId: f.ownerId })).rejects.toThrow(
      /cache is ambiguous/
    );
    const rows = await f.t.run((ctx) => ctx.db.query('changaUserStats').collect());
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.contributionCount === 8)).toBe(true);
  });

  it('enforces the aggregate 2,000 decision evidence budget with a global sentinel', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let sourceIndex = 0; sourceIndex < 11; sourceIndex++) {
        const sourceId = await ctx.db.insert('changaSubmissions', {
          taskId: f.taskId,
          userId: f.reviewerId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          sourceText: `source ${sourceIndex}`,
          targetText: 'text',
          consent: {
            isGranted: true,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: 1,
          },
          license: 'internal',
          status: 'rejected',
          revision: 1,
          reviewRound: 0,
          submittedAt: 1,
          updatedAt: 1,
        });
        await ctx.db.insert('changaValidationVotes', {
          submissionId: sourceId,
          validatorId: f.ownerId,
          validatorRole: 'peer',
          vote: 'reject',
          createdAt: sourceIndex,
          sourceRevision: 1,
          reviewRound: 0,
          requestKey: `total-${sourceIndex}`,
        });
        for (let decisionIndex = 0; decisionIndex < 200; decisionIndex++)
          await ctx.db.insert('changaDecisions', {
            submissionId: sourceId,
            decision: 'rejected',
            resolverId: f.reviewerId,
            createdAt: decisionIndex,
            sourceRevision: 1,
            reviewRound: 0,
          });
      }
    });
    await expect(f.owner.mutation(recompute, { userId: f.ownerId })).rejects.toThrow(
      /total decision evidence/
    );
    expect(await f.t.run((ctx) => ctx.db.query('changaUserStats').collect())).toEqual([]);
  });

  it('bounds each language category at 1,000 rows plus sentinel', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let index = 0; index < 1001; index++)
        await ctx.db.insert('changaTasks', {
          taskType: 'phrase_translation',
          languageCode: 'sw',
          priority: 'normal',
          status: 'open',
          targetSubmissionCount: 1,
          targetValidationCount: 1,
          createdAt: index,
        });
    });
    await expect(f.owner.query(languageStats, { languageCode: 'sw' })).rejects.toThrow(
      /category exceeds/
    );
  });
});
