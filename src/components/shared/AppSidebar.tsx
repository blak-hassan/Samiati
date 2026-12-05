'use client';

import React, { memo, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isBetaSurfaceDeferred, isLocalChangaPreview } from '../../../config/betaScope';
import { isDemoMode } from '@/lib/appMode';
import { Screen, Conversation } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import SamiatiLogo from '@/components/SamiatiLogo';
import QuickFeedbackTrigger from '@/components/feedback/QuickFeedbackTrigger';
import {
  Plus,
  History,
  Flame,
  Compass,
  MessagesSquare,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Palette,
  UserRound,
  Settings2,
} from 'lucide-react';

const SIDEBAR_ITEM_CLASS =
  'group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground';

const PROFILE_MENU_TOP_ITEMS = [
  { href: '/dashboard/settings/account', label: 'Account', icon: UserRound },
  { href: '/dashboard/settings/appearance', label: 'Appearance', icon: Palette },
] as const;

const PROFILE_MENU_ALL_SETTINGS = {
  href: '/dashboard/settings/all',
  label: 'All settings',
  icon: Settings2,
} as const;

const SidebarItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  href?: string;
  onClick?: () => void;
  count?: number;
  description?: string;
  comingSoon?: boolean;
  current?: boolean;
}> = ({ icon, label, href, onClick, count, description, comingSoon, current }) => {
  const content = (
    <>
      <div className="text-muted-foreground group-hover:text-primary-ink transition-colors">
        {icon}
      </div>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-semibold">{label}</span>
        {description && (
          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      {comingSoon && (
        <span className="rounded-full border border-sidebar-border px-2 py-0.5 text-[10px]">
          Soon
        </span>
      )}
      {count !== undefined && count > 0 && (
        <Badge
          variant="default"
          className="bg-primary hover:bg-primary shadow-none h-5 min-w-[20px] px-1 justify-center font-bold text-[10px]"
        >
          {count}
        </Badge>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        onClick={onClick}
        aria-current={current ? 'page' : undefined}
        className={SIDEBAR_ITEM_CLASS}
      >
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={SIDEBAR_ITEM_CLASS}>
      {content}
    </button>
  );
};

interface SidebarContentProps {
  user?: {
    name?: string;
    handle?: string;
    avatar?: string;
    role?: string;
    isGuest?: boolean;
  };
  onNavigate: (screen: Screen) => void;
  onLinkSelect?: () => void;
  onNewSearch: () => void;
  notificationCounts?: {
    contributions?: number;
    moderation?: number;
  };
  conversations?: Conversation[];
  onChatSelect?: (id: string) => void;
  activeConversationId?: string;
  historyUnavailable?: boolean;
}

const SidebarContent: React.FC<SidebarContentProps> = ({
  user,
  onNavigate,
  onLinkSelect,
  onNewSearch,
  notificationCounts,
  conversations = [],
  onChatSelect,
  activeConversationId,
  historyUnavailable = false,
}) => {
  const [sessionsExpanded, setSessionsExpanded] = React.useState(false);
  const [profileExpanded, setProfileExpanded] = React.useState(false);
  const profileMenuId = React.useId();
  const pathname = usePathname();
  const isGuest = !user || Boolean(user.isGuest);
  const profileLabel =
    user?.handle?.trim() || user?.name?.trim() || (isGuest ? 'Guest' : 'Account');
  const profileInitial = (user?.name?.trim() || profileLabel.replace(/^@/, ''))
    .charAt(0)
    .toUpperCase();

  const recentConversations = conversations.slice(0, 5);

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-4 pt-5 pb-4">
        <div className="mb-5 flex items-center">
          <SamiatiLogo size={48} className="[&_span]:text-sidebar-foreground!" />
        </div>

        <Button onClick={onNewSearch} className="w-full">
          <Plus className="w-5 h-5" />
          <span>Kaanze</span>
        </Button>
      </div>

      <nav aria-label="Samiati navigation" className="flex-1 space-y-1 overflow-y-auto px-3">
        {historyUnavailable ? (
          <div className="px-3 py-3 text-muted-foreground">
            <p className="flex items-center gap-3 text-sm font-semibold">
              <History className="size-5" aria-hidden="true" />
              Sessions
            </p>
            <p className="mt-2 pl-8 text-xs leading-relaxed">
              Account history isn’t available in this preview.
            </p>
            <Link
              href="/waitlist"
              onClick={onLinkSelect}
              className="ml-8 inline-flex min-h-11 items-center text-xs font-semibold text-primary-ink hover:underline"
            >
              Register interest
            </Link>
          </div>
        ) : isGuest ? (
          <SidebarItem
            icon={<History className="w-5 h-5" />}
            label="Sessions"
            description="Sign in to save your chats"
            onClick={() => onNavigate(Screen.SIGN_IN)}
          />
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setSessionsExpanded(!sessionsExpanded)}
              aria-expanded={sessionsExpanded}
              className={SIDEBAR_ITEM_CLASS}
            >
              <div className="text-muted-foreground group-hover:text-primary-ink transition-colors">
                <History className="w-5 h-5" />
              </div>
              <span className="flex-1 text-left text-sm font-semibold">Sessions</span>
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
                      className="w-full min-h-11 flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted/50 transition-colors group aria-[current=page]:bg-sidebar-accent"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary-ink shrink-0" />
                      <span className="text-xs font-medium text-muted-foreground group-hover:text-foreground truncate">
                        {conv.title}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="text-xs leading-relaxed text-muted-foreground px-2 py-2">
                    Your saved conversations will appear here.
                  </p>
                )}
                <Link
                  href="/dashboard/saved-conversations"
                  onClick={onLinkSelect}
                  className="w-full min-h-11 flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted/50 transition-colors"
                >
                  <span className="text-xs font-bold text-primary-ink">View all sessions</span>
                </Link>
              </div>
            )}
          </div>
        )}
        {isGuest && !isDemoMode && !isLocalChangaPreview ? (
          <SidebarItem
            icon={<Flame className="w-5 h-5" />}
            label="Changa"
            description="Contribute to your language"
            comingSoon={!isDemoMode && isBetaSurfaceDeferred('changa')}
            onClick={() => onNavigate(Screen.SIGN_IN)}
          />
        ) : (
          <SidebarItem
            icon={<Flame className="w-5 h-5" />}
            label="Changa"
            description="Contribute to your language"
            comingSoon={!isDemoMode && isBetaSurfaceDeferred('changa')}
            href="/dashboard/changa"
            current={pathname === '/dashboard/changa'}
            count={isGuest ? undefined : notificationCounts?.contributions}
            onClick={onLinkSelect}
          />
        )}
        <SidebarItem
          icon={<Compass className="size-5" aria-hidden="true" />}
          label="Rada"
          description="Discover African stories"
          href="/dashboard/rada"
          current={pathname === '/dashboard/rada' || pathname === '/dashboard/discover'}
          onClick={onLinkSelect}
        />
        <SidebarItem
          icon={<MessagesSquare className="w-5 h-5" />}
          label="Mushenee"
          description="Community & conversations"
          comingSoon={!isDemoMode && isBetaSurfaceDeferred('social')}
          href="/dashboard/feed"
          current={pathname === '/dashboard/feed'}
          onClick={onLinkSelect}
        />

        {!isGuest && (user?.role === 'moderator' || user?.role === 'admin') && (
          <SidebarItem
            icon={<ShieldCheck className="w-5 h-5" />}
            label="Moderation"
            href="/dashboard/moderation-dashboard"
            count={notificationCounts?.moderation}
            onClick={onLinkSelect}
          />
        )}
      </nav>

      <div className="mt-auto border-t border-sidebar-border p-4">
        <div
          id={profileMenuId}
          aria-hidden={!profileExpanded}
          inert={!profileExpanded}
          className={`grid transition-[grid-template-rows] duration-200 ease-out ${
            profileExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="overflow-hidden">
            <ul className="space-y-0.5 pb-2">
              {PROFILE_MENU_TOP_ITEMS.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={() => {
                      setProfileExpanded(false);
                      onLinkSelect?.();
                    }}
                    className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </Link>
                </li>
              ))}
              <li>
                <QuickFeedbackTrigger
                  onSelect={() => {
                    setProfileExpanded(false);
                    onLinkSelect?.();
                  }}
                />
              </li>
              <li>
                <Link
                  href={PROFILE_MENU_ALL_SETTINGS.href}
                  onClick={() => {
                    setProfileExpanded(false);
                    onLinkSelect?.();
                  }}
                  className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                >
                  <PROFILE_MENU_ALL_SETTINGS.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{PROFILE_MENU_ALL_SETTINGS.label}</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setProfileExpanded((expanded) => !expanded)}
          aria-expanded={profileExpanded}
          aria-controls={profileMenuId}
          className={SIDEBAR_ITEM_CLASS}
        >
          <Avatar className="size-9 border border-sidebar-border" aria-hidden="true">
            <AvatarImage src={user?.avatar} alt="" className="object-cover" />
            <AvatarFallback className="text-sm font-semibold">{profileInitial}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-sidebar-foreground">
            {profileLabel}
          </span>
          <ChevronDown
            className={`size-4 shrink-0 transition-transform duration-200 ${
              profileExpanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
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
  historyUnavailable?: boolean;
}

const AppSidebarComponent: React.FC<AppSidebarProps> = ({
  open,
  onOpenChange,
  user,
  onNavigate,
  onNewSearch,
  notificationCounts,
  conversations = [],
  onChatSelect,
  activeConversationId,
  historyUnavailable,
}) => {
  const closeDrawer = useCallback(() => onOpenChange(false), [onOpenChange]);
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
              Start a chat or open Rada, Changa, and your account.
            </SheetDescription>
          </SheetHeader>
          <SidebarContent
            historyUnavailable={historyUnavailable}
            user={user}
            onNavigate={(screen) => {
              onOpenChange(false);
              onNavigate(screen);
            }}
            onLinkSelect={closeDrawer}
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
          historyUnavailable={historyUnavailable}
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

export const AppSidebar = memo(AppSidebarComponent);
