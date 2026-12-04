import { paginationOptsValidator, type PaginationOptions } from 'convex/server';
import { ConvexError, v } from 'convex/values';
import {
  FEEDBACK_KINDS,
  FEEDBACK_LIMITS,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  ROADMAP_STATUSES,
  feedbackPortalHref,
  type ChangelogCategory,
  type ChangelogEntry,
  type ChangelogLinkedPost,
  type FeedbackAttachment,
  type FeedbackBoardSummary,
  type FeedbackComment,
  type FeedbackDuplicateCandidate,
  type FeedbackEvent,
  type FeedbackKind,
  type FeedbackNotification,
  type FeedbackPost,
  type FeedbackRoadmapColumn,
  type FeedbackStatus,
  type FeedbackTag,
  type FeedbackUpdateType,
  type FeedbackVoter,
  type FeedbackVotersPreview,
} from '../src/lib/productFeedback';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import {
  internalAction,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from './_generated/server';
import { checkRateLimit } from './lib/rateLimit';
import {
  productChangelogCategory,
  productFeedbackKind,
  productFeedbackStatus,
  productFeedbackTag,
  productFeedbackTone,
} from './schema';
import { getCurrentUser, isAdmin } from './users/utils';

type Post = Doc<'productFeedbackPosts'>;
type Comment = Doc<'productFeedbackComments'>;
type User = Doc<'users'>;
type VoteTarget = Post['_id'] | Comment['_id'];

const postIdArg = { postId: v.string() };
const sortIndex = { new: 'by_new', top: 'by_top', trending: 'by_trending' } as const;
const MAX_NOTIFICATION_FANOUT = 200;
const MAX_EMAIL_FANOUT = 50;

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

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

function optionalText(raw: string | undefined, limit: number, label: string) {
  if (raw === undefined) return undefined;
  const value = raw.trim();
  if (!value) return undefined;
  if (value.length > limit) {
    throw new ConvexError(`${label} must be ${limit} characters or fewer.`);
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
  const user = await requireMember(ctx);
  if (!isAdmin(user)) throw new ConvexError('Only the Samiati team can do that.');
  return user;
}

function publicAuthor(user: User | null) {
  if (!user || user.profileVisible === false) return 'Samiati member';
  return `@${user.handle}`;
}

function publicAvatar(user: User | null): string | undefined {
  if (!user || user.profileVisible === false) return undefined;
  const avatar = user.avatar?.trim();
  return avatar || undefined;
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

async function validateImageStorageIds(
  ctx: MutationCtx,
  rawIds: string[] | undefined,
  maxCount: number
): Promise<Id<'_storage'>[] | undefined> {
  if (!rawIds || rawIds.length === 0) return undefined;
  const unique = [...new Set(rawIds)];
  if (unique.length > maxCount) {
    throw new ConvexError(`You can attach up to ${maxCount} images.`);
  }
  const validated: Id<'_storage'>[] = [];
  for (const rawId of unique) {
    const storageId = ctx.db.system.normalizeId('_storage', rawId);
    if (!storageId) throw new ConvexError('Invalid image attachment.');
    const meta = await ctx.db.system.get(storageId);
    if (!meta) throw new ConvexError('Uploaded image is unavailable.');
    if (meta.contentType && !meta.contentType.startsWith('image/')) {
      throw new ConvexError('Only image attachments are supported.');
    }
    if (meta.size > FEEDBACK_LIMITS.maxAttachmentBytes) {
      throw new ConvexError('Each image must be 5 MB or smaller.');
    }
    validated.push(storageId);
  }
  return validated;
}

async function resolveAttachments(
  ctx: QueryCtx,
  attachmentIds: Id<'_storage'>[] | undefined
): Promise<FeedbackAttachment[] | undefined> {
  if (!attachmentIds || attachmentIds.length === 0) return undefined;
  const items: Array<FeedbackAttachment | null> = await Promise.all(
    attachmentIds.map(async (id) => {
      const url = await ctx.storage.getUrl(id);
      return url ? { id: String(id), url } : null;
    })
  );
  const valid = items.filter((item): item is FeedbackAttachment => item !== null);
  return valid.length ? valid : undefined;
}

async function notifyPostFollowers(
  ctx: MutationCtx,
  params: {
    postId: Post['_id'];
    actorId: User['_id'];
    title: string;
    message: string;
    eventKind: 'status_changed' | 'reply' | 'merged' | 'changelog';
    targetPostId?: Post['_id'];
    explicitRecipientIds?: User['_id'][];
  }
) {
  const recipientIds =
    params.explicitRecipientIds ??
    (
      await ctx.db
        .query('productFeedbackFollows')
        .withIndex('by_post_user', (q) => q.eq('postId', params.postId))
        .take(MAX_NOTIFICATION_FANOUT)
    ).map((row) => row.userId);

  const uniqueRecipients = [...new Set(recipientIds)].filter((id) => id !== params.actorId);
  const linkPostId = params.targetPostId ?? params.postId;
  const now = Date.now();
  const emailRecipients: string[] = [];

  for (const userId of uniqueRecipients) {
    const recipient = await ctx.db.get(userId);
    if (!recipient || !isMember(recipient)) continue;
    if (recipient.notificationPreferences?.pauseAll) continue;
    await ctx.db.insert('notifications', {
      userId,
      type: 'product_feedback',
      title: params.title,
      message: params.message,
      time: now,
      isRead: false,
      targetScreen: feedbackPortalHref(linkPostId),
      metadata: {
        postId: linkPostId,
        eventKind: params.eventKind,
      },
    });
    if (
      recipient.email?.trim() &&
      recipient.notificationPreferences?.emailDigest === true &&
      emailRecipients.length < MAX_EMAIL_FANOUT
    ) {
      emailRecipients.push(recipient.email.trim());
    }
  }

  return emailRecipients;
}

export const sendShipmentEmails = internalAction({
  args: {
    recipients: v.array(v.string()),
    subject: v.string(),
    heading: v.string(),
    message: v.string(),
    postPath: v.string(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey || args.recipients.length === 0) return { sent: 0 };

    const from = process.env.FEEDBACK_EMAIL_FROM?.trim() || 'Samiati <updates@samiati.ai>';
    const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://samiati.ai').replace(
      /\/+$/,
      ''
    );
    const fullUrl = `${baseUrl}${args.postPath.startsWith('/') ? args.postPath : `/${args.postPath}`}`;
    const safeHeading = escapeHtml(args.heading);
    const safeMessage = escapeHtml(args.message);
    const safeUrl = escapeHtml(fullUrl);

    let sent = 0;
    for (const to of args.recipients.slice(0, MAX_EMAIL_FANOUT)) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: args.subject,
          text: `${args.heading}\n\n${args.message}\n\nView discussion: ${fullUrl}`,
          html: `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#2b1e19;"><h2 style="margin:0 0 12px;">${safeHeading}</h2><p style="margin:0 0 20px;line-height:1.6;">${safeMessage}</p><p style="margin:0;"><a href="${safeUrl}" style="display:inline-block;padding:10px 18px;background:#8b4513;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">View on Samiati Feedback</a></p></div>`,
        }),
      });
      if (response.ok) sent++;
    }
    return { sent };
  },
});

