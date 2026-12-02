import { paginationOptsValidator, type PaginationOptions } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import {
  FEEDBACK_LIMITS,
  type FeedbackComment,
  type FeedbackPost,
} from '../src/lib/productFeedback';
import type { Doc } from './_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { checkRateLimit } from './lib/rateLimit';
import { productFeedbackKind, productFeedbackStatus, productFeedbackTag } from './schema';
import { getCurrentUser, isAdmin } from './users/utils';

type Post = Doc<'productFeedbackPosts'>;
type Comment = Doc<'productFeedbackComments'>;
type User = Doc<'users'>;
type VoteTarget = Post['_id'] | Comment['_id'];
const postIdArg = { postId: v.string() };
const sortIndex = { new: 'by_new', top: 'by_top', trending: 'by_trending' } as const;

function limitPage(opts: PaginationOptions) {
  if (!Number.isSafeInteger(opts.numItems) || opts.numItems < 1 || opts.numItems > 100) {
    throw new ConvexError('Choose a page size between 1 and 100.');
  }
  return { ...opts, maximumRowsRead: 150, maximumBytesRead: 1_000_000 };
}

function checkedText(raw: string, limit: number, label: string) {
  const value = raw.trim();
  if (!value || value.length > limit) {
    throw new ConvexError(`${label} must contain between 1 and ${limit} characters.`);
  }
  return value;
}

function isMember(user: User | null): user is User {
  return !!user && !user.isGuest && user.role !== 'guest';
}

async function requireMember(ctx: MutationCtx) {
  const user = await getCurrentUser(ctx);
  if (!isMember(user)) throw new ConvexError('Sign in to participate in feedback.');
  return user;
}

async function requireTeam(ctx: MutationCtx) {
  if (!isAdmin(await requireMember(ctx)))
    throw new ConvexError('Only the Samiati team can do that.');
}

function publicAuthor(user: User | null) {
  if (!user || user.profileVisible === false) return 'Samiati member';
  return `@${user.handle}`;
}

function score(createdAt: number, votes: number, commentCount: number) {
  return createdAt + 86_400_000 * Math.log2(1 + votes + commentCount * 2);
}

async function setCounts(ctx: MutationCtx, post: Post, votes: number, commentCount: number) {
  await ctx.db.patch(post._id, {
    votes,
    commentCount,
    trendingScore: score(post.createdAt, votes, commentCount),
  });
}

function findVote(ctx: QueryCtx, target: VoteTarget, userId: User['_id']) {
  return ctx.db
    .query('productFeedbackVotes')
    .withIndex('by_target_user', (q) => q.eq('target', target).eq('userId', userId))
    .unique();
}

function findFollow(ctx: QueryCtx, postId: Post['_id'], userId: User['_id']) {
  return ctx.db
    .query('productFeedbackFollows')
    .withIndex('by_post_user', (q) => q.eq('postId', postId).eq('userId', userId))
    .unique();
}

async function setFollow(
  ctx: MutationCtx,
  postId: Post['_id'],
  userId: User['_id'],
  active: boolean
) {
  const current = await findFollow(ctx, postId, userId);
  if (active && !current) await ctx.db.insert('productFeedbackFollows', { postId, userId });
  if (!active && current) await ctx.db.delete(current._id);
}

async function findPost(ctx: QueryCtx, rawId: string) {
  const id = ctx.db.normalizeId('productFeedbackPosts', rawId);
  return id ? ctx.db.get(id) : null;
}

async function requirePost(ctx: QueryCtx, rawId: string) {
  const post = await findPost(ctx, rawId);
  if (!post || post.visibility !== 'listed')
    throw new ConvexError('This request is unavailable for changes.');
  return post;
}

async function requireComment(ctx: QueryCtx, postId: Post['_id'], rawId: string) {
  const id = ctx.db.normalizeId('productFeedbackComments', rawId);
  const comment = id ? await ctx.db.get(id) : null;
  if (!comment || comment.postId !== postId || comment.hidden) {
    throw new ConvexError('That comment is unavailable on this request.');
  }
  return comment;
}

async function postView(ctx: QueryCtx, post: Post, user: User | null): Promise<FeedbackPost> {
  const [author, vote, follow] = await Promise.all([
    ctx.db.get(post.authorId),
    user && findVote(ctx, post._id, user._id),
    user && findFollow(ctx, post._id, user._id),
  ]);
  return {
    id: post._id,
    title: post.title,
    body: post.body,
    kind: post.kind,
    status: post.status,
    ...(post.tag ? { tag: post.tag } : {}),
    ...(post.mergedInto ? { mergedInto: post.mergedInto } : {}),
    author: publicAuthor(author),
    team: isAdmin(author),
    createdAt: post.createdAt,
    votes: post.votes,
    commentCount: post.commentCount,
    voted: !!vote,
    following: !!follow,
  };
}

