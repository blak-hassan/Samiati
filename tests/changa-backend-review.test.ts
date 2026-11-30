// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
const tasks = api.changa.tasks;
const submissions = api.changa.submissions;
const owner = 'review-owner';
const other = 'review-other';
const consent = {
  isGranted: true,
  allowTraining: true,
  allowResearch: false,
  allowPublicAttribution: false,
  grantedAt: 10,
};
const consentPolicyVersion = 'changa-pilot-v1';

async function fixture(capacity = 1) {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', `${owner},${other}`);
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (subject: string) => ({
      clerkId: subject,
      email: `${subject}@example.test`,
      name: subject,
      handle: subject,
      avatar: '',
      role: 'member' as const,
      isGuest: false,
    });
    const userId = await ctx.db.insert('users', user(owner));
    const otherId = await ctx.db.insert('users', user(other));
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'open',
      targetSubmissionCount: capacity,
      targetValidationCount: 0,
      promptSourceText: 'Translate this prompt',
      createdAt: 1,
    });
    return { userId, otherId, taskId };
  });
  return { t, ...ids, actor: t.withIdentity({ subject: owner }) };
}

async function savedFixture(capacity = 1) {
  const f = await fixture(capacity);
  const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
  const saveArgs = {
    claimId: claim.claimId,
    expectedClerkId: owner,
    expectedDraftVersion: 0,
    requestKey: 'save-original',
    targetText: 'private unsent answer',
  };
  const receipt = await f.actor.mutation(submissions.saveTaskDraft, saveArgs);
  return { ...f, claim, receipt, saveArgs };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('independent Changa backend review', () => {
  it.each(['reviewer', 'admin'] as const)(
    'keeps unsent drafts owner-only against %s reads',
    async (role) => {
      const f = await savedFixture();
      await f.t.run(async (ctx) => {
        if (role === 'admin') await ctx.db.patch(f.otherId, { role: 'admin' });
        else
          await ctx.db.insert('changaRoleGrants', {
            userId: f.otherId,
            languageCode: 'sw',
            role: 'community_reviewer',
            grantedBy: f.userId,
            status: 'active',
            grantedAt: 1,
          });
      });
      const foreign = f.t.withIdentity({ subject: other });
      await expect(
        foreign.query(submissions.getSubmission, { submissionId: f.receipt.submissionId })
      ).rejects.toThrow();
      await expect(
        foreign.query(submissions.getSubmissionProcessingRuns, {
          submissionId: f.receipt.submissionId,
        })
      ).rejects.toThrow();
      expect(
        await f.actor.query(submissions.getSubmission, { submissionId: f.receipt.submissionId })
      ).toMatchObject({ targetText: 'private unsent answer' });
      if (role === 'admin') {
        expect(await foreign.query(submissions.listAllSubmissions, {})).toEqual([]);
        expect(await foreign.query(submissions.listUserSubmissions, { userId: f.userId })).toEqual(
          []
        );
      }
    }
  );

  it.each([
    { count: 50, age: 1000, allowed: false },
    { count: 49, age: 1000, allowed: true },
    { count: 300, age: 2 * 60 * 60 * 1000, allowed: false },
    { count: 299, age: 2 * 60 * 60 * 1000, allowed: true },
  ])(
    'enforces exact velocity boundary $count, allowed=$allowed',
    async ({ count, age, allowed }) => {
      const f = await savedFixture();
      const now = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(now);
      await f.t.run(async (ctx) => {
        for (let i = 0; i < count; i++)
          await ctx.db.insert('changaSubmissions', {
            taskId: f.taskId,
            userId: f.userId,
            submissionType: 'phrase_translation',
            languageCode: 'sw',
            status: 'withdrawn',
            withdrawnAt: 0,
            submittedAt: now - age,
            updatedAt: now - age,
            consent,
            license: 'internal',
          });
      });
      const request = f.actor.mutation(submissions.submitSubmission, {
        submissionId: f.receipt.submissionId,
        expectedDraftVersion: 1,
        submitRequestKey: 'submit-boundary',
        consent,
        consentPolicyVersion,
      });
      if (allowed) await expect(request).resolves.toBe(f.receipt.submissionId);
      else {
        await expect(request).rejects.toThrow('submission limit');
        expect(await f.t.run((ctx) => ctx.db.query('changaConsentRecords').collect())).toEqual([]);
        expect(await f.t.run((ctx) => ctx.db.query('changaProcessingRuns').collect())).toEqual([]);
      }
    }
  );

  it.each(['save', 'start'] as const)(
    'counts a live draft and its claim exactly once through %s',
    async (operation) => {
      const f = await fixture();
      const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
      const submissionId =
        operation === 'save'
          ? (
              await f.actor.mutation(submissions.saveTaskDraft, {
                claimId: claim.claimId,
                expectedClerkId: owner,
                expectedDraftVersion: 0,
                requestKey: 'live-draft',
                targetText: 'answer',
              })
            ).submissionId
          : await f.actor.mutation(submissions.startClaimedSubmission, {
              claimId: claim.claimId,
              consent,
              consentPolicyVersion,
            });
      await expect(
        f.t.withIdentity({ subject: other }).mutation(tasks.claimTask, { taskId: f.taskId })
      ).rejects.toThrow('capacity');
      await expect(f.actor.mutation(tasks.claimTask, { taskId: f.taskId })).resolves.toMatchObject({
        claimId: claim.claimId,
      });
      await expect(
        f.actor.mutation(submissions.submitSubmission, {
          submissionId,
          targetText: 'answer',
          consent,
          consentPolicyVersion,
        })
      ).resolves.toBe(submissionId);
      await expect(
        f.t.withIdentity({ subject: other }).mutation(tasks.claimTask, { taskId: f.taskId })
      ).rejects.toThrow('capacity');
    }
  );

  it.each(['release', 'skip', 'expiry'] as const)(
    'reclaims capacity after %s while preserving private text',
    async (transition) => {
      const f = await savedFixture();
      if (transition === 'release')
        await f.actor.mutation(tasks.releaseTaskClaim, { claimId: f.claim.claimId });
      else if (transition === 'skip')
        await f.actor.mutation(tasks.skipTask, { claimId: f.claim.claimId });
      else await f.t.run((ctx) => ctx.db.patch(f.claim.claimId, { expiresAt: 0 }));
      await expect(
        f.t.withIdentity({ subject: other }).mutation(tasks.claimTask, { taskId: f.taskId })
      ).resolves.toHaveProperty('claimId');
      expect(
        await f.actor.query(submissions.getMyTaskDraft, {
          taskId: f.taskId,
          expectedClerkId: owner,
        })
      ).toMatchObject({ targetText: 'private unsent answer' });
      if (transition === 'expiry') {
        await expect(f.actor.mutation(tasks.claimTask, { taskId: f.taskId })).rejects.toThrow();
        await expect(
          f.actor.mutation(submissions.submitSubmission, {
            submissionId: f.receipt.submissionId,
            expectedDraftVersion: 1,
            consent,
            consentPolicyVersion,
          })
        ).rejects.toThrow();
      }
    }
  );

  it('withdraws an active draft claim with every intake/pilot control closed', async () => {
    const f = await savedFixture();
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'false');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', '');
    await f.actor.mutation(submissions.withdrawDraftSubmission, {
      submissionId: f.receipt.submissionId,
    });
    expect(await f.t.run((ctx) => ctx.db.get(f.claim.claimId))).toMatchObject({
      status: 'released',
    });
    expect(await f.t.run((ctx) => ctx.db.get(f.receipt.submissionId))).toMatchObject({
      status: 'withdrawn',
      targetText: 'private unsent answer',
    });
  });

  it.each(['claim', 'submit'] as const)(
    'safely reacquires an expired private draft through %s when capacity is free',
    async (operation) => {
      const f = await savedFixture();
      await f.t.run((ctx) => ctx.db.patch(f.claim.claimId, { expiresAt: 0 }));
      if (operation === 'claim') {
        await expect(
          f.actor.mutation(tasks.claimTask, { taskId: f.taskId })
        ).resolves.toMatchObject({ claimId: f.claim.claimId });
      } else {
        await expect(
          f.actor.mutation(submissions.submitSubmission, {
            submissionId: f.receipt.submissionId,
            expectedDraftVersion: 1,
            consent,
            consentPolicyVersion,
          })
        ).resolves.toBe(f.receipt.submissionId);
      }
    }
  );

  it.each([
    { field: 'submissionType', expired: false },
    { field: 'submissionType', expired: true },
    { field: 'languageCode', expired: false },
    { field: 'languageCode', expired: true },
  ] as const)(
    'rejects draft $field mismatch when returning or recovering a claim, expired=$expired',
    async ({ field, expired }) => {
      const f = await savedFixture();
      vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,en');
      await f.t.run(async (ctx) => {
        await ctx.db.patch(
          f.receipt.submissionId,
          field === 'submissionType'
            ? { submissionType: 'sentence_translation' }
            : { languageCode: 'en' }
        );
        if (expired) await ctx.db.patch(f.claim.claimId, { expiresAt: 0 });
      });
      await expect(f.actor.mutation(tasks.claimTask, { taskId: f.taskId })).rejects.toThrow();
      expect(await f.t.run((ctx) => ctx.db.get(f.claim.claimId))).toMatchObject({
        expiresAt: expired ? 0 : f.claim.expiresAt,
      });
    }
  );

  it('enforces the account claim ceiling when submit renews an expired active claim', async () => {
    const f = await savedFixture();
    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.claim.claimId, { expiresAt: 0 });
      const { _id, _creationTime, ...record } = (await ctx.db.get(f.taskId))!;
      void _id;
      void _creationTime;
      for (let i = 0; i < 10; i++) {
        const taskId = await ctx.db.insert('changaTasks', record);
        await ctx.db.insert('changaTaskClaims', {
          taskId,
          userId: f.userId,
          status: 'active',
          claimedAt: Date.now(),
          expiresAt: Date.now() + 100000,
        });
      }
    });
    await expect(
      f.actor.mutation(submissions.submitSubmission, {
        submissionId: f.receipt.submissionId,
        expectedDraftVersion: 1,
        consent,
        consentPolicyVersion,
      })
    ).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.get(f.receipt.submissionId))).toMatchObject({
      status: 'draft',
      draftVersion: 1,
    });
    expect(await f.t.run((ctx) => ctx.db.query('changaConsentRecords').collect())).toEqual([]);
  });

  it.each(['save', 'start'] as const)(
    'validates reverse links before returning %s retry receipts',
    async (operation) => {
      const f = await fixture();
      const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
      const saveArgs = {
        claimId: claim.claimId,
        expectedClerkId: owner,
        expectedDraftVersion: 0,
        requestKey: 'retry',
        targetText: 'answer',
      };
      const startArgs = {
        claimId: claim.claimId,
        consent,
        consentPolicyVersion,
        startRequestKey: 'retry',
      };
      if (operation === 'save') await f.actor.mutation(submissions.saveTaskDraft, saveArgs);
      else await f.actor.mutation(submissions.startClaimedSubmission, startArgs);
      await f.t.run((ctx) => ctx.db.patch(claim.claimId, { submissionId: undefined }));
      const retry =
        operation === 'save'
          ? f.actor.mutation(submissions.saveTaskDraft, saveArgs)
          : f.actor.mutation(submissions.startClaimedSubmission, startArgs);
      await expect(retry).rejects.toThrow();
    }
  );

  it.each(['save', 'start'] as const)(
    'validates submission scope before returning %s retry receipts',
    async (operation) => {
      const f = await fixture();
      const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
      const saveArgs = {
        claimId: claim.claimId,
        expectedClerkId: owner,
        expectedDraftVersion: 0,
        requestKey: 'retry',
        targetText: 'answer',
      };
      const startArgs = {
        claimId: claim.claimId,
        consent,
        consentPolicyVersion,
        startRequestKey: 'retry',
      };
      const id =
        operation === 'save'
          ? (await f.actor.mutation(submissions.saveTaskDraft, saveArgs)).submissionId
          : await f.actor.mutation(submissions.startClaimedSubmission, startArgs);
      await f.t.run((ctx) => ctx.db.patch(id, { submissionType: 'sentence_translation' }));
      const retry =
        operation === 'save'
          ? f.actor.mutation(submissions.saveTaskDraft, saveArgs)
          : f.actor.mutation(submissions.startClaimedSubmission, startArgs);
      await expect(retry).rejects.toThrow();
    }
  );

  it('does not acknowledge an unbound start key that can be reused for another task', async () => {
    const f = await fixture(2);
    const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
    await f.actor.mutation(submissions.startClaimedSubmission, {
      claimId: claim.claimId,
      consent,
      consentPolicyVersion,
    });
    const secondTaskId = await f.t.run(async (ctx) => {
      const task = (await ctx.db.get(f.taskId))!;
      const { _id, _creationTime, ...record } = task;
      void _id;
      void _creationTime;
      return ctx.db.insert('changaTasks', record);
    });
    const secondClaim = await f.actor.mutation(tasks.claimTask, { taskId: secondTaskId });
    const firstKeyedCall = f.actor.mutation(submissions.startClaimedSubmission, {
      claimId: claim.claimId,
      consent,
      consentPolicyVersion,
      startRequestKey: 'bind-on-existing',
    });
    try {
      await firstKeyedCall;
    } catch {
      return;
    } // An explicit rejection is also safe; it cannot acknowledge an unbound receipt.
    await expect(
      f.actor.mutation(submissions.startClaimedSubmission, {
        claimId: secondClaim.claimId,
        consent,
        consentPolicyVersion,
        startRequestKey: 'bind-on-existing',
      })
    ).rejects.toThrow();
  });

  it('rejects legacy unlinked owned drafts instead of inserting another through start', async () => {
    const f = await fixture(2);
    const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
    await f.t.run((ctx) =>
      ctx.db.insert('changaSubmissions', {
        taskId: f.taskId,
        userId: f.userId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        status: 'draft',
        consent,
        license: 'internal',
        updatedAt: 1,
      })
    );
    await expect(
      f.actor.mutation(submissions.startClaimedSubmission, {
        claimId: claim.claimId,
        consent,
        consentPolicyVersion,
      })
    ).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toHaveLength(1);
  });

  it('rejects ambiguous duplicate active claims', async () => {
    const f = await fixture(2);
    const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
    await f.t.run(async (ctx) => {
      const { _id, _creationTime, ...record } = (await ctx.db.get(claim.claimId))!;
      void _id;
      void _creationTime;
      await ctx.db.insert('changaTaskClaims', record);
    });
    await expect(f.actor.mutation(tasks.claimTask, { taskId: f.taskId })).rejects.toThrow();
    await expect(f.actor.query(tasks.getActiveTaskClaim, { taskId: f.taskId })).rejects.toThrow();
  });

  it('does not create a draft when legacy active claims already exceed task capacity', async () => {
    const f = await fixture();
    const claim = await f.actor.mutation(tasks.claimTask, { taskId: f.taskId });
    await f.t.run((ctx) =>
      ctx.db.insert('changaTaskClaims', {
        taskId: f.taskId,
        userId: f.otherId,
        status: 'active',
        claimedAt: Date.now(),
        expiresAt: Date.now() + 100000,
      })
    );
    await expect(
      f.actor.mutation(submissions.startClaimedSubmission, {
        claimId: claim.claimId,
        consent,
        consentPolicyVersion,
      })
    ).rejects.toThrow();
    expect(await f.t.run((ctx) => ctx.db.query('changaSubmissions').collect())).toEqual([]);
  });

  it.each(['read', 'save'] as const)(
    'rejects noncanonical persisted language on owner draft %s',
    async (operation) => {
      const f = await savedFixture();
      vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng');
      await f.t.run(async (ctx) => {
        await ctx.db.patch(f.taskId, { languageCode: 'sh' });
        await ctx.db.patch(f.receipt.submissionId, { languageCode: 'sh' });
      });
      const request =
        operation === 'read'
          ? f.actor.query(submissions.getMyTaskDraft, { taskId: f.taskId, expectedClerkId: owner })
          : f.actor.mutation(submissions.saveTaskDraft, {
              ...f.saveArgs,
              requestKey: 'new-save',
              expectedDraftVersion: 1,
            });
      await expect(request).rejects.toThrow();
    }
  );
});