async function postView(
  ctx: QueryCtx,
  post: Post,
  user: User | null,
  includeAttachments = false
): Promise<FeedbackPost> {
  const [author, vote, follow, attachments] = await Promise.all([
    ctx.db.get(post.authorId),
    user && findVote(ctx, post._id, user._id),
    user && findFollow(ctx, post._id, user._id),
    includeAttachments ? resolveAttachments(ctx, post.attachmentIds) : Promise.resolve(undefined),
  ]);
  const avatar = publicAvatar(author);
  const canEdit =
    isMember(user) &&
    post.visibility === 'listed' &&
    !post.mergedInto &&
    (post.authorId === user._id || isAdmin(user));

  return {
    id: post._id,
    title: post.title,
    body: post.body,
    kind: post.kind,
    status: post.status,
    ...(post.tag ? { tag: post.tag } : {}),
    ...(post.tone ? { tone: post.tone } : {}),
    ...(post.updateType ? { updateType: post.updateType } : {}),
    ...(post.mergedInto ? { mergedInto: post.mergedInto } : {}),
    author: publicAuthor(author),
    ...(avatar ? { authorAvatar: avatar } : {}),
    team: isAdmin(author),
    createdAt: post.createdAt,
    ...(post.updatedAt ? { updatedAt: post.updatedAt } : {}),
    votes: post.votes,
    commentCount: post.commentCount,
    voted: !!vote,
    following: !!follow,
    ...(canEdit ? { canEdit: true } : {}),
    ...(attachments ? { attachments } : {}),
    ...(post.attachmentIds?.length ? { attachmentCount: post.attachmentIds.length } : {}),
    ...(post.contextRoute ? { contextRoute: post.contextRoute } : {}),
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
  const avatar = row.hidden ? undefined : publicAvatar(author);
  const canEdit = !row.hidden && isMember(user) && (row.authorId === user._id || isAdmin(user));

  return {
    id: row._id,
    postId: row.postId,
    ...(row.parentId ? { parentId: row.parentId } : {}),
    body: row.hidden ? '' : row.body,
    author: row.hidden ? 'Removed' : publicAuthor(author),
    ...(avatar ? { authorAvatar: avatar } : {}),
    team: isAdmin(author),
    createdAt: row._creationTime,
    ...(row.editedAt && !row.hidden ? { editedAt: row.editedAt } : {}),
    hidden: row.hidden,
    votes: row.hidden ? 0 : row.votes,
    voted: !!vote,
    pinned: !row.hidden && row.pinned,
    ...(canEdit ? { canEdit: true } : {}),
    ...(row.internal ? { internal: true } : {}),
  };
}

function matchesTextSearch(haystack: string, rawSearch: string | undefined) {
  const words = (rawSearch ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const normalized = haystack.toLowerCase();
  return words.every((word) => normalized.includes(word));
}

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    return { canPost: isMember(user), canManage: isMember(user) && isAdmin(user) };
  },
});

