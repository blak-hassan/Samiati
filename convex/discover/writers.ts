import { v } from 'convex/values';
import { query, mutation, internalMutation } from '../_generated/server';
import { internal } from '../_generated/api';

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 12, 1), 50);
    const featured = await ctx.db
      .query('radaWriters')
      .withIndex('by_featured', (q) => q.eq('featured', true))
      .collect();
    const all = featured.length ? featured : await ctx.db.query('radaWriters').collect();
    return all
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .slice(0, limit);
  },
});

export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query('radaWriters').take(1);
    if (existing.length) return { seeded: 0 };

    const writers = [
      {
        name: 'Nanjala Nyabola',
        bio: 'Writer and political analyst exploring African politics, technology, and justice.',
        topics: ['Politics', 'Technology', 'Justice'],
        platform: 'Substack',
        externalUrl: 'https://nanjalanyabola.substack.com',
        featured: true,
        sortOrder: 1,
      },
      {
        name: 'Sisonke Msimang',
        bio: 'Essayist on race, gender, memory, and belonging across the African diaspora.',
        topics: ['Identity', 'Culture', 'Diaspora'],
        platform: 'Substack',
        externalUrl: 'https://sisonkemsimang.substack.com',
        featured: true,
        sortOrder: 2,
      },
      {
        name: 'Binyavanga Wainaina',
        bio: 'Foundational voice in contemporary African literature and cultural criticism.',
        topics: ['Literature', 'Culture', 'Ideas'],
        platform: 'Archive',
        externalUrl: 'https://www.granta.com/contributor/binyavanga-wainaina/',
        featured: true,
        sortOrder: 3,
      },
      {
        name: 'Yvonne Adhiambo Owuor',
        bio: 'Novelist and essayist reflecting on history, cities, and the Indian Ocean world.',
        topics: ['History', 'Cities', 'Literature'],
        platform: 'Personal site',
        externalUrl: 'https://yvonneadhiamboowuor.com',
        featured: true,
        sortOrder: 4,
      },
    ];

    let seeded = 0;
    for (const writer of writers) {
      await ctx.db.insert('radaWriters', writer);
      seeded++;
    }
    return { seeded };
  },
});

export const add = mutation({
  args: {
    name: v.string(),
    bio: v.string(),
    topics: v.array(v.string()),
    platform: v.string(),
    externalUrl: v.string(),
    avatarUrl: v.optional(v.string()),
    featured: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Public add is intentionally open for early testers; tighten with auth later.
    return await ctx.db.insert('radaWriters', {
      name: args.name,
      bio: args.bio,
      topics: args.topics,
      platform: args.platform,
      externalUrl: args.externalUrl,
      avatarUrl: args.avatarUrl,
      featured: args.featured ?? true,
      sortOrder: args.sortOrder ?? 99,
    });
  },
});