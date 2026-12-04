// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { api, internal } from '../convex/_generated/api';
import schema from '../convex/schema';
import type { Id } from '../convex/_generated/dataModel';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');

function configure(options: { openAccess?: boolean; datasetRelease?: boolean } = {}) {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,sheng');
  if (options.openAccess) {
    vi.stubEnv('SAMIATI_CHANGA_OPEN_ACCESS', 'true');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', '*');
  } else {
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'admin,langmod,reviewer,alice,bob,hidden');
  }
  if (options.datasetRelease) {
    vi.stubEnv('SAMIATI_ENABLE_DATASET_RELEASE', 'true');
  }
}

async function seedUsers() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const mk = (
      clerkId: string,
      role: 'admin' | 'moderator' | 'member' = 'member',
      extra: Partial<{ isGuest: boolean; profileVisible: boolean; showChanga: boolean }> = {}
    ) =>
      ctx.db.insert('users', {
        clerkId,
        email: `${clerkId}@example.test`,
        name: clerkId[0].toUpperCase() + clerkId.slice(1),
        handle: clerkId,
        avatar: '',
        role,
        isGuest: extra.isGuest ?? false,
        profileVisible: extra.profileVisible,
        showChanga: extra.showChanga,
      });
    const adminId = await mk('admin', 'admin');
    const langmodId = await mk('langmod', 'member');
    const reviewerId = await mk('reviewer', 'member');
    const aliceId = await mk('alice', 'member');
    const bobId = await mk('bob', 'member');
    const hiddenId = await mk('hidden', 'member', { showChanga: false });
    const guestId = await mk('guest', 'member', { isGuest: true });

    await ctx.db.insert('changaRoleGrants', {
      userId: langmodId,
      languageCode: 'sw',
      role: 'language_moderator',
      grantedBy: adminId,
      status: 'active',
      grantedAt: Date.now(),
    });
    return { adminId, langmodId, reviewerId, aliceId, bobId, hiddenId, guestId };
  });
  return {
    t,
    ids,
    admin: t.withIdentity({ subject: 'admin' }),
    langmod: t.withIdentity({ subject: 'langmod' }),
    reviewer: t.withIdentity({ subject: 'reviewer' }),
    alice: t.withIdentity({ subject: 'alice' }),
    bob: t.withIdentity({ subject: 'bob' }),
    hidden: t.withIdentity({ subject: 'hidden' }),
    guest: t.withIdentity({ subject: 'guest' }),
  };
}

afterEach(() => vi.unstubAllEnvs());