export const summary = query({
  args: {},
  handler: async (ctx): Promise<FeedbackBoardSummary> => {
    const [posts, changelog] = await Promise.all([
      ctx.db
        .query('productFeedbackPosts')
        .withIndex('by_new', (q) => q.eq('visibility', 'listed'))
        .order('desc')
        .take(500),
      ctx.db
        .query('productChangelogEntries')
        .withIndex('by_published', (q) => q.eq('hidden', false))
        .order('desc')
        .take(200),
    ]);

    const byKind: Record<FeedbackKind, number> = { feature: 0, bug: 0 };
    const byStatus: Record<FeedbackStatus, number> = {
      open: 0,
      'gathering-interest': 0,
      investigating: 0,
      planned: 0,
      'in-progress': 0,
      completed: 0,
      declined: 0,
    };
    const byTag: Record<FeedbackTag, number> = {
      chat: 0,
      languages: 0,
      accessibility: 0,
      mobile: 0,
      account: 0,
      other: 0,
    };
    const byUpdateType: Record<FeedbackUpdateType, number> = {
      new: 0,
      improved: 0,
      fixed: 0,
    };

    for (const post of posts) {
      byKind[post.kind]++;
      byStatus[post.status]++;
      if (post.tag) byTag[post.tag]++;
      if (post.updateType) byUpdateType[post.updateType]++;
    }

    return {
      total: posts.length,
      byKind,
      byStatus,
      byTag,
      byUpdateType,
      changelogCount: changelog.length,
    };
  },
});