async function commentView(
  ctx: QueryCtx,
  row: Comment,
  user: User | null
): Promise<FeedbackComment> {
  const [author, vote] = row.hidden
    ? [null, null]
    : await Promise.all([ctx.db.get(row.authorId), user && findVote(ctx, row._id, user._id)]);
  return {
    id: row._id,
    postId: row.postId,
    ...(row.parentId ? { parentId: row.parentId } : {}),
    body: row.hidden ? '' : row.body,
    author: row.hidden ? 'Removed' : publicAuthor(author),
    team: isAdmin(author),
    createdAt: row._creationTime,
    hidden: row.hidden,
    votes: row.hidden ? 0 : row.votes,
    voted: !!vote,
    pinned: !row.hidden && row.pinned,
  };
}

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    return { canPost: isMember(user), canManage: isMember(user) && isAdmin(user) };
  },
});

export const list = query({
  args: {
    sort: v.union(v.literal('trending'), v.literal('top'), v.literal('new')),
    kind: v.optional(productFeedbackKind),
    status: v.optional(productFeedbackStatus),
    tag: v.optional(productFeedbackTag),
    following: v.optional(v.boolean()),
    search: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const opts = limitPage(args.paginationOpts);
    if (args.following && !isMember(user)) return { page: [], continueCursor: '', isDone: true };
    const table = ctx.db.query('productFeedbackPosts');
    const search = args.search?.trim().slice(0, FEEDBACK_LIMITS.search);
    let results;
    if (search) {
      results = await table
        .withSearchIndex('search_text', (q) => {
          let match = q.search('searchText', search).eq('visibility', 'listed');
          if (args.kind) match = match.eq('kind', args.kind);
          if (args.status) match = match.eq('status', args.status);
          if (args.tag) match = match.eq('tag', args.tag);
          return match;
        })
        .paginate(opts);
    } else {
      let ordered = table
        .withIndex(sortIndex[args.sort], (q) => q.eq('visibility', 'listed'))
        .order('desc');
      if (args.kind) ordered = ordered.filter((q) => q.eq(q.field('kind'), args.kind));
      if (args.status) ordered = ordered.filter((q) => q.eq(q.field('status'), args.status));
      if (args.tag) ordered = ordered.filter((q) => q.eq(q.field('tag'), args.tag));
      results = await ordered.paginate(opts);
    }
    const page = await Promise.all(results.page.map((post) => postView(ctx, post, user)));
    return { ...results, page: args.following ? page.filter((post) => post.following) : page };
  },
});

export const get = query({
  args: postIdArg,
  handler: async (ctx, { postId }) => {
    const post = await findPost(ctx, postId);
    return post && post.visibility !== 'hidden'
      ? postView(ctx, post, await getCurrentUser(ctx))
      : null;
  },
});

export const comments = query({
  args: { ...postIdArg, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const post = await findPost(ctx, args.postId);
    if (!post || post.visibility !== 'listed')
      return { page: [], continueCursor: '', isDone: true };
    const result = await ctx.db
      .query('productFeedbackComments')
      .withIndex('by_post', (q) => q.eq('postId', post._id))
      .paginate(limitPage(args.paginationOpts));
    const user = await getCurrentUser(ctx);
    return {
      ...result,
      page: await Promise.all(result.page.map((row) => commentView(ctx, row, user))),
    };
  },
});

export const create = mutation({
  args: {
    kind: productFeedbackKind,
    tag: v.optional(productFeedbackTag),
    title: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const title = checkedText(args.title, FEEDBACK_LIMITS.title, 'Title');
    const body = checkedText(args.body, FEEDBACK_LIMITS.body, 'Description');
    if (
      !(await checkRateLimit(ctx.db, `product-feedback:posts:${user._id}`, 3_600_000, 10)).allowed
    ) {
      throw new ConvexError('You have submitted several requests. Please try again later.');
    }
    const createdAt = Date.now();
    const postId = await ctx.db.insert('productFeedbackPosts', {
      kind: args.kind,
      ...(args.tag ? { tag: args.tag } : {}),
      title,
      body,
      searchText: `${title}\n${body}`,
      status: 'open',
      visibility: 'listed',
      authorId: user._id,
      createdAt,
      votes: 1,
      commentCount: 0,
      trendingScore: score(createdAt, 1, 0),
    });
    await ctx.db.insert('productFeedbackVotes', { target: postId, userId: user._id });
    await ctx.db.insert('productFeedbackFollows', { postId, userId: user._id });
    return postId;
  },
});

