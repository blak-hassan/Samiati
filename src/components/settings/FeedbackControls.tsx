'use client';

import { Fragment, useRef, useState, type ReactNode } from 'react';
import {
  Bug,
  ChevronUp,
  ExternalLink,
  Image as ImageIcon,
  Lightbulb,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  CHANGELOG_CATEGORY_META,
  FEEDBACK_KINDS,
  FEEDBACK_STATUS_META,
  FEEDBACK_TAGS,
  type ChangelogCategory,
  type FeedbackAttachment,
  type FeedbackKind,
  type FeedbackPost,
  type FeedbackStatus,
  type FeedbackTag,
} from '@/lib/productFeedback';
import { cn } from '@/lib/utils';

export function useFeedbackAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      const detail = cause && typeof cause === 'object' && 'data' in cause ? cause.data : undefined;
      if (typeof detail === 'string') {
        setError(detail);
      } else if (cause instanceof Error && cause.message && !/network/i.test(cause.message)) {
        setError(cause.message);
      } else {
        setError('Could not save that change. Please try again.');
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function FeedbackError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  ) : null;
}

export function SelectField({
  label,
  value,
  onChange,
  children,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn('grid min-w-0 gap-1 text-xs font-semibold text-muted-foreground', className)}
    >
      {label}
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 min-w-0 rounded-xl border border-input bg-background px-2.5 text-base font-normal text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
      >
        {children}
      </select>
    </label>
  );
}

export function options(labels: Readonly<Record<string, string>>) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

export function StatusBadge({ status, className }: { status: FeedbackStatus; className?: string }) {
  const meta = FEEDBACK_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        meta.badgeClass,
        className
      )}
    >
      <span className={cn('size-1.5 rounded-full shrink-0', meta.dotClass)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function KindBadge({ kind, className }: { kind: FeedbackKind; className?: string }) {
  const isBug = kind === 'bug';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground/85 whitespace-nowrap',
        className
      )}
    >
      {isBug ? (
        <Bug className="size-3 text-rose-600 dark:text-rose-400" aria-hidden="true" />
      ) : (
        <Lightbulb className="size-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      )}
      {FEEDBACK_KINDS[kind]}
    </span>
  );
}

export function TagBadge({ tag, className }: { tag: FeedbackTag; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-border/60 bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground whitespace-nowrap',
        className
      )}
    >
      {FEEDBACK_TAGS[tag]}
    </span>
  );
}

export function ChangelogBadge({
  category,
  className,
}: {
  category: ChangelogCategory;
  className?: string;
}) {
  const meta = CHANGELOG_CATEGORY_META[category];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        meta.badgeClass,
        className
      )}
    >
      {meta.label}
    </span>
  );
}