export const roadmap = query({
  args: {
    kind: v.optional(productFeedbackKind),
    tag: v.optional(productFeedbackTag),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<FeedbackRoadmapColumn[]> => {
    const user = await getCurrentUser(ctx);
    const search = args.search?.trim().slice(0, FEEDBACK_LIMITS.search);

    return Promise.all(
      ROADMAP_STATUSES.map(async (status) => {
        const rows = await ctx.db
          .query('productFeedbackPosts')
          .withIndex('by_status', (q) => q.eq('visibility', 'listed').eq('status', status))
          .order('desc')
          .take(30);
        const filtered = rows.filter(
          (post) =>
            (!args.kind || post.kind === args.kind) &&
            (!args.tag || post.tag === args.tag) &&
            matchesTextSearch(post.searchText, search)
        );
        const posts = await Promise.all(filtered.map((post) => postView(ctx, post, user)));
        return { status, posts };
      })
    );
  },
});

export const suggestDuplicates = query({
  args: {
    query: v.string(),
    kind: v.optional(productFeedbackKind),
  },
  handler: async (ctx, args): Promise<FeedbackDuplicateCandidate[]> => {
    const term = args.query.trim().slice(0, FEEDBACK_LIMITS.search);
    if (term.length < 2) return [];
    const user = await getCurrentUser(ctx);
    const matches = await ctx.db
      .query('productFeedbackPosts')
      .withSearchIndex('search_text', (q) => {
        let match = q.search('searchText', term).eq('visibility', 'listed');
        if (args.kind) match = match.eq('kind', args.kind);
        return match;
      })
      .take(6);

    return Promise.all(
      matches.map(async (post) => ({
        id: post._id,
        title: post.title,
        kind: post.kind,
        status: post.status,
        votes: post.votes,
        commentCount: post.commentCount,
        voted: !!(user && (await findVote(ctx, post._id, user._id))),
      }))
    );
  },
});

export const list = query({
  args: {
    sort: v.union(v.literal('trending'), v.literal('top'), v.literal('new')),
    kind: v.optional(productFeedbackKind),
    status: v.optional(productFeedbackStatus),
    tag: v.optional(productFeedbackTag),
    updateType: v.optional(productChangelogCategory),
    following: v.optional(v.boolean()),
    search: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const opts = limitPage(args.paginationOpts);
    const search = args.search?.trim().slice(0, FEEDBACK_LIMITS.search);

    if (args.following) {
      if (!isMember(user)) return { page: [], continueCursor: '', isDone: true };
      const followPage = await ctx.db
        .query('productFeedbackFollows')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .order('desc')
        .paginate(opts);
      const fetched = await Promise.all(followPage.page.map((row) => ctx.db.get(row.postId)));
      const matching = fetched.filter(
        (post): post is Post =>
          !!post &&
          post.visibility === 'listed' &&
          (!args.kind || post.kind === args.kind) &&
          (!args.status || post.status === args.status) &&
          (!args.tag || post.tag === args.tag) &&
          (!args.updateType || post.updateType === args.updateType) &&
          matchesTextSearch(post.searchText, search)
      );
      const sorted = [...matching].sort((a, b) => {
        if (args.sort === 'top') return b.votes - a.votes || b.createdAt - a.createdAt;
        if (args.sort === 'new') return b.createdAt - a.createdAt;
        return b.trendingScore - a.trendingScore || b.createdAt - a.createdAt;
      });
      const page = await Promise.all(sorted.map((post) => postView(ctx, post, user)));
      return { ...followPage, page };
    }

    const table = ctx.db.query('productFeedbackPosts');
    let results;
    if (search) {
      results = await table
        .withSearchIndex('search_text', (q) => {
          let match = q.search('searchText', search).eq('visibility', 'listed');
          if (args.kind) match = match.eq('kind', args.kind);
          if (args.status) match = match.eq('status', args.status);
          if (args.tag) match = match.eq('tag', args.tag);
          if (args.updateType) match = match.eq('updateType', args.updateType);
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
      if (args.updateType)
        ordered = ordered.filter((q) => q.eq(q.field('updateType'), args.updateType));
      results = await ordered.paginate(opts);
    }
    const page = await Promise.all(results.page.map((post) => postView(ctx, post, user)));
    return { ...results, page };
  },
});

export const get = query({
  args: postIdArg,
  handler: async (ctx, { postId }) => {
    const post = await findPost(ctx, postId);
    return post && post.visibility !== 'hidden'
      ? postView(ctx, post, await getCurrentUser(ctx), true)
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
    const canSeeInternal = isMember(user) && isAdmin(user);
    const visible = canSeeInternal ? result.page : result.page.filter((row) => !row.internal);
    return {
      ...result,
      page: await Promise.all(visible.map((row) => commentView(ctx, row, user))),
    };
  },
});

export const pinnedComments = query({
  args: postIdArg,
  handler: async (ctx, { postId }): Promise<FeedbackComment[]> => {
    const post = await findPost(ctx, postId);
    if (!post || post.visibility !== 'listed') return [];
    const user = await getCurrentUser(ctx);
    const rows = await ctx.db
      .query('productFeedbackComments')
      .withIndex('by_post_pinned', (q) => q.eq('postId', post._id).eq('pinned', true))
      .take(10);
    const visible = rows.filter((row) => !row.hidden && !row.internal);
    return Promise.all(visible.map((row) => commentView(ctx, row, user)));
  },
});

export const voters = query({
  args: postIdArg,
  handler: async (ctx, { postId }): Promise<FeedbackVotersPreview> => {
    const post = await findPost(ctx, postId);
    if (!post || post.visibility === 'hidden') return { voters: [], totalVotes: 0 };
    const rows = await ctx.db
      .query('productFeedbackVotes')
      .withIndex('by_target_user', (q) => q.eq('target', post._id))
      .take(15);
    const resolved = await Promise.all(
      rows.map(async (row): Promise<FeedbackVoter | null> => {
        const voter = await ctx.db.get(row.userId);
        if (!voter || voter.profileVisible === false) return null;
        const avatar = publicAvatar(voter);
        return {
          name: `@${voter.handle}`,
          ...(avatar ? { avatar } : {}),
          team: isAdmin(voter),
        };
      })
    );
    return {
      voters: resolved.filter((v): v is FeedbackVoter => v !== null).slice(0, 5),
      totalVotes: post.votes,
    };
  },
});

export const events = query({
  args: postIdArg,
  handler: async (ctx, { postId }): Promise<FeedbackEvent[]> => {
    const post = await findPost(ctx, postId);
    if (!post || post.visibility === 'hidden') return [];
    const rows = await ctx.db
      .query('productFeedbackEvents')
      .withIndex('by_post', (q) => q.eq('postId', post._id))
      .order('asc')
      .take(50);
    return Promise.all(
      rows.map(async (row) => {
        const actor = await ctx.db.get(row.actorId);
        return {
          id: row._id,
          postId: row.postId,
          kind: row.kind,
          actor: publicAuthor(actor),
          team: isAdmin(actor),
          ...(row.fromValue ? { fromValue: row.fromValue } : {}),
          ...(row.toValue ? { toValue: row.toValue } : {}),
          ...(row.note ? { note: row.note } : {}),
          createdAt: row.createdAt,
        };
      })
    );
  },
});

export const notifications = query({
  args: {},
  handler: async (ctx): Promise<{ items: FeedbackNotification[]; unreadCount: number }> => {
    const user = await getCurrentUser(ctx);
    if (!isMember(user)) return { items: [], unreadCount: 0 };
    const [recent, unread] = await Promise.all([
      ctx.db
        .query('notifications')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .order('desc')
        .take(40),
      ctx.db
        .query('notifications')
        .withIndex('by_user_type_isRead', (q) =>
          q.eq('userId', user._id).eq('type', 'product_feedback').eq('isRead', false)
        )
        .take(100),
    ]);
    const items: FeedbackNotification[] = recent
      .filter((row) => row.type === 'product_feedback')
      .slice(0, 20)
      .map((row) => ({
        id: row._id,
        ...(typeof row.metadata?.postId === 'string' ? { postId: row.metadata.postId } : {}),
        title: row.title,
        message: row.message,
        time: row.time,
        isRead: row.isRead,
      }));
    return { items, unreadCount: unread.length };
  },
});

export const markNotificationsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireMember(ctx);
    const unread = await ctx.db
      .query('notifications')
      .withIndex('by_user_type_isRead', (q) =>
        q.eq('userId', user._id).eq('type', 'product_feedback').eq('isRead', false)
      )
      .take(200);
    for (const row of unread) {
      await ctx.db.patch(row._id, { isRead: true });
    }
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireMember(ctx);
    if (
      !(await checkRateLimit(ctx.db, `product-feedback:uploads:${user._id}`, 3_600_000, 20)).allowed
    ) {
      throw new ConvexError('Too many image uploads right now. Please try again later.');
    }
    return ctx.storage.generateUploadUrl();
  },
});

