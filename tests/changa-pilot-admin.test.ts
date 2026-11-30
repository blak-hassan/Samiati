// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference, type PaginationResult } from 'convex/server';
import type { Doc, Id } from '../convex/_generated/dataModel';
import { AI_CORRECTION_DOMAIN } from '../convex/feedbackConstants';
import schema from '../convex/schema';

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob('../convex/**/*.ts');
type TaskPage = PaginationResult<Pick<Doc<'changaTasks'>, '_id' | 'priority' | 'status'>>;
const managerArgs = { expectedClerkId: 'manager' };
const pageArgs = { numItems: 20, cursor: null };
const getAccess = makeFunctionReference<'query', { expectedClerkId: string }>(
  'changa/admin:getAccess'
);
const listCampaigns = makeFunctionReference<
  'query',
  Record<string, unknown>,
  PaginationResult<Pick<Doc<'changaCampaigns'>, '_id' | 'title' | 'status'>>
>('changa/admin:listCampaigns');
const listTasks = makeFunctionReference<'query', Record<string, unknown>, TaskPage>(
  'changa/admin:listTasks'
);
const updateCampaign = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/admin:updateCampaign'
);
const updateTask = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/admin:updateTask'
);
const createCampaign = makeFunctionReference<
  'mutation',
  Record<string, unknown>,
  Id<'changaCampaigns'>
>('changa/campaigns:createCampaign');
const activateCampaign = makeFunctionReference<'mutation', Record<string, unknown>>(
  'changa/campaigns:activateCampaign'
);
const createTask = makeFunctionReference<'mutation', Record<string, unknown>, Id<'changaTasks'>>(
  'changa/tasks:createTask'
);
const claimTask = makeFunctionReference<
  'mutation',
  { taskId: Id<'changaTasks'> },
  { claimId: Id<'changaTaskClaims'> }
>('changa/tasks:claimTask');
const releaseClaim = makeFunctionReference<'mutation', { claimId: Id<'changaTaskClaims'> }>(
  'changa/tasks:releaseTaskClaim'
);

beforeEach(() => {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'manager,member,other,guest');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng,sw');
});

afterEach(() => vi.unstubAllEnvs());

const campaignInput = {
  title: 'Market greetings',
  description: 'Collect greetings people use at the market.',
  languageCode: 'sw',
  taskTypes: ['phrase_translation'],
  goalCount: 5,
  ...managerArgs,
};

const taskInput = {
  languageCode: 'sw',
  taskType: 'phrase_translation',
  promptSourceText: 'Good morning.',
  targetSubmissionCount: 4,
  targetValidationCount: 1,
};

async function fixture() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    for (const subject of ['manager', 'member', 'other', 'guest', 'outsider']) {
      await ctx.db.insert('users', {
        clerkId: subject,
        email: `${subject}@example.test`,
        name: subject,
        handle: subject,
        avatar: '',
        role: subject === 'manager' || subject === 'outsider' ? 'moderator' : 'member',
        isGuest: subject === 'guest',
      });
    }
  });
  const manager = t.withIdentity({ subject: 'manager' });
  const member = t.withIdentity({ subject: 'member' });
  const other = t.withIdentity({ subject: 'other' });
  return { t, manager, member, other };
}

