import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { query, type QueryCtx } from '../_generated/server';
import type { Doc, Id } from '../_generated/dataModel';
import { isCapabilityEnabled } from '../lib/capabilities';
import { getCurrentUser } from '../users/utils';
import { getCurrentSourceRights, matchesCurrentReleasePayload } from './rights';
import { maktabaLanguageName, maktabaSearchText } from '../../src/lib/maktabaLanguages';

const MAX_PAGE_SIZE = 50;

function checkPageSize(size: number) {
  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new Error('Library page size must be between 1 and 50');
  }
}

async function requireLibraryAccount(ctx: QueryCtx) {
  const user = await getCurrentUser(ctx);
  if (!user || user.isGuest) throw new Error('Sign in to browse community datasets');
}

async function completedReleaseCampaign(ctx: QueryCtx, releaseId: Id<'changaDatasetReleases'>) {
  const campaigns = await ctx.db
    .query('changaCampaigns')
    .withIndex('by_publishedReleaseId', (q) => q.eq('publishedReleaseId', releaseId))
    .take(2);
  return campaigns.length === 1 && campaigns[0].status === 'completed' ? campaigns[0] : null;
}

/** A release membership alone never proves that an example is still public. */
async function publicExample(
  ctx: QueryCtx,
  example: Doc<'changaCuratedExamples'>,
  campaignId: Id<'changaCampaigns'>
) {
  if (example.releaseStatus !== 'exported' || !example.datasetReleaseId) return null;
  const members = await ctx.db
    .query('changaReleaseMembers')
    .withIndex('by_example', (q) => q.eq('exampleId', example._id))
    .take(2);
  if (members.length !== 1 || members[0].releaseId !== example.datasetReleaseId) return null;

  const rights = await getCurrentSourceRights(ctx.db, example.sourceSubmissionId);
  if (
    !rights ||
    rights.source.recordingMode ||
    rights.source.status !== 'curated' ||
    rights.source.curatedExampleId !== example._id ||
    rights.source.correctionSuccessorId ||
    (rights.source.correctionCurrentId &&
      rights.source.correctionCurrentId !== rights.source._id) ||
    !rights.grant.scopes.includes('public_release') ||
    !rights.grant.scopes.includes('commercial_use') ||
    rights.source.license === 'internal'
  ) {
    return null;
  }

  // Legacy curated copies have no revision field. Compare the complete copied
  // payload to its current source and require the source's active copy pointer;
  // a changed/corrected source cannot make an obsolete copy public here.
  if (!matchesCurrentReleasePayload(rights.source, example)) return null;
  const task = await ctx.db.get(rights.source.taskId);
  if (task?.campaignId !== campaignId) return null;

  return { member: members[0], license: rights.source.license };
}

export const getLibraryAvailability = query({
  args: {},
  handler: async (ctx) => {
    const datasetReleaseEnabled = isCapabilityEnabled('datasetRelease');
    if (!datasetReleaseEnabled) return { datasetReleaseEnabled };
    const user = await getCurrentUser(ctx);
    return { datasetReleaseEnabled, accountReady: Boolean(user && !user.isGuest) };
  },
});

function releaseSummary(
  release: Doc<'changaDatasetReleases'>,
  challengeTitle: string,
  languageCode: string
) {
  return {
    _id: release._id,
    name: release.name,
    challengeTitle,
    version: release.version,
    languageScope: [languageCode],
    createdAt: release.createdAt,
  };
}

/**
 * Scan exported examples, rather than trusting denormalized release counts.
 * This keeps every eligible release reachable with bounded reads even when a
 * release starts with many revoked members. The same release may occur on
 * multiple pages; consumers merge summaries by _id. Counts are deliberately
 * omitted because a bounded scan cannot prove an exact current public total.
 */