export const resolveAttachmentUrl = query({
  args: { storageId: v.string() },
  handler: async (ctx, { storageId }) => {
    const user = await getCurrentUser(ctx);
    if (!isMember(user)) return null;
    const id = ctx.db.system.normalizeId('_storage', storageId);
    if (!id) return null;
    return ctx.storage.getUrl(id);
  },
});

export const create = mutation({
  args: {
    kind: productFeedbackKind,
    tag: v.optional(productFeedbackTag),
    tone: v.optional(productFeedbackTone),
    updateType: v.optional(productChangelogCategory),
    title: v.string(),
    body: v.string(),
    attachmentIds: v.optional(v.array(v.string())),
    contextRoute: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    if (args.updateType !== undefined && !isAdmin(user)) {
      throw new ConvexError('Only the Samiati team can set New, Improved, or Fixed labels.');
    }
    const title = checkedText(args.title, FEEDBACK_LIMITS.title, 'Title');
    const body = checkedText(args.body, FEEDBACK_LIMITS.body, 'Description');
    const contextRoute = optionalText(args.contextRoute, FEEDBACK_LIMITS.contextRoute, 'Route');
    if (
      !(await checkRateLimit(ctx.db, `product-feedback:posts:${user._id}`, 3_600_000, 10)).allowed
    ) {
      throw new ConvexError('You have submitted several requests. Please try again later.');
    }
    const attachmentIds = await validateImageStorageIds(
      ctx,
      args.attachmentIds,
      FEEDBACK_LIMITS.maxAttachments
    );
    const createdAt = Date.now();
    const postId = await ctx.db.insert('productFeedbackPosts', {
      kind: args.kind,
      ...(args.tag ? { tag: args.tag } : {}),
      ...(args.tone ? { tone: args.tone } : {}),
      ...(args.updateType ? { updateType: args.updateType } : {}),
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
      ...(attachmentIds ? { attachmentIds } : {}),
      ...(contextRoute ? { contextRoute } : {}),
    });
    await ctx.db.insert('productFeedbackVotes', { target: postId, userId: user._id });
    await ctx.db.insert('productFeedbackFollows', { postId, userId: user._id });
    return postId;
  },
});

