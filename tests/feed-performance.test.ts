import { describe, expect, it, vi } from 'vitest';
import type { RegisteredQuery } from 'convex/server';
import type { QueryCtx } from '../convex/_generated/server';

vi.mock('../convex/_generated/server', () => ({
  query: (definition: unknown) => definition,
  mutation: (definition: unknown) => definition,
}));

// Test-only diagnostic bypass: these tests measure dormant query algorithms;
// the deferred-social boundary tests exercise the real closure policy.
vi.mock('../convex/lib/capabilities', () => ({
  requireBetaSurface: vi.fn(),
}));

import { feed } from '../convex/posts/queries';
import { getFeed, getTrending, getCategoryCounts } from '../convex/discover/feed';

type Row = { _id: string; [field: string]: unknown };
type IndexBuilder = { eq: (field: string, value: unknown) => IndexBuilder };
type FilterBuilder = {
  field: (name: string) => unknown;
  eq: (left: unknown, right: unknown) => boolean;
  gte: (left: unknown, right: unknown) => boolean;
  and: (...conditions: boolean[]) => boolean;
};
type QueryChain = {
  withIndex: (name: string, build: (q: IndexBuilder) => unknown) => QueryChain;
  order: (direction: 'asc' | 'desc') => QueryChain;
  filter: (build: (q: FilterBuilder) => boolean) => QueryChain;
  unique: () => Promise<Row | null>;
  first: () => Promise<Row | null>;
  collect: () => Promise<Row[]>;
  take: (count: number) => Promise<Row[]>;
  paginate: (options: { numItems: number; cursor: string | null }) => Promise<{
    page: Row[];
    isDone: boolean;
    continueCursor: string;
  }>;
};

function handler<Args extends Record<string, unknown>, Result>(
  query: RegisteredQuery<'public', Args, Result>
) {
  return (query as unknown as { handler: (ctx: QueryCtx, args: Args) => Promise<Result> }).handler;
}

function context(tables: Record<string, Row[]>, signedIn = true) {
  const reads: Array<{ table: string; index: string; predicates: [string, unknown][] }> = [];
  const terminals: Array<{ table: string; method: string; returned: number }> = [];
  const db = {
    query: vi.fn((table: string) => {
      let rows = [...(tables[table] ?? [])];
      let sortField = '_creationTime';
      const record = (method: string, count: number) =>
        terminals.push({ table, method, returned: count });
      const chain: QueryChain = {
        withIndex: (index, build) => {
          const predicates: [string, unknown][] = [];
          const q: IndexBuilder = {
            eq: (field, value) => {
              predicates.push([field, value]);
              return q;
            },
          };
          build(q);
          reads.push({ table, index, predicates });
          rows = rows.filter((row) => predicates.every(([field, value]) => row[field] === value));
          if (index === 'by_status_trendScore') sortField = 'trendScore';
          return chain;
        },
        order: (direction) => {
          rows.sort(
            (a, b) =>
              (Number(a[sortField]) - Number(b[sortField])) * (direction === 'desc' ? -1 : 1)
          );
          return chain;
        },
        filter: (build) => {
          rows = rows.filter((row) =>
            build({
              field: (name) => row[name],
              eq: (left, right) => left === right,
              gte: (left, right) => Number(left) >= Number(right),
              and: (...conditions) => conditions.every(Boolean),
            })
          );
          return chain;
        },
        unique: async () => {
          record('unique', Math.min(rows.length, 1));
          return rows[0] ?? null;
        },
        first: async () => {
          record('first', Math.min(rows.length, 1));
          return rows[0] ?? null;
        },
        collect: async () => {
          record('collect', rows.length);
          return rows;
        },
        take: async (count) => {
          const page = rows.slice(0, count);
          record('take', page.length);
          return page;
        },
        paginate: async ({ numItems }) => ({
          page: rows.slice(0, numItems),
          isDone: rows.length <= numItems,
          continueCursor: 'next-page',
        }),
      };
      return chain;
    }),
    get: vi.fn(
      async (id: string) =>
        Object.values(tables)
          .flat()
          .find((row) => row._id === id) ?? null
    ),
  };
  const ctx = {
    db,
    auth: { getUserIdentity: async () => (signedIn ? { subject: 'clerk_viewer' } : null) },
  } as unknown as QueryCtx;
  return { ctx, reads, terminals, db };
}

const users: Row[] = [
  { _id: 'viewer', clerkId: 'clerk_viewer' },
  { _id: 'author', name: 'Writer', handle: 'writer', avatar: 'avatar', role: 'moderator' },
];
const posts: Row[] = [
  { _id: 'post_a', _creationTime: 2, authorId: 'author', content: 'A' },
  { _id: 'post_b', _creationTime: 1, authorId: 'author', content: 'B' },
];

