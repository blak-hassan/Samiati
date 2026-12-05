// @vitest-environment node
import { convexTest } from 'convex-test';
import { afterEach, expect, it, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');

afterEach(() => vi.unstubAllEnvs());

it('takes a repeatable text campaign from manager fixture to accepted contributor activity', async () => {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'pilot-manager,pilot-writer,pilot-reviewer');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  const t = convexTest(schema, modules);
  const actorUserId = await t.run(async (ctx) => {
    const ids = await Promise.all(
      (['pilot-manager', 'pilot-writer', 'pilot-reviewer'] as const).map((subject) =>
        ctx.db.insert('users', {
          clerkId: subject,
          handle: subject,
          name: subject,
          avatar: '',
          email: `${subject}@example.test`,
          role: subject === 'pilot-writer' ? 'member' : 'moderator',
          isGuest: false,
        })
      )
    );
    return ids[0];
  });
  const fixture = await t.mutation(internal.changa.pilotFixtures.seedTextPilot, {
    actorUserId,
    languageCode: 'sw',
  });
  const taskId = fixture.taskIds[1];
  const manager = t.withIdentity({ subject: 'pilot-manager' });
  const writer = t.withIdentity({ subject: 'pilot-writer' });
  const reviewer = t.withIdentity({ subject: 'pilot-reviewer' });
  const sessionId = 'd8da52aa-cc7a-47ca-90b1-d4b15b19faac';
  await writer.mutation(api.changa.pilotTelemetry.recordInteraction, {
    expectedClerkId: 'pilot-writer',
    sessionId,
    event: 'task_started',
    taskId,
  });
  expect(
    (
      await manager.query(api.changa.admin.listTasks, {
        expectedClerkId: 'pilot-manager',
        languageCode: 'sw',
        status: 'open',
        paginationOpts: { cursor: null, numItems: 10 },
      })
    ).page
  ).toEqual(expect.arrayContaining([expect.objectContaining({ _id: taskId })]));
  expect(
    await writer.query(api.changa.tasks.listAvailableTasks, {
      expectedClerkId: 'pilot-writer',
      languageCode: 'sw',
    })
  ).toEqual(expect.arrayContaining([expect.objectContaining({ _id: taskId })]));

  const claim = await writer.mutation(api.changa.tasks.claimTask, {
    taskId,
    expectedClerkId: 'pilot-writer',
  });
  const draft = await writer.mutation(api.changa.submissions.saveTaskDraft, {
    claimId: claim.claimId,
    expectedClerkId: 'pilot-writer',
    expectedDraftVersion: 0,
    requestKey: 'fixture-draft-v1',
    targetText: 'Habari za asubuhi?',
  });
  const history = () =>
    writer.query(api.changa.activity.listMyContributionHistory, {
      expectedClerkId: 'pilot-writer',
      paginationOpts: { cursor: null, numItems: 10 },
    });
  expect((await history()).page).toMatchObject([{ _id: draft.submissionId, status: 'draft' }]);
  const submitArgs = {
    submissionId: draft.submissionId,
    expectedDraftVersion: draft.draftVersion,
    expectedClerkId: 'pilot-writer',
    submitRequestKey: 'fixture-submit-v1',
    pilotSessionId: sessionId,
    consentPolicyVersion: 'changa-pilot-v1',
    consent: {
      isGranted: true,
      allowTraining: false,
      allowResearch: false,
      allowPublicAttribution: false,
      grantedAt: Date.now(),
    },
  };
  await expect(
    writer.query(api.changa.submissions.getTaskConsent, {
      taskId,
      expectedClerkId: 'pilot-writer',
    })
  ).resolves.toMatchObject({ privateReviewOnly: true, requiredScopes: ['collection_storage'] });
  for (const scope of ['allowTraining', 'allowResearch', 'allowPublicAttribution'] as const) {
    await expect(
      writer.mutation(api.changa.submissions.submitSubmission, {
        ...submitArgs,
        consent: { ...submitArgs.consent, [scope]: true },
      })
    ).rejects.toThrow('This pilot accepts private review consent only.');
  }
  expect((await history()).page).toMatchObject([{ status: 'draft' }]);
  await writer.mutation(api.changa.submissions.submitSubmission, submitArgs);
  await expect(
    t.run(async (ctx) => ctx.db.query('changaConsentRecords').collect())
  ).resolves.toMatchObject([{ scopes: ['collection_storage'], attributionPreference: 'private' }]);
  await writer.mutation(api.changa.submissions.submitSubmission, submitArgs);
  expect((await history()).page).toMatchObject([{ status: 'in_validation' }]);
  const queue = await reviewer.query(api.changa.validation.listValidationQueue, {
    languageCode: 'sw',
    expectedClerkId: 'pilot-reviewer',
  });
  expect(queue).toEqual(
    expect.arrayContaining([expect.objectContaining({ _id: draft.submissionId })])
  );
  const result = await reviewer.mutation(api.changa.validation.submitValidationVote, {
    submissionId: draft.submissionId,
    expectedClerkId: 'pilot-reviewer',
    vote: 'accept',
  });
  expect(result.status).toBe('validated');
  expect((await history()).page).toMatchObject([{ _id: draft.submissionId, status: 'validated' }]);
  expect(
    await writer.query(api.changa.campaigns.getCampaignProgress, {
      campaignId: fixture.campaignId,
      expectedClerkId: 'pilot-writer',
    })
  ).toMatchObject({ acceptedCount: 1, myAcceptedCount: 1, occupiedSlots: 1 });
  await expect(
    writer.query(api.changa.stats.getUserContributionStats, { expectedClerkId: 'pilot-writer' })
  ).resolves.toMatchObject({ acceptedByLanguage: { sw: 1 } });

  const secondTaskId = fixture.taskIds[0];
  const secondClaim = await writer.mutation(api.changa.tasks.claimTask, {
    taskId: secondTaskId,
    expectedClerkId: 'pilot-writer',
  });
  const secondDraft = await writer.mutation(api.changa.submissions.saveTaskDraft, {
    claimId: secondClaim.claimId,
    expectedClerkId: 'pilot-writer',
    expectedDraftVersion: 0,
    requestKey: 'fixture-draft-v2',
    targetText: 'Asante',
  });
  await writer.mutation(api.changa.submissions.submitSubmission, {
    ...submitArgs,
    submitRequestKey: 'fixture-submit-v2',
    submissionId: secondDraft.submissionId,
    expectedDraftVersion: secondDraft.draftVersion,
  });

  await expect(
    writer.query(api.changa.pilotTelemetry.getPilotReport, {
      expectedClerkId: 'pilot-writer',
    })
  ).rejects.toThrow(/manager access denied/i);
  await expect(
    manager.query(api.changa.pilotTelemetry.getPilotReport, {
      expectedClerkId: 'pilot-manager',
    })
  ).resolves.toMatchObject({
    starts: 1,
    submissions: 2,
    firstContributors: 1,
    openedSessions: 1,
    submittingSessions: 1,
    secondTaskSessions: 1,
    reviewedRounds: 1,
    averageReviewMs: expect.any(Number),
    daySevenEligible: 0,
  });
  const telemetryRows = await t.run((ctx) => ctx.db.query('changaPilotTelemetryDays').collect());
  expect(JSON.stringify(telemetryRows)).not.toMatch(/Habari|Asante|pilot-writer/);
  await t.run((ctx) => ctx.db.patch(fixture.campaignId, { status: 'completed' }));
  await expect(
    writer.query(api.changa.campaigns.listRecentCampaignOutcomes, {
      expectedClerkId: 'pilot-writer',
      languageCode: 'sw',
    })
  ).resolves.toEqual([expect.objectContaining({ _id: fixture.campaignId })]);
  await expect(
    writer.query(api.changa.campaigns.getCampaignOutcome, {
      expectedClerkId: 'pilot-writer',
      campaignId: fixture.campaignId,
    })
  ).resolves.toMatchObject({ acceptedCount: 1, myAcceptedCount: 1, awaitingReview: 1 });
  await expect(
    reviewer.query(api.changa.campaigns.getCampaignOutcome, {
      expectedClerkId: 'pilot-reviewer',
      campaignId: fixture.campaignId,
    })
  ).resolves.toMatchObject({ acceptedCount: 1, myAcceptedCount: 0 });
});