export const listDatasetReleases = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    language: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    checkPageSize(args.paginationOpts.numItems);
    if ((args.search?.length ?? 0) > 120 || (args.language?.length ?? 0) > 128)
      throw new Error('Library search filters are too long');
    if (!isCapabilityEnabled('datasetRelease')) {
      return { page: [], isDone: true, continueCursor: '', capabilityEnabled: false };
    }
    await requireLibraryAccount(ctx);
    const search = maktabaSearchText(args.search ?? '');
    const language = maktabaSearchText(args.language ?? '');
    const result = await ctx.db
      .query('changaCuratedExamples')
      .withIndex('by_releaseStatus_createdAt', (q) => q.eq('releaseStatus', 'exported'))
      .order('desc')
      .paginate(args.paginationOpts);
    const releases = new Map<string, ReturnType<typeof releaseSummary>>();
    const sourceReleases = new Map<
      string,
      { release: Doc<'changaDatasetReleases'>; campaign: Doc<'changaCampaigns'> } | null
    >();
    for (const example of result.page) {
      if (!example.datasetReleaseId) continue;
      const code = maktabaSearchText(example.languageCode);
      const name = maktabaSearchText(maktabaLanguageName(example.languageCode));
      if (language && language !== code && language !== name) continue;
      if (!sourceReleases.has(example.datasetReleaseId)) {
        const campaign = await completedReleaseCampaign(ctx, example.datasetReleaseId);
        const release = campaign ? await ctx.db.get(example.datasetReleaseId) : null;
        sourceReleases.set(
          example.datasetReleaseId,
          campaign && release ? { release, campaign } : null
        );
      }
      const source = sourceReleases.get(example.datasetReleaseId);
      if (!source) continue;
      const { release, campaign } = source;
      if (
        search &&
        !maktabaSearchText(
          [release.name, release.version, code, name, campaign.title].join(' ')
        ).includes(search)
      )
        continue;
      if (!(await publicExample(ctx, example, campaign._id))) continue;
      const summary = releases.get(release._id);
      if (summary) {
        if (!summary.languageScope.includes(example.languageCode)) {
          summary.languageScope.push(example.languageCode);
        }
      } else {
        releases.set(release._id, releaseSummary(release, campaign.title, example.languageCode));
      }
    }
    return { ...result, page: [...releases.values()], capabilityEnabled: true };
  },
});

export const listDatasetExamples = query({
  args: {
    releaseId: v.string(),
    paginationOpts: paginationOptsValidator,
    includeReleaseSummary: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    checkPageSize(args.paginationOpts.numItems);
    if (!isCapabilityEnabled('datasetRelease')) {
      return { page: [], isDone: true, continueCursor: '', capabilityEnabled: false };
    }
    await requireLibraryAccount(ctx);
    const releaseId = ctx.db.normalizeId('changaDatasetReleases', args.releaseId);
    const campaign = releaseId ? await completedReleaseCampaign(ctx, releaseId) : null;
    const release = releaseId && campaign ? await ctx.db.get(releaseId) : null;
    if (!releaseId || !campaign || !release)
      return { page: [], isDone: true, continueCursor: '', capabilityEnabled: true };
    const result = await ctx.db
      .query('changaReleaseMembers')
      .withIndex('by_release', (q) => q.eq('releaseId', releaseId))
      .paginate(args.paginationOpts);
    const page = [];
    for (const member of result.page) {
      const example = await ctx.db.get(member.exampleId);
      if (!example || example.datasetReleaseId !== releaseId) continue;
      const eligible = await publicExample(ctx, example, campaign._id);
      if (!eligible || eligible.member._id !== member._id) continue;
      page.push({
        _id: example._id,
        exampleType: example.exampleType,
        languageCode: example.languageCode,
        dialectCode: example.dialectCode,
        regionCode: example.regionCode,
        sourceText: example.sourceText,
        targetText: example.targetText,
        transcriptText: example.transcriptText,
        contextText: example.contextText,
        split: member.split,
        license: eligible.license,
        ...(args.includeReleaseSummary
          ? { release: releaseSummary(release, campaign.title, example.languageCode) }
          : {}),
      });
    }
    return { ...result, page, capabilityEnabled: true };
  },
});
