// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { api } from '../convex/_generated/api';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const page = { cursor: null, numItems: 20 };
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 100,
};
const policy = { consent, consentPolicyVersion: 'changa-pilot-v1' };
const clip = (last = 0) => {
  const data = new Uint8Array(64);
  data.set([0x1a, 0x45, 0xdf, 0xa3]);
  data[data.length - 1] = last;
  return { bytes: data.buffer, mimeType: 'audio/webm;codecs=opus' };
};

afterEach(() => vi.unstubAllEnvs());

async function setup() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'false');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'manager,writer,reviewer,outsider');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const users = await Promise.all(
      ['manager', 'writer', 'reviewer', 'outsider'].map((subject) =>
        ctx.db.insert('users', {
          clerkId: subject,
          handle: subject,
          name: subject,
          email: `${subject}@example.test`,
          avatar: '',
          isGuest: false,
          role: subject === 'manager' ? 'admin' : 'member',
        })
      )
    );
    await ctx.db.insert('changaRoleGrants', {
      userId: users[2],
      grantedBy: users[0],
      languageCode: 'sw',
      role: 'verified_expert',
      status: 'active',
      grantedAt: 1,
    });
  });
  return {
    t,
    writer: t.withIdentity({ subject: 'writer' }),
    manager: t.withIdentity({ subject: 'manager' }),
    reviewer: t.withIdentity({ subject: 'reviewer' }),
    outsider: t.withIdentity({ subject: 'outsider' }),
  };
}

const taskArgs = {
  languageCode: 'sw',
  taskType: 'audio_reading' as const,
  promptSourceText: 'Karibu nyumbani.',
  targetSubmissionCount: 2,
  targetValidationCount: 1,
};

it('gates real recordings, keeps playback private, and permits an immutable replacement', async () => {
  const { t, manager, writer, reviewer, outsider } = await setup();
  const create = () =>
    manager.mutation(api.changa.tasks.createTask, { ...taskArgs, recordingMode: 'read_phrase' });
  await expect(create()).rejects.toThrow('task unavailable');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'true');
  const taskId = await create();
  await expect(
    writer.query(api.changa.tasks.listRecordingModes, {
      languageCode: 'sw',
      expectedClerkId: 'writer',
    })
  ).resolves.toEqual(['read_phrase']);
  const claim = await writer.mutation(api.changa.tasks.claimTask, { taskId });
  const draft = await writer.mutation(api.changa.submissions.saveTaskDraft, {
    claimId: claim.claimId,
    expectedClerkId: 'writer',
    targetText: '',
    expectedDraftVersion: 0,
    requestKey: 'record-draft',
  });
  const args = {
    submissionId: draft.submissionId,
    expectedDraftVersion: draft.draftVersion,
    submitRequestKey: 'record-submit',
    ...policy,
  };
  await expect(writer.mutation(api.changa.submissions.submitSubmission, args)).rejects.toThrow(
    'required contribution format'
  );
  const submit = api.changa.submissions.submitAudioContribution;
  await expect(
    writer.action(submit, { ...args, ...clip(), consent: { ...consent, allowTraining: true } })
  ).rejects.toThrow('private collection');
  await expect(outsider.action(submit, { ...args, ...clip() })).rejects.toThrow(
    'draft is unavailable'
  );
  await expect(writer.action(submit, { ...args, ...clip() })).resolves.toBe(draft.submissionId);
  await expect(writer.action(submit, { ...args, ...clip() })).resolves.toBe(draft.submissionId);
  await expect(writer.action(submit, { ...args, ...clip(2) })).rejects.toThrow('another recording');
  await expect(
    writer.query(api.changa.activity.listMyContributionHistory, {
      expectedClerkId: 'writer',
      paginationOpts: page,
    })
  ).resolves.toMatchObject({ page: [{ status: 'in_validation', recordingMode: 'read_phrase' }] });
  const initialAssets = await t.run((ctx) => ctx.db.query('changaSubmissionAssets').collect());
  expect(initialAssets).toHaveLength(1);
  await expect(writer.query(api.changa.submissions.getSubmission, { submissionId: draft.submissionId })).resolves.toMatchObject({ assets: [] });
  expect(await t.run((ctx) => ctx.db.query('changaProcessingRuns').collect())).not.toEqual(
    expect.arrayContaining([expect.objectContaining({ processor: 'asr' })])
  );

  const bundle = await reviewer.query(api.changa.validation.getValidationBundle, {
    submissionId: draft.submissionId,
  });
  expect(bundle).toMatchObject({
    recordingMode: 'read_phrase',
    sourceText: 'Karibu nyumbani.',
    assets: [],
  });
  const playback = api.changa.validation.loadPrivateRecording;
  const playbackArgs = { submissionId: draft.submissionId, revision: 1, reviewRound: 0 };
  await expect(
    outsider.action(playback, { ...playbackArgs, expectedClerkId: 'outsider' })
  ).rejects.toThrow();
  await expect(
    writer.action(playback, { ...playbackArgs, expectedClerkId: 'writer' })
  ).rejects.toThrow();
  await expect(
    reviewer.action(playback, { ...playbackArgs, expectedClerkId: 'reviewer', revision: 0 })
  ).rejects.toThrow();
  await expect(
    reviewer.action(playback, { ...playbackArgs, expectedClerkId: 'reviewer' })
  ).resolves.toEqual({ bytes: clip().bytes, mimeType: 'audio/webm' });

  const vote = await reviewer.mutation(api.changa.validation.submitValidationVote, {
    submissionId: draft.submissionId,
    vote: 'minor_fix',
    issueCodes: ['audio_quality'],
    comment: 'Please record in a quieter room.',
  });
  expect(vote.status).toBe('needs_fix');
  const source = {
    parentSubmissionId: draft.submissionId,
    expectedClerkId: 'writer',
    expectedRevision: 1,
    expectedReviewRound: 0,
  };
  const saved = await writer.mutation(api.changa.corrections.saveCorrectionDraft, {
    ...source,
    targetText: '',
    expectedDraftVersion: 0,
    requestKey: 'record-fix-draft',
  });
  const fix = {
    ...source,
    expectedDraftVersion: saved.draftVersion,
    requestKey: 'record-fix-submit',
    ...policy,
    ...clip(1),
  };
  const correction = await writer.action(api.changa.corrections.submitAudioCorrection, fix);
  await expect(writer.action(api.changa.corrections.submitAudioCorrection, fix)).resolves.toEqual(
    correction
  );
  expect(await t.run((ctx) => ctx.storage.get(initialAssets[0].storageId))).toBeNull();
  await expect(
    reviewer.action(playback, { ...playbackArgs, expectedClerkId: 'reviewer' })
  ).rejects.toThrow();
  await expect(
    reviewer.action(playback, {
      submissionId: correction.submissionId,
      revision: 2,
      reviewRound: 0,
      expectedClerkId: 'reviewer',
    })
  ).resolves.toMatchObject({ bytes: clip(1).bytes });
});

