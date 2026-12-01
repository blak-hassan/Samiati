'use client';

import React from 'react';
import { isBetaSurfaceDeferred, isLocalChangaPreview } from '../../../config/betaScope';
import { isLocalChangaPilotUi } from '@/lib/changaPilotUi';
import { Screen } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  Plus,
  History,
  Flame,
  MessagesSquare,
  ShieldCheck,
  Settings,
  ChevronDown,
  ChevronRight,
  Compass,
  MessageSquare,
} from 'lucide-react';
import { Conversation } from '@/types';

const SidebarItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  count?: number;
}> = ({ icon, label, onClick, count }) => (
  <button
    onClick={onClick}
    className="w-full h-11 flex items-center gap-3.5 px-3 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-muted-foreground hover:text-foreground transition-all group"
  >
    <div className="text-muted-foreground group-hover:text-primary transition-colors">{icon}</div>
    <span className="font-bold text-sm tracking-tight flex-1 text-left">{label}</span>
    {count !== undefined && count > 0 && (
      <Badge
        variant="default"
        className="bg-primary hover:bg-primary shadow-none h-5 min-w-[20px] px-1 justify-center font-bold text-[10px]"
      >
        {count}
      </Badge>
    )}
  </button>
);

interface SidebarContentProps {
  user?: {
    name?: string;
    handle?: string;
    avatar?: string;
    role?: string;
    isGuest?: boolean;
  };
  onNavigate: (screen: Screen) => void;
  onNewSearch: () => void;
  notificationCounts?: {
    contributions?: number;
    moderation?: number;
  };
  conversations?: Conversation[];
  onChatSelect?: (id: string) => void;
  activeConversationId?: string;
}

