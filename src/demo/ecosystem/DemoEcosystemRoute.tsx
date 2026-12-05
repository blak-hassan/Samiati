'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Heart, Bell, Check, Plus, Phone, Video, ChevronRight, Users } from 'lucide-react';
import { DASHBOARD_ROUTE_POLICY } from '@/lib/betaRoutes';
import { useUser } from '@/app/MockProviders';
import { useAccountSettings } from '@/hooks/useAccountSettings';
import { useNavigation } from '@/hooks/useNavigation';
import { useDemoBilling } from '@/demo/billing';
import { Screen } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import SettingsAppearanceScreen from '@/components/screens/SettingsAppearanceScreen';
import SettingsAccountScreen from '@/components/screens/SettingsAccountScreen';
import SettingsNotificationsScreen from '@/components/screens/SettingsNotificationsScreen';
import SettingsPrivacyScreen from '@/components/screens/SettingsPrivacyScreen';
import SettingsDataScreen from '@/components/screens/SettingsDataScreen';
import SettingsHelpScreen from '@/components/screens/SettingsHelpScreen';
import SettingsBlockedScreen from '@/components/screens/SettingsBlockedScreen';
import SettingsMutedScreen from '@/components/screens/SettingsMutedScreen';
import ManageLanguagesPage from '@/app/dashboard/settings/languages/page';
import { ChangaSectionNav } from '@/components/changa/ChangaSectionNav';
import { CHANGA_FORMAT_LABELS } from '../../../convex/changa/recordingFormats';
import { DemoChangaContribution } from './DemoChangaContribution';
import {
  WorkspaceHeading,
  WorkspaceShell,
  WorkspaceTopLinks,
} from '@/components/shared/WorkspaceShell';
import { NATIVE_DEMO_DASHBOARD_PATHS } from '../routes';
import {
  DemoAddChallengeView,
  DemoChallengeDetailsView,
  DemoChallengesList,
} from './DemoChallengesViews';
import {
  DemoAuditLog,
  DemoLanguageMenu,
  DemoModerationTriage,
  DemoReviewCard,
  DemoReviewSessionHeader,
} from './DemoReviewViews';
import {
  useDemoEcosystem,
  updateDemoEcosystem,
  demoId,
  likeDemoPost,
  sendDemoMessage,
  type DemoEcosystem,
} from './store';

export const DEMO_ECOSYSTEM_PATHS = Object.keys(DASHBOARD_ROUTE_POLICY).filter(
  (path) => !NATIVE_DEMO_DASHBOARD_PATHS.some((native) => native === path)
);
const languages = ['Kiswahili', 'English', 'Kikuyu', 'Dholuo'];
type Field = {
  name: string;
  label: string;
  value?: string;
  options?: readonly string[];
  long?: boolean;
};

function DemoForm({
  fields,
  submit,
  onSubmit,
}: {
  fields: Field[];
  submit: string;
  onSubmit: (values: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.name, field.value ?? field.options?.[0] ?? '']))
  );
  return (
    <form
      className="space-y-4 rounded-2xl border border-border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(values);
      }}
    >
      {fields.map((field) => (
        <label key={field.name} className="block space-y-2 text-sm font-medium">
          <span>{field.label}</span>
          {field.options ? (
            <select
              aria-label={field.label}
              className="min-h-11 w-full rounded-xl border border-border bg-background px-3"
              value={values[field.name]}
              onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
            >
              {field.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          ) : field.long ? (
            <textarea
              rows={5}
              required
              maxLength={2000}
              className="w-full rounded-xl border border-border bg-background p-3 text-base"
              value={values[field.name]}
              onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
            />
          ) : (
            <Input
              required
              maxLength={120}
              value={values[field.name]}
              onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
            />
          )}
        </label>
      ))}
      <Button type="submit" className="min-h-11">
        {submit}
      </Button>
      <p className="text-xs text-muted-foreground">This saves sample data in this browser only.</p>
    </form>
  );
}
const navGroups: Record<string, string[]> = {
  '/dashboard/feed': ['/dashboard/post-thread'],
  '/dashboard/communities': ['/dashboard/group-view', '/dashboard/new-community'],
  '/dashboard/messages': [
    '/dashboard/direct-message',
    '/dashboard/new-contact',
    '/dashboard/new-group',
    '/dashboard/contact-info',
  ],
  '/dashboard/changa': [
    '/dashboard/contributions',
    '/dashboard/add-contribution',
    '/dashboard/changa-activity',
    '/dashboard/changa-campaigns',
    '/dashboard/changa-admin',
    '/dashboard/changa-validate',
  ],
  '/dashboard/validate': [
    '/dashboard/review-entry',
    '/dashboard/curation',
    '/dashboard/manage-entries',
    '/dashboard/moderation-dashboard',
    '/dashboard/moderation-log',
  ],
  '/dashboard/profile': [
    '/dashboard/edit-profile',
    '/dashboard/all-achievements',
    '/dashboard/analytics',
  ],
};

