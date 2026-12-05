import { ConvexError, v } from 'convex/values';
import { mutation, query, type MutationCtx, type QueryCtx } from '../_generated/server';
import { requireChangaPilotAccount, requireChangaPilotManager } from '../lib/changaPilot';
import { getAfricanLanguageById } from '../../src/lib/changaLanguageCatalog';

const MAX_REQUESTS = 5;
const RECENT_REVIEW_LIMIT = 200;
const role = v.union(
  v.literal('none'),
  v.literal('contributor'),
  v.literal('reviewer'),
  v.literal('both')
);
const enabled = () => process.env.SAMIATI_ENABLE_CHANGA_LANGUAGE_REQUESTS === 'true';

function clean(raw: string, optional = false) {
  const value = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!value && optional) return '';
  if (!/^\p{L}[\p{L}\p{M} ’'\-]{1,59}$/u.test(value)) {
    throw new ConvexError('Enter a language or variety name, not contact details.');
  }
  return value;
}

async function own(ctx: QueryCtx | MutationCtx, subject: string) {
  const { account } = await requireChangaPilotAccount(ctx, subject);
  const rows = await ctx.db
    .query('changaLanguageRequests')
    .withIndex('by_user', (q) => q.eq('userId', account._id))
    .take(MAX_REQUESTS);
  return { account, rows };
}

export const mine = query({
  args: { expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const { rows } = await own(ctx, args.expectedClerkId);
    return {
      enabled: enabled(),
      requests: rows.map(({ _id, name, variety, role }) => ({ _id, name, variety, role })),
    };
  },
});

export const submit = mutation({
  args: {
    expectedClerkId: v.string(),
    name: v.string(),
    variety: v.string(),
    role,
    catalogId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!enabled()) throw new ConvexError('Language requests are not open yet.');
    if (args.name.length > 120 || args.variety.length > 120)
      throw new ConvexError('Language name is too long.');
    const catalogEntry = args.catalogId ? getAfricanLanguageById(args.catalogId) : undefined;
    if (args.catalogId !== undefined && !catalogEntry)
      throw new ConvexError('Choose a language from the catalog.');
    const name = catalogEntry?.name ?? clean(args.name);
    const variety = clean(args.variety, true);
    const normalized = [name.toLowerCase(), variety.toLowerCase()].join('\u0000');
    const { account, rows } = await own(ctx, args.expectedClerkId);
    const previous = rows.find((row) => row.normalized === normalized);
    if (previous) {
      if (previous.role !== args.role) await ctx.db.patch(previous._id, { role: args.role });
      return { status: 'existing' as const };
    }
    if (rows.length >= MAX_REQUESTS)
      throw new ConvexError('Withdraw an existing request before adding another.');
    await ctx.db.insert('changaLanguageRequests', {
      userId: account._id,
      name,
      variety,
      normalized,
      role: args.role,
      createdAt: Date.now(),
    });
    return { status: 'created' as const };
  },
});

export const withdraw = mutation({
  args: { expectedClerkId: v.string(), requestId: v.id('changaLanguageRequests') },
  handler: async (ctx, args) => {
    const { rows } = await own(ctx, args.expectedClerkId);
    const row = rows.find((item) => item._id === args.requestId);
    if (!row) throw new ConvexError('Request not found.');
    await ctx.db.delete(row._id);
  },
});

export const recentForTeam = query({
  args: { expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    requireChangaPilotManager(access);
    const rows = await ctx.db
      .query('changaLanguageRequests')
      .order('desc')
      .take(RECENT_REVIEW_LIMIT + 1);
    const counts = new Map<
      string,
      { name: string; variety: string; requests: number; contributors: number; reviewers: number }
    >();
    for (const row of rows.slice(0, RECENT_REVIEW_LIMIT)) {
      const entry = counts.get(row.normalized) ?? {
        name: row.name,
        variety: row.variety,
        requests: 0,
        contributors: 0,
        reviewers: 0,
      };
      entry.requests++;
      if (row.role === 'contributor' || row.role === 'both') entry.contributors++;
      if (row.role === 'reviewer' || row.role === 'both') entry.reviewers++;
      counts.set(row.normalized, entry);
    }
    return {
      enabled: enabled(),
      truncated: rows.length > RECENT_REVIEW_LIMIT,
      candidates: [...counts.values()].sort(
        (a, b) => b.requests - a.requests || a.name.localeCompare(b.name)
      ),
    };
  },
});
