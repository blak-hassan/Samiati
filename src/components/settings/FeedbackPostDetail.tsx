'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ExternalLink,
  GitBranch,
  GitMerge,
  History,
  Link2,
  Lock,
  MessageSquare,
  Pencil,
  Pin,
  Reply,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  FEEDBACK_KINDS,
  FEEDBACK_LIMITS,
  FEEDBACK_PATH,
  FEEDBACK_PORTAL_PATH,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  FEEDBACK_TONES,
  FEEDBACK_UPDATE_TYPES,
  feedbackGitHubIssueHref,
  feedbackHref,
  formatRelativeTime,
  type FeedbackBoardData,
  type FeedbackComment,
  type FeedbackDuplicateCandidate,
  type FeedbackEvent,
  type FeedbackKind,
  type FeedbackPost,
  type FeedbackStatus,
  type FeedbackTag,
  type FeedbackUpdateType,
  type FeedbackVotersPreview,
} from '@/lib/productFeedback';
import { cn } from '@/lib/utils';
import {
  AttachmentGallery,
  AuthorAvatar,
  ChangelogBadge,
  FeedbackError,
  FeedbackMarkdown,
  KindBadge,
  options,
  PostLabels,
  SelectField,
  StatusBadge,
  TagBadge,
  TeamBadge,
  useFeedbackAction,
  VoteButton,
} from './FeedbackControls';

interface Props {
  data: FeedbackBoardData;
  onOpenPost: (postId: string | null) => void;
  getPostHref?: (postId: string) => string;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

function Byline({
  item,
  editedAt,
}: {
  item: Pick<FeedbackPost, 'author' | 'authorAvatar' | 'team' | 'createdAt'>;
  editedAt?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <AuthorAvatar author={item.author} avatar={item.authorAvatar} team={item.team} size="xs" />
      <span className="font-semibold text-foreground [overflow-wrap:anywhere]">{item.author}</span>
      {item.team && <TeamBadge />}
      <time
        dateTime={new Date(item.createdAt).toISOString()}
        title={dateFormat.format(item.createdAt)}
      >
        {formatRelativeTime(item.createdAt)}
      </time>
      {editedAt && <span className="text-[11px] italic">(edited)</span>}
    </div>
  );
}

function SharePost({
  post,
  getPostHref,
}: {
  post: FeedbackPost;
  getPostHref: (postId: string) => string;
}) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');
  async function share() {
    const url = new URL(getPostHref(post.id), window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setLink('');
      setCopied(true);
    } catch {
      setLink(url);
      setCopied(false);
    }
  }
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        type="button"
        onClick={() => void share()}
        className="w-full justify-center"
      >
        {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        <span role="status">{copied ? 'Link copied' : 'Copy share link'}</span>
      </Button>
      {link && (
        <label className="grid w-full gap-1 text-xs font-medium">
          Copy this post link
          <Input readOnly value={link} onFocus={(event) => event.target.select()} />
        </label>
      )}
    </div>
  );
}

/** Escalates the post into a prefilled GitHub issue in the Samiati repo. */
function EscalateToGitHub({
  post,
  getPostHref,
}: {
  post: FeedbackPost;
  getPostHref: (postId: string) => string;
}) {
  const issueHref = useMemo(
    () =>
      feedbackGitHubIssueHref({
        kind: post.kind,
        title: post.title,
        body: post.body,
        postHref: getPostHref(post.id),
      }),
    [post.id, post.kind, post.title, post.body, getPostHref]
  );

  return (
    <div className="space-y-2 rounded-2xl border border-border/70 bg-card p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <GitBranch className="size-3.5 shrink-0" aria-hidden="true" />
        Engineering escalation
      </p>
      <p className="text-xs text-muted-foreground">
        Hand this post to the Samiati repo as a GitHub issue with the title and details prefilled.
      </p>
      <Button asChild variant="outline" size="sm" className="w-full justify-center">
        <a href={issueHref} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Escalate to GitHub
        </a>
      </Button>
    </div>
  );
}

