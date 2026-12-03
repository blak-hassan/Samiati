'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Heart,
  MessageSquare,
  Bell,
  Check,
  Plus,
  Phone,
  Video,
  User,
  Shield,
  KeyRound,
  CreditCard,
  ChevronRight,
  Users,
  Database,
  Download,
  HelpCircle,
  Compass,
  Ban,
  VolumeX,
  Mail,
} from 'lucide-react';
import { DASHBOARD_ROUTE_POLICY } from '@/lib/betaRoutes';
import { useUser } from '@/app/MockProviders';
import { useSettings } from '@/hooks/useSettings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingsRow from '@/components/settings/SettingsRow';
import SettingsAppearanceScreen from '@/components/screens/SettingsAppearanceScreen';
import ManageLanguagesPage from '@/app/dashboard/settings/languages/page';
import { ChangaSectionNav } from '@/components/changa/ChangaSectionNav';
import { WorkspaceHeading, WorkspaceShell } from '@/components/shared/WorkspaceShell';
import { NATIVE_DEMO_DASHBOARD_PATHS } from '../routes';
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
  ['Settings', '/dashboard/settings/account'],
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
  const { demoProfile, setDemoProfile, user } = useUser();
  const { settings, updateSetting } = useSettings();
  const params = useSearchParams();
  const slug = pathname.replace('/dashboard/', '').replace(/^settings-/, 'settings/');
  const [notice, setNotice] = useState('');
  const [text, setText] = useState('');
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
  if (slug.startsWith('settings/')) {
    const section = slug.slice(9);
    const keys =
      section === 'privacy'
        ? ['Visible profile', 'Share contribution activity', 'Allow sample voice consent']
        : section === 'account'
          ? ['Two-factor authentication']
          : ['Email digest', 'Contribution updates', 'Message alerts'];
    return (
      <SettingsShell
        title={section === 'all' ? 'Chat settings' : title}
        backHref="/dashboard/settings"
      >
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Sample account preferences for {demoProfile.name}. All values and actions here are
            local.
          </p>
          {section === 'all' ? (
            <>
              <DemoCard title="Chat and reading">
                <label className="flex min-h-11 items-center justify-between gap-4 text-sm">
                  Show prompt starters
                  <Switch
                    checked={settings.homepageSuggestions}
                    onCheckedChange={(value) => updateSetting('homepageSuggestions', value)}
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-4 text-sm">
                  Send with Enter
                  <Switch
                    checked={settings.sendOnEnter}
                    onCheckedChange={(value) => updateSetting('sendOnEnter', value)}
                  />
                </label>
              </DemoCard>
              {['account', 'notifications', 'privacy', 'data', 'languages', 'help', 'feedback'].map(
                (name) => (
                  <Link
                    key={name}
                    className="flex min-h-14 items-center justify-between rounded-xl border border-border bg-card px-4 text-sm font-semibold"
                    href={`/dashboard/settings/${name}`}
                  >
                    {name[0].toUpperCase() + name.slice(1)}
                    <span aria-hidden="true">→</span>
                  </Link>
                )
              )}
            </>
          ) : section === 'feedback' ? (
            <>
              <DemoForm
                fields={[
                  {
                    name: 'title',
                    label: 'Suggestion title',
                    value: 'Help me explore more language examples',
                  },
                  {
                    name: 'body',
                    label: 'Details',
                    long: true,
                    value: 'A sample suggestion from the demo account.',
                  },
                ]}
                submit="Post demo suggestion"
                onSubmit={(values) =>
                  change((data) => {
                    data.feedback.unshift({
                      id: demoId('feedback'),
                      title: values.title,
                      body: values.body,
                      votes: 1,
                      voted: true,
                    });
                  }, 'Suggestion posted.')
                }
              />
              {state.feedback.map((item) => (
                <DemoCard key={item.id} title={item.title}>
                  <p className="text-sm text-muted-foreground">{item.body}</p>
                  <Button
                    variant="outline"
                    aria-pressed={item.voted}
                    onClick={() =>
                      change((data) => {
                        const row = data.feedback.find((row) => row.id === item.id)!;
                        row.voted = !row.voted;
                        row.votes += row.voted ? 1 : -1;
                      }, 'Vote updated.')
                    }
                  >
                    {item.votes} votes · {item.voted ? 'Voted' : 'Vote'}
                  </Button>
                </DemoCard>
              ))}
            </>
          ) : section === 'blocked' || section === 'muted' ? (
            <>
              <DemoCard
                title={section === 'blocked' ? 'Blocked demo profiles' : 'Muted demo phrases'}
              >
                {(section === 'blocked' ? state.blocked : state.muted).map((item) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 text-sm"
                    key={item}
                  >
                    <span>{item}</span>
                    <Button
                      variant="outline"
                      onClick={() =>
                        change((data) => {
                          data[section] = data[section].filter((value) => value !== item);
                        }, 'Removed.')
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                {state[section].length === 0 && <p role="status">This demo list is empty.</p>}
              </DemoCard>
              <DemoForm
                fields={[
                  {
                    name: 'value',
                    label: section === 'blocked' ? 'Fictional profile name' : 'Sample phrase',
                  },
                ]}
                submit="Add to demo list"
                onSubmit={(values) =>
                  change((data) => {
                    data[section].push(values.value);
                  }, 'Added.')
                }
              />
            </>
          ) : section === 'help' ? (
            <SettingsSection
              title="Explore Samiati"
              description="Walk through the connected reading, chat, community, and contribution journeys."
            >
              <SettingsRow
                icon={<Compass className="size-4" />}
                title="Read stories in Rada"
                description="Bring any story brief into chat, save a conversation, or try a community post or contribution. Use Reset in the toolbar to restore starter data."
                control={
                  <Button variant="outline" size="sm" asChild className="min-h-11">
                    <Link href="/dashboard/discover">Open Rada</Link>
                  </Button>
                }
              />
              <SettingsRow
                icon={<HelpCircle className="size-4" />}
                title="Local workspace behavior"
                description="Answers are prepared samples. Community messages, reviews, account changes, and receipts stay in this browser with no live billing or email delivery."
              />
            </SettingsSection>
          ) : section === 'data' ? (
            <>
              <SettingsSection
                title="Bandwidth & media"
                description="Control how Samiati handles local media and data usage."
              >
                <SettingsRow
                  icon={<Database className="size-4" />}
                  title="Data saver"
                  description="Prefer lightweight text and reduce background prefetching"
                  control={
                    <Switch
                      aria-label="Data saver"
                      checked={Boolean(settings.dataSaver)}
                      onCheckedChange={(value) => {
                        updateSetting('dataSaver', value);
                        saved('Data saver updated.');
                      }}
                    />
                  }
                />
                <SettingsRow
                  icon={<Download className="size-4" />}
                  title="Auto-download media"
                  description="Load story illustrations and images automatically on mobile data"
                  control={
                    <Switch
                      aria-label="Auto-download media"
                      checked={Boolean(settings.autoDownloadMedia)}
                      onCheckedChange={(value) => {
                        updateSetting('autoDownloadMedia', value);
                        saved('Auto-download media updated.');
                      }}
                    />
                  }
                />
              </SettingsSection>
              <SettingsSection
                title="Export & history"
                description="Reset in the toolbar restores starter data without clearing appearance preferences."
              >
                <SettingsRow
                  icon={<Download className="size-4" />}
                  title="Export local dataset"
                  description="Download your current local community and contribution JSON"
                  control={
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify({ demo: true, ...state }, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const anchor = document.createElement('a');
                        anchor.href = url;
                        anchor.download = 'samiati-demo-data.json';
                        anchor.click();
                        URL.revokeObjectURL(url);
                        saved('Demo export prepared.');
                      }}
                    >
                      Download JSON
                    </Button>
                  }
                />
                <SettingsRow
                  icon={<MessageSquare className="size-4" />}
                  title="Saved sessions"
                  description="Review, rename, pin, or clear your saved chat conversations"
                  control={
                    <Button variant="outline" size="sm" asChild className="min-h-11">
                      <Link href="/dashboard/saved-conversations">View sessions</Link>
                    </Button>
                  }
                />
              </SettingsSection>
            </>
          ) : (
            <>
              {section === 'account' && (
                <SettingsSection
                  title="Profile & identity"
                  description="Your account details in this workspace."
                >
                  <SettingsRow
                    icon={<User className="size-4" />}
                    title={demoProfile.name}
                    description={`${user?.primaryEmailAddress.emailAddress ?? 'amina@example.test'} · ${demoProfile.location}`}
                    control={
                      <Button variant="outline" size="sm" asChild className="min-h-11">
                        <Link href="/dashboard/edit-profile">Edit profile</Link>
                      </Button>
                    }
                  />
                </SettingsSection>
              )}
              <SettingsSection
                title={section === 'account' ? 'Security & preferences' : 'Preferences'}
                description="Changes apply immediately in this browser."
              >
                {keys.map((key) => {
                  const rowIcon =
                    section === 'notifications' ? (
                      /email/i.test(key) ? (
                        <Mail className="size-4" />
                      ) : /message/i.test(key) ? (
                        <MessageSquare className="size-4" />
                      ) : (
                        <Bell className="size-4" />
                      )
                    ) : (
                      <Shield className="size-4" />
                    );
                  const rowDescription =
                    key === 'Two-factor authentication'
                      ? 'Require an extra verification step when signing in'
                      : section === 'notifications'
                        ? 'Choose which local workspace updates appear in your feed'
                        : 'Control visibility and local consent preferences';
                  return (
                    <SettingsRow
                      key={key}
                      icon={rowIcon}
                      title={key}
                      description={rowDescription}
                      control={
                        <Switch
                          aria-label={key}
                          checked={Boolean(state.settings[key])}
                          onCheckedChange={(value) =>
                            change((data) => {
                              data.settings[key] = value;
                            }, `${key} updated.`)
                          }
                        />
                      }
                    />
                  );
                })}
              </SettingsSection>
              {section === 'privacy' && (
                <SettingsSection
                  title="Safety lists"
                  description="Manage blocked and muted accounts in this workspace."
                >
                  <SettingsRow
                    icon={<Ban className="size-4" />}
                    title="Blocked accounts"
                    description={`${state.blocked.length} blocked`}
                    control={
                      <Button variant="outline" size="sm" asChild className="min-h-11">
                        <Link href="/dashboard/settings/blocked">Manage</Link>
                      </Button>
                    }
                  />
                  <SettingsRow
                    icon={<VolumeX className="size-4" />}
                    title="Muted accounts"
                    description={`${state.muted.length} muted`}
                    control={
                      <Button variant="outline" size="sm" asChild className="min-h-11">
                        <Link href="/dashboard/settings/muted">Manage</Link>
                      </Button>
                    }
                  />
                </SettingsSection>
              )}
              {section === 'account' && (
                <SettingsSection title="Password & billing">
                  <SettingsRow
                    icon={<KeyRound className="size-4" />}
                    title="Password"
                    description="Review the local password update flow"
                    control={
                      <Button variant="outline" size="sm" asChild className="min-h-11">
                        <Link href="/dashboard/change-password">Change password</Link>
                      </Button>
                    }
                  />
                  <SettingsRow
                    icon={<CreditCard className="size-4" />}
                    title="Plan & billing"
                    description="View usage, plans, and sample invoices"
                    control={
                      <Button variant="outline" size="sm" asChild className="min-h-11">
                        <Link href="/settings/billing">Manage billing</Link>
                      </Button>
                    }
                  />
                </SettingsSection>
              )}
            </>
          )}
          {noticeNode}
        </div>
      </SettingsShell>
    );
  }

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
                  : entry.status === 'Needs Revision'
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
  } else if (slug === 'edit-profile') {
    content = (
      <DemoForm
        fields={[
          { name: 'name', label: 'Display name', value: demoProfile.name },
          { name: 'bio', label: 'Bio', value: demoProfile.bio, long: true },
          { name: 'location', label: 'Location', value: demoProfile.location },
          {
            name: 'culturalBackground',
            label: 'Cultural background',
            value: demoProfile.culturalBackground,
          },
        ]}
        submit="Save demo profile"
        onSubmit={(values) => {
          setDemoProfile(values);
          saved('Profile updated.');
        }}
      />
    );
  } else if (slug === 'feed' || slug === 'coming-soon') {
    heading = 'Mushenee';
    content = (
      <>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/dashboard/compose-post">
              <Plus />
              Write a demo post
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard/communities">Find a community</Link>
          </Button>
        </div>
        {state.posts.map((item) => (
          <DemoCard key={item.id} title={item.author} href="/dashboard/people-to-follow">
            <p className="text-xs text-muted-foreground">
              {item.language} · Fictional community post
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.text}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                aria-pressed={item.liked}
                onClick={() => likeDemoPost(item.id)}
              >
                <Heart className="size-4" />
                {item.likes} likes
              </Button>
              <Button variant="ghost" asChild>
                <Link href={`/dashboard/post-thread?id=${item.id}`}>
                  <MessageSquare className="size-4" />
                  {item.comments.length} replies
                </Link>
              </Button>
            </div>
          </DemoCard>
        ))}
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
  } else if (
    [
      'changa',
      'contributions',
      'changa-campaigns',
      'changa-activity',
      'curation',
      'manage-entries',
      'validate',
      'changa-validate',
      'moderation-dashboard',
      'changa-admin',
      'moderation-log',
    ].includes(slug)
  ) {
    const review = /validate|review|curation|manage-entries|moderation/.test(slug);
    heading = review
      ? 'Review workspace'
      : slug === 'changa-activity'
        ? 'Your Changa activity'
        : 'Changa';
    content = (
      <>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href="/dashboard/add-contribution">
              <Plus className="size-4" />
              Add contribution
            </Link>
          </Button>
          <Button variant="outline" asChild className="min-h-11">
            <Link href="/dashboard/changa-activity">Activity</Link>
          </Button>
        </div>
        <Card className="gap-2 border-primary/20 bg-primary/5 p-5">
          <h2 className="font-display text-base font-semibold">
            {review ? 'Practice a respectful review' : 'Help your language grow'}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Share a proverb, translation, story, or everyday expression. Local edits stay in this
            browser.
          </p>
        </Card>
        {state.contributions.map((item) => {
          const statusStyle =
            item.status === 'Approved'
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
              : item.status === 'Under Review'
                ? 'bg-amber-500/15 text-amber-200 border border-amber-500/25'
                : item.status === 'Needs Revision'
                  ? 'bg-destructive/15 text-destructive border border-destructive/25'
                  : 'bg-secondary text-secondary-foreground';
          return (
            <Card key={item.id} className="gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">
                  <Link
                    className="hover:text-primary-ink hover:underline"
                    href={`/dashboard/review-entry?id=${item.id}`}
                  >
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
                <span className="text-muted-foreground">{item.type}</span>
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
                  <Link href={`/dashboard/review-entry?id=${item.id}`}>
                    {review ? 'Review entry' : 'Open contribution'}
                    <ChevronRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </Card>
          );
        })}
      </>
    );
  } else if (slug === 'review-entry') {
    heading = 'Review a sample contribution';
    content = (
      <DemoCard title={submission.title}>
        <p className="text-xs text-primary-ink">
          {submission.language} · {submission.type} · {submission.status}
        </p>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{submission.text}</p>
        {submission.reviews.map((review, index) => (
          <p className="text-sm" key={index}>
            {review}
          </p>
        ))}
        <label className="text-sm">
          Review note
          <Input
            className="mt-2"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Offer a useful sample review"
            maxLength={1000}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          {(['Approved', 'Needs Revision'] as const).map((status) => (
            <Button
              variant={status === 'Approved' ? 'default' : 'outline'}
              key={status}
              onClick={() =>
                change((data) => {
                  const row = data.contributions.find((row) => row.id === submission.id)!;
                  row.status = status;
                  row.reviews.push(
                    `${demoProfile.name}: ${text.trim() || (status === 'Approved' ? 'Clear and useful sample.' : 'Please add more context.')}`
                  );
                  data.notifications.unshift({
                    id: demoId('notice'),
                    title: `Sample contribution: ${status}`,
                    text: row.title,
                    read: false,
                    href: '/dashboard/changa-activity',
                  });
                }, `Review recorded: ${status}.`)
              }
            >
              {status === 'Approved' ? 'Approve sample' : 'Request revision'}
            </Button>
          ))}
        </div>
      </DemoCard>
    );
  } else if (['challenges', 'challenge-details', 'challenge-winners'].includes(slug)) {
    heading =
      slug === 'challenge-winners' ? 'Sample challenge recognition' : 'Community challenges';
    content = (
      <>
        <Button asChild>
          <Link href="/dashboard/add-challenge">Create a sample challenge</Link>
        </Button>
        {state.challenges.map((item) => (
          <DemoCard
            key={item.id}
            title={item.title}
            href={`/dashboard/challenge-details?id=${item.id}`}
          >
            <p className="text-sm text-muted-foreground">{item.description}</p>
            <p className="text-xs">
              {item.participants} fictional participants · Practice deadline: 15 December
            </p>
            <Button
              variant={item.joined ? 'outline' : 'default'}
              onClick={() =>
                change((data) => {
                  const row = data.challenges.find((row) => row.id === item.id)!;
                  row.joined = !row.joined;
                  row.participants += row.joined ? 1 : -1;
                }, 'Challenge participation updated.')
              }
            >
              {item.joined ? 'Leave demo challenge' : 'Join demo challenge'}
            </Button>
            <Link
              className="inline-flex min-h-11 items-center text-sm text-primary-ink"
              href={`/dashboard/submit-entry?id=${item.id}`}
            >
              Try a sample entry →
            </Link>
          </DemoCard>
        ))}
      </>
    );
  } else if (
    [
      'add-contribution',
      'submit-entry',
      'compose-post',
      'new-community',
      'new-group',
      'new-contact',
      'add-challenge',
      'suggest-challenge',
      'suggest-link',
      'moderation-application',
    ].includes(slug)
  ) {
    const social = slug === 'compose-post';
    const contact = slug === 'new-contact';
    const group = slug === 'new-group';
    const community = slug === 'new-community';
    const challengeForm = /challenge/.test(slug);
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
                : challengeForm
                  ? 'Describe a favourite place'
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
            else if (challengeForm)
              data.challenges.unshift({
                id: demoId('challenge'),
                title: values.title,
                description: values.body,
                participants: 1,
                joined: true,
              });
            else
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
                      : 'Story',
                status: 'Under Review',
                reviews: [],
              });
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
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink hover:underline"
        >
          ← Back to chat
        </Link>
        {!pathname.startsWith('/dashboard/profile') && (
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/dashboard/profile"
              className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground"
            >
              Profile
            </Link>
          </div>
        )}
      </div>
      <DemoNav pathname={pathname} />
      <WorkspaceHeading title={heading} />
      {noticeNode}
      <div className="space-y-4">{content}</div>
    </WorkspaceShell>
  );
}
