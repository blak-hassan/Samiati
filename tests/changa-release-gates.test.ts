import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attachSubmissionAsset,
  createDraftSubmission,
  startClaimedSubmission,
  submitSubmission,
  withdrawDraftSubmission,
} from '../convex/changa/submissions';
import {
  approveCuratedExample,
  createDatasetRelease,
  listCuratedCandidates,
  listDatasetReleaseCandidates,
  promoteSubmissionToCuratedExample,
  retireCuratedExample,
} from '../convex/changa/curation';

type Args = Record<string, unknown>;
type MockCtx = {
  auth: { getUserIdentity: ReturnType<typeof vi.fn> };
  db: {
    query: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    insert: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  storage: { getMetadata: ReturnType<typeof vi.fn> };
  scheduler: { runAfter: ReturnType<typeof vi.fn> };
};

function handler(registered: unknown) {
  return (registered as { _handler: (ctx: MockCtx, args: Args) => Promise<unknown> })._handler;
}

function context(identity: { subject: string } | null = { subject: 'clerk-user' }): MockCtx {
  const queryChain = {
    withIndex: vi.fn(function (this: typeof queryChain) {
      return this;
    }),
    filter: vi.fn(function (this: typeof queryChain) {
      return this;
    }),
    collect: vi.fn(async () => []),
    take: vi.fn(async () => [{ _id: 'user-1', clerkId: 'clerk-user', role: 'moderator', isGuest: false }]),
    first: vi.fn(async () => null),
    unique: vi.fn(async () => ({ _id: 'user-1', clerkId: 'clerk-user', role: 'moderator' })),
  };
  return {
    auth: { getUserIdentity: vi.fn(async () => identity) },
    db: {
      query: vi.fn(() => queryChain),
      get: vi.fn(async () => null),
      insert: vi.fn(async () => 'inserted-id'),
      patch: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
    storage: { getMetadata: vi.fn(async () => null) },
    scheduler: { runAfter: vi.fn(async () => undefined) },
  };
}

const intakeKeys = ['SAMIATI_ENABLE_CHANGA_INTAKE', 'SAMIATI_ENABLE_DATASET_RELEASE'] as const;
const previousEnv = new Map<string, string | undefined>();
beforeEach(() => {
  for (const key of intakeKeys) {
    previousEnv.set(key, process.env[key]);
    delete process.env[key];
  }
});
afterEach(() => {
  for (const key of intakeKeys) {
    const value = previousEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('Changa intake capability', () => {
  it('blocks create, start, submit and asset attach before database, storage or scheduler work', async () => {
    const endpoints: Array<[unknown, Args]> = [
      [
        createDraftSubmission,
        { taskId: 'task-1', submissionType: 'transcription', languageCode: 'sw' },
      ],
      [
        startClaimedSubmission,
        {
          claimId: 'claim-1',
          consent: { isGranted: true, allowTraining: true },
          consentPolicyVersion: 'v1',
        },
      ],
      [submitSubmission, { submissionId: 'submission-1', targetText: 'answer' }],
      [
        attachSubmissionAsset,
        {
          submissionId: 'submission-1',
          storageId: 'storage-1',
          assetType: 'audio',
          mimeType: 'audio/webm',
        },
      ],
    ];
    for (const [endpoint, args] of endpoints) {
      const ctx = context();
      await expect(handler(endpoint)(ctx, args)).rejects.toThrow('Feature unavailable');
      expect(ctx.db.query).not.toHaveBeenCalled();
      expect(ctx.db.insert).not.toHaveBeenCalled();
      expect(ctx.db.patch).not.toHaveBeenCalled();
      expect(ctx.db.delete).not.toHaveBeenCalled();
      expect(ctx.storage.getMetadata).not.toHaveBeenCalled();
      expect(ctx.scheduler.runAfter).not.toHaveBeenCalled();
    }
  });

  it('keeps intake independent from the dataset-release flag', async () => {
    process.env.SAMIATI_ENABLE_DATASET_RELEASE = 'true';
    const ctx = context();
    await expect(
      handler(createDraftSubmission)(ctx, {
        taskId: 'task-1',
        submissionType: 'transcription',
        languageCode: 'sw',
      })
    ).rejects.toThrow('Feature unavailable');
    expect(ctx.db.insert).not.toHaveBeenCalled();
  });

  it('retains authentication, ownership, task and consent checks when enabled', async () => {
    process.env.SAMIATI_ENABLE_CHANGA_INTAKE = 'true';
    process.env.SAMIATI_ENABLE_CHANGA_PILOT = 'true';
    process.env.SAMIATI_CHANGA_PILOT_SUBJECTS = 'clerk-user';
    process.env.SAMIATI_CHANGA_PILOT_LANGUAGES = 'sw';
    const anonymous = context(null);
    await expect(
      handler(createDraftSubmission)(anonymous, {
        taskId: 'task-1',
        submissionType: 'transcription',
        languageCode: 'sw',
      })
    ).rejects.toThrow('This draft writer is retired');

    const noTrainingConsent = context();
    await expect(
      handler(startClaimedSubmission)(noTrainingConsent, {
        claimId: 'claim-1',
        consent: { isGranted: true, allowTraining: false },
        consentPolicyVersion: 'v1',
      })
    ).rejects.toThrow('Training consent is required');

    const foreignSubmission = context();
    foreignSubmission.db.get.mockResolvedValue({
      _id: 'submission-1',
      userId: 'someone-else',
      status: 'draft',
    });
    await expect(
      handler(submitSubmission)(foreignSubmission, { submissionId: 'submission-1' })
    ).rejects.toThrow('Unauthorized');
    expect(foreignSubmission.db.patch).not.toHaveBeenCalled();

    const mismatchedTask = context();
    await expect(
      handler(createDraftSubmission)(mismatchedTask, {
        taskId: 'task-1',
        submissionType: 'transcription',
        languageCode: 'sw',
      })
    ).rejects.toThrow('This draft writer is retired');
    expect(mismatchedTask.db.insert).not.toHaveBeenCalled();
  });

  it('leaves draft withdrawal available while intake is disabled', async () => {
    const ctx = context();
    ctx.db.get.mockResolvedValue({
      _id: 'submission-1',
      userId: 'user-1',
      status: 'draft',
      taskId: 'task-1',
    });
    await expect(
      handler(withdrawDraftSubmission)(ctx, { submissionId: 'submission-1' })
    ).resolves.toBe('submission-1');
    expect(ctx.db.patch).toHaveBeenCalledWith(
      'submission-1',
      expect.objectContaining({ status: 'withdrawn' })
    );
  });
});

describe('dataset release capability', () => {
  const releaseEndpoints: Array<[unknown, Args]> = [
    [listDatasetReleaseCandidates, {}],
    [
      promoteSubmissionToCuratedExample,
      { submissionId: 'submission-1', exampleType: 'translation' },
    ],
    [approveCuratedExample, { exampleId: 'example-1', releaseStatus: 'approved' }],
    [createDatasetRelease, { name: 'Pilot', version: 'v1' }],
  ];

  it('blocks extraction and release writes before any database reads or mutations', async () => {
    for (const [endpoint, args] of releaseEndpoints) {
      const ctx = context();
      await expect(handler(endpoint)(ctx, args)).rejects.toThrow('Feature unavailable');
      expect(ctx.db.query).not.toHaveBeenCalled();
      expect(ctx.db.get).not.toHaveBeenCalled();
      expect(ctx.db.insert).not.toHaveBeenCalled();
      expect(ctx.db.patch).not.toHaveBeenCalled();
      expect(ctx.db.delete).not.toHaveBeenCalled();
    }
  });

  it('keeps intake independent from dataset release and retains moderator authorization', async () => {
    process.env.SAMIATI_ENABLE_CHANGA_INTAKE = 'true';
    const ctx = context();
    await expect(handler(listDatasetReleaseCandidates)(ctx, {})).rejects.toThrow(
      'Feature unavailable'
    );
    expect(ctx.db.query).not.toHaveBeenCalled();

    process.env.SAMIATI_ENABLE_DATASET_RELEASE = 'true';
    const anonymous = context(null);
    await expect(
      handler(createDatasetRelease)(anonymous, { name: 'Pilot', version: 'v1' })
    ).rejects.toThrow('Unauthorized');
    const nonModerator = context();
    nonModerator.db.query.mockImplementation(() => ({
      withIndex: vi.fn().mockReturnThis(),
      unique: vi.fn(async () => ({ _id: 'user-1', clerkId: 'clerk-user', role: 'member' })),
    }));
    await expect(
      handler(createDatasetRelease)(nonModerator, { name: 'Pilot', version: 'v1' })
    ).rejects.toThrow('Unauthorized');
  });

  it('allows internal review candidate reads without enabling extraction', async () => {
    const ctx = context();
    await expect(handler(listCuratedCandidates)(ctx, {})).resolves.toEqual([]);
    expect(ctx.db.query).toHaveBeenCalled();
  });

  it('allows moderator retirement while dataset release is disabled', async () => {
    const ctx = context();
    ctx.db.get.mockResolvedValue({ _id: 'example-1', releaseStatus: 'approved' });
    await expect(handler(retireCuratedExample)(ctx, { exampleId: 'example-1' })).resolves.toBe(
      'example-1'
    );
    expect(ctx.db.patch).toHaveBeenCalledWith('example-1', { releaseStatus: 'retired' });

    const approve = context();
    approve.db.get.mockResolvedValue({ _id: 'example-1', releaseStatus: 'approved' });
    await expect(
      handler(approveCuratedExample)(approve, { exampleId: 'example-1', releaseStatus: 'retired' })
    ).resolves.toBe('example-1');
    expect(approve.db.patch).toHaveBeenCalledWith(
      'example-1',
      expect.objectContaining({ releaseStatus: 'retired' })
    );
  });
});