describe('Changa pilot administration', () => {
  it('requires an admitted manager and the asserted account, and supports read-only inspection', async () => {
    const { t, manager, member } = await fixture();
    const campaignId = await manager.mutation(createCampaign, campaignInput);
    const taskId = await manager.mutation(createTask, taskInput);
    const campaignArgs = {
      ...managerArgs,
      languageCode: 'sw',
      status: 'draft',
      paginationOpts: pageArgs,
    };
    const taskArgs = {
      ...managerArgs,
      languageCode: 'sw',
      status: 'open',
      paginationOpts: pageArgs,
    };

    expect(await manager.query(getAccess, managerArgs)).toEqual({
      status: 'ready',
      canWrite: true,
      languages: ['sheng', 'sw'],
    });
    expect(await member.query(getAccess, { expectedClerkId: 'member' })).toEqual({
      status: 'unavailable',
    });
    expect(await t.query(getAccess, managerArgs)).toEqual({ status: 'unavailable' });
    expect(
      await t
        .withIdentity({ subject: 'outsider' })
        .query(getAccess, { expectedClerkId: 'outsider' })
    ).toEqual({ status: 'unavailable' });
    await expect(
      member.query(listCampaigns, { ...campaignArgs, expectedClerkId: 'member' })
    ).rejects.toThrow('Changa manager access denied');
    await expect(
      manager.query(listTasks, { ...taskArgs, expectedClerkId: 'other' })
    ).rejects.toThrow('Changa pilot access denied');
    await expect(manager.query(listTasks, { ...taskArgs, languageCode: 'en' })).rejects.toThrow(
      'Changa pilot language unavailable'
    );
    await expect(
      member.mutation(updateTask, { expectedClerkId: 'member', taskId, status: 'paused' })
    ).rejects.toThrow('Changa manager access denied');

    vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'false');
    expect(await manager.query(getAccess, managerArgs)).toMatchObject({
      status: 'ready',
      canWrite: false,
    });
    expect((await manager.query(listCampaigns, campaignArgs)).page).toEqual([
      expect.objectContaining({ _id: campaignId }),
    ]);
    await expect(
      manager.mutation(updateCampaign, { ...managerArgs, campaignId, title: 'Changed' })
    ).rejects.toThrow('Feature unavailable: changaIntake');
    await expect(
      manager.mutation(updateTask, { ...managerArgs, taskId, status: 'paused' })
    ).rejects.toThrow('Feature unavailable: changaIntake');
    expect((await t.run((ctx) => ctx.db.get(campaignId)))?.title).toBe('Market greetings');
    expect((await t.run((ctx) => ctx.db.get(taskId)))?.status).toBe('open');
  });

  it('pages exact language and status indexes and excludes feedback work and internal attribution', async () => {
    const { t, manager } = await fixture();
    const first = await manager.mutation(createTask, taskInput);
    const second = await manager.mutation(createTask, {
      ...taskInput,
      promptSourceText: 'Good evening.',
    });
    await manager.mutation(createTask, { ...taskInput, languageCode: 'sheng' });
    const paused = await manager.mutation(createTask, taskInput);
    await manager.mutation(updateTask, { ...managerArgs, taskId: paused, status: 'paused' });
    const feedbackTask = await t.run((ctx) =>
      ctx.db.insert('changaTasks', {
        languageCode: 'sw',
        taskType: 'phrase_translation',
        domain: AI_CORRECTION_DOMAIN,
        promptSourceText: 'Private feedback text',
        priority: 'normal',
        status: 'open',
        targetSubmissionCount: 1,
        targetValidationCount: 1,
        createdAt: Date.now(),
      })
    );
    const options = { ...managerArgs, languageCode: 'sw', status: 'open' };
    const rows: Doc<'changaTasks'>['_id'][] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 4; page++) {
      const result: TaskPage = await manager.query(listTasks, {
        ...options,
        paginationOpts: { numItems: 1, cursor },
      });
      for (const row of result.page) {
        expect(row).not.toHaveProperty('createdBy');
        rows.push(row._id);
      }
      if (result.isDone) break;
      cursor = result.continueCursor;
    }
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([first, second]));
    expect(
      (
        await manager.query(listTasks, { ...options, status: 'paused', paginationOpts: pageArgs })
      ).page.map((row) => row._id)
    ).toEqual([paused]);
    await expect(
      manager.query(listTasks, { ...options, paginationOpts: { numItems: 51, cursor: null } })
    ).rejects.toThrow('Page size');
    await expect(
      manager.mutation(updateTask, { ...managerArgs, taskId: feedbackTask, status: 'paused' })
    ).rejects.toThrow('Task unavailable');
  });

  it('edits, pauses and resumes a campaign without erasing reservations or overriding collection capacity', async () => {
    const { manager, member, other, t } = await fixture();
    const campaignId = await manager.mutation(createCampaign, campaignInput);
    await expect(
      manager.mutation(updateCampaign, { ...managerArgs, campaignId, status: 'active' })
    ).rejects.toThrow('Activate a draft');
    await manager.mutation(activateCampaign, { ...managerArgs, campaignId });
    const taskId = await manager.mutation(createTask, { ...taskInput, campaignId });
    const first = await member.mutation(claimTask, { taskId });
    const second = await other.mutation(claimTask, { taskId });
    const { title, description, goalCount } = campaignInput;
    await expect(
      manager.mutation(updateCampaign, {
        ...managerArgs,
        campaignId,
        title: 'Changed title',
        goalCount: 1,
      })
    ).rejects.toThrow('Campaign goal cannot be lower');
    expect(await t.run((ctx) => ctx.db.get(campaignId))).toMatchObject({
      title,
      description,
      goalCount,
    });

    await manager.mutation(updateCampaign, {
      ...managerArgs,
      campaignId,
      status: 'paused',
      description: '  Revised description.  ',
    });
    expect(
      (
        await manager.query(listCampaigns, {
          ...managerArgs,
          languageCode: 'sw',
          status: 'paused',
          paginationOpts: pageArgs,
        })
      ).page.map((row) => row._id)
    ).toEqual([campaignId]);
    await expect(manager.mutation(claimTask, { taskId })).rejects.toThrow(
      'campaign is no longer available'
    );
    expect(await t.run((ctx) => ctx.db.get(first.claimId))).toMatchObject({ status: 'active' });
    await member.mutation(releaseClaim, { claimId: first.claimId });
    const endAt = Date.now() + 60_000;
    await manager.mutation(updateCampaign, {
      ...managerArgs,
      campaignId,
      status: 'active',
      goalCount: 1,
      endAt,
    });
    expect(await t.run((ctx) => ctx.db.get(campaignId))).toMatchObject({
      status: 'active',
      goalCount: 1,
      endAt,
      description: 'Revised description.',
    });
    await expect(manager.mutation(claimTask, { taskId })).rejects.toThrow(
      'has reached its collection goal'
    );
    expect(await t.run((ctx) => ctx.db.get(second.claimId))).toMatchObject({ status: 'active' });
  });

  it('edits task scheduling around pauses while preserving prompts and giving owners a release path', async () => {
    const { t, manager, member, other } = await fixture();
    const taskId = await manager.mutation(createTask, taskInput);
    const { claimId } = await member.mutation(claimTask, { taskId });
    const expiresAt = Date.now() + 60_000;
    await manager.mutation(updateTask, {
      ...managerArgs,
      taskId,
      status: 'paused',
      priority: 'high',
      expiresAt,
    });
    expect(await t.run((ctx) => ctx.db.get(taskId))).toMatchObject({
      status: 'paused',
      priority: 'high',
      expiresAt,
      ...taskInput,
    });
    expect(await t.run((ctx) => ctx.db.get(claimId))).toMatchObject({ status: 'active' });
    await expect(other.mutation(claimTask, { taskId })).rejects.toThrow(
      'This task is no longer available'
    );
    await member.mutation(releaseClaim, { claimId });
    await expect(
      manager.mutation(updateTask, { ...managerArgs, taskId, status: 'open', expiresAt: 1 })
    ).rejects.toThrow('Task expiry must be a valid future timestamp');
    await manager.mutation(updateTask, { ...managerArgs, taskId, status: 'open', expiresAt: null });
    expect((await t.run((ctx) => ctx.db.get(taskId)))?.expiresAt).toBeUndefined();
    expect(await other.mutation(claimTask, { taskId })).toHaveProperty('claimId');
  });
});