function extractPostIdFromInput(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (!value.includes('/')) return value;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return '';
    if (url.pathname === FEEDBACK_PATH) return url.searchParams.get('post') ?? '';
    if (url.pathname.startsWith(`${FEEDBACK_PORTAL_PATH}/`)) {
      return decodeURIComponent(url.pathname.slice(FEEDBACK_PORTAL_PATH.length + 1));
    }
    return '';
  } catch {
    return '';
  }
}

function PostModeration({
  post,
  data,
  onOpenPost,
}: {
  post: FeedbackPost;
  data: FeedbackBoardData;
  onOpenPost: (postId: string | null) => void;
}) {
  const action = useFeedbackAction();
  const [nextStatus, setNextStatus] = useState<FeedbackStatus>(post.status);
  const [statusNote, setStatusNote] = useState('');
  const [nextKind, setNextKind] = useState<FeedbackKind>(post.kind);
  const [nextTag, setNextTag] = useState<string>(post.tag ?? '');
  const [nextUpdateType, setNextUpdateType] = useState<string>(post.updateType ?? '');
  const [mergeQuery, setMergeQuery] = useState('');
  const [mergeMatches, setMergeMatches] = useState<FeedbackDuplicateCandidate[]>([]);
  const [selectedMergeTarget, setSelectedMergeTarget] = useState<FeedbackDuplicateCandidate | null>(
    null
  );
  const [error, setError] = useState('');
  const [confirmHide, setConfirmHide] = useState(false);

  const trimmedMergeQuery = mergeQuery.trim();
  const canSearchMerge =
    Boolean(data.searchPosts) &&
    !selectedMergeTarget &&
    trimmedMergeQuery.length >= 2 &&
    !trimmedMergeQuery.includes('/');
  const visibleMergeMatches = canSearchMerge ? mergeMatches : [];

  useEffect(() => {
    if (!canSearchMerge || !data.searchPosts) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void data
        .searchPosts?.(trimmedMergeQuery)
        .then((matches) => {
          if (!cancelled) setMergeMatches(matches.filter((m) => m.id !== post.id));
        })
        .catch(() => {
          if (!cancelled) setMergeMatches([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canSearchMerge, data, post.id, trimmedMergeQuery]);

  function submitMerge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intoId = selectedMergeTarget?.id ?? extractPostIdFromInput(mergeQuery);
    if (!intoId || intoId === post.id) {
      setError('Choose a different destination post on this board.');
      return;
    }
    setError('');
    void action.run(async () => {
      await data.merge(post.id, intoId);
      onOpenPost(intoId);
    });
  }

  return (
    <section
      aria-label="Team triage controls"
      className="space-y-4 rounded-2xl border border-border/80 bg-card p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-foreground">Team triage</h3>
        <TeamBadge />
      </div>

      {/* Status + optional public status-change note */}
      <form
        className="grid gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(async () => {
            await data.setStatus(post.id, nextStatus, statusNote.trim() || undefined);
            setStatusNote('');
          });
        }}
      >
        <SelectField
          label="Status"
          value={nextStatus}
          disabled={action.busy || !!post.mergedInto}
          onChange={(value) => setNextStatus(value as FeedbackStatus)}
        >
          {options(FEEDBACK_STATUSES)}
        </SelectField>
        <Textarea
          rows={2}
          maxLength={FEEDBACK_LIMITS.statusNote}
          value={statusNote}
          disabled={action.busy || !!post.mergedInto}
          placeholder="Optional update note shown to followers…"
          onChange={(e) => setStatusNote(e.target.value)}
          className="min-h-16 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          disabled={
            action.busy || !!post.mergedInto || (nextStatus === post.status && !statusNote.trim())
          }
        >
          {action.busy ? 'Updating…' : 'Update status & notify'}
        </Button>
      </form>

      {/* Re-categorize Board / Tag */}
      {data.updatePost && !post.mergedInto && (
        <form
          className="grid gap-2.5 border-t border-border/60 pt-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            void action.run(() =>
              data.updatePost!(post.id, {
                title: post.title,
                body: post.body,
                kind: nextKind,
                tag: (nextTag || null) as FeedbackTag | null,
                updateType: (nextUpdateType || null) as FeedbackUpdateType | null,
              })
            );
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              label="Board"
              value={nextKind}
              disabled={action.busy}
              onChange={(value) => setNextKind(value as FeedbackKind)}
            >
              {options(FEEDBACK_KINDS)}
            </SelectField>
            <SelectField
              label="Topic tag"
              value={nextTag}
              disabled={action.busy}
              onChange={setNextTag}
            >
              <option value="">No tag</option>
              {options(FEEDBACK_TAGS)}
            </SelectField>
          </div>
          <SelectField
            label="Label (New / Improved / Fixed)"
            value={nextUpdateType}
            disabled={action.busy}
            onChange={setNextUpdateType}
          >
            <option value="">No label</option>
            {options(FEEDBACK_UPDATE_TYPES)}
          </SelectField>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={
              action.busy ||
              (nextKind === post.kind &&
                nextTag === (post.tag ?? '') &&
                nextUpdateType === (post.updateType ?? ''))
            }
          >
            Save board &amp; labels
          </Button>
        </form>
      )}

      {/* Searchable duplicate merge */}
      {!post.mergedInto && (
        <form className="grid gap-2 border-t border-border/60 pt-3.5" onSubmit={submitMerge}>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
            Merge duplicate into
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-3 left-2.5 size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={selectedMergeTarget ? selectedMergeTarget.title : mergeQuery}
                placeholder="Search destination post or paste link/ID"
                className="pl-8 text-xs font-normal"
                onChange={(event) => {
                  setSelectedMergeTarget(null);
                  setMergeQuery(event.target.value);
                  setError('');
                }}
              />
            </div>
          </label>
          {visibleMergeMatches.length > 0 && (
            <ul className="max-h-36 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border/70 bg-background">
              {visibleMergeMatches.map((match) => (
                <li key={match.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMergeTarget(match);
                      setMergeMatches([]);
                      setError('');
                    }}
                    className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs hover:bg-muted/50"
                  >
                    <span className="min-w-0 truncate font-medium text-foreground">
                      {match.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      ▲ {match.votes}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={action.busy || (!selectedMergeTarget && !mergeQuery.trim())}
            className="gap-1.5"
          >
            <GitMerge className="size-3.5" aria-hidden="true" />
            Merge duplicate
          </Button>
        </form>
      )}

      {/* Hide post */}
      <div className="border-t border-border/60 pt-3.5">
        {confirmHide ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-full text-xs text-muted-foreground">
              Hide this post from the public board?
            </span>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await data.hide(post.id);
                  onOpenPost(null);
                })
              }
            >
              Confirm hide
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmHide(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setConfirmHide(true)}
            className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            Hide post
          </Button>
        )}
      </div>

      <FeedbackError message={error || action.error} />
    </section>
  );
}