const musheneeDestinations = [
  ['Feed', '/dashboard/feed'],
  ['Communities', '/dashboard/communities'],
  ['Messages', '/dashboard/messages'],
  ['Notifications', '/dashboard/notifications'],
] as const;
const profileDestinations = [
  ['Profile', '/dashboard/profile'],
  ['Settings', '/dashboard/settings/all'],
] as const;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function DemoNav({ pathname }: { pathname: string }) {
  const isActive = (href: string) =>
    pathname === href || (navGroups[href]?.some((path) => pathname.startsWith(path)) ?? false);

  const isChanga =
    pathname.startsWith('/dashboard/changa') ||
    pathname.startsWith('/dashboard/validate') ||
    pathname.startsWith('/dashboard/challenges') ||
    pathname.startsWith('/dashboard/challenge-') ||
    pathname.startsWith('/dashboard/add-challenge') ||
    pathname.startsWith('/dashboard/suggest-challenge') ||
    pathname.startsWith('/dashboard/submit-entry') ||
    pathname === '/dashboard/maktaba' ||
    pathname.startsWith('/dashboard/contributions') ||
    pathname.startsWith('/dashboard/add-contribution') ||
    pathname.startsWith('/dashboard/review-entry') ||
    pathname.startsWith('/dashboard/curation') ||
    pathname.startsWith('/dashboard/manage-entries') ||
    pathname.startsWith('/dashboard/moderation');
  const isProfile =
    pathname.startsWith('/dashboard/profile') ||
    pathname.startsWith('/dashboard/edit-profile') ||
    pathname.startsWith('/dashboard/all-achievements') ||
    pathname.startsWith('/dashboard/analytics') ||
    pathname.startsWith('/dashboard/guest-profile');

  if (isChanga) return <ChangaSectionNav pathname={pathname} />;

  const tabs = isProfile ? profileDestinations : musheneeDestinations;

  return (
    <nav
      aria-label="Workspace sections"
      className="flex items-center gap-1 overflow-x-auto border-b border-border/70 pb-2 [scrollbar-width:none]"
    >
      {tabs.map(([label, href]) => {
        const active = isActive(href);
        return (
          <Link
            className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-3.5 sm:text-sm ${
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            }`}
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
function DemoCard({
  title,
  children,
  href,
}: {
  title: string;
  children?: ReactNode;
  href?: string;
}) {
  return (
    <Card className="gap-3 p-5">
      <h2 className="font-display text-lg font-semibold">
        {href ? (
          <Link className="hover:underline" href={href}>
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>
      {children}
    </Card>
  );
}

export function DemoEcosystemRoute({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  if (!DEMO_ECOSYSTEM_PATHS.includes(pathname)) return children;
  return <DemoPage key={pathname} pathname={pathname} />;
}

function DemoPage({ pathname }: { pathname: string }) {
  const state = useDemoEcosystem();
  const { demoProfile, user } = useUser();
  const { navigate } = useNavigation();
  const { notificationPreferences, privacy, setNotificationPreference, setPrivacyPreference } =
    useAccountSettings();
  const demoBilling = useDemoBilling();
  const params = useSearchParams();
  const slug = pathname.replace('/dashboard/', '').replace(/^settings-/, 'settings/');
  const [notice, setNotice] = useState('');
  const [text, setText] = useState('');
  const [reviewFilter, setReviewFilter] = useState<
    'pending' | 'all' | 'Approved' | 'Needs Revision' | 'Rejected'
  >('pending');
  const [reviewLanguage, setReviewLanguage] = useState('all');
  const [callActive, setCallActive] = useState(false);
  const title = slug
    .split('/')
    .at(-1)!
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
  const saved = (message: string) => setNotice(`${message} Saved locally for demo testing.`);
  const change = (callback: (data: DemoEcosystem) => void, message: string) => {
    updateDemoEcosystem(callback);
    saved(message);
  };
  const submission =
    state.contributions.find((item) => item.id === params.get('id')) ?? state.contributions[0];
  const post =
    state.posts.find((item) => item.id === (params.get('id') ?? params.get('postId'))) ??
    state.posts[0];
  const community = state.communities.find((item) => item.id === params.get('community'));
  const explicitThreadId = params.get('chatId') ?? params.get('id');
  const thread = community
    ? state.threads.find((item) => item.communityId === community.id)
    : (state.threads.find((item) => item.id === explicitThreadId) ??
      state.threads[slug === 'group-view' ? 2 : 0]);
  useEffect(() => {
    if (
      (slug !== 'direct-message' && slug !== 'group-view') ||
      community ||
      !thread ||
      thread.unread === 0
    )
      return;
    updateDemoEcosystem((data) => {
      const row = data.threads.find((item) => item.id === thread.id);
      if (row) row.unread = 0;
    });
  }, [slug, thread, community]);
  const challenge =
    state.challenges.find((item) => item.id === params.get('id')) ?? state.challenges[0];
  const noticeNode = notice && (
    <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm">
      {notice}
    </p>
  );

  if (slug === 'settings/appearance') return <SettingsAppearanceScreen />;
  if (slug === 'settings/languages' || slug === 'manage-languages') return <ManageLanguagesPage />;
  if (slug === 'settings/notifications')
    return (
      <SettingsNotificationsScreen
        notificationPreferences={notificationPreferences}
        onChange={setNotificationPreference}
      />
    );
  if (slug === 'settings/privacy')
    return <SettingsPrivacyScreen privacy={privacy} onChange={setPrivacyPreference} />;
  if (slug === 'settings/blocked') return <SettingsBlockedScreen />;
  if (slug === 'settings/muted') return <SettingsMutedScreen />;
  if (slug === 'settings/help') return <SettingsHelpScreen />;
  if (slug === 'settings/data')
    return (
      <SettingsDataScreen
        exportIdentity="demo-account"
        exportReady
        exportAccountData={async () => ({ demo: true, ...state })}
        onManageAccount={() => navigate(Screen.SETTINGS_ACCOUNT)}
      />
    );
  if (slug === 'settings/account')
    return (
      <SettingsAccountScreen
        user={{
          name: demoProfile.name || user?.fullName || 'Amina Njeri',
          handle: '@amina',
          avatar: demoProfile.avatar || '',
          isGuest: false,
        }}
        email={user?.primaryEmailAddress?.emailAddress ?? 'amina@example.test'}
        twoFactorEnabled={false}
        onManageAccount={() =>
          setNotice(
            'Identity controls (email, 2FA, active sessions) are managed by Clerk in live mode.'
          )
        }
        onChangePassword={() => navigate(Screen.CHANGE_PASSWORD)}
        planLabel={`${demoBilling.plan} (demo)`}
        plansHref="/pricing?from=account"
        billingHref="/settings/billing?from=account"
        notice={notice || null}
      />
    );

  let content: ReactNode;
  let heading = title;
  if (slug === 'profile' || slug === 'guest-profile') {
    heading = slug === 'guest-profile' ? 'Incognito profile preview' : demoProfile.name;
    content = (
      <>
        <Card className="gap-4 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-lg font-semibold text-primary-ink">
              {initials(slug === 'guest-profile' ? 'Guest' : demoProfile.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold">
                {slug === 'guest-profile' ? 'Guest view' : '@amina'}
              </p>
              <p className="text-sm text-muted-foreground">
                {demoProfile.location} · {demoProfile.culturalBackground}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link href="/dashboard/edit-profile">Edit profile</Link>
              </Button>
              <Button variant="outline" asChild className="min-h-11">
                <Link href="/dashboard/settings/languages">Languages</Link>
              </Button>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {slug === 'guest-profile'
              ? 'This is a simulated guest view. Your real browser session is not hidden or changed.'
              : demoProfile.bio}
          </p>
        </Card>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {[
            ['Contributions', state.contributions.length],
            ['Posts', state.posts.filter((row) => row.author === demoProfile.name).length + 2],
            ['Streak', '4 days'],
          ].map(([label, value]) => (
            <Card className="gap-1.5 p-3.5 sm:p-5" key={label}>
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <p className="font-editorial text-2xl sm:text-3xl">{value}</p>
            </Card>
          ))}
        </div>
        <DemoCard title="Recent activity">
          {state.contributions.slice(0, 3).map((entry) => {
            const statusClass =
              entry.status === 'Approved'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                : entry.status === 'Under Review'
                  ? 'bg-amber-500/15 text-amber-200 border border-amber-500/25'
                  : entry.status === 'Needs Revision' || entry.status === 'Rejected'
                    ? 'bg-destructive/15 text-destructive border border-destructive/25'
                    : 'bg-secondary text-secondary-foreground';
            return (
              <Link
                key={entry.id}
                href={`/dashboard/review-entry?id=${entry.id}`}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-border/70 py-2.5 text-sm hover:text-primary-ink transition-colors"
              >
                <span className="font-medium">{entry.title}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass}`}>
                  {entry.status}
                </span>
              </Link>
            );
          })}
        </DemoCard>
      </>
    );
  } else if (slug === 'post-thread' || slug === 'comments') {
    heading = 'Community conversation';
    content = (
      <>
        <DemoCard title={post.author}>
          <p className="text-sm leading-relaxed">{post.text}</p>
          <Button variant="outline" aria-pressed={post.liked} onClick={() => likeDemoPost(post.id)}>
            <Heart className="size-4" />
            {post.likes} likes
          </Button>
        </DemoCard>
        <DemoCard title="Sample replies">
          {post.comments.map((comment, index) => (
            <p className="border-t border-border pt-3 text-sm leading-relaxed" key={index}>
              {comment}
            </p>
          ))}
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (text.trim()) {
                change(
                  (data) =>
                    data.posts
                      .find((row) => row.id === post.id)!
                      .comments.push(`${demoProfile.name}: ${text.trim()}`),
                  'Reply posted.'
                );
                setText('');
              }
            }}
          >
            <label className="block text-sm">
              Your demo reply
              <Input
                value={text}
                onChange={(event) => setText(event.target.value)}
                required
                maxLength={1000}
                className="mt-2"
              />
            </label>
            <Button type="submit">Post local reply</Button>
          </form>
        </DemoCard>
      </>
    );
  } else if (slug === 'communities') {
    content = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button asChild className="min-h-11">
            <Link href="/dashboard/new-community">
              <Plus className="size-4" />
              Create community
            </Link>
          </Button>
        </div>
        {state.communities.map((item) => (
          <Card key={item.id} className="gap-4 p-5">
            <div className="flex items-start gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary-ink">
                <Users className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold">
                    <Link
                      className="hover:text-primary-ink hover:underline"
                      href={`/dashboard/group-view?community=${item.id}`}
                    >
                      {item.name}
                    </Link>
                  </h2>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                    {item.members} members
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
              <Button variant="ghost" size="sm" asChild className="min-h-11 px-3">
                <Link href={`/dashboard/group-view?community=${item.id}`}>
                  Open community
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
              <Button
                size="sm"
                className="min-h-11 px-4"
                variant={item.joined ? 'outline' : 'default'}
                aria-pressed={item.joined}
                onClick={() =>
                  change((data) => {
                    const row = data.communities.find((row) => row.id === item.id)!;
                    row.joined = !row.joined;
                    row.members += row.joined ? 1 : -1;
                  }, 'Community membership updated.')
                }
              >
                {item.joined ? 'Joined' : 'Join community'}
              </Button>
            </div>
          </Card>
        ))}
      </>
    );
  } else if (slug === 'messages' || slug === 'dm-list') {
    heading = 'Messages';
    content = (
      <>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href="/dashboard/new-contact">
              <Plus className="size-4" />
              New contact
            </Link>
          </Button>
          <Button variant="outline" asChild className="min-h-11">
            <Link href="/dashboard/new-group">New group</Link>
          </Button>
        </div>
        <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card">
          {state.threads.map((item) => (
            <Link
              key={item.id}
              href={`/dashboard/${item.group ? 'group-view' : 'direct-message'}?chatId=${item.id}`}
              className="flex min-h-16 items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
            >
              <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-semibold text-primary-ink">
                {initials(item.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate font-display text-base font-semibold">{item.name}</h2>
                  {item.unread > 0 ? (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                      {item.unread}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Read</span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted-foreground">
                  {item.messages.at(-1)?.text}
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </>
    );
  } else if (slug === 'direct-message' || slug === 'group-view') {
    heading = community ? community.name : (thread?.name ?? 'Conversation');
    content = (
      <>
        {community && (
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">{community.name}</h2>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                {community.members} members
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{community.description}</p>
            <Button
              variant={community.joined ? 'outline' : 'default'}
              aria-pressed={community.joined}
              className="min-h-11 self-start"
              onClick={() =>
                change((data) => {
                  const row = data.communities.find((item) => item.id === community.id);
                  if (row) {
                    row.joined = !row.joined;
                    row.members += row.joined ? 1 : -1;
                  }
                }, 'Community membership updated.')
              }
            >
              {community.joined ? 'Leave community' : 'Join community'}
            </Button>
          </div>
        )}
        {!community && (
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/contact-info">Contact details</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/voice-call">
                <Phone className="size-4" />
                Voice call preview
              </Link>
            </Button>
          </div>
        )}
        {thread ? (
          <DemoCard title="Conversation">
            <div className="space-y-3">
              {thread.messages.map((message) => (
                <p
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${message.mine ? 'ml-auto bg-primary/10' : 'bg-muted/40'}`}
                  key={message.id}
                >
                  {message.text}
                </p>
              ))}
            </div>
            <form
              className="space-y-3 border-t border-border pt-4"
              onSubmit={(event) => {
                event.preventDefault();
                sendDemoMessage(thread.id, text);
                setText('');
                saved('Message added locally.');
              }}
            >
              <label className="block text-sm">
                Message {thread.name}
                <Input
                  className="mt-2"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  required
                  maxLength={2000}
                />
              </label>
              <Button type="submit" className="min-h-11">
                Send message
              </Button>
            </form>
          </DemoCard>
        ) : (
          <DemoCard title={`Start ${community?.name ?? 'this community'} conversation`}>
            <p className="text-sm text-muted-foreground">
              No messages in {community?.name ?? 'this community'} yet. Post the first note to open
              its local thread.
            </p>
            <form
              className="space-y-3 border-t border-border pt-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!community) return;
                const newThreadId = demoId('group');
                change((data) => {
                  data.threads.unshift({
                    id: newThreadId,
                    name: community.name,
                    group: true,
                    communityId: community.id,
                    unread: 0,
                    messages: [{ id: demoId('msg'), mine: true, text: text.trim() }],
                  });
                }, `Started conversation in ${community.name}.`);
                setText('');
              }}
            >
              <label className="block text-sm">
                First message
                <Input
                  className="mt-2"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  required
                  maxLength={2000}
                />
              </label>
              <Button type="submit" className="min-h-11">
                Start conversation
              </Button>
            </form>
          </DemoCard>
        )}
      </>
    );
  } else if (slug === 'notifications') {
    content = (
      <>
        <Button
          variant="outline"
          onClick={() =>
            change((data) => {
              data.notifications.forEach((row) => {
                row.read = true;
              });
            }, 'All notifications marked read.')
          }
        >
          <Bell />
          Mark all read
        </Button>
        {state.notifications.map((item) => (
          <DemoCard key={item.id} title={item.title} href={item.href}>
            <p className="text-sm text-muted-foreground">{item.text}</p>
            <Button
              variant="ghost"
              onClick={() =>
                change((data) => {
                  data.notifications.find((row) => row.id === item.id)!.read = !item.read;
                }, 'Notification updated.')
              }
            >
              {item.read ? 'Mark unread' : 'Mark read'}
            </Button>
          </DemoCard>
        ))}
      </>
    );
  } else if (slug === 'changa-campaigns' || slug === 'challenges') {
    heading = 'Challenges';
    content = (
      <DemoChallengesList
        challenges={state.challenges}
        contributions={state.contributions}
        onChange={change}
      />
    );
  } else if (slug === 'add-challenge' || slug === 'suggest-challenge') {
    heading = slug === 'suggest-challenge' ? 'Propose a challenge' : 'Add a challenge';
    content = (
      <DemoAddChallengeView
        challenges={state.challenges}
        creatorName={demoProfile.name}
        onChange={change}
      />
    );
  } else if (slug === 'moderation-log') {
    heading = 'Moderation audit log';
    content = <DemoAuditLog entries={state.auditLog} />;
  } else if (slug === 'moderation-dashboard') {
    heading = 'Moderator triage (demo)';
    content = (
      <DemoModerationTriage
        contributions={state.contributions}
        profileName={demoProfile.name || 'Amina Njeri'}
        onChange={change}
      />
    );
  } else if (slug === 'add-contribution') {
    const entryId = params.get('entry');
    const entry = state.contributions.find((item) => item.id === entryId);
    heading = 'Add Contribution';
    content =
      entryId && !entry ? (
        <Card className="gap-3 p-5">
          <p>This demo contribution is unavailable.</p>
          <Link href="/dashboard/changa-activity">View my activity</Link>
        </Card>
      ) : (
        <DemoChangaContribution
          key={entryId ?? 'new'}
          entry={entry}
          profileName={demoProfile.name}
          onSave={(item) =>
            change(
              (data) => {
                const index = data.contributions.findIndex((candidate) => candidate.id === item.id);
                if (index >= 0) data.contributions[index] = item;
                else data.contributions.unshift(item);
              },
              item.status === 'Under Review'
                ? 'Your sample is awaiting review.'
                : 'Your draft was saved.'
            )
          }
        />
      );
  } else if (
    [
      'changa',
      'contributions',
      'changa-activity',
      'curation',
      'manage-entries',
      'validate',
      'changa-validate',
      'changa-admin',
    ].includes(slug)
  ) {
    const review = /validate|review|curation|manage-entries|moderation/.test(slug);
    const isActivity = slug === 'changa-activity';
    const isAdmin = slug === 'changa-admin';
    heading = review
      ? 'Review workspace'
      : isActivity
        ? 'Your Changa activity'
        : isAdmin
          ? 'Changa administration (demo)'
          : 'Changa';
    const approvedCount = state.contributions.filter((item) => item.status === 'Approved').length;
    const pendingCount = state.contributions.filter(
      (item) => item.status === 'Under Review' || item.status === 'Needs Revision'
    ).length;
    const rejectedCount = state.contributions.filter((item) => item.status === 'Rejected').length;
    const nextEntry =
      state.contributions.find((item) => item.status === 'Needs Revision') ??
      state.contributions.find((item) => item.status === 'Draft');
    const visibleContributions = review
      ? state.contributions.filter((item) => {
          if (reviewLanguage !== 'all' && item.language !== reviewLanguage) return false;
          if (reviewFilter === 'all') return true;
          if (reviewFilter === 'pending')
            return item.status === 'Under Review' || item.status === 'Needs Revision';
          return item.status === reviewFilter;
        })
      : state.contributions;
    content = (
      <>
        {!review && (
          <div className="flex flex-wrap gap-2">
            <Button asChild className="min-h-11">
              <Link
                href={
                  nextEntry && !isActivity && !isAdmin
                    ? `/dashboard/add-contribution?entry=${nextEntry.id}`
                    : '/dashboard/add-contribution'
                }
              >
                <Plus className="size-4" />
                {nextEntry && !isActivity && !isAdmin
                  ? nextEntry.status === 'Needs Revision'
                    ? 'Make requested fix'
                    : 'Resume draft'
                  : 'Start a task'}
              </Link>
            </Button>
            {!isActivity && (
              <Button variant="outline" asChild className="min-h-11">
                <Link href="/dashboard/changa-activity">My activity</Link>
              </Button>
            )}
            {nextEntry && !isActivity && !isAdmin && (
              <Link
                href="/dashboard/add-contribution"
                className="inline-flex min-h-11 items-center px-2 text-sm underline"
              >
                Start another task
              </Link>
            )}
          </div>
        )}
        <Card className="gap-2 border-primary/20 bg-primary/5 p-5">
          <h2 className="font-display text-base font-semibold">
            {review
              ? 'Practice a respectful review'
              : isActivity
                ? `${state.contributions.length} sample contributions (${approvedCount} approved, ${pendingCount} in review)`
                : isAdmin
                  ? `Workspace overview · ${state.contributions.length} contributions · ${state.challenges.length} campaigns`
                  : 'Help your language grow'}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {review
              ? 'Check pending sample entries for meaning, clarity, and natural phrasing.'
              : isActivity
                ? 'Track sample review outcomes and reopen entries that need a revision.'
                : isAdmin
                  ? 'Inspect sample workspace totals and review queues. Live pilot management requires a connected manager account.'
                  : 'Write a contribution, record a phrase, or share a word with its pronunciation.'}
          </p>
        </Card>
        {review && (
          <>
            <DemoReviewSessionHeader stats={state.reviewStats} />
            <DemoLanguageMenu
              contributions={state.contributions}
              active={reviewLanguage}
              onSelect={setReviewLanguage}
            />
          </>
        )}
        {review && (
          <div role="group" aria-label="Filter review queue" className="flex flex-wrap gap-2">
            {(
              [
                ['pending', `Needs review (${pendingCount})`],
                ['Approved', `Approved (${approvedCount})`],
                ['Needs Revision', 'Needs revision'],
                ['Rejected', `Rejected (${rejectedCount})`],
                ['all', `All (${state.contributions.length})`],
              ] as const
            ).map(([filterKey, label]) => (
              <button
                key={filterKey}
                type="button"
                aria-pressed={reviewFilter === filterKey}
                onClick={() => setReviewFilter(filterKey)}
                className={`inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs font-medium transition-colors ${
                  reviewFilter === filterKey
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {visibleContributions.length === 0 ? (
          <Card className="gap-2 p-5 text-sm text-muted-foreground">
            <p>No sample contributions match this filter right now.</p>
          </Card>
        ) : (
          visibleContributions.map((item) => {
            const entryHref = review
              ? `/dashboard/review-entry?id=${item.id}`
              : `/dashboard/add-contribution?entry=${item.id}`;
            const statusStyle =
              item.status === 'Approved'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                : item.status === 'Under Review'
                  ? 'bg-amber-500/15 text-amber-200 border border-amber-500/25'
                  : item.status === 'Needs Revision' || item.status === 'Rejected'
                    ? 'bg-destructive/15 text-destructive border border-destructive/25'
                    : 'bg-secondary text-secondary-foreground';
            return (
              <Card key={item.id} className="gap-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold">
                    <Link className="hover:text-primary-ink hover:underline" href={entryHref}>
                      {item.title}
                    </Link>
                  </h2>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyle}`}>
                    {item.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-primary-ink">
                  <span className="rounded-md bg-primary/10 px-2 py-0.5">{item.language}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-muted-foreground">
                    {CHANGA_FORMAT_LABELS[item.recordingMode ?? 'text']}
                  </span>
                  {!item.recordingMode && (
                    <span className="text-muted-foreground">{item.type}</span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.text}</p>
                {item.reviews.map((reviewNote, index) => (
                  <p
                    className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-foreground/90"
                    key={index}
                  >
                    {reviewNote}
                  </p>
                ))}
                <div className="flex items-center justify-end border-t border-border/60 pt-3">
                  <Button asChild variant="outline" size="sm" className="min-h-11 px-4">
                    <Link href={entryHref}>
                      {review
                        ? 'Review entry'
                        : item.status === 'Draft'
                          ? 'Resume draft'
                          : item.status === 'Needs Revision'
                            ? 'Read feedback and fix'
                            : 'View status'}
                      <ChevronRight className="size-4" />
                    </Link>
                  </Button>
                </div>
              </Card>
            );
          })
        )}
      </>
    );
  } else if (slug === 'review-entry') {
    heading = 'Review a sample contribution';
    content = (
      <>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/validate">Back to the review queue</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/moderation-dashboard">Moderator triage</Link>
          </Button>
        </div>
        <DemoReviewCard
          key={submission.id}
          contribution={submission}
          profileName={demoProfile.name || 'Amina Njeri'}
          onChange={change}
        />
      </>
    );
  } else if (slug === 'challenge-details') {
    heading = challenge.title;
    content = (
      <DemoChallengeDetailsView
        challenge={challenge}
        contributions={state.contributions}
        onChange={change}
      />
    );
  } else if (slug === 'challenge-winners') {
    heading = `${challenge.title} · Recognition`;
    const approvedSamples = state.contributions.filter(
      (item) => item.status === 'Approved' && !item.recordingMode
    );
    content = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/dashboard/challenge-details?id=${challenge.id}`}
            className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
          >
            ← Back to challenge
          </Link>
          <Link
            href="/dashboard/challenges"
            className="inline-flex min-h-11 items-center text-sm text-primary-ink hover:underline"
          >
            All challenges
          </Link>
        </div>
        <DemoCard title="Sample challenge recognition">
          <p className="text-sm text-muted-foreground">
            Highlights from {challenge.title} ({challenge.participants} fictional participants).
          </p>
          {approvedSamples.length > 0 ? (
            <ul className="space-y-2 pt-2">
              {approvedSamples.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-border/70 bg-muted/30 p-3 text-sm"
                >
                  <p className="font-semibold">{entry.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.language} · {entry.type} · Approved
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Approve a sample entry in Review to feature it here.
            </p>
          )}
        </DemoCard>
      </>
    );
  } else if (
    [
      'submit-entry',
      'compose-post',
      'new-community',
      'new-group',
      'new-contact',
      'suggest-link',
      'moderation-application',
    ].includes(slug)
  ) {
    const social = slug === 'compose-post';
    const contact = slug === 'new-contact';
    const group = slug === 'new-group';
    const community = slug === 'new-community';
    const fields: Field[] = [
      {
        name: 'title',
        label: social ? 'Post title' : contact || group || community ? 'Name' : 'Title',
        value: social
          ? 'A story from my neighbourhood'
          : contact
            ? 'Kamau Mwangi'
            : group
              ? 'Weekend language practice'
              : community
                ? 'Stories from home'
                : slug === 'submit-entry'
                  ? challenge.title
                  : 'An expression from home',
      },
      {
        name: 'body',
        label: contact ? 'Sample contact note' : 'Content or description',
        long: true,
        value: 'This is fictional sample content for testing the complete journey.',
      },
    ];
    if (!contact && !group && !community)
      fields.push({ name: 'language', label: 'Language', options: languages });
    content = (
      <DemoForm
        fields={fields}
        submit={social ? 'Publish demo post' : 'Save demo sample'}
        onSubmit={(values) =>
          change((data) => {
            if (social)
              data.posts.unshift({
                id: demoId('post'),
                author: demoProfile.name,
                language: values.language,
                text: `${values.title}\n\n${values.body}`,
                likes: 0,
                liked: false,
                comments: [],
              });
            else if (contact || group)
              data.threads.unshift({
                id: demoId(group ? 'group' : 'contact'),
                name: values.title,
                group,
                unread: 0,
                messages: [{ id: demoId('message'), mine: false, text: values.body }],
              });
            else if (community)
              data.communities.unshift({
                id: demoId('community'),
                name: values.title,
                description: values.body,
                members: 1,
                joined: true,
              });
            else {
              const linkedChallengeId = slug === 'submit-entry' ? challenge.id : undefined;
              data.contributions.unshift({
                id: demoId('entry'),
                title: values.title,
                text: values.body,
                language: values.language ?? 'English',
                type:
                  slug === 'suggest-link'
                    ? 'Link suggestion'
                    : slug === 'moderation-application'
                      ? 'Moderator application'
                      : linkedChallengeId
                        ? (challenge.challengeType ?? 'Challenge entry')
                        : 'Story',
                status: 'Under Review',
                reviews: [],
                challengeId: linkedChallengeId,
                authorName: demoProfile.name,
              });
              if (linkedChallengeId) {
                const targetChallenge = data.challenges.find((c) => c.id === linkedChallengeId);
                if (targetChallenge) {
                  targetChallenge.inReviewCount = (targetChallenge.inReviewCount ?? 0) + 1;
                  targetChallenge.contributors = targetChallenge.contributors ?? [];
                  const authorHandle = demoProfile.name.toLowerCase().replace(/\s+/g, '_');
                  const existing = targetChallenge.contributors.find(
                    (c) =>
                      c.name.toLowerCase() === demoProfile.name.toLowerCase() ||
                      c.handle.toLowerCase() === authorHandle
                  );
                  if (existing) {
                    existing.submitted += 1;
                  } else {
                    targetChallenge.contributors.push({
                      name: demoProfile.name,
                      handle: authorHandle,
                      role: 'Contributor',
                      accepted: 0,
                      submitted: 1,
                    });
                    targetChallenge.participants += 1;
                  }
                }
              }
            }
          }, 'Your sample was added.')
        }
      />
    );
  } else if (slug === 'people-to-follow' || slug === 'contact-info') {
    heading = slug === 'contact-info' ? 'Sample contact details' : 'People to meet';
    content = (
      <>
        {['Wanjiku Kamau', 'Otieno Odhiambo', 'Asha Hassan', 'Faith Wambui'].map((name, index) => (
          <DemoCard title={name} key={name}>
            <p className="text-sm text-muted-foreground">
              Fictional community member ·{' '}
              {index % 2 ? 'Language practice and teaching' : 'Stories and culture'}
            </p>
            <Button asChild variant="outline">
              <Link href={`/dashboard/direct-message?chatId=demo-dm-${(index % 3) + 1}`}>
                Open sample conversation
              </Link>
            </Button>
          </DemoCard>
        ))}
      </>
    );
  } else if (slug === 'voice-call' || slug === 'video-call') {
    heading = 'Simulated call';
    content = (
      <DemoCard title="Wanjiku Kamau">
        <div className="grid min-h-48 place-items-center rounded-2xl bg-muted/30">
          {slug === 'video-call' ? (
            <Video className="size-14 text-primary-ink" />
          ) : (
            <Phone className="size-14 text-primary-ink" />
          )}
        </div>
        <p role="status" className="text-sm">
          {callActive ? 'Demo call connected locally' : 'Ready to simulate a call'}
        </p>
        <p className="text-xs text-muted-foreground">
          No camera, microphone, phone connection or media transmission is used.
        </p>
        <Button onClick={() => setCallActive((value) => !value)}>
          {callActive ? 'End simulated call' : 'Start simulated call'}
        </Button>
      </DemoCard>
    );
  } else if (slug === 'analytics' || slug === 'all-achievements') {
    heading = slug === 'analytics' ? 'Sample activity analytics' : 'Your sample achievements';
    content = (
      <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['Contributions', state.contributions.length],
            [
              'Approved samples',
              state.contributions.filter((item) => item.status === 'Approved').length,
            ],
            ['Demo messages', state.threads.reduce((sum, item) => sum + item.messages.length, 0)],
          ].map(([label, value]) => (
            <DemoCard title={String(label)} key={label}>
              <p className="font-editorial text-4xl">{value}</p>
            </DemoCard>
          ))}
        </div>
        {[
          'First steps: explore a story',
          'Story keeper: save a contribution',
          'Good neighbour: join a conversation',
          'Careful reviewer: offer a useful note',
        ].map((label) => (
          <DemoCard title={label} key={label}>
            <p className="text-sm text-muted-foreground">
              Illustrative achievement for testing the recognition screen.
            </p>
            <Check className="size-5 text-primary-ink" />
          </DemoCard>
        ))}
      </>
    );
  } else if (slug === 'change-password') {
    content = (
      <DemoForm
        fields={[
          {
            name: 'value',
            label: 'Demo recovery note',
            value: 'Testing password recovery without real credentials',
          },
        ]}
        submit="Simulate password update"
        onSubmit={() => saved('Demo password step complete. No password was stored or changed.')}
      />
    );
  } else if (['password-changed', 'challenge-created', 'idea-submitted'].includes(slug)) {
    content = (
      <DemoCard title="Your demo step is complete">
        <p className="text-sm">
          This is a local confirmation state. No real account or external service was changed.
        </p>
        <Button asChild>
          <Link href="/dashboard/changa-activity">View sample activity</Link>
        </Button>
      </DemoCard>
    );
  } else {
    heading =
      slug === 'word-detail'
        ? 'Karibu'
        : slug === 'proverb-detail'
          ? 'Haraka haraka haina baraka'
          : 'A story from home';
    content = (
      <DemoCard title={heading}>
        <p className="text-xs text-primary-ink">Kiswahili · Fictional cultural example</p>
        <p className="text-sm leading-relaxed">
          {slug === 'word-detail'
            ? 'Karibu is a welcoming expression. Its meaning depends on context; in a greeting, it can invite someone to feel at home.'
            : slug === 'proverb-detail'
              ? 'This proverb encourages patience and care. A family might use it when someone is rushing through a task.'
              : 'A fictional family gathers around a meal and shares memories in the language they call home. The youngest listener asks about a familiar saying, and a new conversation begins.'}
        </p>
        <Button asChild variant="outline">
          <Link href="/dashboard?draft=Help%20me%20understand%20this%20expression">
            Ask a demo question
          </Link>
        </Button>
      </DemoCard>
    );
  }
  return (
    <WorkspaceShell>
      <WorkspaceTopLinks showProfile={!pathname.startsWith('/dashboard/profile')} />
      <DemoNav pathname={pathname} />
      <WorkspaceHeading title={heading} />
      {noticeNode}
      <div className="space-y-4">{content}</div>
    </WorkspaceShell>
  );
}
