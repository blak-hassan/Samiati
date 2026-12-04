'use client';

import { useCallback } from 'react';
import { useConvex, useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import {
  FEEDBACK_LIMITS,
  type ChangelogCategory,
  type FeedbackAttachment,
  type FeedbackBoardData,
  type FeedbackFilters,
  type FeedbackKind,
  type FeedbackView,
} from '@/lib/productFeedback';

const pageSize = 20;

export interface UseProductFeedbackOptions {
  view?: FeedbackView;
  changelogCategory?: ChangelogCategory;
  roadmapStage?: FeedbackFilters['status'];
}

export function useProductFeedback(
  filters: FeedbackFilters,
  postId: string | null,
  options?: UseProductFeedbackOptions
): FeedbackBoardData {
  const view = options?.view ?? (filters.following ? 'following' : 'board');
  const isTimelineView = view === 'roadmap' || view === 'changelog';
  const board = api.productFeedback;
  const convex = useConvex();

  const viewer = useQuery(board.viewer, {});
  const summary = useQuery(board.summary, {});
  const feed = usePaginatedQuery(board.list, filters, { initialNumItems: pageSize });
  const roadmap = useQuery(
    board.roadmap,
    isTimelineView
      ? {
          ...(filters.kind ? { kind: filters.kind } : {}),
          ...(filters.tag ? { tag: filters.tag } : {}),
          ...(filters.search?.trim() ? { search: filters.search.trim() } : {}),
        }
      : 'skip'
  );
  const changelog = useQuery(
    board.changelog,
    isTimelineView
      ? {
          ...(options?.changelogCategory ? { category: options.changelogCategory } : {}),
          ...(options?.roadmapStage ? { stage: options.roadmapStage } : {}),
        }
      : 'skip'
  );
  const post = useQuery(board.get, postId ? { postId } : 'skip');
  const discussion = usePaginatedQuery(board.comments, postId ? { postId } : 'skip', {
    initialNumItems: pageSize,
  });
  const pinnedComments = useQuery(board.pinnedComments, postId ? { postId } : 'skip');
  const events = useQuery(board.events, postId ? { postId } : 'skip');
  const voters = useQuery(board.voters, postId ? { postId } : 'skip');
  const notifications = useQuery(board.notifications, viewer?.canPost ? {} : 'skip');

  const create = useMutation(board.create);
  const updatePost = useMutation(board.updatePost);
  const deletePost = useMutation(board.deletePost);
  const reply = useMutation(board.reply);
  const editComment = useMutation(board.editComment);
  const deleteComment = useMutation(board.deleteComment);
  const vote = useMutation(board.vote).withOptimisticUpdate((localStore, args) => {
    if (args.commentId) {
      for (const { args: qArgs, value } of localStore.getAllQueries(board.comments)) {
        if (!value || qArgs.postId !== args.postId) continue;
        localStore.setQuery(board.comments, qArgs, {
          ...value,
          page: value.page.map((comment) => {
            if (comment.id !== args.commentId || comment.voted === args.active) return comment;
            return {
              ...comment,
              voted: args.active,
              votes: comment.votes + (args.active ? 1 : -1),
            };
          }),
        });
      }
      return;
    }

    const patchPost = <T extends { id: string; voted: boolean; votes: number }>(item: T): T => {
      if (item.id !== args.postId || item.voted === args.active) return item;
      return {
        ...item,
        voted: args.active,
        votes: Math.max(0, item.votes + (args.active ? 1 : -1)),
      };
    };

    const currentPost = localStore.getQuery(board.get, { postId: args.postId });
    if (currentPost) {
      localStore.setQuery(board.get, { postId: args.postId }, patchPost(currentPost));
    }

    for (const { args: qArgs, value } of localStore.getAllQueries(board.list)) {
      if (!value) continue;
      localStore.setQuery(board.list, qArgs, {
        ...value,
        page: value.page.map(patchPost),
      });
    }

    for (const { args: qArgs, value } of localStore.getAllQueries(board.roadmap)) {
      if (!value) continue;
      localStore.setQuery(
        board.roadmap,
        qArgs,
        value.map((col) => ({ ...col, posts: col.posts.map(patchPost) }))
      );
    }
  });

  const follow = useMutation(board.follow).withOptimisticUpdate((localStore, args) => {
    const currentPost = localStore.getQuery(board.get, { postId: args.postId });
    if (currentPost) {
      localStore.setQuery(
        board.get,
        { postId: args.postId },
        {
          ...currentPost,
          following: args.active,
        }
      );
    }
  });

  const setStatus = useMutation(board.setStatus);
  const pin = useMutation(board.pin);
  const merge = useMutation(board.merge);
  const hide = useMutation(board.hide);
  const markNotificationsRead = useMutation(board.markNotificationsRead);
  const generateUploadUrl = useMutation(board.generateUploadUrl);
  const createChangelog = useMutation(board.createChangelog);
  const updateChangelog = useMutation(board.updateChangelog);
  const deleteChangelog = useMutation(board.deleteChangelog);

  const searchPosts = useCallback(
    async (queryText: string, kind?: FeedbackKind) => {
      const trimmed = queryText.trim();
      if (trimmed.length < 2) return [];
      return convex.query(board.suggestDuplicates, {
        query: trimmed,
        ...(kind ? { kind } : {}),
      });
    },
    [board.suggestDuplicates, convex]
  );

  const uploadAttachment = useCallback(
    async (file: File): Promise<FeedbackAttachment> => {
      if (!file.type.startsWith('image/')) {
        throw new Error('Please choose an image file (PNG, JPG, WebP, or GIF).');
      }
      if (file.size > FEEDBACK_LIMITS.maxAttachmentBytes) {
        throw new Error('Images must be 5 MB or smaller.');
      }
      const uploadUrl = await generateUploadUrl({});
      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!response.ok) {
        throw new Error('Image upload failed. Please try again.');
      }
      const { storageId } = (await response.json()) as { storageId?: string };
      if (!storageId) {
        throw new Error('Image upload did not return an attachment ID.');
      }
      const url =
        (await convex.query(board.resolveAttachmentUrl, { storageId })) ??
        URL.createObjectURL(file);
      return { id: storageId, url };
    },
    [board.resolveAttachmentUrl, convex, generateUploadUrl]
  );

  return {
    demo: false,
    canPost: viewer?.canPost ?? false,
    canManage: viewer?.canManage ?? false,
    posts: !viewer || feed.status === 'LoadingFirstPage' ? undefined : feed.results,
    post: !viewer ? undefined : post,
    comments: discussion.status === 'LoadingFirstPage' ? undefined : discussion.results,
    pinnedComments,
    events,
    voters,
    summary,
    roadmap,
    changelog,
    notifications: notifications?.items,
    unreadNotifications: notifications?.unreadCount ?? 0,
    morePosts: feed.status === 'CanLoadMore',
    moreComments: discussion.status === 'CanLoadMore',
    loadPosts: () => feed.loadMore(pageSize),
    loadComments: () => discussion.loadMore(pageSize),
    create: (draft) => create(draft),
    updatePost: (id, patch) => updatePost({ postId: id, ...patch }),
    deletePost: (id) => deletePost({ postId: id }),
    reply: (id, body, parentId, internal) =>
      reply({ postId: id, body, parentId, ...(internal ? { internal: true } : {}) }),
    editComment: (id, commentId, body) => editComment({ postId: id, commentId, body }),
    deleteComment: (id, commentId) => deleteComment({ postId: id, commentId }),
    vote: (id, active, commentId) => vote({ postId: id, active, commentId }),
    follow: (id, active) => follow({ postId: id, active }),
    setStatus: (id, status, note) =>
      setStatus({ postId: id, status, ...(note?.trim() ? { note: note.trim() } : {}) }),
    pin: (id, commentId, active) => pin({ postId: id, commentId, active }),
    merge: (id, intoId) => merge({ postId: id, intoId }),
    hide: (id, commentId) => hide({ postId: id, commentId }),
    searchPosts,
    uploadAttachment,
    markNotificationsRead: () => markNotificationsRead({}),
    createChangelog: (draft) => createChangelog(draft),
    updateChangelog: (entryId, draft) => updateChangelog({ entryId, ...draft }),
    deleteChangelog: (entryId) => deleteChangelog({ entryId }),
  };
}
