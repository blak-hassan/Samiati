'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import {
  demoFeedbackActions,
  getDemoFeedbackSnapshot,
  readDemoBoard,
  resolveDemoChangelog,
  searchDemoPosts,
  selectDemoPosts,
  selectDemoRoadmap,
  selectDemoSummary,
  subscribeDemoFeedback,
  uploadDemoAttachment,
} from '@/lib/demoProductFeedback';
import type { FeedbackBoardData, FeedbackFilters, FeedbackKind } from '@/lib/productFeedback';
import type { UseProductFeedbackOptions } from './useProductFeedback';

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
  postId: string | null,
  options?: UseProductFeedbackOptions
): FeedbackBoardData {
  const snapshot = useSyncExternalStore(
    subscribeDemoFeedback,
    getDemoFeedbackSnapshot,
    serverSnapshot
  );
  const board = useMemo(() => readDemoBoard(snapshot), [snapshot]);
  const postPage = usePageSize(JSON.stringify(filters));
  const commentPage = usePageSize(postId ?? '');
  const posts = useMemo(() => selectDemoPosts(board.posts, filters), [board.posts, filters]);
  const comments = useMemo(
    () => board.comments.filter((comment) => comment.postId === postId),
    [board.comments, postId]
  );
  const pinnedComments = useMemo(
    () => comments.filter((comment) => comment.pinned && !comment.hidden && !comment.internal),
    [comments]
  );
  const events = useMemo(
    () => board.events.filter((event) => event.postId === postId),
    [board.events, postId]
  );
  const summary = useMemo(() => selectDemoSummary(board), [board]);
  const roadmap = useMemo(() => selectDemoRoadmap(board.posts, filters), [board.posts, filters]);
  const changelog = useMemo(
    () => resolveDemoChangelog(board, options?.changelogCategory, options?.roadmapStage),
    [board, options?.changelogCategory, options?.roadmapStage]
  );
  const activePost = useMemo(
    () => board.posts.find((post) => post.id === postId) ?? null,
    [board.posts, postId]
  );
  const voters = useMemo(() => {
    if (!activePost) return undefined;
    const list = [];
    if (activePost.voted) {
      list.push({ name: 'Demo moderator', team: true });
    }
    if (activePost.author !== 'Demo moderator' && activePost.votes > list.length) {
      list.push({ name: activePost.author, team: activePost.team });
    }
    return { voters: list, totalVotes: activePost.votes };
  }, [activePost]);
  const unreadNotifications = useMemo(
    () => board.notifications.filter((item) => !item.isRead).length,
    [board.notifications]
  );
  const searchPosts = useCallback(
    async (query: string, kind?: FeedbackKind) => searchDemoPosts(board.posts, query, kind),
    [board.posts]
  );

  return {
    demo: true,
    canPost: true,
    canManage: true,
    post: activePost,
    posts: posts.slice(0, postPage.size),
    comments: comments.slice(0, commentPage.size),
    pinnedComments,
    events,
    voters,
    summary,
    roadmap,
    changelog,
    notifications: board.notifications,
    unreadNotifications,
    morePosts: posts.length > postPage.size,
    moreComments: comments.length > commentPage.size,
    loadPosts: postPage.load,
    loadComments: commentPage.load,
    searchPosts,
    uploadAttachment: uploadDemoAttachment,
    ...demoFeedbackActions,
  };
}
