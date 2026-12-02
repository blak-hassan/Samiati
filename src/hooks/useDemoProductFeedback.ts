'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  demoFeedbackActions,
  getDemoFeedbackSnapshot,
  readDemoBoard,
  selectDemoPosts,
  subscribeDemoFeedback,
} from '@/lib/demoProductFeedback';
import type { FeedbackBoardData, FeedbackFilters } from '@/lib/productFeedback';

const PAGE_SIZE = 20;
const serverSnapshot = () => '[]';

function usePageSize(key: string) {
  const [page, setPage] = useState({ key, size: PAGE_SIZE });
  const size = page.key === key ? page.size : PAGE_SIZE;
  return {
    size,
    load: () =>
      setPage((current) => ({
        key,
        size: (current.key === key ? current.size : PAGE_SIZE) + PAGE_SIZE,
      })),
  };
}

export function useDemoProductFeedback(
  filters: FeedbackFilters,
  postId: string | null
): FeedbackBoardData {
  const snapshot = useSyncExternalStore(
    subscribeDemoFeedback,
    getDemoFeedbackSnapshot,
    serverSnapshot
  );
  const board = useMemo(() => readDemoBoard(snapshot), [snapshot]);
  const postPage = usePageSize(JSON.stringify(filters));
  const commentPage = usePageSize(postId ?? '');
  const posts = selectDemoPosts(board.posts, filters);
  const comments = board.comments.filter((comment) => comment.postId === postId);
  return {
    demo: true,
    canPost: true,
    canManage: true,
    post: board.posts.find((post) => post.id === postId) ?? null,
    posts: posts.slice(0, postPage.size),
    comments: comments.slice(0, commentPage.size),
    morePosts: posts.length > postPage.size,
    moreComments: comments.length > commentPage.size,
    loadPosts: postPage.load,
    loadComments: commentPage.load,
    ...demoFeedbackActions,
  };
}