it('requires both text and a fresh recording for pronunciation prompts', async () => {
  const { manager, writer, reviewer } = await setup();
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'true');
  const taskId = await manager.mutation(api.changa.tasks.createTask, {
    ...taskArgs,
    recordingMode: 'pronunciation',
  });
  const claim = await writer.mutation(api.changa.tasks.claimTask, { taskId });
  const draft = await writer.mutation(api.changa.submissions.saveTaskDraft, {
    claimId: claim.claimId,
    expectedClerkId: 'writer',
    targetText: '',
    expectedDraftVersion: 0,
    requestKey: 'paired-draft',
  });
  const args = {
    submissionId: draft.submissionId,
    expectedDraftVersion: draft.draftVersion,
    submitRequestKey: 'paired-submit',
    ...policy,
    ...clip(),
  };
  await expect(writer.action(api.changa.submissions.submitAudioContribution, args)).rejects.toThrow(
    'provide an answer'
  );
  await expect(
    writer.action(api.changa.submissions.submitAudioContribution, {
      ...args,
      targetText: 'Nyumbani',
      bytes: new ArrayBuffer(64),
    })
  ).rejects.toThrow('format could not be verified');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'false');
  await expect(
    writer.action(api.changa.submissions.submitAudioContribution, {
      ...args,
      targetText: 'Nyumbani',
    })
  ).rejects.toThrow('changaAudio');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_AUDIO', 'true');
  await writer.action(api.changa.submissions.submitAudioContribution, {
    ...args,
    targetText: 'Nyumbani',
  });
  await expect(
    reviewer.query(api.changa.validation.getValidationBundle, { submissionId: draft.submissionId })
  ).resolves.toMatchObject({ recordingMode: 'pronunciation', targetText: 'Nyumbani' });
});