function CommentForm({
  data,
  post,
  parent,
  onClose,
}: {
  data: FeedbackBoardData;
  post: FeedbackPost;
  parent?: FeedbackComment;
  onClose?: () => void;
}) {
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(Boolean(parent?.internal));
  const [sent, setSent] = useState(false);
  const action = useFeedbackAction();

  return (
    <form
      className={cn(
        'grid gap-2.5 rounded-2xl border p-3.5',
        internal ? 'border-amber-500/40 bg-amber-500/8' : 'border-border/70 bg-card'
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (!body.trim()) return;
        void action.run(async () => {
          await data.reply(post.id, body.trim(), parent?.id, internal || undefined);
          setBody('');
          setSent(true);
          onClose?.();
        });
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-semibold text-foreground">
          {parent
            ? `Reply to ${parent.author}`
            : internal
              ? 'Add internal team note'
              : 'Add a comment'}
        </label>
        {data.canManage && !parent?.internal && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <input
              type="checkbox"
              checked={internal}
              onChange={(e) => setInternal(e.target.checked)}
              className="size-3.5 accent-amber-600"
            />
            <Lock className="size-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            Internal team note
          </label>
        )}
      </div>
      {internal && (
        <p className="text-xs text-amber-900 dark:text-amber-200">
          Only visible to the Samiati team. Followers are not notified.
        </p>
      )}
      <Textarea
        rows={3}
        autoFocus={!!parent}
        required
        maxLength={FEEDBACK_LIMITS.comment}
        value={body}
        placeholder={
          internal
            ? 'Share private triage context or implementation notes with the team…'
            : 'Share your use case, feedback, or workaround (Markdown supported)…'
        }
        className="font-normal"
        onChange={(event) => {
          setBody(event.target.value);
          setSent(false);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={action.busy || !body.trim()}>
          {action.busy
            ? 'Posting…'
            : internal
              ? 'Save internal note'
              : parent
                ? 'Post reply'
                : 'Post comment'}
        </Button>
        {onClose && (
          <Button type="button" size="sm" variant="ghost" disabled={action.busy} onClick={onClose}>
            Cancel
          </Button>
        )}
        {sent && (
          <span role="status" className="text-xs text-muted-foreground">
            {internal ? 'Internal note saved.' : 'Comment posted.'}
          </span>
        )}
      </div>
      <FeedbackError message={action.error} />
    </form>
  );
}

interface ThreadedCommentNode {
  comment: FeedbackComment;
  replies: FeedbackComment[];
}

function CommentRow({
  comment,
  parent,
  data,
  post,
  nested = false,
}: {
  comment: FeedbackComment;
  parent?: FeedbackComment;
  data: FeedbackBoardData;
  post: FeedbackPost;
  nested?: boolean;
}) {
  const action = useFeedbackAction();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(comment.body);
  const [confirmHide, setConfirmHide] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div
      id={`comment-${comment.id}`}
      className={cn(
        'scroll-mt-20 space-y-2.5 px-4 py-4 sm:px-5',
        nested && 'border-l-2 border-border/80 bg-muted/15 py-3 pl-4',
        comment.internal && 'bg-amber-500/8'
      )}
    >
      {comment.hidden ? (
        <span className="text-sm italic text-muted-foreground">Comment removed.</span>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Byline item={comment} editedAt={comment.editedAt} />
            <div className="flex flex-wrap items-center gap-1.5">
              {comment.internal && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  <Lock className="size-3" aria-hidden="true" />
                  Internal note
                </span>
              )}
              {comment.pinned && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary-ink">
                  <Pin className="size-3" aria-hidden="true" />
                  Official response
                </span>
              )}
            </div>
          </div>

          {comment.parentId && !nested && (
            <p className="text-xs text-muted-foreground">
              {parent && !parent.hidden ? (
                <a href={`#comment-${parent.id}`} className="underline underline-offset-2">
                  In reply to {parent.author}
                </a>
              ) : (
                'In reply to an earlier comment'
              )}
            </p>
          )}

          {editing ? (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!editBody.trim() || !data.editComment) return;
                void action.run(async () => {
                  await data.editComment!(post.id, comment.id, editBody.trim());
                  setEditing(false);
                });
              }}
            >
              <Textarea
                rows={3}
                required
                maxLength={FEEDBACK_LIMITS.comment}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={action.busy || !editBody.trim()}>
                  {action.busy ? 'Saving…' : 'Save edit'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditBody(comment.body);
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <FeedbackMarkdown content={comment.body} />
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {!comment.internal && (
              <VoteButton
                count={comment.votes}
                active={comment.voted}
                label={`comment by ${comment.author}`}
                disabled={!data.canPost || action.busy || !!post.mergedInto}
                onClick={() =>
                  void action.run(() => data.vote(post.id, !comment.voted, comment.id))
                }
              />
            )}
            {data.canPost && !post.mergedInto && !replying && (
              <Button variant="ghost" size="sm" type="button" onClick={() => setReplying(true)}>
                <Reply className="size-3.5" aria-hidden="true" /> Reply
              </Button>
            )}
            {comment.canEdit && data.editComment && !editing && !post.mergedInto && (
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => {
                  setEditBody(comment.body);
                  setEditing(true);
                }}
              >
                <Pencil className="size-3.5" aria-hidden="true" /> Edit
              </Button>
            )}
            {comment.canEdit && data.deleteComment && !data.canManage && (
              <Button
                variant="ghost"
                size="sm"
                type="button"
                disabled={action.busy}
                onClick={() => setConfirmDelete(true)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> Delete
              </Button>
            )}
            {data.canManage && (
              <>
                {!comment.internal && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(() => data.pin(post.id, comment.id, !comment.pinned))
                    }
                  >
                    <Pin className="size-3.5" aria-hidden="true" />
                    {comment.pinned ? 'Unpin' : 'Pin response'}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  disabled={action.busy}
                  onClick={() => setConfirmHide(true)}
                >
                  Hide
                </Button>
              </>
            )}
          </div>

          {confirmDelete && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span>Delete your comment?</span>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await data.deleteComment?.(post.id, comment.id);
                    setConfirmDelete(false);
                  })
                }
              >
                Confirm delete
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
            </div>
          )}

          {confirmHide && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span>Hide this comment?</span>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await data.hide(post.id, comment.id);
                    setConfirmHide(false);
                  })
                }
              >
                Confirm hide
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmHide(false)}>
                Cancel
              </Button>
            </div>
          )}

          {replying && data.canPost && !post.mergedInto && (
            <CommentForm
              data={data}
              post={post}
              parent={comment}
              onClose={() => setReplying(false)}
            />
          )}
          <FeedbackError message={action.error} />
        </>
      )}
    </div>
  );
}

