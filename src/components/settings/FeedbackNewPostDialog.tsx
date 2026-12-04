'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type ReactNode,
} from 'react';
import { Bug, Check, ExternalLink, ImagePlus, Lightbulb, Loader2, Sparkles, X } from 'lucide-react';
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
  FEEDBACK_TAGS,
  FEEDBACK_TONES,
  FEEDBACK_UPDATE_TYPES,
  feedbackGitHubIssueHref,
  type FeedbackAttachment,
  type FeedbackBoardData,
  type FeedbackDuplicateCandidate,
  type FeedbackKind,
  type FeedbackTag,
  type FeedbackTone,
  type FeedbackUpdateType,
} from '@/lib/productFeedback';
import {
  FeedbackError,
  options,
  SelectField,
  StatusBadge,
  useFeedbackAction,
  VoteButton,
} from './FeedbackControls';

export interface FeedbackNewPostDialogProps {
  data: Pick<
    FeedbackBoardData,
    'demo' | 'canPost' | 'canManage' | 'create' | 'vote' | 'searchPosts' | 'uploadAttachment'
  >;
  initialKind: FeedbackKind;
  initialTitle?: string;
  onOpenPost?: (postId: string) => void;
  contextRoute?: string;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export default function FeedbackNewPostDialog({
  data,
  initialKind,
  initialTitle = '',
  onOpenPost,
  contextRoute,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: FeedbackNewPostDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const [kind, setKind] = useState<FeedbackKind>(initialKind);
  const [tag, setTag] = useState('');
  const [tone, setTone] = useState('');
  const [updateType, setUpdateType] = useState('');
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState('');
  const [includeContext, setIncludeContext] = useState(Boolean(contextRoute));
  const [attachments, setAttachments] = useState<FeedbackAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [duplicates, setDuplicates] = useState<FeedbackDuplicateCandidate[]>([]);
  const [duplicateQueryKey, setDuplicateQueryKey] = useState('');
  const [created, setCreated] = useState<{
    id: string;
    kind: FeedbackKind;
    title: string;
    body: string;
  } | null>(null);

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const action = useFeedbackAction();
  const voteAction = useFeedbackAction();

  const trimmedTitle = title.trim();
  const activeSearchKey =
    open && data.searchPosts && trimmedTitle.length >= 3 ? `${kind}:${trimmedTitle}` : '';
  const visibleDuplicates = activeSearchKey ? duplicates : [];
  const searchingDuplicates = Boolean(activeSearchKey && duplicateQueryKey !== activeSearchKey);

  // Live debounced duplicate search while typing the post title.
  useEffect(() => {
    if (!activeSearchKey || !data.searchPosts) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void data
        .searchPosts?.(trimmedTitle, kind)
        .then((matches) => {
          if (!cancelled) {
            setDuplicates(matches.slice(0, 4));
            setDuplicateQueryKey(activeSearchKey);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDuplicates([]);
            setDuplicateQueryKey(activeSearchKey);
          }
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSearchKey, data, kind, trimmedTitle]);

  async function uploadFiles(files: File[]) {
    if (!files.length || !data.uploadAttachment) return;
    const remaining = FEEDBACK_LIMITS.maxAttachments - attachments.length;
    if (remaining <= 0) {
      setUploadError(`You can attach up to ${FEEDBACK_LIMITS.maxAttachments} screenshots.`);
      return;
    }
    setUploadError('');
    setUploading(true);
    try {
      const next: FeedbackAttachment[] = [];
      for (const file of files.slice(0, remaining)) {
        const uploaded = await data.uploadAttachment(file);
        next.push(uploaded);
      }
      setAttachments((current) => [...current, ...next]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload screenshot.');
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    await uploadFiles(files);
  }

  function handlePaste(event: ClipboardEvent<HTMLElement>) {
    if (!data.uploadAttachment || uploading) return;
    const clipboardImages: File[] = [];
    const items = Array.from(event.clipboardData?.items ?? []);
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) clipboardImages.push(file);
      }
    }
    if (!clipboardImages.length) {
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
        file.type.startsWith('image/')
      );
      clipboardImages.push(...files);
    }
    if (clipboardImages.length > 0) {
      event.preventDefault();
      void uploadFiles(clipboardImages);
    }
  }

  function resetForm() {
    setTitle('');
    setBody('');
    setTag('');
    setTone('');
    setUpdateType('');
    setKind(initialKind);
    setAttachments([]);
    setDuplicates([]);
    setUploadError('');
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!action.busy && !uploading) {
          setOpen(next);
          if (next) {
            setKind(initialKind);
            if (initialTitle && !title.trim()) {
              setTitle(initialTitle.slice(0, FEEDBACK_LIMITS.title));
            }
          } else {
            setCreated(null);
          }
        }
      }}
    >
      {trigger !== undefined ? (
        trigger ? (
          <DialogTrigger asChild>{trigger}</DialogTrigger>
        ) : null
      ) : (
        <DialogTrigger asChild>
          <Button disabled={!data.canPost} variant={initialKind === 'bug' ? 'outline' : 'default'}>
            {initialKind === 'bug' ? <Bug aria-hidden="true" /> : <Lightbulb aria-hidden="true" />}
            {initialKind === 'bug' ? 'Report a bug' : 'Submit a feature'}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" onPaste={handlePaste}>
        <DialogHeader>
          <DialogTitle>
            {created
              ? 'Thanks — your post is live'
              : kind === 'bug'
                ? 'Report a bug'
                : 'Submit a feature'}
          </DialogTitle>
          <DialogDescription>
            {created
              ? 'It is on the public board now, where others can upvote and follow it.'
              : data.demo
                ? 'Keep each post to one idea or bug. Demo posts stay in this browser.'
                : 'Keep each post to one idea or bug. Your request will appear on the public board so others can upvote and follow updates.'}
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <div className="grid gap-4" role="status">
            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary-ink">
                <Check className="size-5" aria-hidden="true" />
              </span>
              <div className="grid gap-1.5">
                <p className="text-sm font-semibold text-foreground">
                  {created.kind === 'bug' ? 'Bug report submitted' : 'Feature request submitted'}
                </p>
                <p className="text-sm text-muted-foreground">
                  Follow it from the post page — status updates land there as it moves from open to
                  done.
                </p>
                <StatusBadge status="open" className="mt-0.5 w-fit px-2 py-0 text-[11px]" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/60 bg-card px-3 py-2.5 text-xs text-muted-foreground">
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Want it in the engineering queue too?</span>
              <a
                href={feedbackGitHubIssueHref(created)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary-ink underline-offset-2 hover:underline"
              >
                Escalate to GitHub
              </a>
            </div>
          </div>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!title.trim() || !body.trim() || uploading) return;
              const draftTitle = title.trim();
              const draftBody = body.trim();
              void action.run(async () => {
                const id = await data.create({
                  kind,
                  title: draftTitle,
                  body: draftBody,
                  ...(tag ? { tag: tag as FeedbackTag } : {}),
                  ...(tone ? { tone: tone as FeedbackTone } : {}),
                  ...(data.canManage && updateType
                    ? { updateType: updateType as FeedbackUpdateType }
                    : {}),
                  ...(attachments.length ? { attachmentIds: attachments.map((a) => a.id) } : {}),
                  ...(includeContext && contextRoute ? { contextRoute } : {}),
                });
                resetForm();
                setCreated({ id, kind, title: draftTitle, body: draftBody });
              });
            }}
          >
            <div
              className={
                data.canManage
                  ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
                  : 'grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3'
              }
            >
              <SelectField
                label="Category"
                value={kind}
                onChange={(value) => setKind(value as FeedbackKind)}
              >
                {options(FEEDBACK_KINDS)}
              </SelectField>
              <SelectField label="Tone (optional)" value={tone} onChange={setTone}>
                <option value="">No preference</option>
                {options(FEEDBACK_TONES)}
              </SelectField>
              {data.canManage && (
                <SelectField label="Label (team)" value={updateType} onChange={setUpdateType}>
                  <option value="">No label</option>
                  {options(FEEDBACK_UPDATE_TYPES)}
                </SelectField>
              )}
              <SelectField label="Topic tag (optional)" value={tag} onChange={setTag}>
                <option value="">No tag</option>
                {options(FEEDBACK_TAGS)}
              </SelectField>
            </div>