export const updatePost = mutation({
  args: {
    ...postIdArg,
    title: v.string(),
    body: v.string(),
    kind: v.optional(productFeedbackKind),
    tag: v.optional(v.union(productFeedbackTag, v.null())),
    updateType: v.optional(v.union(productChangelogCategory, v.null())),
  },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    const admin = isAdmin(user);
    if (post.authorId !== user._id && !admin) {
      throw new ConvexError('Only the author or the Samiati team can edit this request.');
    }
    if (args.updateType !== undefined && !admin) {
      throw new ConvexError('Only the Samiati team can change New, Improved, or Fixed labels.');
    }
    const title = checkedText(args.title, FEEDBACK_LIMITS.title, 'Title');
    const body = checkedText(args.body, FEEDBACK_LIMITS.body, 'Description');
    const nextKind = args.kind ?? post.kind;
    const nextTag = args.tag === undefined ? post.tag : args.tag === null ? undefined : args.tag;
    const nextUpdateType =
      args.updateType === undefined
        ? post.updateType
        : args.updateType === null
          ? undefined
          : args.updateType;
    const now = Date.now();

    await ctx.db.patch(post._id, {
      title,
      body,
      kind: nextKind,
      tag: nextTag,
      updateType: nextUpdateType,
      searchText: `${title}\n${body}`,
      updatedAt: now,
    });

    if (admin && (nextKind !== post.kind || nextTag !== post.tag)) {
      const fromParts = [
        FEEDBACK_KINDS[post.kind],
        post.tag ? FEEDBACK_TAGS[post.tag] : null,
      ].filter(Boolean);
      const toParts = [FEEDBACK_KINDS[nextKind], nextTag ? FEEDBACK_TAGS[nextTag] : null].filter(
        Boolean
      );
      await ctx.db.insert('productFeedbackEvents', {
        postId: post._id,
        actorId: user._id,
        kind: 'category_changed',
        fromValue: fromParts.join(' · '),
        toValue: toParts.join(' · '),
        createdAt: now,
      });
    }
  },
});

export const deletePost = mutation({
  args: postIdArg,
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await findPost(ctx, args.postId);
    if (!post || post.visibility === 'hidden') return;
    if (post.authorId !== user._id && !isAdmin(user)) {
      throw new ConvexError('Only the author or the Samiati team can delete this request.');
    }
    await ctx.db.patch(post._id, { visibility: 'hidden' });
  },
});

export const reply = mutation({
  args: {
    ...postIdArg,
    parentId: v.optional(v.string()),
    body: v.string(),
    internal: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = args.internal ? await requireTeam(ctx) : await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    const body = checkedText(args.body, FEEDBACK_LIMITS.comment, 'Comment');
    const parent =
      args.parentId === undefined ? null : await requireComment(ctx, post._id, args.parentId);
    if (parent?.internal && !args.internal) {
      throw new ConvexError('Cannot post a public reply to an internal note.');
    }
    if (
      !(await checkRateLimit(ctx.db, `product-feedback:comments:${user._id}`, 3_600_000, 60))
        .allowed
    ) {
      throw new ConvexError('You have posted several comments. Please try again later.');
    }
    const isInternal = Boolean(args.internal);
    const id = await ctx.db.insert('productFeedbackComments', {
      postId: post._id,
      ...(parent ? { parentId: parent._id } : {}),
      authorId: user._id,
      body,
      votes: 0,
      pinned: false,
      hidden: false,
      ...(isInternal ? { internal: true } : {}),
    });
    if (!isInternal) {
      await setCounts(ctx, post, post.votes, post.commentCount + 1);
      await setFollow(ctx, post._id, user._id, true);
      const authorLabel = isAdmin(user) ? 'Samiati team' : publicAuthor(user);
      await notifyPostFollowers(ctx, {
        postId: post._id,
        actorId: user._id,
        title: isAdmin(user)
          ? 'Official reply on followed feedback'
          : 'New reply on followed feedback',
        message: `${authorLabel} replied on "${post.title}".`,
        eventKind: 'reply',
      });
    }
    return id;
  },
});

export const editComment = mutation({
  args: { ...postIdArg, commentId: v.string(), body: v.string() },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    const comment = await requireComment(ctx, post._id, args.commentId);
    if (comment.authorId !== user._id && !isAdmin(user)) {
      throw new ConvexError('Only the author or the Samiati team can edit this comment.');
    }
    const body = checkedText(args.body, FEEDBACK_LIMITS.comment, 'Comment');
    await ctx.db.patch(comment._id, { body, editedAt: Date.now() });
  },
});

export const deleteComment = mutation({
  args: { ...postIdArg, commentId: v.string() },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await findPost(ctx, args.postId);
    if (!post || post.visibility === 'hidden') return;
    const comment = await requireComment(ctx, post._id, args.commentId);
    if (comment.authorId !== user._id && !isAdmin(user)) {
      throw new ConvexError('Only the author or the Samiati team can delete this comment.');
    }
    await ctx.db.patch(comment._id, { hidden: true, pinned: false, body: '' });
    if (!comment.internal) {
      await setCounts(ctx, post, post.votes, Math.max(0, post.commentCount - 1));
    }
  },
});