function ActivityTimeline({ events }: { events?: FeedbackEvent[] }) {
  if (!events?.length) return null;
  return (
    <section aria-label="Status activity" className="space-y-2.5">
      <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
        <History className="size-3.5" aria-hidden="true" />
        Activity timeline
      </h3>
      <ol className="space-y-2 rounded-2xl border border-border/70 bg-card/60 p-3.5">
        {events.map((event) => (
          <li key={event.id} className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
              <span className="font-semibold text-foreground">{event.actor}</span>
              {event.team && <TeamBadge />}
              {event.kind === 'status_changed' && (
                <>
                  <span>updated status</span>
                  {event.fromValue && event.fromValue in FEEDBACK_STATUSES && (
                    <>
                      <span>from</span>
                      <StatusBadge
                        status={event.fromValue as FeedbackStatus}
                        className="px-2 py-0 text-[11px]"
                      />
                    </>
                  )}
                  {event.toValue && event.toValue in FEEDBACK_STATUSES && (
                    <>
                      <span>to</span>
                      <StatusBadge
                        status={event.toValue as FeedbackStatus}
                        className="px-2 py-0 text-[11px]"
                      />
                    </>
                  )}
                </>
              )}
              {event.kind === 'merged' && (
                <span>
                  merged duplicate{' '}
                  <strong className="text-foreground">&ldquo;{event.fromValue}&rdquo;</strong> into
                  this request
                </span>
              )}
              {event.kind === 'category_changed' && (
                <span>
                  moved from <strong className="text-foreground">{event.fromValue}</strong> to{' '}
                  <strong className="text-foreground">{event.toValue}</strong>
                </span>
              )}
              <span aria-hidden="true">·</span>
              <time dateTime={new Date(event.createdAt).toISOString()}>
                {formatRelativeTime(event.createdAt)}
              </time>
            </div>
            {event.note && (
              <p className="rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-xs leading-relaxed text-foreground">
                {event.note}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function VotersSummary({
  voters,
  totalVotes,
}: {
  voters?: FeedbackVotersPreview;
  totalVotes: number;
}) {
  const count = voters?.totalVotes ?? totalVotes;
  if (count <= 0) {
    return (
      <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
        Be the first to upvote this request.
      </p>
    );
  }
  const publicVoters = voters?.voters ?? [];
  const remaining = Math.max(0, count - publicVoters.length);
  const names = publicVoters.slice(0, 2).map((v) => v.name);
  const others = Math.max(0, count - names.length);

  let label: string;
  if (names.length === 0) {
    label = `${count} ${count === 1 ? 'member' : 'members'} upvoted`;
  } else if (others === 0) {
    label = `Upvoted by ${names.join(' and ')}`;
  } else {
    label = `Upvoted by ${names.join(', ')} and ${others} ${others === 1 ? 'other' : 'others'}`;
  }

  return (
    <div aria-label="Voters" className="flex items-center gap-2.5 border-t border-border/60 pt-3">
      {publicVoters.length > 0 && (
        <div className="flex -space-x-1.5">
          {publicVoters.slice(0, 4).map((voter) => (
            <div key={voter.name} className="rounded-full ring-2 ring-card">
              <AuthorAvatar author={voter.name} avatar={voter.avatar} team={voter.team} size="xs" />
            </div>
          ))}
          {remaining > 0 && publicVoters.length >= 4 && (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-muted text-[9px] font-bold text-muted-foreground ring-2 ring-card tabular-nums">
              +{remaining}
            </span>
          )}
        </div>
      )}
      <p className="min-w-0 text-xs leading-snug text-muted-foreground">{label}</p>
    </div>
  );
}

type CommentSort = 'oldest' | 'top' | 'newest';

export default function FeedbackPostDetail({
  data,
  onOpenPost,
  getPostHref = feedbackHref,
}: Props) {
  const action = useFeedbackAction();
  const post = data.post;
  const [editingPost, setEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [commentSort, setCommentSort] = useState<CommentSort>('oldest');

  const pinnedList = useMemo(() => {
    if (data.pinnedComments) return data.pinnedComments;
    return (data.comments ?? []).filter((c) => c.pinned && !c.hidden && !c.internal);
  }, [data.comments, data.pinnedComments]);

  const { threadedComments, commentsById } = useMemo(() => {
    const list = data.comments ?? [];
    const byId = new Map(list.map((c) => [c.id, c]));
    const roots: ThreadedCommentNode[] = [];
    const rootIndexById = new Map<string, number>();

    const resolveRootId = (comment: FeedbackComment): string | null => {
      if (!comment.parentId) return null;
      let cursor: FeedbackComment | undefined = byId.get(comment.parentId);
      const seen = new Set<string>([comment.id]);
      while (cursor?.parentId && byId.has(cursor.parentId) && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        cursor = byId.get(cursor.parentId);
      }
      return cursor ? cursor.id : null;
    };

    for (const comment of list) {
      const rootId = resolveRootId(comment);
      if (rootId && rootIndexById.has(rootId)) {
        roots[rootIndexById.get(rootId)!].replies.push(comment);
      } else {
        rootIndexById.set(comment.id, roots.length);
        roots.push({ comment, replies: [] });
      }
    }

    const sorted = [...roots].sort((a, b) => {
      if (commentSort === 'top') {
        return b.comment.votes - a.comment.votes || b.comment.createdAt - a.comment.createdAt;
      }
      if (commentSort === 'newest') {
        return b.comment.createdAt - a.comment.createdAt;
      }
      return a.comment.createdAt - b.comment.createdAt;
    });

    return { threadedComments: sorted, commentsById: byId };
  }, [commentSort, data.comments]);

  return (
    <div className="space-y-5">
      <Button variant="ghost" type="button" onClick={() => onOpenPost(null)} className="-ml-2">
        <ArrowLeft aria-hidden="true" />
        All feedback
      </Button>

      {post === undefined ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]" role="status">
          <div className="h-64 animate-pulse rounded-2xl border border-border/60 bg-card/60" />
          <div className="h-64 animate-pulse rounded-2xl border border-border/60 bg-card/60" />
          <span className="sr-only">Loading post…</span>
        </div>
      ) : post === null ? (
        <p
          role="status"
          className="rounded-2xl border border-border/70 bg-card p-6 text-sm text-muted-foreground"
        >
          This post is unavailable.
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* Left primary column */}
          <div className="min-w-0 space-y-6">
            <article className="min-w-0 space-y-4 rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <PostLabels post={post} />
                {post.canEdit && !editingPost && !post.mergedInto && (
                  <div className="flex items-center gap-1">
                    {data.updatePost && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditTitle(post.title);
                          setEditBody(post.body);
                          setEditingPost(true);
                        }}
                        className="gap-1 text-xs"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                    )}
                    {data.deletePost && !data.canManage && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmDeletePost(true)}
                        className="gap-1 text-xs text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {confirmDeletePost && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2.5 text-xs">
                  <span className="font-medium text-foreground">Delete your feedback post?</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(async () => {
                        await data.deletePost?.(post.id);
                        onOpenPost(null);
                      })
                    }
                  >
                    Confirm delete
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDeletePost(false)}
                  >
                    Cancel
                  </Button>
                </div>
              )}

              {editingPost ? (
                <form
                  className="grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!editTitle.trim() || !editBody.trim() || !data.updatePost) return;
                    void action.run(async () => {
                      await data.updatePost!(post.id, {
                        title: editTitle.trim(),
                        body: editBody.trim(),
                      });
                      setEditingPost(false);
                    });
                  }}
                >
                  <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                    Title
                    <Input
                      required
                      maxLength={FEEDBACK_LIMITS.title}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                    Details
                    <Textarea
                      required
                      rows={5}
                      maxLength={FEEDBACK_LIMITS.body}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={action.busy || !editTitle.trim() || !editBody.trim()}
                    >
                      {action.busy ? 'Saving…' : 'Save changes'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingPost(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <h2 className="font-display text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">
                    {post.title}
                  </h2>
                  <Byline item={post} editedAt={post.updatedAt} />
                  <FeedbackMarkdown content={post.body} className="text-base" />
                  <AttachmentGallery attachments={post.attachments} title={post.title} />
                  {post.contextRoute && (
                    <p className="text-xs text-muted-foreground">
                      Reported from{' '}
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                        {post.contextRoute}
                      </code>
                    </p>
                  )}
                </>
              )}

              {post.mergedInto && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
                  <GitMerge className="size-4 text-primary-ink" aria-hidden="true" />
                  <span>This discussion was merged into a combined request.</span>
                  <button
                    type="button"
                    className="font-semibold text-primary-ink underline"
                    onClick={() => onOpenPost(post.mergedInto!)}
                  >
                    View destination post
                  </button>
                </div>
              )}

              {/* Mobile quick actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1 lg:hidden">
                <VoteButton
                  count={post.votes}
                  active={post.voted}
                  label={post.title}
                  disabled={!data.canPost || action.busy || !!post.mergedInto}
                  onClick={() => void action.run(() => data.vote(post.id, !post.voted))}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!data.canPost || action.busy || !!post.mergedInto}
                  aria-pressed={post.following}
                  onClick={() => void action.run(() => data.follow(post.id, !post.following))}
                >
                  <Bell aria-hidden="true" />
                  {post.following ? 'Following' : 'Follow'}
                </Button>
              </div>
              <FeedbackError message={action.error} />
            </article>

            {/* Official Pinned Responses surfaced right above discussion */}
            {pinnedList.length > 0 && (
              <section
                aria-label="Official pinned response"
                className="space-y-3 rounded-2xl border border-primary/40 bg-primary/8 p-4 sm:p-5"
              >
                <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-primary-ink uppercase">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Official response
                </h3>
                <div className="space-y-3">
                  {pinnedList.map((pinned) => (
                    <div
                      key={pinned.id}
                      className="space-y-2 rounded-xl border border-border/60 bg-card/90 p-3.5"
                    >
                      <Byline item={pinned} editedAt={pinned.editedAt} />
                      <FeedbackMarkdown content={pinned.body} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            <ActivityTimeline events={data.events} />

            {/* Discussion section */}
            <section aria-label="Discussion" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                  <MessageSquare className="size-4 text-muted-foreground" aria-hidden="true" />
                  Discussion
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                    {post.commentCount}
                  </span>
                </h2>
                {threadedComments.length > 1 && (
                  <div
                    role="group"
                    aria-label="Sort comments"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-border/60 bg-card p-0.5 text-xs"
                  >
                    {(
                      [
                        ['oldest', 'Oldest'],
                        ['top', 'Top'],
                        ['newest', 'Newest'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={commentSort === id}
                        onClick={() => setCommentSort(id)}
                        className={cn(
                          'rounded-md px-2 py-1 font-semibold transition-colors',
                          commentSort === id
                            ? 'bg-primary/15 text-primary-ink'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {data.canPost && !post.mergedInto && <CommentForm data={data} post={post} />}

              {data.comments === undefined ? (
                <p role="status" className="text-sm text-muted-foreground">
                  Loading comments…
                </p>
              ) : threadedComments.length ? (
                <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card">
                  {threadedComments.map(({ comment, replies }) => (
                    <li key={comment.id}>
                      <CommentRow
                        comment={comment}
                        post={post}
                        data={data}
                        parent={comment.parentId ? commentsById.get(comment.parentId) : undefined}
                      />
                      {replies.length > 0 && (
                        <ul className="space-y-1 border-t border-border/50 bg-muted/10 px-3 py-2 sm:pl-8">
                          {replies.map((reply) => (
                            <li key={reply.id}>
                              <CommentRow
                                comment={reply}
                                post={post}
                                data={data}
                                parent={
                                  reply.parentId ? commentsById.get(reply.parentId) : undefined
                                }
                                nested
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  No comments yet. Share how this impacts your workflow.
                </p>
              )}

              {data.moreComments && (
                <Button type="button" variant="outline" onClick={data.loadComments}>
                  Load more comments
                </Button>
              )}
            </section>
          </div>

          {/* Right sticky sidebar (Featurebase metadata + triage) */}
          <aside className="space-y-4 lg:sticky lg:top-24">
            <div className="space-y-3 rounded-2xl border border-border/70 bg-card p-4">
              <div className="grid grid-cols-2 gap-2">
                <VoteButton
                  count={post.votes}
                  active={post.voted}
                  label={post.title}
                  disabled={!data.canPost || action.busy || !!post.mergedInto}
                  onClick={() => void action.run(() => data.vote(post.id, !post.voted))}
                  className="w-full justify-center py-2.5 text-sm"
                />
                <Button
                  type="button"
                  variant={post.following ? 'secondary' : 'outline'}
                  disabled={!data.canPost || action.busy || !!post.mergedInto}
                  aria-pressed={post.following}
                  onClick={() => void action.run(() => data.follow(post.id, !post.following))}
                  className="w-full justify-center"
                >
                  <Bell className="size-4" aria-hidden="true" />
                  {post.following ? 'Following' : 'Follow'}
                </Button>
              </div>
              {!data.demo && <SharePost post={post} getPostHref={getPostHref} />}

              <VotersSummary voters={data.voters} totalVotes={post.votes} />

              <dl className="space-y-2.5 border-t border-border/60 pt-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="font-medium text-muted-foreground">Status</dt>
                  <dd>
                    <StatusBadge status={post.status} />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="font-medium text-muted-foreground">Board</dt>
                  <dd>
                    <KindBadge kind={post.kind} />
                  </dd>
                </div>
                {post.tag && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="font-medium text-muted-foreground">Topic</dt>
                    <dd>
                      <TagBadge tag={post.tag} />
                    </dd>
                  </div>
                )}
                {post.updateType && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="font-medium text-muted-foreground">Label</dt>
                    <dd>
                      <ChangelogBadge category={post.updateType} />
                    </dd>
                  </div>
                )}
                {post.tone && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="font-medium text-muted-foreground">Tone</dt>
                    <dd className="font-medium text-foreground">{FEEDBACK_TONES[post.tone]}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="font-medium text-muted-foreground">Posted</dt>
                  <dd className="font-medium text-foreground">
                    {dateFormat.format(post.createdAt)}
                  </dd>
                </div>
                {post.updatedAt && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="font-medium text-muted-foreground">Updated</dt>
                    <dd className="font-medium text-foreground">
                      {formatRelativeTime(post.updatedAt)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <EscalateToGitHub post={post} getPostHref={getPostHref} />

            {data.canManage && (
              <PostModeration
                key={`${post.id}:${post.status}:${post.kind}:${post.tag ?? ''}:${post.updateType ?? ''}`}
                post={post}
                data={data}
                onOpenPost={onOpenPost}
              />
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
