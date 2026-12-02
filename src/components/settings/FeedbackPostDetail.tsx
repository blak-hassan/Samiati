import { useState, type FormEvent } from 'react';
import { ArrowLeft, Bell, Check, Link2, Pin, Reply } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  FEEDBACK_LIMITS,
  FEEDBACK_PATH,
  FEEDBACK_STATUSES,
  feedbackHref,
  type FeedbackBoardData,
  type FeedbackComment,
  type FeedbackPost,
  type FeedbackStatus,
} from '@/lib/productFeedback';
import {
  FeedbackError,
  options,
  PostLabels,
  SelectField,
  useFeedbackAction,
  VoteButton,
} from './FeedbackControls';

interface Props {
  data: FeedbackBoardData;
  onOpenPost: (postId: string | null) => void;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

function Byline({ item }: { item: Pick<FeedbackPost, 'author' | 'team' | 'createdAt'> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="font-semibold text-foreground [overflow-wrap:anywhere]">{item.author}</span>
      {item.team && (
        <span className="rounded bg-secondary px-1.5 text-secondary-foreground">Samiati team</span>
      )}
      <time dateTime={new Date(item.createdAt).toISOString()}>
        {dateFormat.format(item.createdAt)}
      </time>
    </div>
  );
}

function SharePost({ post }: { post: FeedbackPost }) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState('');
  async function share() {
    const url = new URL(feedbackHref(post.id), window.location.origin).href;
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
    <>
      <Button variant="outline" type="button" onClick={() => void share()}>
        {copied ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
        <span role="status">{copied ? 'Link copied' : 'Copy link'}</span>
      </Button>
      {link && (
        <label className="grid w-full gap-1 text-sm font-medium">
          Copy this post link
          <Input readOnly value={link} onFocus={(event) => event.target.select()} />
        </label>
      )}
    </>
  );
}

function PostModeration({ post, data, onOpenPost }: Props & { post: FeedbackPost }) {
  const action = useFeedbackAction();
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [confirmHide, setConfirmHide] = useState(false);
  function merge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let intoId = target.trim();
    if (intoId.includes('/')) {
      try {
        const url = new URL(intoId, window.location.origin);
        intoId =
          url.origin === window.location.origin && url.pathname === FEEDBACK_PATH
            ? (url.searchParams.get('post') ?? '')
            : '';
      } catch {
        intoId = '';
      }
    }
    if (!intoId || intoId === post.id) {
      setError('Choose a different post on this board.');
      return;
    }
    setError('');
    void action.run(async () => {
      await data.merge(post.id, intoId);
      onOpenPost(intoId);
    });
  }
  return (
    <details className="rounded-xl border border-border px-4">
      <summary className="cursor-pointer py-3 text-sm font-semibold">Manage post</summary>
      <div className="grid gap-4 border-t border-border py-4">
        <SelectField
          label="Update status"
          value={post.status}
          disabled={action.busy || !!post.mergedInto}
          onChange={(value) =>
            void action.run(() => data.setStatus(post.id, value as FeedbackStatus))
          }
        >
          {options(FEEDBACK_STATUSES)}
        </SelectField>
        {!post.mergedInto && (
          <form className="grid gap-2" onSubmit={merge}>
            <label className="grid gap-1.5 text-sm font-semibold">
              Merge into another post
              <Input
                required
                value={target}
                placeholder="Destination post link or ID"
                onChange={(event) => {
                  setTarget(event.target.value);
                  setError('');
                }}
              />
            </label>
            <Button
              className="justify-self-start"
              variant="outline"
              disabled={action.busy || !target.trim()}
            >
              Merge duplicate
            </Button>
          </form>
        )}
        {confirmHide ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-full text-sm">Hide this post from the board?</span>
            <Button
              type="button"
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
            <Button type="button" variant="ghost" onClick={() => setConfirmHide(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            className="justify-self-start"
            variant="outline"
            onClick={() => setConfirmHide(true)}
          >
            Hide post
          </Button>
        )}
        <FeedbackError message={error || action.error} />
      </div>
    </details>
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
  const [sent, setSent] = useState(false);
  const action = useFeedbackAction();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!body.trim()) return;
        void action.run(async () => {
          await data.reply(post.id, body.trim(), parent?.id);
          setBody('');
          setSent(true);
          onClose?.();
        });
      }}
    >
      <label className="grid gap-1.5 text-sm font-semibold">
        {parent ? `Reply to ${parent.author}` : 'Add a comment'}
        <Textarea
          rows={3}
          autoFocus={!!parent}
          required
          maxLength={FEEDBACK_LIMITS.comment}
          value={body}
          className="font-normal"
          onChange={(event) => {
            setBody(event.target.value);
            setSent(false);
          }}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={action.busy || !body.trim()}>
          {action.busy ? 'Posting…' : parent ? 'Post reply' : 'Post comment'}
        </Button>
        {onClose && (
          <Button type="button" variant="ghost" disabled={action.busy} onClick={onClose}>
            Cancel
          </Button>
        )}
        {sent && (
          <span role="status" className="text-sm text-muted-foreground">
            Comment posted.
          </span>
        )}
      </div>
      <FeedbackError message={action.error} />
    </form>
  );
}