export const reply = mutation({
  args: { ...postIdArg, parentId: v.optional(v.string()), body: v.string() },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    const body = checkedText(args.body, FEEDBACK_LIMITS.comment, 'Comment');
    const parent =
      args.parentId === undefined ? null : await requireComment(ctx, post._id, args.parentId);
    if (
      !(await checkRateLimit(ctx.db, `product-feedback:comments:${user._id}`, 3_600_000, 60))
        .allowed
    ) {
      throw new ConvexError('You have posted several comments. Please try again later.');
    }
    const id = await ctx.db.insert('productFeedbackComments', {
      postId: post._id,
      ...(parent ? { parentId: parent._id } : {}),
      authorId: user._id,
      body,
      votes: 0,
      pinned: false,
      hidden: false,
    });
    await setCounts(ctx, post, post.votes, post.commentCount + 1);
    await setFollow(ctx, post._id, user._id, true);
    return id;
  },
});

export const vote = mutation({
  args: { ...postIdArg, commentId: v.optional(v.string()), active: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    const comment =
      args.commentId === undefined ? null : await requireComment(ctx, post._id, args.commentId);
    const target = comment?._id ?? post._id;
    const current = await findVote(ctx, target, user._id);
    if (args.active === !!current) return;
    if (current) await ctx.db.delete(current._id);
    else await ctx.db.insert('productFeedbackVotes', { target, userId: user._id });
    const delta = args.active ? 1 : -1;
    if (comment) await ctx.db.patch(comment._id, { votes: comment.votes + delta });
    else await setCounts(ctx, post, post.votes + delta, post.commentCount);
  },
});

export const follow = mutation({
  args: { ...postIdArg, active: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    await setFollow(ctx, post._id, user._id, args.active);
  },
});

export const setStatus = mutation({
  args: { ...postIdArg, status: productFeedbackStatus },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const post = await requirePost(ctx, args.postId);
    await ctx.db.patch(post._id, { status: args.status });
  },
});

export const pin = mutation({
  args: { ...postIdArg, commentId: v.string(), active: v.boolean() },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const post = await requirePost(ctx, args.postId);
    const comment = await requireComment(ctx, post._id, args.commentId);
    await ctx.db.patch(comment._id, { pinned: args.active });
  },
});

export const hide = mutation({
  args: { ...postIdArg, commentId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const post = await findPost(ctx, args.postId);
    if (!post || post.visibility === 'hidden') return;
    if (args.commentId !== undefined) {
      const comment = await requireComment(ctx, post._id, args.commentId);
      await ctx.db.patch(comment._id, { hidden: true, pinned: false, body: '' });
      await setCounts(ctx, post, post.votes, post.commentCount - 1);
    } else {
      await ctx.db.patch(post._id, { visibility: 'hidden' });
    }
  },
});

export const merge = mutation({
  args: { ...postIdArg, intoId: v.string() },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const source = await requirePost(ctx, args.postId);
    const target = await requirePost(ctx, args.intoId);
    if (source._id === target._id) throw new ConvexError('Choose a different request.');
    // Keep the link, all thread relationships and unique memberships together in one transaction.
    // Bound each read before writing so an oversized request cannot be partially merged.
    const cap = 500;
    const [votes, followers, comments] = await Promise.all([
      ctx.db
        .query('productFeedbackVotes')
        .withIndex('by_target_user', (q) => q.eq('target', source._id))
        .take(cap + 1),
      ctx.db
        .query('productFeedbackFollows')
        .withIndex('by_post_user', (q) => q.eq('postId', source._id))
        .take(cap + 1),
      ctx.db
        .query('productFeedbackComments')
        .withIndex('by_post', (q) => q.eq('postId', source._id))
        .take(cap + 1),
    ]);
    if ([votes, followers, comments].some((rows) => rows.length > cap)) {
      throw new ConvexError('This request is too large to merge in one operation.');
    }
    let uniqueVotes = 0;
    for (const vote of votes) {
      if (await findVote(ctx, target._id, vote.userId)) await ctx.db.delete(vote._id);
      else {
        await ctx.db.patch(vote._id, { target: target._id });
        uniqueVotes++;
      }
    }
    for (const follow of followers) {
      if (await findFollow(ctx, target._id, follow.userId)) await ctx.db.delete(follow._id);
      else await ctx.db.patch(follow._id, { postId: target._id });
    }
    for (const comment of comments) await ctx.db.patch(comment._id, { postId: target._id });
    await setCounts(
      ctx,
      target,
      target.votes + uniqueVotes,
      target.commentCount + source.commentCount
    );
    await ctx.db.patch(source._id, {
      visibility: 'merged',
      mergedInto: target._id,
      votes: 0,
      commentCount: 0,
    });
  },
});
