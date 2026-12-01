// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { api } from '../convex/_generated/api';
import type { FunctionReturnType } from 'convex/server';
import schema from '../convex/schema';
import { enqueueSubmissionProcessing, runSubmissionChecks } from '../convex/changa/processing';
import type { Doc, Id } from '../convex/_generated/dataModel';

const modules = import.meta.glob('../convex/**/*.ts');
const consent = {
  isGranted: true,
  allowTraining: false,
  allowResearch: false,
  allowPublicAttribution: false,
};

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw,en');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'owner,other,reviewer,manager');
  const t = convexTest(schema, modules);
  const users = await t.run(async (ctx) => {
    const result = {} as Record<'owner' | 'other' | 'reviewer' | 'manager', Id<'users'>>;
    for (const subject of ['owner', 'other', 'reviewer', 'manager'] as const)
      result[subject] = await ctx.db.insert('users', {
        clerkId: subject,
        name: subject,
        handle: subject,
        email: `${subject}@example.test`,
        avatar: '',
        role: subject === 'manager' ? 'admin' : 'member',
        isGuest: false,
      });
    await ctx.db.insert('changaRoleGrants', {
      userId: result.reviewer,
      languageCode: 'sw',
      role: 'community_reviewer',
      status: 'active',
      grantedBy: result.manager,
      grantedAt: 1,
    });
    return result;
  });
  return {
    t,
    users,
    owner: t.withIdentity({ subject: 'owner' }),
    reviewer: t.withIdentity({ subject: 'reviewer' }),
    manager: t.withIdentity({ subject: 'manager' }),
  };
}

const taskFields = (i = 0): Omit<Doc<'changaTasks'>, '_id' | '_creationTime'> => ({
  taskType: 'phrase_translation',
  languageCode: 'sw',
  priority: 'normal',
  status: 'open',
  targetSubmissionCount: 100,
  targetValidationCount: 2,
  promptSourceText: `Prompt ${i}`,
  createdAt: i,
});