export const vote = mutation({
  args: { ...postIdArg, commentId: v.optional(v.string()), active: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireMember(ctx);
    const post = await requirePost(ctx, args.postId);
    const comment =
      args.commentId === undefined ? null : await requireComment(ctx, post._id, args.commentId);
    if (comment?.internal && !isAdmin(user)) {
      throw new ConvexError('That comment is unavailable on this request.');
    }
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
  args: {
    ...postIdArg,
    status: productFeedbackStatus,
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const teamUser = await requireTeam(ctx);
    const post = await requirePost(ctx, args.postId);
    const note = optionalText(args.note, FEEDBACK_LIMITS.statusNote, 'Status note');
    const previous = post.status;
    await ctx.db.patch(post._id, { status: args.status, updatedAt: Date.now() });
    if (previous !== args.status || note) {
      await ctx.db.insert('productFeedbackEvents', {
        postId: post._id,
        actorId: teamUser._id,
        kind: 'status_changed',
        fromValue: previous,
        toValue: args.status,
        ...(note ? { note } : {}),
        createdAt: Date.now(),
      });
      const emailRecipients = await notifyPostFollowers(ctx, {
        postId: post._id,
        actorId: teamUser._id,
        title: `Feedback marked ${FEEDBACK_STATUSES[args.status]}`,
        message: `"${post.title}" moved from ${FEEDBACK_STATUSES[previous]} to ${FEEDBACK_STATUSES[args.status]}.`,
        eventKind: 'status_changed',
      });
      if (
        args.status === 'completed' &&
        emailRecipients.length > 0 &&
        process.env.RESEND_API_KEY?.trim()
      ) {
        await ctx.scheduler.runAfter(0, internal.productFeedback.sendShipmentEmails, {
          recipients: emailRecipients,
          subject: `Shipped on Samiati: ${post.title}`,
          heading: `Your followed request is now Completed`,
          message: note
            ? `"${post.title}" has shipped: ${note}`
            : `"${post.title}" has been marked Completed on Samiati.`,
          postPath: feedbackPortalHref(post._id),
        });
      }
    }
  },
});

export const pin = mutation({
  args: { ...postIdArg, commentId: v.string(), active: v.boolean() },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const post = await requirePost(ctx, args.postId);
    const comment = await requireComment(ctx, post._id, args.commentId);
    if (comment.internal) {
      throw new ConvexError('Internal notes cannot be pinned publicly.');
    }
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
      if (!comment.internal) {
        await setCounts(ctx, post, post.votes, Math.max(0, post.commentCount - 1));
      }
    } else {
      await ctx.db.patch(post._id, { visibility: 'hidden' });
    }
  },
});

export const merge = mutation({
  args: { ...postIdArg, intoId: v.string() },
  handler: async (ctx, args) => {
    const teamUser = await requireTeam(ctx);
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
    const sourceFollowerIds = followers.map((row) => row.userId);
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
    await ctx.db.insert('productFeedbackEvents', {
      postId: target._id,
      actorId: teamUser._id,
      kind: 'merged',
      fromValue: source.title,
      toValue: target.title,
      createdAt: Date.now(),
    });
    await notifyPostFollowers(ctx, {
      postId: target._id,
      actorId: teamUser._id,
      title: 'Feedback merged into a combined request',
      message: `"${source.title}" was merged into "${target.title}". Your vote and follow were carried over.`,
      eventKind: 'merged',
      targetPostId: target._id,
      explicitRecipientIds: sourceFollowerIds,
    });
  },
});

