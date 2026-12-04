// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import type { FunctionReturnType } from 'convex/server';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
const page = { numItems: 10, cursor: null };

async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_DATASET_RELEASE', 'true');
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', {
      clerkId: 'member',
      email: 'private@example.test',
      name: 'Private contributor',
      handle: 'private',
      avatar: '',
      role: 'member',
      isGuest: false,
    });
    const releaseId = await ctx.db.insert('changaDatasetReleases', {
      name: 'Community Swahili',
      version: '1.0',
      languageScope: ['sw', 'private-language'],
      exampleCount: 9999,
      releaseNotes: 'Private release notes',
      criteria: 'Private criteria',
      createdAt: 1,
      createdBy: userId,
    });
    const campaignId = await ctx.db.insert('changaCampaigns', {
      title: 'Greetings Sprint',
      description: 'Collect Swahili greetings',
      taskTypes: ['phrase_translation'],
      goalCount: 10,
      currentCount: 10,
      languageCode: 'sw',
      startAt: 1,
      status: 'completed',
      publishedReleaseId: releaseId,
      createdAt: 1,
      createdBy: userId,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      campaignId,
      taskType: 'phrase_translation',
      languageCode: 'sw',
      priority: 'normal',
      status: 'open',
      targetSubmissionCount: 10,
      targetValidationCount: 0,
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'Hello',
      targetText: 'Habari',
      contextNote: 'A greeting',
      consent: {
        isGranted: true,
        allowTraining: true,
        allowResearch: true,
        allowPublicAttribution: false,
        grantedAt: 1,
      },
      consentPolicyVersion: 'v1',
      license: 'cc-by-4.0',
      revision: 1,
      status: 'curated',
      updatedAt: 1,
    });
    const exampleId = await ctx.db.insert('changaCuratedExamples', {
      sourceSubmissionId: submissionId,
      exampleType: 'parallel_text',
      languageCode: 'sw',
      sourceText: 'Hello',
      targetText: 'Habari',
      contextText: 'A greeting',
      reviewSummary: 'Private reviewer comments',
      releaseStatus: 'exported',
      datasetReleaseId: releaseId,
      createdAt: 1,
    });
    await ctx.db.patch(submissionId, { curatedExampleId: exampleId });
    const consentId = await ctx.db.insert('changaConsentRecords', {
      userId,
      submissionId,
      policyVersion: 'v1',
      scopes: ['collection_storage', 'training', 'public_release', 'commercial_use'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    const membershipId = await ctx.db.insert('changaReleaseMembers', {
      releaseId,
      exampleId,
      split: 'train',
      addedAt: 1,
    });
    return {
      userId,
      campaignId,
      taskId,
      releaseId,
      submissionId,
      exampleId,
      consentId,
      membershipId,
    };
  });
  return { t, ...ids, account: t.withIdentity({ subject: 'member' }) };
}

async function results(f: Awaited<ReturnType<typeof fixture>>) {
  return Promise.all([
    f.account.query(api.changa.library.listDatasetReleases, { paginationOpts: page }),
    f.account.query(api.changa.library.listDatasetExamples, {
      releaseId: f.releaseId,
      paginationOpts: page,
    }),
  ]);
}

afterEach(() => vi.unstubAllEnvs());