            <div className="space-y-2">
              <label className="grid gap-1.5 text-sm font-semibold">
                <span className="flex items-center justify-between gap-2">
                  <span>Title</span>
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                    {title.length}/{FEEDBACK_LIMITS.title}
                  </span>
                </span>
                <Input
                  required
                  maxLength={FEEDBACK_LIMITS.title}
                  value={title}
                  placeholder={
                    kind === 'bug'
                      ? 'Short summary of the bug (e.g. Keyboard covers Send on mobile)'
                      : 'Short, specific feature title (e.g. Offline Kiswahili dictionary)'
                  }
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              {searchingDuplicates && (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  Checking for similar requests…
                </p>
              )}

              {visibleDuplicates.length > 0 && (
                <div
                  aria-label="Similar existing posts"
                  className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/8 p-3"
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                    Similar posts already exist — upvote one instead?
                  </p>
                  <ul className="space-y-1.5">
                    {visibleDuplicates.map((candidate) => (
                      <li
                        key={candidate.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card/90 px-2.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onOpenPost?.(candidate.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="block truncate text-xs font-semibold text-foreground hover:text-primary-ink hover:underline">
                            {candidate.title}
                          </span>
                          <span className="mt-1 inline-flex items-center gap-2">
                            <StatusBadge
                              status={candidate.status}
                              className="px-2 py-0 text-[11px]"
                            />
                          </span>
                        </button>
                        <VoteButton
                          count={candidate.votes}
                          active={candidate.voted}
                          label={candidate.title}
                          disabled={!data.canPost || voteAction.busy}
                          onClick={() =>
                            void voteAction.run(async () => {
                              const nextVoted = !candidate.voted;
                              await data.vote(candidate.id, nextVoted);
                              setDuplicates((current) =>
                                current.map((item) =>
                                  item.id === candidate.id
                                    ? {
                                        ...item,
                                        voted: nextVoted,
                                        votes: Math.max(0, item.votes + (nextVoted ? 1 : -1)),
                                      }
                                    : item
                                )
                              );
                            })
                          }
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <label className="grid gap-1.5 text-sm font-semibold">
              <span className="flex items-center justify-between gap-2">
                <span>Details</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Markdown supported · Paste screenshots directly
                </span>
              </span>
              <Textarea
                required
                rows={5}
                className="min-h-28 font-normal"
                maxLength={FEEDBACK_LIMITS.body}
                value={body}
                placeholder={
                  kind === 'bug'
                    ? 'What happened, what did you expect, and how can we reproduce it?'
                    : 'What problem does this solve, and how would you like it to work in Samiati?'
                }
                onChange={(e) => setBody(e.target.value)}
              />
            </label>

            {data.uploadAttachment && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={fileInputId}
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    Screenshots (optional, paste or attach up to {FEEDBACK_LIMITS.maxAttachments})
                  </label>
                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    className="sr-only"
                    onChange={(e) => void handleFileSelect(e)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploading || attachments.length >= FEEDBACK_LIMITS.maxAttachments}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    {uploading ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="size-3.5" aria-hidden="true" />
                    )}
                    {uploading ? 'Uploading…' : 'Attach image'}
                  </Button>
                </div>

                {attachments.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {attachments.map((item, idx) => (
                      <div
                        key={item.id}
                        className="relative aspect-video overflow-hidden rounded-lg border border-border/70 bg-muted/30"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.url}
                          alt={`Attached screenshot ${idx + 1}`}
                          className="size-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label={`Remove screenshot ${idx + 1}`}
                          onClick={() =>
                            setAttachments((current) => current.filter((a) => a.id !== item.id))
                          }
                          className="absolute top-1 right-1 inline-flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground shadow hover:bg-destructive hover:text-destructive-foreground"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <FeedbackError message={uploadError} />
              </div>
            )}

            {contextRoute && (
              <label className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={includeContext}
                  onChange={(e) => setIncludeContext(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span>
                  Include page context (<code className="font-mono">{contextRoute}</code>) to help
                  us reproduce bugs faster
                </span>
              </label>
            )}

            <FeedbackError message={action.error} />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={action.busy || uploading}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={action.busy || uploading || !title.trim() || !body.trim()}
              >
                {action.busy
                  ? 'Submitting…'
                  : kind === 'bug'
                    ? 'Submit bug report'
                    : 'Submit feature request'}
              </Button>
            </DialogFooter>
          </form>
        )}
        {created && (
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
                setCreated(null);
              }}
            >
              Done
            </Button>
            <Button
              type="button"
              onClick={() => {
                setOpen(false);
                const postId = created.id;
                setCreated(null);
                onOpenPost?.(postId);
              }}
            >
              View your post
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