export function VoteButton({
  count,
  active,
  label,
  disabled,
  onClick,
  variant = 'inline',
  className,
}: {
  count: number;
  active: boolean;
  label: string;
  disabled: boolean;
  onClick: () => void;
  variant?: 'inline' | 'vertical';
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${active ? 'Remove upvote from' : 'Upvote'} ${label} (${count})`}
      className={cn(
        'tabular-nums transition-all',
        variant === 'vertical'
          ? 'h-auto min-h-14 min-w-12 flex-col justify-center gap-0.5 rounded-xl px-2.5 py-2 text-sm font-bold'
          : 'h-auto min-h-10 min-w-11 gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold',
        active
          ? 'border-primary/60 bg-primary/15 text-primary-ink shadow-xs hover:bg-primary/20'
          : 'border-border/80 bg-background/80 text-foreground hover:border-primary/40 hover:bg-primary/5',
        className
      )}
    >
      <ChevronUp
        className={cn('size-4 transition-transform', active && '-translate-y-0.5 text-primary-ink')}
        aria-hidden="true"
      />
      <span>{count}</span>
    </Button>
  );
}

export function PostLabels({
  post,
  compact = false,
}: {
  post: Pick<FeedbackPost, 'status' | 'kind' | 'tag'>;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusBadge status={post.status} />
      {!compact && <KindBadge kind={post.kind} />}
      {post.tag && <TagBadge tag={post.tag} />}
    </div>
  );
}

export function AuthorAvatar({
  author,
  avatar,
  team,
  size = 'sm',
}: {
  author: string;
  avatar?: string;
  team?: boolean;
  size?: 'xs' | 'sm';
}) {
  const initial = author.replace(/^@/, '').trim().charAt(0).toUpperCase() || 'S';
  return (
    <Avatar
      className={cn(
        'border border-border/70 shrink-0',
        size === 'xs' ? 'size-5 text-[10px]' : 'size-6 text-xs',
        team && 'border-primary/50 ring-1 ring-primary/25'
      )}
      aria-hidden="true"
    >
      {avatar ? <AvatarImage src={avatar} alt="" className="object-cover" /> : null}
      <AvatarFallback
        className={cn(
          'font-semibold',
          team ? 'bg-primary/15 text-primary-ink' : 'bg-muted text-muted-foreground'
        )}
      >
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}

export function TeamBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary-ink">
      <ShieldCheck className="size-3" aria-hidden="true" />
      Samiati team
    </span>
  );
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  // Tokenize inline code, markdown links, bold, italic, and bare URLs safely without HTML injection.
  const tokenRegex =
    /(`[^`\n]+`)|(\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\))|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(https?:\/\/[^\s<)]+)/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    const [full, codeToken, , linkLabel, linkHref, boldToken, italicToken, bareUrl] = match;
    if (codeToken) {
      nodes.push(
        <code
          key={key++}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.88em] text-foreground"
        >
          {codeToken.slice(1, -1)}
        </code>
      );
    } else if (linkLabel && linkHref && isSafeHttpUrl(linkHref)) {
      nodes.push(
        <a
          key={key++}
          href={linkHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary-ink underline underline-offset-2 hover:opacity-85"
        >
          {linkLabel}
        </a>
      );
    } else if (boldToken) {
      nodes.push(
        <strong key={key++} className="font-semibold text-foreground">
          {boldToken.slice(2, -2)}
        </strong>
      );
    } else if (italicToken) {
      nodes.push(
        <em key={key++} className="italic">
          {italicToken.slice(1, -1)}
        </em>
      );
    } else if (bareUrl && isSafeHttpUrl(bareUrl)) {
      nodes.push(
        <a
          key={key++}
          href={bareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-medium text-primary-ink underline underline-offset-2 hover:opacity-85"
        >
          {bareUrl}
          <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
        </a>
      );
    } else {
      nodes.push(<Fragment key={key++}>{full}</Fragment>);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }
  return nodes;
}

export function FeedbackMarkdown({ content, className }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <pre
          key={key++}
          className="overflow-x-auto rounded-xl border border-border/70 bg-muted/50 p-3 font-mono text-xs leading-relaxed text-foreground"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    if (/^#{1,3}\s+/.test(line)) {
      const headingText = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h3 key={key++} className="font-display text-base font-semibold text-foreground">
          {renderInlineMarkdown(headingText)}
        </h3>
      );
      i++;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={key++} className="list-disc space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={key++} className="list-decimal space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paragraphLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paragraphLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={key++} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {renderInlineMarkdown(paragraphLines.join('\n'))}
      </p>
    );
  }

  return (
    <div className={cn('space-y-2.5 text-sm leading-relaxed text-foreground/95', className)}>
      {blocks}
    </div>
  );
}

export function AttachmentGallery({
  attachments,
  title,
}: {
  attachments?: FeedbackAttachment[];
  title: string;
}) {
  const [selected, setSelected] = useState<FeedbackAttachment | null>(null);
  if (!attachments?.length) return null;

  return (
    <>
      <div className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <ImageIcon className="size-3.5" aria-hidden="true" />
          Attachments ({attachments.length})
        </p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {attachments.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className="group relative aspect-video overflow-hidden rounded-xl border border-border/70 bg-muted/30 focus-visible:outline-2 focus-visible:outline-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.url}
                alt={`Screenshot ${index + 1} for ${title}`}
                loading="lazy"
                className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            </button>
          ))}
        </div>
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-3xl p-2 sm:p-4">
          <DialogTitle className="sr-only">Screenshot preview for {title}</DialogTitle>
          {selected && (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selected.url}
                alt={`Expanded screenshot for ${title}`}
                className="max-h-[80dvh] w-full rounded-lg object-contain"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Close image preview"
                onClick={() => setSelected(null)}
                className="absolute top-2 right-2 size-9 rounded-full"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