function CommentRow({
  comment,
  parent,
  data,
  post,
}: {
  comment: FeedbackComment;
  parent?: FeedbackComment;
  data: FeedbackBoardData;
  post: FeedbackPost;
}) {
  const action = useFeedbackAction();
  const [replying, setReplying] = useState(false);
  const [confirmHide, setConfirmHide] = useState(false);
  return (
    <li id={`comment-${comment.id}`} className="scroll-mt-20 space-y-2 px-4 py-4 sm:px-5">
      {comment.hidden ? (
        <span className="text-sm italic text-muted-foreground">Comment hidden by the team.</span>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Byline item={comment} />
            {comment.pinned && (
              <span className="flex items-center gap-1 text-xs font-semibold text-primary-ink">
                <Pin className="size-3" aria-hidden="true" />
                Pinned
              </span>
            )}
          </div>
          {comment.parentId && (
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
          <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">
            {comment.body}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <VoteButton
              count={comment.votes}
              active={comment.voted}
              label={`comment by ${comment.author}`}
              disabled={!data.canPost || action.busy || !!post.mergedInto}
              onClick={() => void action.run(() => data.vote(post.id, !comment.voted, comment.id))}
            />
            {data.canPost && !post.mergedInto && !replying && (
              <Button variant="ghost" type="button" onClick={() => setReplying(true)}>
                <Reply aria-hidden="true" /> Reply
              </Button>
            )}
            {data.canManage && (
              <>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(() => data.pin(post.id, comment.id, !comment.pinned))
                  }
                >
                  {comment.pinned ? 'Unpin' : 'Pin comment'}
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={action.busy}
                  onClick={() => setConfirmHide(true)}
                >
                  Hide comment
                </Button>
              </>
            )}
          </div>
          {confirmHide && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              Hide this comment?
              <Button
                type="button"
                variant="destructive"
                disabled={action.busy}
                onClick={() => void action.run(() => data.hide(post.id, comment.id))}
              >
                Confirm hide
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmHide(false)}>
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
    </li>
  );
}

export default function FeedbackPostDetail({ data, onOpenPost }: Props) {
  const action = useFeedbackAction();
  const post = data.post;
  const commentsById = new Map(data.comments?.map((comment) => [comment.id, comment]));
  return (
    <div className="space-y-5">
      <Button variant="ghost" type="button" onClick={() => onOpenPost(null)}>
        <ArrowLeft aria-hidden="true" />
        All feedback
      </Button>
      {post === undefined ? (
        <p role="status">Loading post…</p>
      ) : post === null ? (
        <p role="status">This post is unavailable.</p>
      ) : (
        <>
          <article className="min-w-0 space-y-4 rounded-2xl border border-border/70 bg-card p-4 sm:p-6">
            <PostLabels post={post} />
            <h2 className="font-display text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {post.title}
            </h2>
            <Byline item={post} />
            <p className="whitespace-pre-wrap text-base leading-relaxed [overflow-wrap:anywhere]">
              {post.body}
            </p>
            {post.mergedInto && (
              <p className="text-sm text-muted-foreground">
                This discussion was merged.{' '}
                <button
                  type="button"
                  className="font-semibold text-primary-ink underline"
                  onClick={() => onOpenPost(post.mergedInto!)}
                >
                  View destination post
                </button>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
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
                {post.following ? 'Following' : 'Follow post'}
              </Button>
              {!data.demo && <SharePost post={post} />}
            </div>
            <FeedbackError message={action.error} />
          </article>
          {data.canManage && <PostModeration post={post} data={data} onOpenPost={onOpenPost} />}
          <section aria-label="Discussion" className="space-y-4">
            <h2 className="font-display text-xl font-semibold">
              Discussion{' '}
              <span className="text-sm font-normal text-muted-foreground">
                ({post.commentCount})
              </span>
            </h2>
            {data.canPost && !post.mergedInto && <CommentForm data={data} post={post} />}
            {data.comments === undefined ? (
              <p role="status" className="text-sm text-muted-foreground">
                Loading comments…
              </p>
            ) : data.comments.length ? (
              <ul className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-card">
                {data.comments.map((comment) => (
                  <CommentRow
                    key={comment.id}
                    comment={comment}
                    post={post}
                    data={data}
                    parent={comment.parentId ? commentsById.get(comment.parentId) : undefined}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No comments yet.</p>
            )}
            {data.moreComments && (
              <Button type="button" variant="outline" onClick={data.loadComments}>
                Load more comments
              </Button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