async function seedSources(
  f: Awaited<ReturnType<typeof fixture>>,
  count: number,
  owner?: Id<'users'>,
  status: 'submitted' | 'in_validation' = 'in_validation'
) {
  return f.t.run(async (ctx) => {
    const ids = [];
    for (let i = 0; i < count; i++) {
      const taskId = await ctx.db.insert('changaTasks', taskFields(i));
      const userId = owner ?? f.users.other;
      const submissionId = await ctx.db.insert('changaSubmissions', {
        taskId,
        userId,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        targetText: `Answer ${i}`,
        consent: { ...consent, grantedAt: 1 },
        consentPolicyVersion: 'changa-pilot-v1',
        license: 'internal',
        status,
        revision: 1,
        reviewRound: 0,
        submittedAt: 1,
        updatedAt: 1,
      });
      await ctx.db.insert('changaConsentRecords', {
        userId,
        submissionId,
        policyVersion: 'changa-pilot-v1',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 1,
      });
      ids.push({ taskId, submissionId });
    }
    return ids;
  });
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa collection and review capacity', () => {
  it('reaches every task beyond 100 with priority order, empty filtered pages and scoped cursors', async () => {
    const f = await fixture();
    const ids = await f.t.run(async (ctx) => {
      const result = [];
      for (let i = 0; i < 125; i++) result.push(await ctx.db.insert('changaTasks', taskFields(i)));
      result.push(await ctx.db.insert('changaTasks', { ...taskFields(0), priority: 'critical' }));
      return result;
    });
    const seen: Id<'changaTasks'>[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 20; i++) {
      const page: FunctionReturnType<typeof api.changa.tasks.listAvailableTasksPage> =
        await f.owner.query(api.changa.tasks.listAvailableTasksPage, {
          languageCode: 'sw',
          paginationOpts: { cursor, numItems: 17 },
        });
      seen.push(...page.page.map((task) => task._id));
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    expect(seen[0]).toBe(ids.at(-1));
    expect(new Set(seen)).toEqual(new Set(ids));
    expect(seen).toHaveLength(ids.length);
    await expect(
      f.owner.query(api.changa.tasks.listAvailableTasks, { languageCode: 'sw' })
    ).resolves.not.toThrow();
    await expect(
      f.owner.query(api.changa.tasks.listAvailableTasksPage, {
        languageCode: 'en',
        paginationOpts: { cursor, numItems: 17 },
      })
    ).rejects.toThrow('cursor');
    const hidden = await f.owner.query(api.changa.tasks.listAvailableTasksPage, {
      languageCode: 'sw',
      dialectCode: 'other',
      excludeTaskIds: [ids.at(-1)!],
      paginationOpts: { cursor: null, numItems: 1 },
    });
    expect(hidden.page).toEqual([]);
    expect(hidden.isDone).toBe(false);
  });

  it('reaches later eligible review work after 50 self-owned records without disclosing identities or votes', async () => {
    const f = await fixture();
    await seedSources(f, 60, f.users.reviewer);
    const eligible = await seedSources(f, 5);
    const seen: Id<'changaSubmissions'>[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 10; i++) {
      const page: FunctionReturnType<typeof api.changa.validation.listValidationQueuePage> =
        await f.reviewer.query(api.changa.validation.listValidationQueuePage, {
          languageCode: 'sw',
          paginationOpts: { cursor, numItems: 10 },
        });
      for (const item of page.page) {
        expect(item).not.toHaveProperty('userId');
        expect(item.voteCount).toBe(0);
        expect(item.acceptCount).toBe(0);
        seen.push(item._id);
      }
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    expect(new Set(seen)).toEqual(new Set(eligible.map((item) => item.submissionId)));
    await expect(
      f.reviewer.query(api.changa.validation.listValidationQueue, { languageCode: 'sw' })
    ).resolves.not.toThrow();
    await expect(
      f.owner.query(api.changa.validation.listValidationQueuePage, {
        languageCode: 'sw',
        paginationOpts: { cursor: null, numItems: 10 },
      })
    ).rejects.toThrow('reviewer access');
  });

  it('throttles only new claims during backlog while saved draft resume, submit and replay succeed', async () => {
    const f = await fixture();
    const [taskId, freshTaskId] = await f.t.run(async (ctx) => [
      await ctx.db.insert('changaTasks', taskFields()),
      await ctx.db.insert('changaTasks', taskFields(1)),
    ]);
    const claim = await f.owner.mutation(api.changa.tasks.claimTask, { taskId });
    const draft = await f.owner.mutation(api.changa.submissions.saveTaskDraft, {
      claimId: claim.claimId,
      expectedClerkId: 'owner',
      expectedDraftVersion: 0,
      requestKey: 'draft-1',
      targetText: 'Habari njema',
    });
    await seedSources(f, 100);
    expect(
      await f.owner.query(api.changa.tasks.getCollectionCapacity, { languageCode: 'sw' })
    ).toMatchObject({ status: 'review_backlog', canStartNew: false, canResume: true });
    expect(
      await f.owner.query(api.changa.tasks.getCollectionCapacity, { languageCode: 'en' })
    ).toMatchObject({ status: 'open', canStartNew: true });
    await expect(
      f.owner.mutation(api.changa.tasks.claimTask, { taskId: freshTaskId })
    ).rejects.toThrow('review queue');
    expect(await f.owner.mutation(api.changa.tasks.claimTask, { taskId })).toEqual(claim);
    expect(
      await f.owner.query(api.changa.tasks.getMyUnfinishedTask, { languageCode: 'sw' })
    ).toMatchObject({ _id: taskId });
    const args = {
      submissionId: draft.submissionId,
      expectedClerkId: 'owner',
      expectedDraftVersion: draft.draftVersion,
      submitRequestKey: 'submit-1',
      consentPolicyVersion: 'changa-pilot-v1',
      consent: { ...consent, grantedAt: 1 },
    };
    await f.owner.mutation(api.changa.submissions.submitSubmission, args);
    await f.owner.mutation(api.changa.submissions.submitSubmission, args);
    expect((await f.t.run((ctx) => ctx.db.get(draft.submissionId)))?.status).toBe('in_validation');
  });

  it('excludes unsupported media and withdrawn heads without hiding later live text pressure', async () => {
    const f = await fixture();
    const stale = await seedSources(f, 100);
    await f.t.run(async (ctx) => {
      for (const source of stale) await ctx.db.patch(source.submissionId, { withdrawnAt: 0 });
    });
    const media = await seedSources(f, 100);
    await f.t.run(async (ctx) => {
      for (const source of media)
        await ctx.db.patch(source.submissionId, { submissionType: 'audio_reading' });
    });
    expect(
      await f.owner.query(api.changa.tasks.getCollectionCapacity, { languageCode: 'sw' })
    ).toMatchObject({ status: 'open' });
    await seedSources(f, 100);
    expect(
      await f.owner.query(api.changa.tasks.getCollectionCapacity, { languageCode: 'sw' })
    ).toMatchObject({ status: 'review_backlog' });
  });

  it('prepares verified legacy holds through explicit moderator assignment with an idempotent audit', async () => {
    const f = await fixture();
    const sources = await seedSources(f, 3, undefined, 'submitted');
    await f.t.run(async (ctx) => {
      const grant = await ctx.db
        .query('changaConsentRecords')
        .withIndex('by_user_submission', (q) =>
          q.eq('userId', f.users.other).eq('submissionId', sources[2].submissionId)
        )
        .unique();
      if (grant) await ctx.db.patch(grant._id, { revokedAt: 0 });
    });
    expect(
      (
        await f.manager.query(api.changa.validation.listValidationQueuePage, {
          languageCode: 'sw',
          moderationOnly: true,
          paginationOpts: { cursor: null, numItems: 20 },
        })
      ).page
    ).toEqual([]);
    const args = { languageCode: 'sw', paginationOpts: { cursor: null, numItems: 20 } };
    await expect(
      f.reviewer.mutation(api.changa.validation.prepareHeldReviewPage, args)
    ).rejects.toThrow('manager');
    expect(
      await f.manager.mutation(api.changa.validation.prepareHeldReviewPage, args)
    ).toMatchObject({ preparedCount: 2, isDone: true });
    expect(
      await f.manager.mutation(api.changa.validation.prepareHeldReviewPage, args)
    ).toMatchObject({ preparedCount: 0 });
    const queued = await f.manager.query(api.changa.validation.listValidationQueuePage, {
      languageCode: 'sw',
      moderationOnly: true,
      paginationOpts: { cursor: null, numItems: 20 },
    });
    expect(queued.page.map((row) => row._id)).toEqual(
      sources.slice(0, 2).map((row) => row.submissionId)
    );
    const decisions = await f.t.run((ctx) => ctx.db.query('changaDecisions').collect());
    expect(decisions).toHaveLength(2);
    expect(decisions[0]).toMatchObject({
      decision: 'escalated',
      resolverId: f.users.manager,
      evidenceVersion: 'legacy-held-preparation-v1',
    });
  });

  it('counts held capacity only after verified assignment and recovers old assignment readiness', async () => {
    const f = await fixture();
    const sources = await seedSources(f, 101, undefined, 'submitted');
    await f.t.run(async (ctx) => {
      const grant = await ctx.db
        .query('changaConsentRecords')
        .withIndex('by_user_submission', (q) =>
          q.eq('userId', f.users.other).eq('submissionId', sources[0].submissionId)
        )
        .unique();
      if (grant) await ctx.db.patch(grant._id, { revokedAt: 0 });
    });
    expect(
      await f.owner.query(api.changa.tasks.getCollectionCapacity, { languageCode: 'sw' })
    ).toMatchObject({ status: 'open' });
    await f.manager.mutation(api.changa.validation.assignModeratorReview, {
      submissionId: sources[1].submissionId,
      expectedRevision: 1,
      expectedReviewRound: 0,
      requestKey: 'assign-known-held',
    });
    expect((await f.t.run((ctx) => ctx.db.get(sources[1].submissionId)))?.moderationReady).toBe(
      true
    );
    // Simulate an assignment written before readiness tracking was introduced.
    await f.t.run((ctx) => ctx.db.patch(sources[1].submissionId, { moderationReady: undefined }));
    let cursor: string | null = null;
    for (let i = 0; i < 10; i++) {
      const page: FunctionReturnType<typeof api.changa.validation.prepareHeldReviewPage> =
        await f.manager.mutation(api.changa.validation.prepareHeldReviewPage, {
          languageCode: 'sw',
          paginationOpts: { cursor, numItems: 20 },
        });
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    expect((await f.t.run((ctx) => ctx.db.get(sources[1].submissionId)))?.moderationReady).toBe(
      true
    );
    expect(
      (await f.t.run((ctx) => ctx.db.get(sources[0].submissionId)))?.moderationReady
    ).toBeUndefined();
    expect(
      await f.owner.query(api.changa.tasks.getCollectionCapacity, { languageCode: 'sw' })
    ).toMatchObject({ status: 'review_backlog', canStartNew: false });
  });

  it('allows corroborating speakers and creates one audited moderator assignment for hard flags', async () => {
    const f = await fixture();
    const { submissionId } = (await seedSources(f, 1))[0];
    const secondId = await f.t.run(async (ctx) => {
      const first = await ctx.db.get(submissionId);
      if (!first) throw new Error('Missing fixture');
      const { _id, _creationTime, ...fields } = first;
      void _id;
      void _creationTime;
      const id = await ctx.db.insert('changaSubmissions', {
        ...fields,
        userId: f.users.owner,
        status: 'submitted',
      });
      await ctx.db.insert('changaConsentRecords', {
        userId: f.users.owner,
        submissionId: id,
        policyVersion: 'changa-pilot-v1',
        scopes: ['collection_storage'],
        attributionPreference: 'private',
        grantedAt: 1,
      });
      await enqueueSubmissionProcessing(ctx.db, id, 'phrase_translation');
      return id;
    });
    const result = await f.t.run((ctx) => runSubmissionChecks(ctx, secondId));
    expect(result).toEqual({ routedTo: 'in_validation', flags: [] });
    await f.t.run(async (ctx) => {
      await ctx.db.patch(secondId, { status: 'submitted', qualityFlags: ['low_audio_quality'] });
      await runSubmissionChecks(ctx, secondId);
      await runSubmissionChecks(ctx, secondId);
    });
    const assignments = await f.t.run((ctx) =>
      ctx.db.query('changaValidationAssignments').collect()
    );
    expect(assignments).toHaveLength(1);
    expect(assignments[0]).toMatchObject({
      submissionId: secondId,
      roleRequired: 'moderator',
      sourceRevision: 1,
      reviewRound: 0,
      requestKey: 'auto-quality:1:0',
    });
    const evidence = await f.t.run((ctx) =>
      ctx.db
        .query('changaProcessingRuns')
        .withIndex('by_submission', (q) => q.eq('submissionId', secondId))
        .collect()
    );
    expect(evidence.find((run) => run.processor === 'basic_task_check')?.result).toMatchObject({
      moderationRouting: {
        assignmentId: assignments[0]._id,
        evidenceVersion: 'automatic-quality-routing-v1',
      },
    });
    const queue = await f.manager.query(api.changa.validation.listValidationQueuePage, {
      languageCode: 'sw',
      moderationOnly: true,
      paginationOpts: { cursor: null, numItems: 20 },
    });
    expect(queue.page).toEqual([
      expect.objectContaining({ _id: secondId, requiresModerator: true }),
    ]);
  });
});
