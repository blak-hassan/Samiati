import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { query, type QueryCtx } from '../_generated/server';
import type { Doc } from '../_generated/dataModel';
import { isCapabilityEnabled } from '../lib/capabilities';
import { getCurrentUser } from '../users/utils';
import { getCurrentSourceRights } from './rights';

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

/** A release membership alone never proves that an example is still public. */
async function publicExample(ctx: QueryCtx, example: Doc<'changaCuratedExamples'>) {
  if (example.releaseStatus !== 'exported' || !example.datasetReleaseId) return null;
  const members = await ctx.db
    .query('changaReleaseMembers')
    .withIndex('by_example', (q) => q.eq('exampleId', example._id))
    .take(2);
  if (members.length !== 1 || members[0].releaseId !== example.datasetReleaseId) return null;

  const rights = await getCurrentSourceRights(ctx.db, example.sourceSubmissionId);
  if (
    !rights ||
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
  const source = rights.source;
  if (
    source.languageCode !== example.languageCode ||
    source.dialectCode !== example.dialectCode ||
    source.regionCode !== example.regionCode ||
    source.sourceText !== example.sourceText ||
    source.targetText !== example.targetText ||
    source.transcriptText !== example.transcriptText ||
    source.contextNote !== example.contextText
  ) {
    return null;
  }

  const release = await ctx.db.get(example.datasetReleaseId);
  return release ? { release, member: members[0], license: source.license } : null;
}

export const getLibraryAvailability = query({
  args: {},
  handler: async () => ({
    datasetReleaseEnabled: isCapabilityEnabled('datasetRelease'),
  }),
});

/**
 * Scan exported examples, rather than trusting denormalized release counts.
 * This keeps every eligible release reachable with bounded reads even when a
 * release starts with many revoked members. The same release may occur on
 * multiple pages; consumers merge summaries by _id. Counts are deliberately
 * omitted because a bounded scan cannot prove an exact current public total.
 */
export const listDatasetReleases = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    checkPageSize(args.paginationOpts.numItems);
    if (!isCapabilityEnabled('datasetRelease')) {
      return { page: [], isDone: true, continueCursor: '', capabilityEnabled: false };
    }
    await requireLibraryAccount(ctx);
    const result = await ctx.db
      .query('changaCuratedExamples')
      .withIndex('by_releaseStatus_createdAt', (q) => q.eq('releaseStatus', 'exported'))
      .order('desc')
      .paginate(args.paginationOpts);
    const releases = new Map<
      string,
      {
        _id: Doc<'changaDatasetReleases'>['_id'];
        name: string;
        version: string;
        languageScope: string[];
        createdAt: number;
      }
    >();
    for (const example of result.page) {
      const eligible = await publicExample(ctx, example);
      if (!eligible) continue;
      const { release } = eligible;
      const summary = releases.get(release._id);
      if (summary) {
        if (!summary.languageScope.includes(example.languageCode)) {
          summary.languageScope.push(example.languageCode);
        }
      } else {
        releases.set(release._id, {
          _id: release._id,
          name: release.name,
          version: release.version,
          languageScope: [example.languageCode],
          createdAt: release.createdAt,
        });
      }
    }
    return { ...result, page: [...releases.values()], capabilityEnabled: true };
  },
});

export const listDatasetExamples = query({
  args: {
    releaseId: v.id('changaDatasetReleases'),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    checkPageSize(args.paginationOpts.numItems);
    if (!isCapabilityEnabled('datasetRelease')) {
      return { page: [], isDone: true, continueCursor: '', capabilityEnabled: false };
    }
    await requireLibraryAccount(ctx);
    const result = await ctx.db
      .query('changaReleaseMembers')
      .withIndex('by_release', (q) => q.eq('releaseId', args.releaseId))
      .paginate(args.paginationOpts);
    const page = [];
    for (const member of result.page) {
      const example = await ctx.db.get(member.exampleId);
      if (!example || example.datasetReleaseId !== args.releaseId) continue;
      const eligible = await publicExample(ctx, example);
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
      });
    }
    return { ...result, page, capabilityEnabled: true };
  },
});
