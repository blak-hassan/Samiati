// @vitest-environment node
import { convexTest } from 'convex-test';
import { afterEach, expect, it, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
afterEach(() => vi.unstubAllEnvs());

it('remembers only a successful explicit private-text agreement, per account and policy', async () => {
  for (const [key, value] of Object.entries({
    SAMIATI_ENABLE_CHANGA_PILOT: 'true',
    SAMIATI_ENABLE_CHANGA_INTAKE: 'true',
    SAMIATI_CHANGA_PILOT_SUBJECTS: 'manager,writer,other',
    SAMIATI_CHANGA_PILOT_LANGUAGES: 'sw',
    SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY: 'true',
    SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES: 'true',
  }))
    vi.stubEnv(key, value);
  const t = convexTest(schema, modules);
  const [managerId] = await t.run(async (ctx) =>
    Promise.all(
      ['manager', 'writer', 'other'].map((subject) =>
        ctx.db.insert('users', {
          clerkId: subject,
          handle: subject,
          name: subject,
          avatar: '',
          isGuest: false,
          role: subject === 'manager' ? 'moderator' : 'member',
        })
      )
    )
  );
  const fixture = await t.mutation(internal.changa.pilotFixtures.seedTextPilot, {
    actorUserId: managerId,
    languageCode: 'sw',
  });
  const publish = (policyVersion: string) =>
    t.withIdentity({ subject: 'manager' }).mutation(api.changa.consent.publishConsentPolicy, {
      policyVersion,
      summaryText: 'Private review only',
      fullText: 'Text is stored for human review only.',
      requiredScopes: ['collection_storage'],
    });
  await publish('private-text-v1');
  const writer = t.withIdentity({ subject: 'writer' });
  const other = t.withIdentity({ subject: 'other' });
  expect(await t.query(api.changa.permissionPreferences.get, {})).toEqual({
    status: 'unavailable',
  });
  expect(await writer.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remember: true,
    remembered: false,
  });
  const getPolicy = (taskId: (typeof fixture.taskIds)[number]) =>
    writer.query(api.changa.submissions.getTaskConsent, { taskId, expectedClerkId: 'writer' });
  expect(await getPolicy(fixture.taskIds[1])).toMatchObject({
    rememberPrivateReview: true,
    rememberedPrivateReview: false,
  });
  const draft = async (taskId: (typeof fixture.taskIds)[number], key: string) => {
    const claim = await writer.mutation(api.changa.tasks.claimTask, {
      taskId,
      expectedClerkId: 'writer',
    });
    return writer.mutation(api.changa.submissions.saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: 'writer',
      expectedDraftVersion: 0,
      requestKey: 'draft-' + key,
      targetText: 'Habari za asubuhi?',
    });
  };
  const first = await draft(fixture.taskIds[1], 'one');
  const common = {
    expectedClerkId: 'writer',
    submitRequestKey: 'consent-test-one',
    consent: {
      isGranted: true,
      allowTraining: false,
      allowResearch: false,
      allowPublicAttribution: false,
      grantedAt: Date.now(),
    },
    consentPolicyVersion: 'private-text-v1',
  };
  const input = {
    ...common,
    submissionId: first.submissionId,
    expectedDraftVersion: first.draftVersion,
  };
  await expect(
    writer.mutation(api.changa.submissions.submitSubmission, {
      ...input,
      privateReviewPermission: 'remembered',
    })
  ).rejects.toThrow('permission changed');
  expect(await writer.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remembered: false,
  });
  await writer.mutation(api.changa.submissions.submitSubmission, {
    ...input,
    privateReviewPermission: 'explicit',
  });
  expect(await getPolicy(fixture.taskIds[2])).toMatchObject({
    rememberPrivateReview: true,
    rememberedPrivateReview: true,
  });
  expect(await other.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remembered: false,
  });

  const second = await draft(fixture.taskIds[2], 'two');
  await writer.mutation(api.changa.permissionPreferences.setRemember, { remember: false });
  expect(await getPolicy(fixture.taskIds[2])).toMatchObject({
    rememberPrivateReview: false,
    rememberedPrivateReview: false,
  });
  const secondInput = {
    ...common,
    submitRequestKey: 'consent-test-two',
    submissionId: second.submissionId,
    expectedDraftVersion: second.draftVersion,
  };
  await expect(
    writer.mutation(api.changa.submissions.submitSubmission, {
      ...secondInput,
      privateReviewPermission: 'remembered',
    })
  ).rejects.toThrow('permission changed');
  await writer.mutation(api.changa.submissions.submitSubmission, {
    ...secondInput,
    privateReviewPermission: 'explicit',
  });
  expect(await writer.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remember: false,
    remembered: false,
  });
  expect(await t.run(async (ctx) => ctx.db.query('changaConsentRecords').collect())).toMatchObject([
    { scopes: ['collection_storage'], attributionPreference: 'private' },
    { scopes: ['collection_storage'], attributionPreference: 'private' },
  ]);
  await writer.mutation(api.changa.permissionPreferences.setRemember, { remember: true });
  expect(await writer.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remember: true,
    remembered: false,
  });
  const extraId = await t
    .withIdentity({ subject: 'manager' })
    .mutation(api.changa.tasks.createTask, {
      expectedClerkId: 'manager',
      taskType: 'phrase_translation',
      languageCode: 'sw',
      promptSourceText: 'Good afternoon.',
      targetSubmissionCount: 1,
      targetValidationCount: 1,
    });
  const third = await draft(fixture.taskIds[0], 'three');
  await writer.mutation(api.changa.submissions.submitSubmission, {
    ...common,
    submitRequestKey: 'consent-test-three',
    submissionId: third.submissionId,
    expectedDraftVersion: third.draftVersion,
    privateReviewPermission: 'explicit',
  });
  expect(await writer.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remembered: true,
  });
  const extra = await draft(extraId, 'four');
  await expect(
    writer.mutation(api.changa.submissions.submitSubmission, {
      ...common,
      submitRequestKey: 'consent-test-four',
      submissionId: extra.submissionId,
      expectedDraftVersion: extra.draftVersion,
      privateReviewPermission: 'remembered',
    })
  ).resolves.toBe(extra.submissionId);
  await publish('private-text-v2');
  expect(await writer.query(api.changa.permissionPreferences.get, {})).toMatchObject({
    remembered: false,
  });
});
