'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Bug,
  Check,
  ChevronDown,
  Clock,
  Columns3,
  Flame,
  Lightbulb,
  List,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag as TagIcon,
  TrendingUp,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  FEEDBACK_KINDS,
  FEEDBACK_LIMITS,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_META,
  FEEDBACK_TAGS,
  FEEDBACK_UPDATE_TYPES,
  feedbackHref,
  formatRelativeTime,
  type ChangelogCategory,
  type FeedbackBoardData,
  type FeedbackFilters,
  type FeedbackKind,
  type FeedbackPost,
  type FeedbackSort,
  type FeedbackStatus,
  type FeedbackTag,
  type FeedbackUpdateType,
  type FeedbackView,
} from '@/lib/productFeedback';
import { cn } from '@/lib/utils';
import {
  ChangelogBadge,
  FeedbackError,
  options,
  SelectField,
  StatusBadge,
  TeamBadge,
  useFeedbackAction,
  VoteButton,
} from './FeedbackControls';
import FeedbackNewPostDialog from './FeedbackNewPostDialog';
import FeedbackPostDetail from './FeedbackPostDetail';
import FeedbackRoadmap from './FeedbackRoadmap';

export interface FeedbackBoardProps {
  data: FeedbackBoardData;
  filters: FeedbackFilters;
  onFiltersChange: (filters: FeedbackFilters) => void;
  postId: string | null;
  onOpenPost: (postId: string | null) => void;
  view?: FeedbackView;
  onViewChange?: (view: FeedbackView) => void;
  changelogCategory?: ChangelogCategory;
  onChangelogCategoryChange?: (category?: ChangelogCategory) => void;
  getPostHref?: (postId: string) => string;
  hideViewTabs?: boolean;
  signInHref?: string;
}

const SORT_OPTIONS: ReadonlyArray<{ id: FeedbackSort; label: string; icon: typeof Flame }> = [
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'top', label: 'Top', icon: TrendingUp },
  { id: 'new', label: 'New', icon: Clock },
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    Boolean(target.closest('[contenteditable="true"]'))
  );
}