describe('feed query performance', () => {
  it('preserves interaction flags while reading only displayed user/post pairs', async () => {
    const history = Array.from({ length: 2000 }, (_, i) => ({
      _id: `old_${i}`,
      userId: 'viewer',
      postId: `old_post_${i}`,
    }));
    const { ctx, reads, terminals, db } = context({
      users,
      posts,
      likes: [
        ...history,
        { _id: 'like', userId: 'viewer', postId: 'post_a' },
        { _id: 'foreign_like', userId: 'other', postId: 'post_b' },
      ],
      reposts: [...history, { _id: 'repost', userId: 'viewer', postId: 'post_b' }],
      validations: [...history, { _id: 'validation', userId: 'viewer', postId: 'post_a' }],
    });
    const result = await handler(feed)(ctx, { paginationOpts: { numItems: 2, cursor: null } });
    expect(result).toMatchObject({
      isDone: true,
      continueCursor: 'next-page',
      page: [
        {
          _id: 'post_a',
          isLiked: true,
          isReposted: false,
          isValidated: true,
          author: { name: 'Writer', isVerified: true },
        },
        { _id: 'post_b', isLiked: false, isReposted: true, isValidated: false },
      ],
    });
    const interactionReads = reads.filter((read) =>
      ['likes', 'reposts', 'validations'].includes(read.table)
    );
    expect(interactionReads).toHaveLength(6);
    for (const read of interactionReads) {
      expect(read.index).toBe(read.table === 'likes' ? 'by_post' : 'by_user_post');
      expect(read.predicates).toContainEqual(['userId', 'viewer']);
      expect(['post_a', 'post_b']).toContain(
        read.predicates.find(([field]) => field === 'postId')?.[1]
      );
    }
    expect(
      terminals.filter((read) => ['likes', 'reposts', 'validations'].includes(read.table))
    ).toEqual(expect.arrayContaining([expect.objectContaining({ method: 'first' })]));
    expect(terminals.some((read) => read.method === 'collect')).toBe(false);
    expect(
      terminals
        .filter((read) => ['likes', 'reposts', 'validations'].includes(read.table))
        .reduce((sum, read) => sum + read.returned, 0)
    ).toBe(3);
    expect(db.get).toHaveBeenCalledTimes(1); // shared author remains deduplicated
  });

  it.each([false, true])(
    'skips interaction reads for guests or empty pages (signedIn=%s)',
    async (signedIn) => {
      const { ctx, db } = context({ users, posts: signedIn ? [] : posts }, signedIn);
      const result = await handler(feed)(ctx, { paginationOpts: { numItems: 20, cursor: null } });
      expect(
        db.query.mock.calls.some(([table]) => ['likes', 'reposts', 'validations'].includes(table))
      ).toBe(false);
      expect(
        result.page.every((post) => !post.isLiked && !post.isReposted && !post.isValidated)
      ).toBe(true);
    }
  );
});

const DAY = 24 * 60 * 60 * 1000;
function cluster(
  id: string,
  score: number,
  age: number,
  category = 'kenya',
  status = 'active'
): Row {
  return {
    _id: id,
    trendScore: score,
    newestPublishedAt: Date.now() - age,
    category,
    status,
    sourceDomains: [],
    itemIds: [],
  };
}

describe('Discover query performance', () => {
  it('filters before limiting and returns the highest scoring category matches', async () => {
    const { ctx, reads, terminals } = context({
      discoverClusters: [
        cluster('low', 10, DAY),
        cluster('stale', 100, 31 * DAY),
        cluster('wrong_category', 90, DAY, 'tech'),
        cluster('archived', 80, DAY, 'kenya', 'archived'),
        cluster('best', 70, DAY),
        cluster('second', 60, 2 * DAY),
      ],
    });
    const result = await handler(getFeed)(ctx, { category: 'kenya', limit: 2 });
    expect(result.map((row) => row._id)).toEqual(['best', 'second']);
    expect(reads).toEqual([
      {
        table: 'discoverClusters',
        index: 'by_status_trendScore',
        predicates: [['status', 'active']],
      },
    ]);
    expect(terminals).toEqual([{ table: 'discoverClusters', method: 'take', returned: 2 }]);
  });

  it('keeps For You across categories and applies the shorter trending recency window', async () => {
    const { ctx, terminals } = context({
      discoverClusters: [
        cluster('older', 100, 2 * DAY),
        cluster('kenya', 30, 1000),
        cluster('tech', 50, 1000, 'tech'),
        cluster('archived', 90, 1000, 'kenya', 'archived'),
      ],
    });
    expect(
      (await handler(getFeed)(ctx, { category: 'for_you', limit: 2 })).map((row) => row._id)
    ).toEqual(['older', 'tech']);
    expect((await handler(getTrending)(ctx, { limit: 2 })).map((row) => row._id)).toEqual([
      'tech',
      'kenya',
    ]);
    expect(terminals.every((read) => read.method === 'take')).toBe(true);
  });

  it('leaves category counts exact rather than capping them at a feed page', async () => {
    const { ctx } = context({
      discoverClusters: [
        ...Array.from({ length: 55 }, (_, i) => cluster(`kenya_${i}`, i, 1000)),
        cluster('tech', 20, 1000, 'tech'),
        cluster('old', 10, 2 * DAY),
      ],
    });
    expect(await handler(getCategoryCounts)(ctx, {})).toMatchObject({
      for_you: 56,
      kenya: 55,
      tech: 1,
    });
  });
});
