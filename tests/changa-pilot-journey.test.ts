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
  await writer.mutation(api.changa.submissions.submitSubmission, {
    submissionId: draft.submissionId,
    expectedDraftVersion: draft.draftVersion,
    expectedClerkId: 'pilot-writer',
    submitRequestKey: 'fixture-submit-v1',
    consentPolicyVersion: 'changa-pilot-v1',
    consent: {
      isGranted: true,
      allowTraining: false,
      allowResearch: false,
      allowPublicAttribution: false,
      grantedAt: Date.now(),
    },
  });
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
  ).toMatchObject({ acceptedCount: 1, occupiedSlots: 1 });
});
