'use client';

import React from 'react';
import { isLocalChangaPreview } from '../../../config/betaScope';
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
import SamiatiLogo from '@/components/SamiatiLogo';
import {
  Plus,
  History,
  Flame,
  MessagesSquare,
  ShieldCheck,
  Settings,
  ChevronDown,
  ChevronRight,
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
    type="button"
    onClick={onClick}
    className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
  >
    <div className="text-muted-foreground group-hover:text-primary-ink transition-colors">
      {icon}
    </div>
    <span className="flex-1 text-left text-sm font-semibold">{label}</span>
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
  const isGuest = !user || Boolean(user.isGuest);

  const recentConversations = conversations.slice(0, 5);

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-4 pt-5 pb-4">
        <div className="mb-5 flex items-center">
          <SamiatiLogo size={48} className="[&_span]:text-sidebar-foreground!" />
        </div>

        <Button onClick={onNewSearch} className="w-full">
          <Plus className="w-5 h-5" />
          Kaanze
        </Button>
      </div>

      <nav aria-label="Samiati navigation" className="flex-1 space-y-1 overflow-y-auto px-3">
        {isGuest ? (
          <SidebarItem
            icon={<History className="w-5 h-5" />}
            label="Session"
            onClick={() => onNavigate(Screen.SIGN_IN)}
          />
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setSessionsExpanded(!sessionsExpanded)}
              aria-expanded={sessionsExpanded}
              className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <div className="text-muted-foreground group-hover:text-primary-ink transition-colors">
                <History className="w-5 h-5" />
              </div>
              <span className="flex-1 text-left text-sm font-semibold">Session</span>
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
                      <MessageSquare className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary-ink shrink-0" />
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
                  <span className="text-xs font-bold text-primary-ink">View all sessions</span>
                </button>
              </div>
            )}
          </div>
        )}
        <SidebarItem
          icon={<Flame className="w-5 h-5" />}
          label="Changa"
          count={isGuest ? undefined : notificationCounts?.contributions}
          onClick={() =>
            onNavigate(isGuest && !isLocalChangaPreview ? Screen.SIGN_IN : Screen.CHANGA)
          }
        />
        <SidebarItem
          icon={<MessagesSquare className="w-5 h-5" />}
          label="Mushenee"
          onClick={() => onNavigate(Screen.MESSAGES)}
        />

        {!isGuest && (user?.role === 'moderator' || user?.role === 'admin') && (
          <SidebarItem
            icon={<ShieldCheck className="w-5 h-5" />}
            label="Moderation"
            count={notificationCounts?.moderation}
            onClick={() => onNavigate(Screen.MODERATION_DASHBOARD)}
          />
        )}
      </nav>

      <div className="mt-auto border-t border-sidebar-border p-4">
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
          className="w-[280px] border-r border-sidebar-border bg-sidebar p-0 sm:w-[300px] lg:hidden"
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
      <aside className="hidden border-r border-sidebar-border bg-sidebar lg:flex lg:h-full lg:w-[260px] lg:min-w-[260px] lg:flex-col">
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
