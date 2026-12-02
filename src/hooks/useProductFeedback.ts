'use client';

import { useMutation, usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { FeedbackBoardData, FeedbackFilters } from '@/lib/productFeedback';

const pageSize = 20;

export function useProductFeedback(
  filters: FeedbackFilters,
  postId: string | null
): FeedbackBoardData {
  const board = api.productFeedback;
  const viewer = useQuery(board.viewer, {});
  const feed = usePaginatedQuery(board.list, filters, { initialNumItems: pageSize });
  const post = useQuery(board.get, postId ? { postId } : 'skip');
  const discussion = usePaginatedQuery(board.comments, postId ? { postId } : 'skip', {
    initialNumItems: pageSize,
  });
  const create = useMutation(board.create);
  const reply = useMutation(board.reply);
  const vote = useMutation(board.vote);
  const follow = useMutation(board.follow);
  const setStatus = useMutation(board.setStatus);
  const pin = useMutation(board.pin);
  const merge = useMutation(board.merge);
  const hide = useMutation(board.hide);

  return {
    demo: false,
    canPost: viewer?.canPost ?? false,
    canManage: viewer?.canManage ?? false,
    posts: !viewer || feed.status === 'LoadingFirstPage' ? undefined : feed.results,
    post: !viewer ? undefined : post,
    comments: discussion.status === 'LoadingFirstPage' ? undefined : discussion.results,
    morePosts: feed.status === 'CanLoadMore',
    moreComments: discussion.status === 'CanLoadMore',
    loadPosts: () => feed.loadMore(pageSize),
    loadComments: () => discussion.loadMore(pageSize),
    create: (draft) => create(draft),
    reply: (postId, body, parentId) => reply({ postId, body, parentId }),
    vote: (postId, active, commentId) => vote({ postId, active, commentId }),
    follow: (postId, active) => follow({ postId, active }),
    setStatus: (postId, status) => setStatus({ postId, status }),
    pin: (postId, commentId, active) => pin({ postId, commentId, active }),
    merge: (postId, intoId) => merge({ postId, intoId }),
    hide: (postId, commentId) => hide({ postId, commentId }),
  };
}