export const changelog = query({
  args: {
    category: v.optional(productChangelogCategory),
    stage: v.optional(productFeedbackStatus),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<ChangelogEntry[]> => {
    const limit = Math.min(Math.max(args.limit ?? 30, 1), 50);
    const rows = await ctx.db
      .query('productChangelogEntries')
      .withIndex('by_published', (q) => q.eq('hidden', false))
      .order('desc')
      .take(limit * 2);

    const filtered = rows
      .filter((row) => {
        const entryStage = (row.stage ?? 'completed') as FeedbackStatus;
        if (args.stage && entryStage !== args.stage) return false;
        if (args.category && row.category !== args.category) return false;
        return true;
      })
      .slice(0, limit);

    return Promise.all(
      filtered.map(async (row) => {
        const [author, coverImageUrl, linkedPosts] = await Promise.all([
          ctx.db.get(row.authorId),
          row.coverImageId ? ctx.storage.getUrl(row.coverImageId) : Promise.resolve(null),
          Promise.all(
            (row.linkedPostIds ?? []).map(async (id): Promise<ChangelogLinkedPost | null> => {
              const post = await ctx.db.get(id);
              if (!post || post.visibility === 'hidden') return null;
              return {
                id: post._id,
                title: post.title,
                kind: post.kind,
                status: post.status,
                votes: post.votes,
              };
            })
          ),
        ]);
        return {
          id: row._id,
          title: row.title,
          body: row.body,
          ...(row.category ? { category: row.category as ChangelogCategory } : {}),
          stage: (row.stage ?? 'completed') as FeedbackStatus,
          ...(row.version ? { version: row.version } : {}),
          author: isAdmin(author) ? 'Samiati team' : publicAuthor(author),
          publishedAt: row.publishedAt,
          ...(row.updatedAt ? { updatedAt: row.updatedAt } : {}),
          ...(coverImageUrl ? { coverImageUrl } : {}),
          linkedPosts: linkedPosts.filter((p): p is ChangelogLinkedPost => p !== null),
        };
      })
    );
  },
});

async function resolveLinkedPosts(ctx: MutationCtx, rawIds: string[] | undefined) {
  if (!rawIds || rawIds.length === 0) return undefined;
  const unique = [...new Set(rawIds)].slice(0, 10);
  const resolved: Post['_id'][] = [];
  for (const raw of unique) {
    const post = await findPost(ctx, raw);
    if (post && post.visibility === 'listed') resolved.push(post._id);
  }
  return resolved.length ? resolved : undefined;
}

export const createChangelog = mutation({
  args: {
    title: v.string(),
    body: v.string(),
    category: v.optional(productChangelogCategory),
    stage: v.optional(productFeedbackStatus),
    version: v.optional(v.string()),
    linkedPostIds: v.optional(v.array(v.string())),
    coverImageId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const teamUser = await requireTeam(ctx);
    const title = checkedText(args.title, FEEDBACK_LIMITS.changelogTitle, 'Update title');
    const body = checkedText(args.body, FEEDBACK_LIMITS.changelogBody, 'Update details');
    const version = optionalText(args.version, FEEDBACK_LIMITS.changelogVersion, 'Version');
    const stage: FeedbackStatus = args.stage ?? 'completed';
    const linkedPostIds = await resolveLinkedPosts(ctx, args.linkedPostIds);
    const coverIds = await validateImageStorageIds(
      ctx,
      args.coverImageId ? [args.coverImageId] : undefined,
      1
    );
    const now = Date.now();
    const id = await ctx.db.insert('productChangelogEntries', {
      title,
      body,
      ...(args.category ? { category: args.category } : {}),
      stage,
      ...(version ? { version } : {}),
      authorId: teamUser._id,
      ...(linkedPostIds ? { linkedPostIds } : {}),
      ...(coverIds?.[0] ? { coverImageId: coverIds[0] } : {}),
      publishedAt: now,
      hidden: false,
    });

    if (linkedPostIds) {
      for (const postId of linkedPostIds) {
        const post = await ctx.db.get(postId);
        if (!post) continue;
        const emailRecipients = await notifyPostFollowers(ctx, {
          postId,
          actorId: teamUser._id,
          title: `Roadmap update (${FEEDBACK_STATUSES[stage]})`,
          message: `"${post.title}" is featured in our latest update: ${title}.`,
          eventKind: 'changelog',
        });
        if (
          stage === 'completed' &&
          emailRecipients.length > 0 &&
          process.env.RESEND_API_KEY?.trim()
        ) {
          await ctx.scheduler.runAfter(0, internal.productFeedback.sendShipmentEmails, {
            recipients: emailRecipients,
            subject: `Shipped in Samiati: ${title}`,
            heading: title,
            message: `"${post.title}" is now live as part of our latest Samiati release.`,
            postPath: feedbackPortalHref(post._id),
          });
        }
      }
    }

    return id;
  },
});

export const updateChangelog = mutation({
  args: {
    entryId: v.string(),
    title: v.string(),
    body: v.string(),
    category: v.optional(productChangelogCategory),
    stage: v.optional(productFeedbackStatus),
    version: v.optional(v.string()),
    linkedPostIds: v.optional(v.array(v.string())),
    coverImageId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const id = ctx.db.normalizeId('productChangelogEntries', args.entryId);
    const existing = id ? await ctx.db.get(id) : null;
    if (!existing || existing.hidden) throw new ConvexError('Roadmap update not found.');
    const title = checkedText(args.title, FEEDBACK_LIMITS.changelogTitle, 'Update title');
    const body = checkedText(args.body, FEEDBACK_LIMITS.changelogBody, 'Update details');
    const version = optionalText(args.version, FEEDBACK_LIMITS.changelogVersion, 'Version');
    const linkedPostIds = await resolveLinkedPosts(ctx, args.linkedPostIds);
    const coverIds = await validateImageStorageIds(
      ctx,
      args.coverImageId ? [args.coverImageId] : undefined,
      1
    );
    await ctx.db.patch(existing._id, {
      title,
      body,
      ...(args.category !== undefined ? { category: args.category } : {}),
      stage: args.stage ?? existing.stage ?? 'completed',
      version,
      linkedPostIds,
      ...(coverIds?.[0] ? { coverImageId: coverIds[0] } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const deleteChangelog = mutation({
  args: { entryId: v.string() },
  handler: async (ctx, args) => {
    await requireTeam(ctx);
    const id = ctx.db.normalizeId('productChangelogEntries', args.entryId);
    const existing = id ? await ctx.db.get(id) : null;
    if (!existing || existing.hidden) return;
    await ctx.db.patch(existing._id, { hidden: true });
  },
});