const SidebarContent: React.FC<SidebarContentProps> = ({
  user,
  onNavigate,
  onNewSearch,
  notificationCounts,
  conversations = [],
  onChatSelect,
  activeConversationId,
}) => {
  const [sessionsExpanded, setSessionsExpanded] = React.useState(false);
  const userName = user?.name || 'Guest';
  const userAvatar = user?.avatar || '';
  const isGuest = !user || Boolean(user.isGuest);

  const recentConversations = conversations.slice(0, 5);

  return (
    <div className="flex flex-col h-full bg-sidebar font-display">
      <div className="p-6">
        <div className="text-left mb-8">
          <button
            type="button"
            className="flex w-full items-center gap-4 text-left"
            onClick={() => onNavigate(Screen.SETTINGS)}
            aria-label={`Settings for ${userName}`}
          >
            <Avatar className="w-12 h-12 border-2 border-primary/20 hover:border-primary transition-colors">
              <AvatarImage src={userAvatar} />
              <AvatarFallback className="bg-orange-600 text-white text-2xl">
                {userName[0]}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-0.5">
              <p className="text-lg font-bold tracking-tight">{userName}</p>
            </div>
          </button>
        </div>

        <Button
          onClick={onNewSearch}
          className="w-full h-12 rounded-xl gap-2 font-bold shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95"
        >
          <Plus className="w-5 h-5" />
          Kaanze
        </Button>
      </div>

      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        <SidebarItem
          icon={<Compass className="w-5 h-5" />}
          label="Rada..."
          onClick={() => onNavigate(Screen.DISCOVER)}
        />
        {isLocalChangaPreview && (
          <SidebarItem
            icon={<Flame className="w-5 h-5" />}
            label="Changa preview"
            onClick={() => onNavigate(Screen.CHANGA)}
          />
        )}
        {isGuest ? (
          <>
            <SidebarItem
              icon={<History className="w-5 h-5" />}
              label="Sign in to save"
              onClick={() => onNavigate(Screen.SIGN_IN)}
            />
            {!isLocalChangaPreview && (
              <SidebarItem
                icon={<Flame className="w-5 h-5" />}
                label="Sign in to contribute"
                onClick={() => onNavigate(Screen.SIGN_IN)}
              />
            )}
            <SidebarItem
              icon={<MessagesSquare className="w-5 h-5" />}
              label="Sign in to message"
              onClick={() => onNavigate(Screen.SIGN_IN)}
            />
          </>
        ) : (
          <>
            <div>
              <button
                onClick={() => setSessionsExpanded(!sessionsExpanded)}
                aria-expanded={sessionsExpanded}
                className="w-full h-11 flex items-center gap-3.5 px-3 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-muted-foreground hover:text-foreground transition-all group"
              >
                <div className="text-muted-foreground group-hover:text-primary transition-colors">
                  <History className="w-5 h-5" />
                </div>
                <span className="font-bold text-sm tracking-tight flex-1 text-left">Sessions</span>
                {conversations.length > 0 && (
                  <span className="text-[10px] font-bold text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded">
                    {conversations.length}
                  </span>
                )}
                <div className="text-muted-foreground transition-transform duration-200">
                  {sessionsExpanded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </div>
              </button>

              {sessionsExpanded && (
                <div className="ml-4 mt-1 space-y-1 border-l-2 border-border pl-3">
                  {recentConversations.length > 0 ? (
                    recentConversations.map((conv) => (
                      <button
                        key={conv.id}
                        aria-current={conv.id === activeConversationId ? 'page' : undefined}
                        onClick={() => {
                          if (onChatSelect) onChatSelect(conv.id);
                          else onNavigate(Screen.SAVED_CONVERSATIONS);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted/50 transition-colors group"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary shrink-0" />
                        <span className="text-xs font-medium text-muted-foreground group-hover:text-foreground truncate">
                          {conv.title}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground px-2 py-1">No sessions yet</p>
                  )}
                  <button
                    onClick={() => onNavigate(Screen.SAVED_CONVERSATIONS)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted/50 transition-colors"
                  >
                    <span className="text-xs font-bold text-primary">View all sessions</span>
                  </button>
                </div>
              )}
            </div>
            {!isLocalChangaPreview && (
              <SidebarItem
                icon={<Flame className="w-5 h-5" />}
                label={
                  isBetaSurfaceDeferred('changa') && !isLocalChangaPilotUi
                    ? 'Changa · coming soon'
                    : 'Changa'
                }
                count={notificationCounts?.contributions}
                onClick={() => onNavigate(Screen.CHANGA)}
              />
            )}
            <SidebarItem
              icon={<MessagesSquare className="w-5 h-5" />}
              label="Messages · coming soon"
              onClick={() => onNavigate(Screen.MESSAGES)}
            />
          </>
        )}

        {!isGuest && (user?.role === 'moderator' || user?.role === 'admin') && (
          <SidebarItem
            icon={<ShieldCheck className="w-5 h-5" />}
            label="Moderation"
            count={notificationCounts?.moderation}
            onClick={() => onNavigate(Screen.MODERATION_DASHBOARD)}
          />
        )}
      </nav>

      <div className="p-4 mt-auto">
        <SidebarItem
          icon={<Settings className="w-5 h-5" />}
          label="Settings"
          onClick={() => onNavigate(Screen.SETTINGS)}
        />
      </div>
    </div>
  );
};

interface AppSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: SidebarContentProps['user'];
  onNavigate: (screen: Screen) => void;
  onNewSearch: () => void;
  notificationCounts?: SidebarContentProps['notificationCounts'];
  conversations?: Conversation[];
  onChatSelect?: (id: string) => void;
  activeConversationId?: string;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  open,
  onOpenChange,
  user,
  onNavigate,
  onNewSearch,
  notificationCounts,
  conversations = [],
  onChatSelect,
  activeConversationId,
}) => {
  return (
    <>
      {/* Mobile: Sheet drawer */}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="left"
          className="w-[280px] sm:w-[300px] p-0 border-r border-border bg-background lg:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Samiati navigation</SheetTitle>
            <SheetDescription>
              Start a chat or open saved sessions. Community features are coming soon.
            </SheetDescription>
          </SheetHeader>
          <SidebarContent
            user={user}
            onNavigate={(screen) => {
              onOpenChange(false);
              onNavigate(screen);
            }}
            onNewSearch={() => {
              onOpenChange(false);
              onNewSearch();
            }}
            notificationCounts={notificationCounts}
            conversations={conversations}
            onChatSelect={
              onChatSelect
                ? (id) => {
                    onOpenChange(false);
                    onChatSelect(id);
                  }
                : undefined
            }
            activeConversationId={activeConversationId}
          />
        </SheetContent>
      </Sheet>

      {/* Desktop: Persistent sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:min-w-[260px] lg:h-full border-r border-border bg-background">
        <SidebarContent
          user={user}
          onNavigate={onNavigate}
          onNewSearch={onNewSearch}
          notificationCounts={notificationCounts}
          conversations={conversations}
          onChatSelect={onChatSelect}
          activeConversationId={activeConversationId}
        />
      </aside>
    </>
  );
};
