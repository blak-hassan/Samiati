'use client';
import React, { useRef, useState } from 'react';
import { Screen, Conversation } from '../../types';
import { useFuzzySearch } from '../../hooks/useFuzzySearch';
import {
  ArrowLeft,
  Search,
  Pin,
  Trash2,
  MessageSquare,
  Clock,
  BookOpen,
  Music,
  Scroll,
  History,
  Pencil,
  Check,
  X,
  MoreVertical,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { runSavedConversationMutation } from '../../lib/savedConversationActions';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { WorkspaceHeading, WorkspaceShell } from '../shared/WorkspaceShell';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

interface Props {
  navigate: (screen: Screen) => void;
  goBack: () => void;
  conversations: Conversation[];
  setConversations: (conversations: Conversation[]) => void;
  onChatSelect: (id: string) => void;
  onRename?: (id: string, newTitle: string) => void | Promise<unknown>;
  onTogglePin?: (id: string, isPinned: boolean) => void | Promise<unknown>;
  onDelete?: (id: string) => void | Promise<unknown>;
  onStartChat?: () => void;
  metadataOnly?: boolean;
  loadedCount?: number;
  loading?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}

type PendingOperation = { id: string; operation: 'rename' | 'pin' | 'delete' } | null;

const SavedConversationsScreen: React.FC<Props> = ({
  navigate,
  goBack,
  conversations,
  setConversations,
  onChatSelect,
  onRename,
  onTogglePin,
  onDelete,
  onStartChat,
  metadataOnly = false,
  loadedCount = conversations.length,
  loading = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'All' | 'Pinned' | 'Recent'>('All');
  const [pendingOperation, setPendingOperation] = useState<PendingOperation>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const operationLock = useRef(false);

  const searchKeys = React.useMemo(
    () =>
      metadataOnly
        ? ['title', 'category', 'language']
        : ['title', 'category', 'language', 'messages.text'],
    [metadataOnly]
  );
  const filtered = useFuzzySearch(conversations, searchQuery, searchKeys);

  const runOperation = async (
    id: string,
    operation: Exclude<NonNullable<PendingOperation>['operation'], 'rename'> | 'rename',
    callback: () => void | Promise<unknown>
  ) => {
    if (operationLock.current) return false;
    operationLock.current = true;
    const success = await runSavedConversationMutation(callback, {
      pending: (active) => {
        if (active) {
          setPendingOperation({ id, operation });
        } else {
          operationLock.current = false;
          setPendingOperation(null);
        }
      },
      error: setMutationError,
    });
    return success;
  };

  let displayedConversations = filtered;
  if (activeTab === 'Recent') {
    displayedConversations = [...filtered].sort((a, b) => b.lastActive - a.lastActive);
  } else if (activeTab === 'Pinned') {
    displayedConversations = filtered.filter((c) => c.isPinned);
  }

  const pinned = displayedConversations.filter((c) => c.isPinned);
  const others =
    activeTab === 'Recent'
      ? displayedConversations
      : displayedConversations.filter((c) => !c.isPinned);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (onDelete) {
      void runOperation(id, 'delete', () => onDelete(id));
    } else {
      setConversations(conversations.filter((c) => c.id !== id));
    }
  };

  const handleTogglePin = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) return;
    if (onTogglePin) {
      void runOperation(id, 'pin', () => onTogglePin(id, !conversation.isPinned));
    } else {
      setConversations(
        conversations.map((c) => (c.id === id ? { ...c, isPinned: !c.isPinned } : c))
      );
    }
  };

  const handleRename = (id: string, title: string) => {
    if (onRename) return runOperation(id, 'rename', () => onRename(id, title));
    return Promise.resolve(false);
  };

  return (
    <WorkspaceShell>
      <WorkspaceHeading
        title="Sessions"
        actions={
          <span className="self-center rounded-full border border-border/70 bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            {loadedCount} {loadedCount === 1 ? 'session' : 'sessions'}
          </span>
        }
        back={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={goBack}
            aria-label="Back to chat"
            className="rounded-full"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Button>
        }
      />

      <div className="space-y-5">
        {/* Search Bar */}
        <div className="group relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary-ink"
            aria-hidden="true"
          />
          <Input
            type="text"
            aria-label="Search sessions"
            placeholder={
              metadataOnly ? 'Search titles, languages, and categories…' : 'Find a conversation...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {metadataOnly && (
          <p className="text-xs text-muted-foreground">
            Search covers session titles, languages, and categories.
          </p>
        )}

        {mutationError && (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          >
            {mutationError}
          </p>
        )}
        {pendingOperation && (
          <p
            role="status"
            className="rounded-xl border border-border/50 bg-muted/20 p-3 text-sm text-muted-foreground"
          >
            {pendingOperation.operation === 'rename'
              ? 'Renaming session…'
              : pendingOperation.operation === 'pin'
                ? 'Updating pin…'
                : 'Deleting session…'}
          </p>
        )}

        {/* Categories / Tabs */}
        <div className="flex flex-wrap gap-2">
          {['All', 'Pinned', 'Recent'].map((tab) => (
            <Button
              type="button"
              key={tab}
              variant={activeTab === tab ? 'default' : 'outline'}
              aria-pressed={activeTab === tab}
              onClick={() => setActiveTab(tab as 'All' | 'Pinned' | 'Recent')}
            >
              {tab}
            </Button>
          ))}
        </div>

        {/* Conversation List */}
        <div className="space-y-4">
          {loading && conversations.length === 0 && (
            <p role="status" className="py-10 text-center text-sm text-muted-foreground">
              Loading saved sessions…
            </p>
          )}
          {/* Pinned Section */}
          {activeTab !== 'Recent' && pinned.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Pin className="w-4 h-4 text-primary-ink fill-primary" />
                <h2 className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                  Pinned
                </h2>
              </div>
              {pinned.map((c) => (
                <ConversationCard
                  key={c.id}
                  conversation={c}
                  onClick={() => onChatSelect(c.id)}
                  onTogglePin={(e) => handleTogglePin(e, c.id)}
                  onDelete={(e) => handleDelete(e, c.id)}
                  onRename={onRename ? handleRename : undefined}
                  metadataOnly={metadataOnly}
                  pending={pendingOperation !== null}
                />
              ))}
            </div>
          )}

          {/* Regular Section */}
          <div className="space-y-3">
            {others.length > 0 && (activeTab === 'All' || activeTab === 'Recent') && (
              <>
                <div className="flex items-center gap-2 px-1 mt-6">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  <h2 className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                    {activeTab === 'Recent' ? 'Most Recent' : 'All Conversations'}
                  </h2>
                </div>
                {others.map((c) => (
                  <ConversationCard
                    key={c.id}
                    conversation={c}
                    onClick={() => onChatSelect(c.id)}
                    onTogglePin={(e) => handleTogglePin(e, c.id)}
                    onDelete={(e) => handleDelete(e, c.id)}
                    onRename={onRename ? handleRename : undefined}
                    metadataOnly={metadataOnly}
                    pending={pendingOperation !== null}
                  />
                ))}
              </>
            )}
          </div>

          {/* Empty State */}
          {!loading && displayedConversations.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-border/70 bg-card px-5 py-10 text-center sm:px-6">
              <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary-ink">
                <MessageSquare className="size-5" aria-hidden="true" />
              </div>
              <h2 className="font-display text-lg font-semibold">Start Preserving Heritage</h2>
              <p className="max-w-sm text-sm text-muted-foreground">
                {searchQuery
                  ? 'No conversations match your search. Try different keywords.'
                  : 'Saved conversations from your account will appear here.'}
              </p>
              {!searchQuery && (
                <Button
                  onClick={() => (onStartChat ? onStartChat() : navigate(Screen.HOME_CHAT))}
                  className="mt-2"
                >
                  Start a conversation
                </Button>
              )}
            </div>
          )}
        </div>

        {hasMore && onLoadMore && (
          <div className="flex justify-center">
            <Button
              variant="outline"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="rounded-xl"
            >
              {loadingMore ? 'Loading more…' : 'Load more sessions'}
            </Button>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
};

interface CardProps {
  conversation: Conversation;
  onClick: () => void;
  onTogglePin: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
  onRename?: (id: string, newTitle: string) => void | Promise<unknown>;
  metadataOnly: boolean;
  pending: boolean;
}

const ConversationCard: React.FC<CardProps> = ({
  conversation,
  onClick,
  onTogglePin,
  onDelete,
  onRename,
  metadataOnly,
  pending,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(conversation.title);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditing]);

  const handleSaveRename = async (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (editTitle.trim() && onRename) {
      try {
        const saved = await onRename(conversation.id, editTitle.trim());
        if (saved !== false) setIsEditing(false);
      } catch {
        // The parent shows the failure and leaves the title editable for retry.
      }
    }
  };

  const handleCancelRename = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setEditTitle(conversation.title);
    setIsEditing(false);
  };

  const getCategoryIcon = (category?: string) => {
    switch (category?.toLowerCase()) {
      case 'history':
        return <History className="w-6 h-6" />;
      case 'music':
      case 'song':
        return <Music className="w-6 h-6" />;
      case 'literature':
      case 'story':
        return <BookOpen className="w-6 h-6" />;
      case 'stories':
      case 'proverb':
        return <Scroll className="w-6 h-6" />;
      default:
        return <MessageSquare className="w-6 h-6" />;
    }
  };

  const getCategoryColor = (category?: string) => {
    switch (category?.toLowerCase()) {
      case 'proverb':
        return 'bg-rasta-red/10 text-rasta-red';
      case 'story':
        return 'bg-rasta-gold/10 text-amber-600 dark:text-rasta-gold';
      case 'song':
        return 'bg-rasta-gold/20 text-amber-700 dark:text-rasta-gold/80';
      case 'history':
        return 'bg-rasta-red/20 text-red-800 dark:text-rasta-red/80';
      case 'word':
        return 'bg-rasta-green/10 text-rasta-green';
      default:
        return 'bg-primary/10 text-primary-ink';
    }
  };

  // Safely get last message
  const lastMessage = metadataOnly
    ? conversation.messageCount > 0
      ? 'Open to read saved messages'
      : 'No messages yet'
    : conversation.messages && conversation.messages.length > 0
      ? conversation.messages[conversation.messages.length - 1].text
      : conversation.messageCount > 0
        ? 'Open to read saved messages'
        : 'No messages yet';

  return (
    <div
      onClick={!isEditing ? onClick : undefined}
      role={!isEditing ? 'link' : undefined}
      tabIndex={!isEditing ? 0 : undefined}
      aria-label={!isEditing ? `Open session: ${conversation.title}` : undefined}
      onKeyDown={(event) => {
        if (!isEditing && event.target === event.currentTarget && event.key === 'Enter') onClick();
      }}
      className={cn(
        'group relative rounded-2xl border border-border/70 bg-card p-4 transition-colors sm:px-5',
        !isEditing && 'cursor-pointer hover:border-primary/35'
      )}
    >
      <div className="flex items-center gap-4">
        {/* Avatar / Icon */}
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl',
            getCategoryColor(conversation.category)
          )}
        >
          {getCategoryIcon(conversation.category)}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {isEditing ? (
              <div className="flex items-center gap-1 w-full" onClick={(e) => e.stopPropagation()}>
                <Input
                  ref={inputRef}
                  aria-label="Session title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveRename(e);
                    if (e.key === 'Escape') handleCancelRename(e);
                    e.stopPropagation();
                  }}
                  className="h-7 text-base font-bold px-2 py-0 bg-background border-primary/50 focus-visible:ring-1 focus-visible:ring-primary"
                />
              </div>
            ) : (
              <h3 className="text-base font-bold leading-snug text-foreground line-clamp-2 group-hover:text-primary-ink transition-colors">
                {conversation.title}
              </h3>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground mb-1">
            {conversation.language && (
              <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary-ink px-2 py-0.5 rounded-md shrink-0">
                {conversation.language}
              </span>
            )}
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {conversation.messageCount} Messages
              </span>
              <span className="w-1 h-1 bg-border rounded-full" aria-hidden="true" />
              <span className="text-[11px]">{conversation.date}</span>
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
            {lastMessage}
          </p>
        </div>

        {/* Actions */}
        <div
          className="flex items-center gap-1 ml-2 relative z-30"
          onClick={(e) => e.stopPropagation()}
        >
          {isEditing ? (
            <>
              <button
                onClick={handleSaveRename}
                aria-label="Save session title"
                disabled={pending}
                className="size-11 shrink-0 rounded-lg inline-flex items-center justify-center bg-primary/10 text-primary-ink hover:bg-primary hover:text-white transition-colors"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                onClick={handleCancelRename}
                aria-label="Cancel rename"
                disabled={pending}
                className="size-11 shrink-0 rounded-lg inline-flex items-center justify-center hover:bg-destructive/10 hover:text-destructive text-muted-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label={`Actions for ${conversation.title}`}
                  className="size-11 shrink-0 rounded-full inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors focus-visible:outline-2 focus-visible:outline-ring"
                  onClick={(e) => e.stopPropagation()}
                  disabled={pending}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 [&_[role=menuitem]]:min-h-11">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditTitle(conversation.title);
                    setIsEditing(true);
                  }}
                  disabled={pending}
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  <span>Rename</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onTogglePin(e);
                  }}
                  disabled={pending}
                >
                  <Pin
                    className={cn(
                      'mr-2 h-4 w-4',
                      conversation.isPinned && 'fill-primary text-primary-ink'
                    )}
                  />
                  <span>{conversation.isPinned ? 'Unpin' : 'Pin'}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(e);
                  }}
                  disabled={pending}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  <span>Delete</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </div>
  );
};

export default SavedConversationsScreen;