it('counts only first-time contributors with a complete seven-day window and removes expired measurements', async () => {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'manager,returning,missing,new');
  const t = convexTest(schema, modules);
  const today = Math.floor(Date.now() / 86_400_000);
  const expired = await t.run(async (ctx) => {
    const users = await Promise.all(
      (['manager', 'returning', 'missing', 'new'] as const).map((subject) =>
        ctx.db.insert('users', {
          clerkId: subject,
          handle: subject,
          name: subject,
          avatar: '',
          email: `${subject}@example.test`,
          role: subject === 'manager' ? 'moderator' : 'member',
          isGuest: false,
        })
      )
    );
    const record = (userId: (typeof users)[number], day: number, firstSubmission: boolean) =>
      ctx.db.insert('changaPilotTelemetryDays', {
        userId,
        day,
        firstSubmission,
        submissions: 1,
        starts: 0,
        skips: 0,
        reviews: 0,
        reviewDurationMs: 0,
        sessions: [],
      });
    await record(users[1], today - 12, true);
    await record(users[1], today - 9, false);
    await record(users[2], today - 12, true);
    await record(users[2], today - 4, false);
    await record(users[3], today - 7, true);
    await record(users[3], today - 2, false);
    return record(users[1], today - 37, false);
  });
  const manager = t.withIdentity({ subject: 'manager' });
  await expect(
    manager.query(api.changa.pilotTelemetry.getPilotReport, {
      expectedClerkId: 'manager',
    })
  ).resolves.toMatchObject({
    firstContributors: 3,
    submissions: 6,
    daySevenEligible: 2,
    daySevenReturned: 1,
  });
  await t.mutation(internal.changa.pilotTelemetry.purgeExpiredTelemetry, {});
  expect(await t.run((ctx) => ctx.db.get(expired))).toBeNull();
});
