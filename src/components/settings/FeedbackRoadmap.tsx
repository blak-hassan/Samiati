'use client';

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowUpRight,
  Bug,
  ImagePlus,
  Lightbulb,
  Loader2,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  FEEDBACK_LIMITS,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_META,
  FEEDBACK_TAGS,
  ROADMAP_STATUSES,
  formatRelativeTime,
  type ChangelogEntry,
  type ChangelogLinkedPost,
  type FeedbackAttachment,
  type FeedbackBoardData,
  type FeedbackDuplicateCandidate,
  type FeedbackPost,
  type FeedbackStatus,
} from '@/lib/productFeedback';
import { cn } from '@/lib/utils';
import {
  FeedbackError,
  FeedbackMarkdown,
  SelectField,
  StatusBadge,
  TeamBadge,
  useFeedbackAction,
  VoteButton,
} from './FeedbackControls';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

type TimelineItem =
  | { kind: 'update'; timestamp: number; stage: FeedbackStatus; entry: ChangelogEntry }
  | { kind: 'post'; timestamp: number; stage: FeedbackStatus; post: FeedbackPost };

function TeamUpdateComposerDialog({
  open,
  onOpenChange,
  data,
  editing,
  defaultStage,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: FeedbackBoardData;
  editing: ChangelogEntry | null;
  defaultStage: FeedbackStatus;
}) {
  const [title, setTitle] = useState(editing?.title ?? '');
  const [stage, setStage] = useState<FeedbackStatus>(editing?.stage ?? defaultStage);
  const [version, setVersion] = useState(editing?.version ?? '');
  const [body, setBody] = useState(editing?.body ?? '');
  const [cover, setCover] = useState<FeedbackAttachment | null>(
    editing?.coverImageUrl ? { id: '', url: editing.coverImageUrl } : null
  );
  const [linkedPosts, setLinkedPosts] = useState<ChangelogLinkedPost[]>(editing?.linkedPosts ?? []);
  const [postQuery, setPostQuery] = useState('');
  const [postMatches, setPostMatches] = useState<FeedbackDuplicateCandidate[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const action = useFeedbackAction();

  const canSearchPosts = open && Boolean(data.searchPosts) && postQuery.trim().length >= 2;
  const visiblePostMatches = canSearchPosts ? postMatches : [];

  useEffect(() => {
    if (!canSearchPosts) return;
    const trimmed = postQuery.trim();
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void data
        .searchPosts?.(trimmed)
        .then((matches) => {
          if (!cancelled) setPostMatches(matches);
        })
        .catch(() => {
          if (!cancelled) setPostMatches([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canSearchPosts, data, postQuery]);

  async function handleCoverSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !data.uploadAttachment) return;
    setUploading(true);
    setUploadError('');
    try {
      const uploaded = await data.uploadAttachment(file);
      setCover(uploaded);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload cover image.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !action.busy && !uploading && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit roadmap update' : 'Publish roadmap update'}</DialogTitle>
          <DialogDescription>
            Share a milestone, progress update, or shipped release on the timeline. Followers of
            linked feedback posts are notified automatically.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim() || !body.trim() || uploading) return;
            void action.run(async () => {
              const payload = {
                title: title.trim(),
                body: body.trim(),
                stage,
                ...(version.trim() ? { version: version.trim() } : {}),
                ...(linkedPosts.length ? { linkedPostIds: linkedPosts.map((p) => p.id) } : {}),
                ...(cover?.id ? { coverImageId: cover.id } : {}),
              };
              if (editing && data.updateChangelog) {
                await data.updateChangelog(editing.id, payload);
              } else if (data.createChangelog) {
                await data.createChangelog(payload);
              }
              onOpenChange(false);
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField
              label="Stage"
              value={stage}
              onChange={(value) => setStage(value as FeedbackStatus)}
            >
              {ROADMAP_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {FEEDBACK_STATUSES[status]}
                </option>
              ))}
            </SelectField>
            <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
              Version / label (optional)
              <Input
                value={version}
                maxLength={FEEDBACK_LIMITS.changelogVersion}
                placeholder="e.g. v1.5 or Dec 2026"
                onChange={(e) => setVersion(e.target.value)}
                className="min-h-11 font-normal"
              />
            </label>
          </div>

          <label className="grid gap-1.5 text-sm font-semibold">
            Title
            <Input
              required
              maxLength={FEEDBACK_LIMITS.changelogTitle}
              value={title}
              placeholder="What changed or shipped?"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="grid gap-1.5 text-sm font-semibold">
            <span className="flex items-center justify-between gap-2">
              <span>Details</span>
              <span className="text-xs font-normal text-muted-foreground">Markdown supported</span>
            </span>
            <Textarea
              required
              rows={6}
              maxLength={FEEDBACK_LIMITS.changelogBody}
              value={body}
              placeholder="Highlight what is happening or what shipped…"
              onChange={(e) => setBody(e.target.value)}
              className="min-h-32 font-normal"
            />
          </label>

          {data.uploadAttachment && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={fileInputId}
                  className="text-xs font-semibold text-muted-foreground"
                >
                  Cover image (optional)
                </label>
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => void handleCoverSelect(e)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-1.5"
                >
                  {uploading ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="size-3.5" aria-hidden="true" />
                  )}
                  {cover ? 'Replace cover' : 'Upload cover'}
                </Button>
              </div>
              {cover && (
                <div className="relative overflow-hidden rounded-xl border border-border/70">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.url}
                    alt="Update cover preview"
                    className="max-h-44 w-full object-cover"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    aria-label="Remove cover image"
                    onClick={() => setCover(null)}
                    className="absolute top-2 right-2 size-8 rounded-full"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
              <FeedbackError message={uploadError} />
            </div>
          )}

          {data.searchPosts && (
            <div className="space-y-2">
              <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                Link community feedback posts (optional)
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={postQuery}
                    placeholder="Search feedback requests to link…"
                    className="pl-9 font-normal"
                    onChange={(e) => setPostQuery(e.target.value)}
                  />
                </div>
              </label>

              {visiblePostMatches.length > 0 && (
                <ul className="max-h-36 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border/70 bg-background">
                  {visiblePostMatches.map((match) => {
                    const alreadyLinked = linkedPosts.some((p) => p.id === match.id);
                    return (
                      <li
                        key={match.id}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <span className="min-w-0 truncate text-xs font-medium">{match.title}</span>
                        <Button
                          type="button"
                          size="sm"
                          variant={alreadyLinked ? 'secondary' : 'outline'}
                          disabled={alreadyLinked}
                          onClick={() => {
                            setLinkedPosts((current) => [
                              ...current,
                              {
                                id: match.id,
                                title: match.title,
                                kind: match.kind,
                                status: match.status,
                                votes: match.votes,
                              },
                            ]);
                            setPostQuery('');
                            setPostMatches([]);
                          }}
                        >
                          {alreadyLinked ? 'Linked' : 'Link'}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {linkedPosts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {linkedPosts.map((post) => (
                    <span
                      key={post.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium"
                    >
                      <span className="max-w-48 truncate">{post.title}</span>
                      <button
                        type="button"
                        aria-label={`Unlink ${post.title}`}
                        onClick={() =>
                          setLinkedPosts((current) => current.filter((p) => p.id !== post.id))
                        }
                        className="rounded-full p-0.5 hover:bg-muted"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <FeedbackError message={action.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={action.busy || uploading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={action.busy || uploading || !title.trim() || !body.trim()}
            >
              {action.busy ? 'Saving…' : editing ? 'Save changes' : 'Publish update'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RoadmapPostTimelineCard({
  post,
  data,
  getPostHref,
  onOpenPost,
}: {
  post: FeedbackPost;
  data: FeedbackBoardData;
  getPostHref: (postId: string) => string;
  onOpenPost: (postId: string) => void;
}) {
  const action = useFeedbackAction();
  const isBug = post.kind === 'bug';

  return (
    <article className="overflow-hidden rounded-2xl border border-border/65 bg-card/85 shadow-2xs transition-colors hover:border-primary/35">
      <div className="flex items-start gap-4 p-5 sm:p-6">
        <VoteButton
          count={post.votes}
          active={post.voted}
          label={post.title}
          disabled={!data.canPost || action.busy || !!post.mergedInto}
          onClick={() => void action.run(() => data.vote(post.id, !post.voted))}
          variant="vertical"
          className="min-h-13 min-w-11 border-border/60 bg-background/60"
        />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <StatusBadge status={post.status} />
              <span className="inline-flex items-center gap-1">
                {isBug ? (
                  <Bug className="size-3 text-rose-500/90" aria-hidden="true" />
                ) : (
                  <Lightbulb className="size-3 text-amber-500/90" aria-hidden="true" />
                )}
                {isBug ? 'Bug' : 'Feature'}
              </span>
              {post.tag && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{FEEDBACK_TAGS[post.tag]}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <time
                dateTime={new Date(post.updatedAt ?? post.createdAt).toISOString()}
                title={dateFormat.format(post.updatedAt ?? post.createdAt)}
              >
                {formatRelativeTime(post.updatedAt ?? post.createdAt)}
              </time>
            </div>
            <span
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground tabular-nums"
              aria-label={`${post.commentCount} comments`}
            >
              <MessageSquare className="size-3.5 opacity-75" aria-hidden="true" />
              {post.commentCount}
            </span>
          </div>

          <h2 className="font-display text-lg font-bold tracking-tight text-foreground sm:text-xl [overflow-wrap:anywhere]">
            <a
              href={getPostHref(post.id)}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onOpenPost(post.id);
              }}
              className="rounded hover:text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {post.title}
            </a>
          </h2>

          <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {post.body}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Requested by {post.author}</span>
            {post.team && <TeamBadge />}
          </div>
          <FeedbackError message={action.error} />
        </div>
      </div>
    </article>
  );
}

export default function FeedbackRoadmap({
  data,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  getPostHref,
  onOpenPost,
}: {
  data: FeedbackBoardData;
  statusFilter?: FeedbackStatus;
  onStatusFilterChange?: (status?: FeedbackStatus) => void;
  searchQuery?: string;
  getPostHref: (postId: string) => string;
  onOpenPost: (postId: string) => void;
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState<ChangelogEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const deleteAction = useFeedbackAction();

  const roadmapColumns = useMemo(() => {
    if (data.roadmap) return data.roadmap;
    if (data.posts) {
      return ROADMAP_STATUSES.map((status) => ({
        status,
        posts: data.posts!.filter((post) => post.status === status),
      }));
    }
    return undefined;
  }, [data.posts, data.roadmap]);

  const allUpdates = useMemo(() => {
    const entries = data.changelog ?? [];
    const words = (searchQuery ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return entries;
    return entries.filter((entry) => {
      const text = `${entry.title} ${entry.body} ${entry.version ?? ''}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [data.changelog, searchQuery]);

  const stageCounts = useMemo(() => {
    const counts: Record<FeedbackStatus, number> = {
      open: 0,
      'gathering-interest': 0,
      investigating: 0,
      planned: 0,
      'in-progress': 0,
      completed: 0,
      declined: 0,
    };
    for (const col of roadmapColumns ?? []) {
      counts[col.status] += col.posts.length;
    }
    for (const entry of allUpdates) {
      const stage = entry.stage ?? 'completed';
      counts[stage] = (counts[stage] ?? 0) + 1;
    }
    return counts;
  }, [allUpdates, roadmapColumns]);

  const timelineItems = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [];
    for (const entry of allUpdates) {
      const stage = entry.stage ?? 'completed';
      if (statusFilter && stage !== statusFilter) continue;
      items.push({
        kind: 'update',
        timestamp: entry.publishedAt,
        stage,
        entry,
      });
    }
    for (const col of roadmapColumns ?? []) {
      if (statusFilter && col.status !== statusFilter) continue;
      for (const post of col.posts) {
        items.push({
          kind: 'post',
          timestamp: post.updatedAt ?? post.createdAt,
          stage: col.status,
          post,
        });
      }
    }
    return items.sort((a, b) => b.timestamp - a.timestamp);
  }, [allUpdates, roadmapColumns, statusFilter]);

  const totalCount = ROADMAP_STATUSES.reduce((sum, s) => sum + stageCounts[s], 0);
  const isLoading = roadmapColumns === undefined && data.changelog === undefined;

  return (
    <div className="space-y-6" aria-label="Product roadmap board">
      {/* Stage filter bar (Gathering interest -> Completed) + Admin publish button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter roadmap by stage"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={!statusFilter}
            onClick={() => onStatusFilterChange?.(undefined)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
              !statusFilter
                ? 'bg-primary/15 text-primary-ink'
                : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
            )}
          >
            <span>All</span>
            <span className="text-[11px] opacity-70 tabular-nums">{totalCount}</span>
          </button>
          {ROADMAP_STATUSES.map((status) => {
            const meta = FEEDBACK_STATUS_META[status];
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => onStatusFilterChange?.(active ? undefined : status)}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-primary/15 text-primary-ink'
                    : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                )}
              >
                <span className={cn('size-2 rounded-full', meta.dotClass)} aria-hidden="true" />
                <span>{meta.label}</span>
                {stageCounts[status] > 0 && (
                  <span className="text-[11px] opacity-70 tabular-nums">{stageCounts[status]}</span>
                )}
              </button>
            );
          })}
        </div>

        {data.canManage && data.createChangelog && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditing(null);
              setComposerOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="size-4" aria-hidden="true" />
            Publish update
          </Button>
        )}
      </div>

      <FeedbackError message={deleteAction.error} />

      {/* Vertical Timeline UI (preserving Changelog spine & editorial cards) */}
      {isLoading ? (
        <div className="space-y-4" role="status">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse rounded-2xl border border-border/60 bg-card/60"
            />
          ))}
          <span className="sr-only">Loading roadmap…</span>
        </div>
      ) : timelineItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/70 px-6 py-12 text-center">
          <Megaphone className="size-7 text-muted-foreground/70" aria-hidden="true" />
          <p className="font-display text-base font-semibold">Nothing at this stage yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {statusFilter
              ? `No requests or team updates are in ${FEEDBACK_STATUSES[statusFilter]} yet.`
              : 'Community requests moved onto the roadmap and team release updates will appear here.'}
          </p>
        </div>
      ) : (
        <ol className="relative space-y-5 before:absolute before:top-3 before:bottom-3 before:left-3 before:hidden before:w-px before:bg-border/75 md:before:block">
          {timelineItems.map((item) => {
            const stageMeta = FEEDBACK_STATUS_META[item.stage];
            if (item.kind === 'post') {
              return (
                <li key={`post-${item.post.id}`} className="relative md:pl-10">
                  <span
                    className={cn(
                      'absolute top-7 left-1.5 hidden size-3 rounded-full border-2 border-background md:block',
                      stageMeta.dotClass
                    )}
                    aria-hidden="true"
                  />
                  <RoadmapPostTimelineCard
                    post={item.post}
                    data={data}
                    getPostHref={getPostHref}
                    onOpenPost={onOpenPost}
                  />
                </li>
              );
            }

            const { entry } = item;
            return (
              <li key={`update-${entry.id}`} className="relative md:pl-10">
                <span
                  className={cn(
                    'absolute top-7 left-1.5 hidden size-3 rounded-full border-2 border-background ring-2 ring-primary/25 md:block',
                    stageMeta.dotClass
                  )}
                  aria-hidden="true"
                />
                <article className="overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-2xs">
                  {entry.coverImageUrl && (
                    <div className="border-b border-border/60 bg-muted/30">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={entry.coverImageUrl}
                        alt={`Cover visual for ${entry.title}`}
                        loading="lazy"
                        className="max-h-72 w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="space-y-3.5 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={entry.stage} />
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-semibold text-primary-ink">
                          <Sparkles className="size-3" aria-hidden="true" />
                          Team update
                        </span>
                        {entry.version && (
                          <span className="rounded-full border border-border/70 bg-muted/50 px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                            {entry.version}
                          </span>
                        )}
                        <time
                          dateTime={new Date(entry.publishedAt).toISOString()}
                          className="text-xs font-medium text-muted-foreground"
                        >
                          {dateFormat.format(entry.publishedAt)}
                        </time>
                      </div>

                      {data.canManage && (
                        <div className="flex items-center gap-1">
                          {data.updateChangelog && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditing(entry);
                                setComposerOpen(true);
                              }}
                              className="gap-1 text-xs"
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Edit
                            </Button>
                          )}
                          {data.deleteChangelog &&
                            (confirmDeleteId === entry.id ? (
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={deleteAction.busy}
                                  onClick={() =>
                                    void deleteAction.run(async () => {
                                      await data.deleteChangelog?.(entry.id);
                                      setConfirmDeleteId(null);
                                    })
                                  }
                                >
                                  Confirm
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={`Delete ${entry.title}`}
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            ))}
                        </div>
                      )}
                    </div>

                    <h2 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl [overflow-wrap:anywhere]">
                      {entry.title}
                    </h2>

                    <FeedbackMarkdown content={entry.body} />

                    {entry.linkedPosts.length > 0 && (
                      <div className="space-y-2 border-t border-border/60 pt-4">
                        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          Linked community feedback
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {entry.linkedPosts.map((linked) => (
                            <a
                              key={linked.id}
                              href={getPostHref(linked.id)}
                              onClick={(event) => {
                                if (
                                  event.metaKey ||
                                  event.ctrlKey ||
                                  event.shiftKey ||
                                  event.altKey
                                )
                                  return;
                                event.preventDefault();
                                onOpenPost(linked.id);
                              }}
                              className="inline-flex items-center gap-2 rounded-xl border border-border/70 bg-background/80 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary-ink"
                            >
                              <StatusBadge
                                status={linked.status}
                                className="px-2 py-0 text-[11px]"
                              />
                              <span className="max-w-56 truncate">{linked.title}</span>
                              <ArrowUpRight
                                className="size-3.5 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}

      {data.canManage && (
        <TeamUpdateComposerDialog
          key={composerOpen ? (editing?.id ?? 'new-roadmap-update') : 'closed-roadmap-update'}
          open={composerOpen}
          onOpenChange={setComposerOpen}
          data={data}
          editing={editing}
          defaultStage={statusFilter ?? 'completed'}
        />
      )}
    </div>
  );
}