describe('Challenges end-to-end capabilities', () => {
  it('supports open-access shipping mode while still excluding guests', async () => {
    configure({ openAccess: true });
    const { t, guest } = await seedUsers();
    await t.run((ctx) =>
      ctx.db.insert('users', {
        clerkId: 'brand_new_public_user',
        email: 'new@example.test',
        name: 'New User',
        handle: 'newuser',
        avatar: '',
        role: 'member',
        isGuest: false,
      })
    );
    const publicUser = t.withIdentity({ subject: 'brand_new_public_user' });
    expect(
      await publicUser.query(api.changa.tasks.getPilotAccess, {
        expectedClerkId: 'brand_new_public_user',
      })
    ).toMatchObject({ status: 'ready', canWrite: true, canManage: false });
    expect(
      await guest.query(api.changa.tasks.getPilotAccess, { expectedClerkId: 'guest' })
    ).toEqual({ status: 'unavailable' });
  });

  it('lets trusted language moderators create drafts, bulk stock prompts, launch, and grant peer reviewers only for their language', async () => {
    configure();
    const { langmod, alice, ids } = await seedUsers();

    // Language moderator gets access only for 'sw'
    expect(
      await langmod.query(api.changa.admin.getAccess, { expectedClerkId: 'langmod' })
    ).toEqual({ status: 'ready', languages: ['sw'], canWrite: true });

    // Allowed to create draft challenge in 'sw'
    const campaignId = await langmod.mutation(api.changa.campaigns.createCampaign, {
      expectedClerkId: 'langmod',
      title: 'Kiswahili Market Phrases',
      description: 'Everyday market greetings and prices.',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 20,
      defaultValidationCount: 2,
      endAt: Date.now() + 7 * 86_400_000,
    });

    // Denied on 'sheng' (not granted)
    await expect(
      langmod.mutation(api.changa.campaigns.createCampaign, {
        expectedClerkId: 'langmod',
        title: 'Sheng attempt',
        description: 'Should fail',
        languageCode: 'sheng',
        taskTypes: ['phrase_translation'],
        goalCount: 10,
      })
    ).rejects.toThrow('Changa manager access denied');

    // Can bulk-import prompts directly onto a DRAFT challenge before activation!
    const imported = await langmod.mutation(api.changa.admin.bulkCreateTasks, {
      expectedClerkId: 'langmod',
      languageCode: 'sw',
      campaignId,
      taskType: 'phrase_translation',
      prompts: ['How much is this?', 'Good morning', 'Thank you very much'],
      targetSubmissionCount: 5,
      targetValidationCount: 2,
    });
    expect(imported.createdCount).toBe(3);

    // Can activate draft in 'sw'
    await langmod.mutation(api.changa.campaigns.activateCampaign, {
      expectedClerkId: 'langmod',
      campaignId,
    });

    // Can grant community_reviewer in 'sw', but cannot elevate to language_moderator
    await langmod.mutation(api.changa.reputation.grantChangaRole, {
      expectedClerkId: 'langmod',
      languageCode: 'sw',
      userId: ids.reviewerId,
      role: 'community_reviewer',
    });
    await expect(
      langmod.mutation(api.changa.reputation.grantChangaRole, {
        expectedClerkId: 'langmod',
        languageCode: 'sw',
        userId: ids.aliceId,
        role: 'language_moderator',
      })
    ).rejects.toThrow('Changa manager access denied');

    // Cohort reviewer search lists active reviewer
    const roster = await langmod.query(api.changa.admin.listCohortReviewers, {
      expectedClerkId: 'langmod',
      languageCode: 'sw',
      search: 'rev',
    });
    expect(roster.activeGrants.some((g) => g.userId === ids.reviewerId)).toBe(true);
    expect(roster.candidates.some((c) => c.userId === ids.reviewerId)).toBe(true);

    // Active challenge is visible to contributors
    const listed = await alice.query(api.changa.campaigns.listActiveCampaigns, {
      expectedClerkId: 'alice',
      languageCode: 'sw',
    });
    expect(listed.map((c) => c._id)).toContain(campaignId);
  });

  it('tracks accepted progress, public contributors leaderboard, challenge-scoped review queue, invites, cron completion, and Maktaba publishing', async () => {
    configure({ datasetRelease: true });
    const { t, ids, admin, reviewer, alice, bob, hidden } = await seedUsers();

    // Grant reviewer role
    await admin.mutation(api.changa.reputation.grantChangaRole, {
      expectedClerkId: 'admin',
      languageCode: 'sw',
      userId: ids.reviewerId,
      role: 'community_reviewer',
    });

    // Create two challenges (one target, one noise)
    const campaignId = await admin.mutation(api.changa.campaigns.createCampaign, {
      expectedClerkId: 'admin',
      title: 'Coastal Swahili Sprint',
      description: 'Collect verified Swahili phrases.',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 5,
      defaultValidationCount: 1,
      endAt: Date.now() + 3 * 86_400_000,
    });
    const otherCampaignId = await admin.mutation(api.changa.campaigns.createCampaign, {
      expectedClerkId: 'admin',
      title: 'Other Swahili Sprint',
      description: 'Unrelated challenge.',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 5,
    });

    const batch = await admin.mutation(api.changa.admin.bulkCreateTasks, {
      expectedClerkId: 'admin',
      languageCode: 'sw',
      campaignId,
      taskType: 'phrase_translation',
      prompts: ['Hello friend', 'See you soon'],
      targetSubmissionCount: 10,
      targetValidationCount: 1,
    });
    const otherBatch = await admin.mutation(api.changa.admin.bulkCreateTasks, {
      expectedClerkId: 'admin',
      languageCode: 'sw',
      campaignId: otherCampaignId,
      taskType: 'phrase_translation',
      prompts: ['Unrelated prompt'],
      targetSubmissionCount: 10,
      targetValidationCount: 1,
    });
    await admin.mutation(api.changa.campaigns.activateCampaign, {
      expectedClerkId: 'admin',
      campaignId,
    });
    await admin.mutation(api.changa.campaigns.activateCampaign, {
      expectedClerkId: 'admin',
      campaignId: otherCampaignId,
    });

    // Seed submissions with full rights & completed processing runs
    const now = Date.now();
    await t.run(async (ctx) => {
      const seedSubmission = async (
        taskId: Id<'changaTasks'>,
        userId: Id<'users'>,
        targetText: string,
        status: 'in_validation' | 'validated',
        publicExport: boolean
      ) => {
        const subId = await ctx.db.insert('changaSubmissions', {
          taskId,
          userId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          sourceText: 'Hello friend',
          targetText,
          consent: {
            isGranted: true,
            allowTraining: true,
            allowResearch: true,
            allowPublicAttribution: true,
            grantedAt: now,
          },
          consentPolicyVersion: 'changa-pilot-v1',
          license: publicExport ? 'cc-by-4.0' : 'internal',
          status,
          submittedAt: now,
          updatedAt: now,
        });
        await ctx.db.insert('changaConsentRecords', {
          userId,
          submissionId: subId,
          policyVersion: 'changa-pilot-v1',
          scopes: publicExport
            ? ['collection_storage', 'training', 'research', 'public_release', 'commercial_use']
            : ['collection_storage', 'training'],
          attributionPreference: 'public',
          grantedAt: now,
        });
        await ctx.db.insert('changaProcessingRuns', {
          submissionId: subId,
          processor: 'basic_task_check',
          status: 'completed',
          createdAt: now,
          completedAt: now,
        });
        return subId;
      };

      // Alice: 2 validated (1 public exportable, 1 internal training-only)
      await seedSubmission(batch.taskIds[0], ids.aliceId, 'Habari rafiki', 'validated', true);
      await seedSubmission(batch.taskIds[1], ids.aliceId, 'Tuonane baadaye', 'validated', false);
      // Bob: 1 in_validation waiting for review in target challenge
      await seedSubmission(batch.taskIds[0], ids.bobId, 'Mambo rafiki', 'in_validation', true);
      // Hidden profile user: 1 validated (should count in totalContributors, omitted from public list)
      await seedSubmission(batch.taskIds[1], ids.hiddenId, 'Tutaonana', 'validated', true);
      // Noise submission in OTHER challenge waiting for review
      await seedSubmission(otherBatch.taskIds[0], ids.bobId, 'Other answer', 'in_validation', true);
    });

    // 1. Challenge-scoped review queue returns ONLY target challenge's pending item
    const scopedQueue = await reviewer.query(api.changa.validation.listValidationQueue, {
      expectedClerkId: 'reviewer',
      languageCode: 'sw',
      campaignId,
    });
    expect(scopedQueue).toHaveLength(1);
    expect(scopedQueue[0].targetText).toBe('Mambo rafiki');

    // 2. Accepted-first progress metrics
    const progress = await alice.query(api.changa.campaigns.getCampaignProgress, {
      expectedClerkId: 'alice',
      campaignId,
    });
    expect(progress).toMatchObject({
      acceptedCount: 3,
      acceptedPercent: 60,
      remainingAcceptedCount: 2,
      acceptedGoalReached: false,
      inReviewCount: 1,
      myAcceptedCount: 2,
    });

    // 3. Public contributors board ranks Alice #1, respects hidden user privacy, never exposes email/clerkId
    const board = await bob.query(api.changa.campaigns.listChallengeContributors, {
      expectedClerkId: 'bob',
      campaignId,
    });
    expect(board.totalContributors).toBe(3);
    expect(board.contributors.map((c) => c.handle)).toEqual(['alice', 'bob']);
    expect(board.contributors[0]).toMatchObject({ rank: 1, acceptedCount: 2, submittedCount: 2 });
    expect(JSON.stringify(board)).not.toContain('example.test');
    expect(JSON.stringify(board)).not.toContain('hidden');

    // 4. Challenge-scoped invite code tracking
    const inviteCode = await alice.mutation(api.changa.invites.generateInviteCode, {
      campaignId,
      channel: 'whatsapp',
    });
    await bob.mutation(api.changa.invites.recordInviteClick, { inviteCode });
    await bob.mutation(api.changa.invites.recordInviteConversion, { inviteCode });
    const inviteStats = await alice.query(api.changa.invites.getChallengeInviteStats, {
      campaignId,
    });
    expect(inviteStats).toMatchObject({
      inviteCode,
      myClicks: 1,
      myConverted: 1,
      totalChallengeClicks: 1,
      totalChallengeConversions: 1,
    });

    // 5. Finish the challenge before publishing its eligible records.
    const release = {
      expectedClerkId: 'admin',
      campaignId,
      releaseName: 'Coastal Swahili Pack',
      version: 'coastal-sw-v1',
      releaseNotes: 'Verified community phrases.',
    };
    await expect(admin.mutation(api.changa.admin.publishChallengeToMaktaba, release)).rejects.toThrow(
      'Only completed challenges'
    );
    await admin.mutation(api.changa.admin.updateCampaign, {
      expectedClerkId: 'admin',
      campaignId,
      status: 'completed',
    });
    // Large draft queues must not crowd accepted submissions out of a release.
    await t.run(async (ctx) => {
      for (let draft = 0; draft < 501; draft++) {
        const submissionId = await ctx.db.insert('changaSubmissions', {
          taskId: batch.taskIds[0],
          userId: ids.aliceId,
          submissionType: 'phrase_translation',
          languageCode: 'sw',
          consent: {
            isGranted: false,
            allowTraining: false,
            allowResearch: false,
            allowPublicAttribution: false,
            grantedAt: now,
          },
          license: 'internal',
          status: 'draft',
          updatedAt: now,
        });
        await ctx.db.insert('changaTaskClaims', {
          taskId: batch.taskIds[0],
          userId: ids.aliceId,
          submissionId,
          status: 'expired',
          claimedAt: now - 2000,
          expiresAt: now - 1000,
        });
      }
    });
    const published = await admin.mutation(api.changa.admin.publishChallengeToMaktaba, release);
    expect(published).toMatchObject({
      exportedCount: 2, // Alice public + Hidden public
      candidateCount: 1, // Alice internal training-only
      skippedCount: 0,
    });

    // Verify published dataset immediately appears in Maktaba library queries!
    const maktabaReleases = await alice.query(api.changa.library.listDatasetReleases, {
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(maktabaReleases.page.some((r) => r._id === published.releaseId)).toBe(true);
    const maktabaExamples = await alice.query(api.changa.library.listDatasetExamples, {
      releaseId: published.releaseId,
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(maktabaExamples.page).toHaveLength(2);
    await expect(
      admin.mutation(api.changa.admin.publishChallengeToMaktaba, { ...release, version: 'retry' })
    ).rejects.toThrow('already has a Maktaba dataset');

    // 6. Completed challenge appears in listCompletedCampaigns with publishedReleaseId
    const completed = await alice.query(api.changa.campaigns.listCompletedCampaigns, {
      expectedClerkId: 'alice',
      languageCode: 'sw',
    });
    expect(completed.some((c) => c._id === campaignId)).toBe(true);
    const outcome = await alice.query(api.changa.campaigns.getCampaignOutcome, {
      expectedClerkId: 'alice',
      campaignId,
    });
    expect(outcome).toMatchObject({
      acceptedCount: 3,
      publishedReleaseId: published.releaseId,
    });

    // 7. Cron completes expired active challenges
    await t.run((ctx) =>
      ctx.db.patch(otherCampaignId, { startAt: Date.now() - 2000, endAt: Date.now() - 1000 })
    );
    const completedCount = await t.mutation(internal.changa.campaigns.completeExpiredCampaigns, {});
    expect(completedCount).toBe(1);
    const updatedOther = await t.run((ctx) => ctx.db.get(otherCampaignId));
    expect(updatedOther?.status).toBe('completed');
    await expect(
      admin.mutation(api.changa.admin.publishChallengeToMaktaba, {
        ...release,
        campaignId: otherCampaignId,
        version: 'empty-challenge-v1',
      })
    ).rejects.toThrow('no records eligible for public release');
    const emptyRelease = await t.run(async (ctx) => ({
      campaign: await ctx.db.get(otherCampaignId),
      release: await ctx.db
        .query('changaDatasetReleases')
        .withIndex('by_version', (q) => q.eq('version', 'empty-challenge-v1'))
        .first(),
    }));
    expect(emptyRelease.campaign?.publishedReleaseId).toBeUndefined();
    expect(emptyRelease.release).toBeNull();
    expect(hidden).toBeTruthy();
  });

  it('supports proposal Adapt-to-Draft and notifies the proposer', async () => {
    configure();
    const { t, ids, admin, alice } = await seedUsers();

    const proposalId = await alice.mutation(api.changa.campaigns.submitCampaignProposal, {
      expectedClerkId: 'alice',
      title: 'Nairobi Commute Phrases',
      description: 'Daily matatu and commute phrases.',
      languageCode: 'sw',
      taskTypes: ['phrase_translation'],
      goalCount: 80,
      suggestedDurationDays: 14,
      rationale: 'Missing from current translators.',
    });

    await admin.mutation(api.changa.campaigns.reviewCampaignProposal, {
      expectedClerkId: 'admin',
      proposalId,
      decision: 'adapted',
      reviewNote: 'Scoped to 40 items for a 7-day sprint.',
      adaptedDraft: {
        title: 'Nairobi Commute Sprint',
        goalCount: 40,
        durationDays: 7,
        defaultValidationCount: 2,
      },
    });

    const state = await t.run(async (ctx) => {
      const proposal = await ctx.db.get(proposalId);
      const created = proposal?.createdCampaignId ? await ctx.db.get(proposal.createdCampaignId) : null;
      const notices = await ctx.db
        .query('notifications')
        .withIndex('by_user', (q) => q.eq('userId', ids.aliceId))
        .collect();
      return { proposal, created, notices };
    });

    expect(state.proposal?.status).toBe('adapted');
    expect(state.created).toMatchObject({
      title: 'Nairobi Commute Sprint',
      goalCount: 40,
      defaultValidationCount: 2,
      status: 'draft',
    });
    expect(state.created?.endAt).toBeGreaterThan(Date.now());
    expect(state.notices.some((n) => n.type === 'challenge' && n.message.includes('adapted'))).toBe(
      true
    );
  });

  it('admits expanded Samiati languages (ki, luo), tracks admin taskCount, invites users directly, and notifies language speakers on launch', async () => {
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,sheng,en,ki,luo,luy,kam,kln,mer,mas,guz,so');
    vi.stubEnv('SAMIATI_CHANGA_OPEN_ACCESS', 'true');
    const { t, ids, admin, alice } = await seedUsers();

    // Give Alice Kikuyu on her profile so launch broadcast targets her
    await t.run(async (ctx) => {
      await ctx.db.patch(ids.aliceId, {
        languages: [{ id: 'ki', name: 'Kikuyu', level: 'Fluent', percent: 100 }],
      });
    });

    const kiChallengeId = await admin.mutation(api.changa.campaigns.createCampaign, {
      expectedClerkId: 'admin',
      title: 'Kikuyu Harvest Terms',
      description: 'Collect Gikuyu farming and harvest expressions.',
      languageCode: 'ki',
      taskTypes: ['lexicon_entry'],
      goalCount: 30,
    });

    // Admin listCampaigns reports taskCount: 0 before stocking
    const beforeStock = await admin.query(api.changa.admin.listCampaigns, {
      expectedClerkId: 'admin',
      languageCode: 'ki',
      status: 'draft',
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(beforeStock.page[0]).toMatchObject({ _id: kiChallengeId, taskCount: 0 });

    // Stock 2 prompts on the Kikuyu draft
    await admin.mutation(api.changa.admin.bulkCreateTasks, {
      expectedClerkId: 'admin',
      languageCode: 'ki',
      campaignId: kiChallengeId,
      taskType: 'lexicon_entry',
      prompts: ['Maize harvest', 'Short rains'],
      targetSubmissionCount: 5,
      targetValidationCount: 2,
    });

    const afterStock = await admin.query(api.changa.admin.listCampaigns, {
      expectedClerkId: 'admin',
      languageCode: 'ki',
      status: 'draft',
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(afterStock.page[0]).toMatchObject({ _id: kiChallengeId, taskCount: 2 });

    // Directly invite Bob as a reviewer for Kikuyu
    const inviteRes = await admin.mutation(api.changa.campaigns.inviteUserToChallenge, {
      expectedClerkId: 'admin',
      campaignId: kiChallengeId,
      targetUserId: ids.bobId,
      role: 'reviewer',
      message: 'Please help verify our Kikuyu terms.',
    });
    expect(inviteRes).toEqual({ invited: true, notified: true, grantedReviewer: true });

    // Activate with notifySpeakers: true -> notifies Alice (who has 'ki')
    await admin.mutation(api.changa.campaigns.activateCampaign, {
      expectedClerkId: 'admin',
      campaignId: kiChallengeId,
      notifySpeakers: true,
    });

    const { aliceNotices, bobNotices, bobRole } = await t.run(async (ctx) => ({
      aliceNotices: await ctx.db
        .query('notifications')
        .withIndex('by_user', (q) => q.eq('userId', ids.aliceId))
        .collect(),
      bobNotices: await ctx.db
        .query('notifications')
        .withIndex('by_user', (q) => q.eq('userId', ids.bobId))
        .collect(),
      bobRole: await ctx.db
        .query('changaRoleGrants')
        .withIndex('by_user_language', (q) =>
          q.eq('userId', ids.bobId).eq('languageCode', 'ki')
        )
        .first(),
    }));

    expect(
      aliceNotices.some((n) => n.type === 'challenge' && n.title.includes('Kikuyu Harvest Terms'))
    ).toBe(true);
    expect(
      bobNotices.some((n) => n.type === 'challenge' && n.message.includes('as a reviewer'))
    ).toBe(true);
    expect(bobRole?.role).toBe('community_reviewer');
    expect(alice).toBeTruthy();
  });
});
