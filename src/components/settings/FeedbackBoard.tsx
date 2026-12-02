'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, Columns3, List, MessageSquare, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  FEEDBACK_KINDS,
  FEEDBACK_LIMITS,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  feedbackHref,
  type FeedbackBoardData,
  type FeedbackFilters,
  type FeedbackKind,
  type FeedbackPost,
  type FeedbackSort,
  type FeedbackStatus,
  type FeedbackTag,
} from '@/lib/productFeedback';
import {
  FeedbackError,
  options,
  PostLabels,
  SelectField,
  useFeedbackAction,
  VoteButton,
} from './FeedbackControls';
import FeedbackPostDetail from './FeedbackPostDetail';

interface Props {
  data: FeedbackBoardData;
  filters: FeedbackFilters;
  onFiltersChange: (filters: FeedbackFilters) => void;
  postId: string | null;
  onOpenPost: (postId: string | null) => void;
}

function NewPost({ data, onOpenPost }: Pick<Props, 'data' | 'onOpenPost'>) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>('feature');
  const [tag, setTag] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const action = useFeedbackAction();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!action.busy) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden="true" />
          New post
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New feedback post</DialogTitle>
          <DialogDescription>
            {data.demo
              ? 'This demo post stays in this browser.'
              : 'Your name and post will be visible on the feedback board.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim() || !body.trim()) return;
            void action.run(async () => {
              const id = await data.create({
                kind,
                title: title.trim(),
                body: body.trim(),
                ...(tag ? { tag: tag as FeedbackTag } : {}),
              });
              setOpen(false);
              setTitle('');
              setBody('');
              setTag('');
              setKind('feature');
              onOpenPost(id);
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <SelectField
              label="Category"
              value={kind}
              onChange={(value) => setKind(value as FeedbackKind)}
            >
              {options(FEEDBACK_KINDS)}
            </SelectField>
            <SelectField label="Tag (optional)" value={tag} onChange={setTag}>
              <option value="">No tag</option>
              {options(FEEDBACK_TAGS)}
            </SelectField>
          </div>
          <label className="grid gap-1.5 text-sm font-semibold">
            Title
            <Input
              required
              maxLength={FEEDBACK_LIMITS.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Details
            <Textarea
              required
              rows={5}
              className="min-h-28 font-normal"
              maxLength={FEEDBACK_LIMITS.body}
              value={body}
              placeholder={
                kind === 'bug'
                  ? 'What happened, and what did you expect?'
                  : 'What would you like to do in Samiati?'
              }
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <FeedbackError message={action.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={action.busy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={action.busy || !title.trim() || !body.trim()}>
              {action.busy ? 'Posting…' : 'Publish post'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PostRow({
  post,
  data,
  onOpenPost,
}: Pick<Props, 'data' | 'onOpenPost'> & { post: FeedbackPost }) {
  const action = useFeedbackAction();
  return (
    <li className="flex items-start gap-3 px-3 py-4 sm:gap-4 sm:px-5">
      <VoteButton
        count={post.votes}
        active={post.voted}
        label={post.title}
        disabled={!data.canPost || action.busy || !!post.mergedInto}
        onClick={() => void action.run(() => data.vote(post.id, !post.voted))}
      />
      <div className="min-w-0 flex-1 space-y-2">
        <a
          className="rounded text-base font-semibold text-foreground [overflow-wrap:anywhere] hover:text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          href={feedbackHref(post.id)}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onOpenPost(post.id);
          }}
        >
          {post.title}
        </a>
        <p className="line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {post.body}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PostLabels post={post} />
          <span
            className="inline-flex items-center gap-1 text-xs text-muted-foreground"
            aria-label={`${post.commentCount} comments`}
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            {post.commentCount}
          </span>
        </div>
        <FeedbackError message={action.error} />
      </div>
    </li>
  );
}

const roadmapStatuses: FeedbackStatus[] = [
  'gathering-interest',
  'investigating',
  'planned',
  'in-progress',
  'completed',
];

function BoardList({ data, filters, onFiltersChange, onOpenPost }: Omit<Props, 'postId'>) {
  const [roadmap, setRoadmap] = useState(false);
  const view = filters.following ? 'following' : roadmap ? 'roadmap' : 'board';
  const hasFilters = Boolean(filters.search || filters.kind || filters.tag || filters.status);
  const posts = data.posts ?? [];
  const availableStatuses =
    view === 'roadmap' ? roadmapStatuses : (Object.keys(FEEDBACK_STATUSES) as FeedbackStatus[]);
  const sections =
    view === 'roadmap'
      ? availableStatuses
          .filter((status) => !filters.status || filters.status === status)
          .map((status) => ({
            title: FEEDBACK_STATUSES[status],
            posts: posts.filter((post) => post.status === status),
          }))
      : [{ title: '', posts }];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Feedback views" className="flex max-w-full flex-wrap gap-1">
          {(
            [
              ['board', 'Board', List],
              ['roadmap', 'Roadmap', Columns3],
              ['following', 'Following', Bell],
            ] as const
          ).map(([id, label, Icon]) => (
            <Button
              key={id}
              type="button"
              variant={id === view ? 'secondary' : 'ghost'}
              aria-pressed={id === view}
              className="gap-1.5 px-2 sm:px-3"
              disabled={id !== 'board' && !data.canPost}
              onClick={() => {
                setRoadmap(id === 'roadmap');
                onFiltersChange({ ...filters, following: id === 'following', status: undefined });
              }}
            >
              <Icon aria-hidden="true" />
              {label}
            </Button>
          ))}
        </nav>
        {data.canPost && <NewPost data={data} onOpenPost={onOpenPost} />}
      </div>
      <div className="grid gap-3">
        <label className="relative block">
          <span className="sr-only">Search feedback</span>
          <Search
            className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filters.search ?? ''}
            placeholder="Search feedback"
            className="pl-9"
            maxLength={FEEDBACK_LIMITS.search}
            onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <SelectField
            label="Category"
            value={filters.kind ?? ''}
            onChange={(value) =>
              onFiltersChange({ ...filters, kind: (value as FeedbackKind) || undefined })
            }
          >
            <option value="">All categories</option>
            {options(FEEDBACK_KINDS)}
          </SelectField>
          <SelectField
            label="Tag"
            value={filters.tag ?? ''}
            onChange={(value) =>
              onFiltersChange({ ...filters, tag: (value as FeedbackTag) || undefined })
            }
          >
            <option value="">All tags</option>
            {options(FEEDBACK_TAGS)}
          </SelectField>
          <SelectField
            label="Status"
            value={filters.status ?? ''}
            onChange={(value) =>
              onFiltersChange({ ...filters, status: (value as FeedbackStatus) || undefined })
            }
          >
            <option value="">All statuses</option>
            {availableStatuses.map((s) => (
              <option key={s} value={s}>
                {FEEDBACK_STATUSES[s]}
              </option>
            ))}
          </SelectField>
          {!filters.search?.trim() && (
            <SelectField
              label="Sort by"
              value={filters.sort}
              onChange={(value) => onFiltersChange({ ...filters, sort: value as FeedbackSort })}
            >
              <option value="trending">Trending</option>
              <option value="top">Top</option>
              <option value="new">New</option>
            </SelectField>
          )}
        </div>
        {hasFilters && (
          <Button
            type="button"
            variant="link"
            className="justify-self-start px-0"
            onClick={() => onFiltersChange({ sort: filters.sort, following: filters.following })}
          >
            Clear filters
          </Button>
        )}
      </div>
      {data.posts === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading posts…
        </p>
      ) : (
        sections.map((section) => (
          <section
            aria-label={section.title || 'Feedback posts'}
            key={section.title}
            className="space-y-2"
          >
            {section.title && (
              <h2 className="font-display text-lg font-semibold">{section.title}</h2>
            )}
            {section.posts.length ? (
              <ul className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-card">
                {section.posts.map((post) => (
                  <PostRow key={post.id} post={post} data={data} onOpenPost={onOpenPost} />
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
                {view === 'roadmap'
                  ? 'No posts at this stage.'
                  : hasFilters
                    ? 'No matching posts.'
                    : view === 'following'
                      ? 'Follow a post to see it here.'
                      : 'Be the first to share feedback.'}
              </p>
            )}
          </section>
        ))
      )}
      {data.morePosts && (
        <Button type="button" variant="outline" onClick={data.loadPosts}>
          Load more posts
        </Button>
      )}
    </div>
  );
}

export default function FeedbackBoard({ data, postId, ...props }: Props) {
  return (
    <div className="space-y-5">
      {data.demo && (
        <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Demo board · Your posts and activity stay in this browser.
        </p>
      )}
      {!data.canPost && !data.demo && (
        <p className="text-sm text-muted-foreground">
          <Link className="font-semibold text-primary-ink underline" href="/sign-in">
            Sign in
          </Link>{' '}
          to post, vote, follow discussions and view the roadmap.
        </p>
      )}
      {postId ? (
        <FeedbackPostDetail key={postId} data={data} onOpenPost={props.onOpenPost} />
      ) : (
        <BoardList data={data} {...props} />
      )}
    </div>
  );
}
