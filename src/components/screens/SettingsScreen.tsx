'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Screen, User as UserType } from '@/types';
import {
  Bell,
  ChevronRight,
  Database,
  Globe,
  HelpCircle,
  Image,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  Palette,
  Scale,
  Shield,
  User,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import SettingsRow from '@/components/settings/SettingsRow';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSearch from '@/components/settings/SettingsSearch';
import RestoreDefaultsButton, {
  useChangedLabels,
} from '@/components/settings/RestoreDefaultsButton';
import { useSettings } from '@/hooks/useSettings';
import { PLANS_FROM_SETTINGS_HREF } from '@/lib/pricing';
import { GENERAL_TOGGLES } from '@/lib/settings';
import { FEEDBACK_PATH } from '@/lib/productFeedback';

const generalIcons = { visualAnswers: Image, homepageSuggestions: MessageCircle, webSearch: Globe };

interface Props {
  navigate: (screen: Screen) => void;
  onSignOut: () => void;
  user: UserType;
}

/** Settings retain their persisted values within the original Samiati shell. */
const SettingsScreen: React.FC<Props> = ({ navigate, onSignOut, user }) => {
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const { settings, updateSetting, resetSetting, isChanged, resetAll } = useSettings();
  const changedLabels = useChangedLabels();
  const router = useRouter();

  return (
    <SettingsShell
      title="Settings"
      hideRail
      backHref="/dashboard/settings"
      headerAction={
        <RestoreDefaultsButton changedLabels={changedLabels} onRestore={() => resetAll()} />
      }
    >
      <div className="space-y-6">
        <Link
          href="/dashboard/profile"
          className="group flex w-full items-center gap-4 rounded-2xl border border-border/70 bg-card p-5 transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Avatar className="size-14 rounded-full border border-border/70">
            <AvatarImage src={user.avatar} alt="" className="object-cover" />
            <AvatarFallback>{user.name[0]}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-foreground tracking-tight truncate">
              {user.name}
            </h2>
            <p className="text-xs text-muted-foreground font-medium truncate">{user.handle}</p>
            <p className="mt-1 text-sm font-semibold text-primary-ink">View profile</p>
          </div>
          <ChevronRight
            aria-hidden="true"
            className="w-5 h-5 text-muted-foreground group-hover:text-primary-ink transition-colors shrink-0"
          />
        </Link>

        <Card className="gap-3 border-primary/25 bg-primary/5 p-5">
          <div className="flex items-center gap-2 text-primary-ink">
            <Zap className="size-5" />
            <h3 className="text-lg font-bold">Samiati+</h3>
          </div>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            Explore the free beta and proposed paid plans.
          </p>
          <Button asChild variant="outline" className="min-h-11 self-start">
            <Link href={PLANS_FROM_SETTINGS_HREF}>Compare plans</Link>
          </Button>
        </Card>

        {/* Search — jumps to any individual setting, like T3Chat */}
        <SettingsSearch />

        <SettingsSection title="General">
          {GENERAL_TOGGLES.map(({ key, title, description }) => {
            const Icon = generalIcons[key];
            return (
              <SettingsRow
                key={key}
                id={`general.${key}`}
                title={title}
                description={
                  key === 'homepageSuggestions'
                    ? description
                    : `${description} Related content is paused in this beta.`
                }
                icon={<Icon className="size-5" />}
                className="scroll-mt-16"
                changed={isChanged(key)}
                onReset={() => resetSetting(key)}
                control={
                  <Switch
                    aria-label={title}
                    checked={settings[key]}
                    onCheckedChange={(checked) => updateSetting(key, checked)}
                  />
                }
              />
            );
          })}
        </SettingsSection>

        {/* Account */}
        <SettingsSection title="Account">
          <SettingsRow
            id="section.account"
            title="Account"
            description="Email, password and two-factor authentication"
            icon={<User className="w-5 h-5" />}
            onClick={() => navigate(Screen.SETTINGS_ACCOUNT)}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
          <SettingsRow
            id="section.notifications"
            title="Notifications"
            description="Push, email and in-app alerts"
            icon={<Bell className="w-5 h-5" />}
            onClick={() => navigate(Screen.SETTINGS_NOTIFICATIONS)}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
          <SettingsRow
            id="section.privacy"
            title="Privacy & Safety"
            description="Visibility, consent, blocked and muted accounts"
            icon={<Shield className="w-5 h-5" />}
            onClick={() => navigate(Screen.SETTINGS_PRIVACY)}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
        </SettingsSection>

        {/* Preferences */}
        <SettingsSection title="Preferences">
          <SettingsRow
            id="section.appearance"
            title="Appearance"
            description="Theme, accent colour, text size and layout"
            icon={<Palette className="w-5 h-5" />}
            onClick={() => navigate(Screen.SETTINGS_APPEARANCE)}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
          <SettingsRow
            id="section.data"
            title="Data & Storage"
            description="Data saver, media quality and exports"
            icon={<Database className="w-5 h-5" />}
            onClick={() => navigate(Screen.SETTINGS_DATA)}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
        </SettingsSection>

        {/* Support & legal */}
        <SettingsSection title="Support">
          <SettingsRow
            id="section.help"
            title="Help & Support"
            description="Frequently asked questions and contact options"
            icon={<HelpCircle className="w-5 h-5" />}
            onClick={() => navigate(Screen.SETTINGS_HELP)}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
          <SettingsRow
            id="section.feedback"
            title="Feedback"
            description="Report a bug, suggest a feature, or vote on requests"
            icon={<MessageSquarePlus className="size-5" />}
            onClick={() => router.push(FEEDBACK_PATH)}
            control={<ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />}
          />
          <SettingsRow
            id="section.privacy-policy"
            title="Privacy Policy"
            description="How your data is collected and used"
            icon={<Scale className="w-5 h-5" />}
            onClick={() => router.push('/dashboard/privacy-policy')}
            control={
              <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary-ink transition-colors" />
            }
          />
        </SettingsSection>

        {/* Sign Out */}
        <div className="pt-2">
          <Button
            variant="ghost"
            onClick={() => setShowSignOutDialog(true)}
            className="w-full min-h-11 rounded-xl bg-destructive/5 text-destructive font-bold text-sm hover:bg-destructive/10 transition-all border border-destructive/10 active:scale-95 gap-2"
          >
            <LogOut className="w-4 h-4" />
            Log Out
          </Button>
        </div>
      </div>

      {/* Sign Out Confirmation Dialog */}
      <AlertDialog open={showSignOutDialog} onOpenChange={setShowSignOutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out of Samiati?</AlertDialogTitle>
            <AlertDialogDescription>
              You will need to sign in again to access your account and saved content.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={onSignOut}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Log Out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsShell>
  );
};

export default SettingsScreen;
