// @vitest-environment node
import { convexTest } from 'convex-test';
import { afterEach, expect, it, vi } from 'vitest';
import { makeFunctionReference } from 'convex/server';
import { api } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
afterEach(() => vi.unstubAllEnvs());

it('opens the first text campaign to signed-in contributors without exposing review or new consent scopes', async () => {
  for (const [key, value] of Object.entries({
    SAMIATI_ENABLE_CHANGA_PILOT: 'true',
    SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY: 'true',
    SAMIATI_CHANGA_PILOT_SUBJECTS: 'owner-reviewer',
    SAMIATI_CHANGA_PILOT_LANGUAGES: 'sw',
    SAMIATI_CHANGA_BOOTSTRAP_FIRST_TEXT: 'true',
    SAMIATI_ENABLE_CHANGA_INTAKE: 'false',
    SAMIATI_CHANGA_OPEN_ACCESS: 'false',
  }))
    vi.stubEnv(key, value);
  const t = convexTest(schema, modules);
  for (const subject of ['owner-reviewer', 'new-contributor']) {
    await t.run((ctx) =>
      ctx.db.insert('users', {
        clerkId: subject,
        handle: subject,
        name: subject,
        email: subject + '@example.test',
        avatar: '',
        role: 'member',
        isGuest: false,
      })
    );
  }
  const writer = t.withIdentity({ subject: 'new-contributor' });
  const reviewer = t.withIdentity({ subject: 'owner-reviewer' });
  const expectedClerkId = 'new-contributor';
  const getAccess = () => writer.query(api.changa.tasks.getPilotAccess, { expectedClerkId });
  expect(await getAccess()).toEqual({ status: 'unavailable' });

  const bootstrap = makeFunctionReference<'mutation'>(
    'changa/firstPublicText:prepareFirstTextCampaign'
  );
  await expect(t.mutation(bootstrap, { reviewerClerkId: 'new-contributor' })).rejects.toThrow();
  await expect(t.mutation(bootstrap, { reviewerClerkId: 'owner-reviewer' })).resolves.toMatchObject(
    { tasks: 5, reviewerRole: 'community_reviewer' }
  );
  await expect(t.mutation(bootstrap, { reviewerClerkId: 'owner-reviewer' })).rejects.toThrow();
  vi.stubEnv('SAMIATI_CHANGA_BOOTSTRAP_FIRST_TEXT', 'false');
  vi.stubEnv('SAMIATI_CHANGA_OPEN_ACCESS', 'true');
  expect(await getAccess()).toEqual({ status: 'unavailable' });
  vi.stubEnv('SAMIATI_CHANGA_PUBLIC_TEXT_ROUND', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  expect(await getAccess()).toMatchObject({
    status: 'ready',
    languages: ['sw'],
    canWrite: true,
    canManage: false,
  });
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'true');
  expect(await getAccess()).toEqual({ status: 'unavailable' });
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'false');
  expect(await t.query(api.changa.tasks.getPilotAccess, { expectedClerkId })).toEqual({
    status: 'unavailable',
  });

  const tasks = await writer.query(api.changa.tasks.listAvailableTasks, {
    languageCode: 'sw',
    expectedClerkId,
  });
  expect(tasks).toHaveLength(5);
  const taskId = tasks[0]._id;
  const policy = await writer.query(api.changa.submissions.getTaskConsent, {
    taskId,
    expectedClerkId,
  });
  expect(policy).toMatchObject({ privateReviewOnly: true, requiredScopes: ['collection_storage'] });
  const { claimId } = await writer.mutation(api.changa.tasks.claimTask, {
    taskId,
    expectedClerkId,
  });
  const draft = await writer.mutation(api.changa.submissions.saveTaskDraft, {
    claimId,
    expectedClerkId,
    expectedDraftVersion: 0,
    requestKey: 'first-public-draft',
    targetText: 'Tutakutana sokoni baada ya chakula cha mchana.',
  });
  const consent = {
    isGranted: true,
    allowTraining: false,
    allowResearch: false,
    allowPublicAttribution: false,
    grantedAt: Date.now(),
  };
  const submission = {
    submissionId: draft.submissionId,
    expectedClerkId,
    expectedDraftVersion: draft.draftVersion,
    submitRequestKey: 'first-public-submit',
    consentPolicyVersion: policy.policyVersion,
    consent,
  };
  await expect(
    writer.mutation(api.changa.submissions.submitSubmission, {
      ...submission,
      consent: { ...consent, allowTraining: true },
    })
  ).rejects.toThrow('private review consent only');
  await writer.mutation(api.changa.submissions.submitSubmission, submission);
  await expect(
    writer.query(api.changa.validation.listValidationQueue, {
      expectedClerkId,
      languageCode: 'sw',
    })
  ).rejects.toThrow();
  await expect(
    reviewer.query(api.changa.validation.listValidationQueue, {
      expectedClerkId: 'owner-reviewer',
      languageCode: 'sw',
    })
  ).resolves.toEqual(
    expect.arrayContaining([expect.objectContaining({ _id: draft.submissionId })])
  );
  await expect(
    reviewer.mutation(api.changa.validation.submitValidationVote, {
      submissionId: draft.submissionId,
      expectedClerkId: 'owner-reviewer',
      vote: 'accept',
    })
  ).resolves.toMatchObject({ status: 'validated' });
  expect(await t.run((ctx) => ctx.db.query('changaConsentRecords').collect())).toMatchObject([
    { scopes: ['collection_storage'], attributionPreference: 'private' },
  ]);
});