function StatusFilterPopover({
  value,
  statuses,
  counts,
  onChange,
  className,
}: {
  value?: FeedbackStatus;
  statuses: readonly FeedbackStatus[];
  counts?: Record<FeedbackStatus, number>;
  onChange: (status?: FeedbackStatus) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const activeMeta = value ? FEEDBACK_STATUS_META[value] : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-10 gap-1.5 rounded-xl border-border/70 bg-card/70 px-3 text-xs font-medium',
            value && 'border-primary/50 bg-primary/10 text-primary-ink',
            className
          )}
        >
          {activeMeta ? (
            <span className={cn('size-2 rounded-full', activeMeta.dotClass)} aria-hidden="true" />
          ) : null}
          <span>{activeMeta ? activeMeta.label : 'Status'}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1.5">
        <ul className="space-y-0.5">
          <li>
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                !value && 'bg-primary/12 font-semibold text-primary-ink'
              )}
            >
              <span>All statuses</span>
              {!value && <Check className="size-3.5" aria-hidden="true" />}
            </button>
          </li>
          {statuses.map((status) => {
            const meta = FEEDBACK_STATUS_META[status];
            const active = value === status;
            return (
              <li key={status}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(active ? undefined : status);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                    active && 'bg-primary/12 font-semibold text-primary-ink'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className={cn('size-2 rounded-full', meta.dotClass)} aria-hidden="true" />
                    {meta.label}
                  </span>
                  <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                    {counts ? counts[status] : null}
                    {active && <Check className="size-3.5 text-primary-ink" aria-hidden="true" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function UpdateTypeFilterPopover({
  value,
  counts,
  onChange,
  className,
}: {
  value?: FeedbackUpdateType;
  counts?: Record<FeedbackUpdateType, number>;
  onChange: (updateType?: FeedbackUpdateType) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Filter by update label"
          className={cn(
            'h-10 gap-1.5 rounded-xl border-border/70 bg-card/70 px-3 text-xs font-medium',
            value && 'border-primary/50 bg-primary/10 text-primary-ink',
            className
          )}
        >
          <Sparkles className="size-3.5 opacity-70" aria-hidden="true" />
          <span>{value ? FEEDBACK_UPDATE_TYPES[value] : 'Label'}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-52 p-1.5">
        <ul className="space-y-0.5">
          <li>
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                !value && 'bg-primary/12 font-semibold text-primary-ink'
              )}
            >
              <span>All labels</span>
              {!value && <Check className="size-3.5" aria-hidden="true" />}
            </button>
          </li>
          {(Object.keys(FEEDBACK_UPDATE_TYPES) as FeedbackUpdateType[]).map((key) => {
            const active = value === key;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(active ? undefined : key);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                    active && 'bg-primary/12 font-semibold text-primary-ink'
                  )}
                >
                  <ChangelogBadge category={key} className="px-2 py-0 text-[11px]" />
                  <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                    {counts ? counts[key] : null}
                    {active && <Check className="size-3.5 text-primary-ink" aria-hidden="true" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function TopicFilterPopover({
  value,
  counts,
  onChange,
  className,
}: {
  value?: FeedbackTag;
  counts?: Record<FeedbackTag, number>;
  onChange: (tag?: FeedbackTag) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-10 gap-1.5 rounded-xl border-border/70 bg-card/70 px-3 text-xs font-medium',
            value && 'border-primary/50 bg-primary/10 text-primary-ink',
            className
          )}
        >
          <TagIcon className="size-3.5 opacity-70" aria-hidden="true" />
          <span>{value ? FEEDBACK_TAGS[value] : 'Topic'}</span>
          <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-52 p-1.5">
        <ul className="space-y-0.5">
          <li>
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setOpen(false);
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                !value && 'bg-primary/12 font-semibold text-primary-ink'
              )}
            >
              <span>All topics</span>
              {!value && <Check className="size-3.5" aria-hidden="true" />}
            </button>
          </li>
          {(Object.keys(FEEDBACK_TAGS) as FeedbackTag[]).map((tag) => {
            const active = value === tag;
            return (
              <li key={tag}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(active ? undefined : tag);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                    active && 'bg-primary/12 font-semibold text-primary-ink'
                  )}
                >
                  <span>{FEEDBACK_TAGS[tag]}</span>
                  <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                    {counts ? counts[tag] : null}
                    {active && <Check className="size-3.5 text-primary-ink" aria-hidden="true" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function MobileFiltersPopover({
  filters,
  onFiltersChange,
}: {
  filters: FeedbackFilters;
  onFiltersChange: (filters: FeedbackFilters) => void;
}) {
  const [open, setOpen] = useState(false);
  const activeCount =
    Number(Boolean(filters.status)) +
    Number(Boolean(filters.updateType)) +
    Number(Boolean(filters.tag));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Open mobile filters"
          className={cn(
            'h-10 gap-1.5 rounded-xl border-border/70 bg-card/70 px-3 text-xs font-medium sm:hidden',
            activeCount > 0 && 'border-primary/50 bg-primary/10 text-primary-ink'
          )}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span>Filters</span>
          {activeCount > 0 && (
            <span className="rounded-full bg-primary/20 px-1.5 text-[11px] font-bold tabular-nums">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3 p-3.5">
        <div className="flex items-center justify-between">
          <p className="font-display text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Filters
          </p>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={() =>
                onFiltersChange({
                  ...filters,
                  status: undefined,
                  updateType: undefined,
                  tag: undefined,
                })
              }
              className="text-xs font-semibold text-primary-ink hover:underline"
            >
              Reset
            </button>
          )}
        </div>
        <SelectField
          label="Status"
          value={filters.status ?? ''}
          onChange={(value) =>
            onFiltersChange({ ...filters, status: (value as FeedbackStatus) || undefined })
          }
        >
          <option value="">All statuses</option>
          {options(FEEDBACK_STATUSES)}
        </SelectField>
        <SelectField
          label="Label"
          value={filters.updateType ?? ''}
          onChange={(value) =>
            onFiltersChange({
              ...filters,
              updateType: (value as FeedbackUpdateType) || undefined,
            })
          }
        >
          <option value="">All labels</option>
          {options(FEEDBACK_UPDATE_TYPES)}
        </SelectField>
        <SelectField
          label="Topic"
          value={filters.tag ?? ''}
          onChange={(value) =>
            onFiltersChange({ ...filters, tag: (value as FeedbackTag) || undefined })
          }
        >
          <option value="">All topics</option>
          {options(FEEDBACK_TAGS)}
        </SelectField>
      </PopoverContent>
    </Popover>
  );
}

function PostRow({
  post,
  data,
  onOpenPost,
  getPostHref,
}: {
  post: FeedbackPost;
  data: FeedbackBoardData;
  onOpenPost: (postId: string) => void;
  getPostHref: (postId: string) => string;
}) {
  const action = useFeedbackAction();
  const isBug = post.kind === 'bug';
  const attachmentCount = post.attachmentCount ?? post.attachments?.length ?? 0;

  return (
    <li className="group flex items-start gap-4 px-4 py-4 transition-colors hover:bg-muted/20 sm:px-5">
      <VoteButton
        count={post.votes}
        active={post.voted}
        label={post.title}
        disabled={!data.canPost || action.busy || !!post.mergedInto}
        onClick={() => void action.run(() => data.vote(post.id, !post.voted))}
        variant="vertical"
        className="min-h-13 min-w-11 border-border/60 bg-background/60"
      />

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-3">
          <a
            className="rounded font-display text-[15px] font-semibold leading-snug text-foreground [overflow-wrap:anywhere] group-hover:text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-ring sm:text-base"
            href={getPostHref(post.id)}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onOpenPost(post.id);
            }}
          >
            {post.title}
          </a>
          <div className="mt-0.5 flex shrink-0 items-center gap-2.5 text-xs font-medium text-muted-foreground tabular-nums">
            {attachmentCount > 0 && (
              <span
                className="inline-flex items-center gap-0.5"
                aria-label={`${attachmentCount} screenshot${attachmentCount === 1 ? '' : 's'}`}
              >
                <Paperclip className="size-3.5 opacity-75" aria-hidden="true" />
                {attachmentCount}
              </span>
            )}
            <span
              className="inline-flex items-center gap-1"
              aria-label={`${post.commentCount} comments`}
            >
              <MessageSquare className="size-3.5 opacity-75" aria-hidden="true" />
              {post.commentCount}
            </span>
          </div>
        </div>

        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {post.body}
        </p>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-xs text-muted-foreground">
          <StatusBadge status={post.status} />
          {post.updateType && (
            <ChangelogBadge category={post.updateType} className="px-2 py-0 text-[11px]" />
          )}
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
          <span className="max-w-32 truncate">{post.author}</span>
          {post.team && <TeamBadge />}
          <span aria-hidden="true">·</span>
          <time dateTime={new Date(post.createdAt).toISOString()}>
            {formatRelativeTime(post.createdAt)}
          </time>
        </div>

        <FeedbackError message={action.error} />
      </div>
    </li>
  );
}

function BoardPills({
  kind,
  summary,
  onChange,
}: {
  kind?: FeedbackKind;
  summary?: FeedbackBoardData['summary'];
  onChange: (kind?: FeedbackKind) => void;
}) {
  const items: ReadonlyArray<{ id?: FeedbackKind; label: string; count?: number }> = [
    { id: undefined, label: 'All', count: summary?.total },
    { id: 'feature', label: 'Features', count: summary?.byKind.feature },
    { id: 'bug', label: 'Bugs', count: summary?.byKind.bug },
  ];

  return (
    <div role="group" aria-label="Filter by board" className="flex flex-wrap items-center gap-1">
      {items.map((item) => {
        const active = kind === item.id;
        return (
          <button
            key={item.label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
              active
                ? 'bg-primary/15 text-primary-ink'
                : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
            )}
          >
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className="text-[11px] opacity-70 tabular-nums">{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function BoardBody({
  data,
  filters,
  onFiltersChange,
  onOpenPost,
  view,
  onViewChange,
  getPostHref,
  hideViewTabs,
}: {
  data: FeedbackBoardData;
  filters: FeedbackFilters;
  onFiltersChange: (filters: FeedbackFilters) => void;
  onOpenPost: (postId: string | null) => void;
  view: FeedbackView;
  onViewChange: (view: FeedbackView) => void;
  getPostHref: (postId: string) => string;
  hideViewTabs: boolean;
}) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [quickDialogState, setQuickDialogState] = useState<{
    open: boolean;
    title: string;
    kind: FeedbackKind;
    key: number;
  }>({ open: false, title: '', kind: 'feature', key: 0 });

  const hasFilters = Boolean(
    filters.search ||
    filters.kind ||
    filters.tag ||
    filters.status ||
    filters.updateType ||
    filters.following
  );
  const posts = data.posts ?? [];
  const allStatuses = Object.keys(FEEDBACK_STATUSES) as FeedbackStatus[];
  const isTimelineView = view === 'roadmap' || view === 'changelog';
  const trimmedSearch = filters.search?.trim() ?? '';

  // Keyboard shortcuts: `/` focuses Search, `c` opens Submit feedback modal.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if ((event.key === 'c' || event.key === 'C') && !isTimelineView && data.canPost) {
        event.preventDefault();
        setQuickDialogState((current) => ({
          open: true,
          title: '',
          kind: filters.kind ?? 'feature',
          key: current.key + 1,
        }));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data.canPost, filters.kind, isTimelineView]);

  return (
    <div className="space-y-4">
      {/* Embedded view tabs (only shown inside /dashboard/settings/feedback) */}
      {!hideViewTabs && (
        <nav aria-label="Feedback views" className="flex max-w-full flex-wrap gap-1">
          {(
            [
              ['board', 'Feedback', List],
              ['roadmap', 'Roadmap', Columns3],
            ] as const
          ).map(([id, label, Icon]) => (
            <Button
              key={id}
              type="button"
              variant={
                (id === 'roadmap' && isTimelineView) || (id === 'board' && !isTimelineView)
                  ? 'secondary'
                  : 'ghost'
              }
              size="sm"
              aria-pressed={
                (id === 'roadmap' && isTimelineView) || (id === 'board' && !isTimelineView)
              }
              className="gap-1.5"
              onClick={() => {
                onViewChange(id);
                onFiltersChange({ ...filters, status: undefined });
              }}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {label}
            </Button>
          ))}
        </nav>
      )}

      {isTimelineView ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <BoardPills
              kind={filters.kind}
              summary={data.summary}
              onChange={(kind) => onFiltersChange({ ...filters, kind })}
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative w-52 sm:w-60">
                <span className="sr-only">Search roadmap</span>
                <Search
                  className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  ref={searchInputRef}
                  type="search"
                  value={filters.search ?? ''}
                  placeholder="Search roadmap…"
                  className="h-10 rounded-xl border-border/70 bg-card/70 pr-8 pl-9 text-sm"
                  maxLength={FEEDBACK_LIMITS.search}
                  onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
                />
                {!filters.search && (
                  <kbd
                    aria-hidden="true"
                    className="pointer-events-none absolute top-2.5 right-2.5 hidden rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block"
                  >
                    /
                  </kbd>
                )}
              </label>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onFiltersChange({ sort: filters.sort })}
                  className="h-10 gap-1 text-xs"
                >
                  <X className="size-3.5" aria-hidden="true" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          <FeedbackRoadmap
            data={data}
            statusFilter={filters.status}
            onStatusFilterChange={(status) => onFiltersChange({ ...filters, status })}
            searchQuery={filters.search}
            getPostHref={getPostHref}
            onOpenPost={(id) => onOpenPost(id)}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Row 1: Lightweight board pills + primary submission buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BoardPills
              kind={filters.kind}
              summary={data.summary}
              onChange={(kind) => onFiltersChange({ ...filters, kind })}
            />
            <div className="flex flex-wrap items-center gap-2">
              <FeedbackNewPostDialog data={data} onOpenPost={onOpenPost} initialKind="feature" />
              <FeedbackNewPostDialog data={data} onOpenPost={onOpenPost} initialKind="bug" />
            </div>
          </div>

          {/* Row 2: Unified Sort + Following filter + Search + Status / Label / Topic */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Sort and filter feedback"
              className="inline-flex items-center gap-0.5 rounded-xl border border-border/60 bg-card/70 p-0.5"
            >
              {!trimmedSearch &&
                SORT_OPTIONS.map(({ id, label, icon: Icon }) => {
                  const active = filters.sort === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onFiltersChange({ ...filters, sort: id })}
                      className={cn(
                        'inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors',
                        active
                          ? 'bg-primary/15 text-primary-ink'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
              {!trimmedSearch && (
                <span className="mx-0.5 h-4 w-px bg-border/60" aria-hidden="true" />
              )}
              <button
                type="button"
                disabled={!data.canPost}
                aria-pressed={Boolean(filters.following)}
                title={!data.canPost ? 'Sign in to filter followed posts' : undefined}
                onClick={() =>
                  onFiltersChange({
                    ...filters,
                    following: filters.following ? undefined : true,
                  })
                }
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:opacity-45',
                  filters.following
                    ? 'bg-primary/15 text-primary-ink'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Bell className="size-3.5" aria-hidden="true" />
                Following
              </button>
            </div>

            <label className="relative min-w-44 flex-1">
              <span className="sr-only">Search feedback</span>
              <Search
                className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={searchInputRef}
                type="search"
                value={filters.search ?? ''}
                placeholder="Search feedback…"
                className="h-10 rounded-xl border-border/70 bg-card/70 pr-8 pl-9 text-sm"
                maxLength={FEEDBACK_LIMITS.search}
                onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              />
              {!filters.search && (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.5 right-2.5 hidden rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block"
                >
                  /
                </kbd>
              )}
            </label>

            {/* Compact mobile filter menu (< sm) */}
            <MobileFiltersPopover filters={filters} onFiltersChange={onFiltersChange} />

            {/* Individual desktop filter dropdowns (sm+) */}
            <StatusFilterPopover
              value={filters.status}
              statuses={allStatuses}
              counts={data.summary?.byStatus}
              onChange={(status) => onFiltersChange({ ...filters, status })}
              className="hidden sm:inline-flex"
            />
            <UpdateTypeFilterPopover
              value={filters.updateType}
              counts={data.summary?.byUpdateType}
              onChange={(updateType) => onFiltersChange({ ...filters, updateType })}
              className="hidden sm:inline-flex"
            />
            <TopicFilterPopover
              value={filters.tag}
              counts={data.summary?.byTag}
              onChange={(tag) => onFiltersChange({ ...filters, tag })}
              className="hidden sm:inline-flex"
            />

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onFiltersChange({ sort: filters.sort })}
                className="h-10 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            )}
          </div>

          {/* Active filter pills (only shown if a filter is active) */}
          {(filters.kind ||
            filters.status ||
            filters.tag ||
            filters.updateType ||
            filters.following) && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {filters.following && (
                <button
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, following: undefined })}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary-ink"
                >
                  Following
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
              {filters.kind && (
                <button
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, kind: undefined })}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary-ink"
                >
                  {FEEDBACK_KINDS[filters.kind]}
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
              {filters.status && (
                <button
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, status: undefined })}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary-ink"
                >
                  {FEEDBACK_STATUSES[filters.status]}
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
              {filters.updateType && (
                <button
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, updateType: undefined })}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary-ink"
                >
                  {FEEDBACK_UPDATE_TYPES[filters.updateType]}
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
              {filters.tag && (
                <button
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, tag: undefined })}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary-ink"
                >
                  {FEEDBACK_TAGS[filters.tag]}
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Clean single-column feedback feed */}
          {data.posts === undefined ? (
            <div className="space-y-2.5" role="status">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded-2xl border border-border/50 bg-card/50"
                />
              ))}
              <span className="sr-only">Loading posts…</span>
            </div>
          ) : posts.length ? (
            <ul className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/60 bg-card/70">
              {posts.map((post) => (
                <PostRow
                  key={post.id}
                  post={post}
                  data={data}
                  onOpenPost={(id) => onOpenPost(id)}
                  getPostHref={getPostHref}
                />
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border/70 px-6 py-12 text-center">
              <div className="space-y-1">
                <p className="font-display text-base font-semibold text-foreground">
                  {filters.following &&
                  !trimmedSearch &&
                  !filters.kind &&
                  !filters.tag &&
                  !filters.status &&
                  !filters.updateType
                    ? 'Not following any requests yet'
                    : hasFilters
                      ? 'No matching feedback'
                      : 'No feedback posts yet'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {filters.following &&
                  !trimmedSearch &&
                  !filters.kind &&
                  !filters.tag &&
                  !filters.status &&
                  !filters.updateType
                    ? 'Follow any post to track status changes and replies here.'
                    : hasFilters
                      ? 'Try clearing a filter or submit this as a new request.'
                      : 'Be the first to suggest a feature or report a bug.'}
                </p>
              </div>
              {trimmedSearch && data.canPost && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    setQuickDialogState((current) => ({
                      open: true,
                      title: trimmedSearch,
                      kind: filters.kind ?? 'feature',
                      key: current.key + 1,
                    }))
                  }
                  className="gap-1.5"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Submit &ldquo;{trimmedSearch.slice(0, 48)}
                  {trimmedSearch.length > 48 ? '…' : ''}&rdquo;
                </Button>
              )}
            </div>
          )}

          {data.morePosts && (
            <Button type="button" variant="outline" onClick={data.loadPosts} className="w-full">
              Load more posts
            </Button>
          )}
        </div>
      )}

      {/* Controlled modal for keyboard shortcut (`c`) and Search -> Submit handoff */}
      {quickDialogState.open && (
        <FeedbackNewPostDialog
          key={quickDialogState.key}
          data={data}
          initialKind={quickDialogState.kind}
          initialTitle={quickDialogState.title}
          open={quickDialogState.open}
          onOpenChange={(open) => setQuickDialogState((current) => ({ ...current, open }))}
          trigger={null}
          onOpenPost={(id) => onOpenPost(id)}
        />
      )}
    </div>
  );
}

export default function FeedbackBoard({
  data,
  postId,
  view: controlledView,
  onViewChange,
  getPostHref = feedbackHref,
  hideViewTabs = false,
  signInHref = '/sign-in',
  ...props
}: FeedbackBoardProps) {
  const [localView, setLocalView] = useState<FeedbackView>('board');
  const view = controlledView === 'following' ? 'board' : (controlledView ?? localView);
  const handleViewChange = onViewChange ?? setLocalView;

  return (
    <div className="space-y-4">
      {!data.canPost && !data.demo && (
        <p className="rounded-xl border border-border/60 bg-card/60 px-4 py-2.5 text-sm text-muted-foreground">
          <Link className="font-semibold text-primary-ink underline" href={signInHref}>
            Sign in
          </Link>{' '}
          to submit requests, upvote ideas, comment, and follow updates.
        </p>
      )}
      {postId ? (
        <FeedbackPostDetail
          key={postId}
          data={data}
          onOpenPost={props.onOpenPost}
          getPostHref={getPostHref}
        />
      ) : (
        <BoardBody
          data={data}
          view={view}
          onViewChange={handleViewChange}
          getPostHref={getPostHref}
          hideViewTabs={hideViewTabs}
          {...props}
        />
      )}
    </div>
  );
}