describe('Maktaba community dataset library', () => {
  it('shows only public metadata and the current released text, without trusting stored counts', async () => {
    const f = await fixture();
    const [releases, examples] = await results(f);
    expect(releases.page).toEqual([
      {
        _id: f.releaseId,
        name: 'Community Swahili',
        challengeTitle: 'Greetings Sprint',
        version: '1.0',
        languageScope: ['sw'],
        createdAt: 1,
      },
    ]);
    expect(examples.page).toEqual([
      {
        _id: f.exampleId,
        exampleType: 'parallel_text',
        languageCode: 'sw',
        sourceText: 'Hello',
        targetText: 'Habari',
        contextText: 'A greeting',
        split: 'train',
        license: 'cc-by-4.0',
      },
    ]);
    expect(JSON.stringify([releases, examples])).not.toMatch(/Private|private-language|9999/);
  });

  it.each(['draft', 'active', 'paused', 'archived'] as const)(
    'hides releases from %s challenges in the catalog and on direct links',
    async (status) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.campaignId, { status }));
      for (const result of await results(f)) expect(result.page).toEqual([]);
    }
  );

  it('hides standalone approved exports even with valid rights and release membership', async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.campaignId, { publishedReleaseId: undefined }));
    for (const result of await results(f)) expect(result.page).toEqual([]);
  });

  it('excludes an approved record attached to the wrong challenge release', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const otherCampaignId = await ctx.db.insert('changaCampaigns', {
        title: 'Unrelated challenge',
        description: 'Collect useful phrases',
        taskTypes: ['phrase_translation'],
        goalCount: 10,
        currentCount: 10,
        languageCode: 'sw',
        startAt: 1,
        status: 'completed',
        createdAt: 1,
        createdBy: f.userId,
      });
      await ctx.db.patch(f.taskId, { campaignId: otherCampaignId });
    });
    for (const result of await results(f)) expect(result.page).toEqual([]);
  });

  it.each(['public_release', 'commercial_use'] as const)(
    'excludes examples without explicit %s consent',
    async (scope) => {
      const f = await fixture();
      await f.t.run(async (ctx) => {
        const grant = await ctx.db.get(f.consentId);
        await ctx.db.patch(f.consentId, {
          scopes: grant!.scopes.filter((value) => value !== scope),
        });
      });
      for (const result of await results(f)) expect(result.page).toEqual([]);
    }
  );

  it('hides a revoked grant immediately, before membership cleanup runs', async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.consentId, { revokedAt: Date.now() }));
    for (const result of await results(f)) expect(result.page).toEqual([]);
  });

  it.each(['candidate', 'approved', 'retired'] as const)(
    'excludes %s copies',
    async (releaseStatus) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.exampleId, { releaseStatus }));
      for (const result of await results(f)) expect(result.page).toEqual([]);
    }
  );

  it('excludes changed source revisions and withdrawn sources', async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.submissionId, { revision: 2, targetText: 'Updated' }));
    for (const result of await results(f)) expect(result.page).toEqual([]);
    await f.t.run((ctx) =>
      ctx.db.patch(f.submissionId, { targetText: 'Habari', withdrawnAt: Date.now() })
    );
    for (const result of await results(f)) expect(result.page).toEqual([]);
  });

  it('rejects stale or missing release memberships', async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.delete(f.membershipId));
    for (const result of await results(f)) expect(result.page).toEqual([]);
  });

  it('keeps the next public release reachable after an empty filtered page', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      await ctx.db.insert('changaCuratedExamples', {
        sourceSubmissionId: f.submissionId,
        exampleType: 'parallel_text',
        languageCode: 'private-language',
        sourceText: 'Private',
        releaseStatus: 'exported',
        datasetReleaseId: f.releaseId,
        createdAt: 2,
      });
    });
    const first = await f.account.query(api.changa.library.listDatasetReleases, {
      paginationOpts: { numItems: 1, cursor: null },
    });
    expect(first.page).toEqual([]);
    expect(first.isDone).toBe(false);
    const next = await f.account.query(api.changa.library.listDatasetReleases, {
      paginationOpts: { numItems: 1, cursor: first.continueCursor },
    });
    expect(next.page[0]?._id).toBe(f.releaseId);
    const final = await f.account.query(api.changa.library.listDatasetReleases, {
      paginationOpts: { numItems: 1, cursor: next.continueCursor },
    });
    expect(final.isDone).toBe(true);
  });

  it('searches eligible names and languages past several catalog pages', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let copy = 2; copy <= 7; copy++) {
        await ctx.db.insert('changaCuratedExamples', {
          sourceSubmissionId: f.submissionId,
          exampleType: 'parallel_text',
          languageCode: 'sw',
          sourceText: 'Ineligible copy',
          releaseStatus: 'exported',
          datasetReleaseId: f.releaseId,
          createdAt: copy,
        });
      }
    });
    let cursor: string | null = null;
    for (let checked = 0; checked < 7; checked++) {
      const result: FunctionReturnType<typeof api.changa.library.listDatasetReleases> =
        await f.account.query(api.changa.library.listDatasetReleases, {
          paginationOpts: { numItems: 1, cursor },
          search: 'community swahili',
          language: 'Kiswahili',
        });
      expect(result.page.map(({ _id }) => _id)).toEqual(checked === 6 ? [f.releaseId] : []);
      expect(result.isDone).toBe(false);
      cursor = result.continueCursor;
    }
    await expect(
      f.account.query(api.changa.library.listDatasetReleases, {
        paginationOpts: { numItems: 1, cursor },
        search: 'community swahili',
        language: 'Kiswahili',
      })
    ).resolves.toMatchObject({ page: [], isDone: true });
    await expect(
      f.account.query(api.changa.library.listDatasetReleases, {
        paginationOpts: page,
        search: 'private-language',
      })
    ).resolves.toMatchObject({ page: [], isDone: true });
    await expect(
      f.account.query(api.changa.library.listDatasetReleases, {
        paginationOpts: page,
        language: 'English',
      })
    ).resolves.toMatchObject({ page: [], isDone: true });
    await expect(
      f.account.query(api.changa.library.listDatasetReleases, {
        paginationOpts: page,
        search: 'Greetings Sprint',
      })
    ).resolves.toMatchObject({ page: [{ _id: f.releaseId }], isDone: true });
  });

  it('resolves shared dataset details independently of catalog pages and closes access on revocation', async () => {
    const f = await fixture();
    const linked = (releaseId: string) =>
      f.account.query(api.changa.library.listDatasetExamples, {
        releaseId,
        includeReleaseSummary: true,
        paginationOpts: page,
      });
    await expect(linked(f.releaseId)).resolves.toMatchObject({
      page: [
        {
          targetText: 'Habari',
          release: { _id: f.releaseId, version: '1.0', languageScope: ['sw'] },
        },
      ],
    });
    await expect(linked('unrecognized-id')).resolves.toMatchObject({ page: [], isDone: true });
    await f.t.run(async (ctx) => ctx.db.patch(f.consentId, { revokedAt: Date.now() }));
    await expect(linked(f.releaseId)).resolves.toMatchObject({ page: [], isDone: true });
  });

  it('excludes Changa private review recordings even from otherwise eligible releases', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => ctx.db.patch(f.submissionId, { recordingMode: 'pronunciation' }));
    for (const result of await results(f)) expect(result.page).toEqual([]);
  });

  it('requires a signed-in, registered non-guest account while enabled', async () => {
    const f = await fixture();
    await expect(
      f.t.query(api.changa.library.listDatasetReleases, { paginationOpts: page })
    ).rejects.toThrow('Sign in');
    await f.t.run((ctx) => ctx.db.patch(f.userId, { isGuest: true }));
    await expect(results(f)).rejects.toThrow('Sign in');
  });

  it('returns a disabled empty result without exposing data when release capability is off', async () => {
    const f = await fixture();
    vi.stubEnv('SAMIATI_ENABLE_DATASET_RELEASE', 'false');
    for (const result of await results(f)) {
      expect(result).toEqual({
        page: [],
        isDone: true,
        continueCursor: '',
        capabilityEnabled: false,
      });
    }
  });

  it('rejects unbounded page sizes', async () => {
    const f = await fixture();
    await expect(
      f.account.query(api.changa.library.listDatasetReleases, {
        paginationOpts: { numItems: 1000, cursor: null },
      })
    ).rejects.toThrow('between 1 and 50');
  });
});
