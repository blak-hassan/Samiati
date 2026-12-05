'use client';

import React from 'react';
import Link from 'next/link';
import { Ban, Eye, EyeOff, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import ChangaPermissionPreference from '@/components/settings/ChangaPermissionPreference';
import SettingsRow from '@/components/settings/SettingsRow';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingsShell from '@/components/settings/SettingsShell';
import { useSettings } from '@/hooks/useSettings';
import { PrivacyPreferences } from '@/lib/accountSettings';

interface Props {
  privacy: PrivacyPreferences;
  onChange: <K extends keyof PrivacyPreferences>(key: K, value: PrivacyPreferences[K]) => void;
}

/**
 * Privacy and safety settings.
 *
 * The four consent flags here are the same flags the profile screen writes,
 * so the two screens now share one source of truth on the account rather
 * than drifting apart.
 */
const SettingsPrivacyScreen: React.FC<Props> = ({ privacy, onChange }) => {
  const { settings } = useSettings();

  return (
    <SettingsShell title="Privacy & Safety" activeSection="privacy">
      <div className="space-y-8">
        <SettingsSection title="Visibility" description="Who can see your profile">
          <SettingsRow
            id="privacy.profileVisible"
            title="Public profile"
            description="Let other people find and view your profile"
            icon={<Eye className="w-5 h-5" />}
            control={
              <Switch
                checked={privacy.profileVisible}
                onCheckedChange={(checked) => onChange('profileVisible', checked)}
                aria-label="Public profile"
                className="data-[state=checked]:bg-primary"
              />
            }
          />
          <SettingsRow
            id="privacy.showChanga"
            title="Show Changa activity"
            description="Show your contributions on your public profile"
            icon={<EyeOff className="w-5 h-5" />}
            control={
              <Switch
                checked={privacy.showChanga}
                onCheckedChange={(checked) => onChange('showChanga', checked)}
                aria-label="Show Changa activity"
                className="data-[state=checked]:bg-primary"
              />
            }
          />
        </SettingsSection>

        <SettingsSection
          title="Safety lists"
          description="Control which accounts and words are hidden from your experience"
        >
          <SettingsRow
            id="moderation.blockedUsers"
            title="Blocked accounts"
            description={
              settings.blockedUsers.length === 0
                ? 'No accounts blocked'
                : `${settings.blockedUsers.length} account${settings.blockedUsers.length === 1 ? '' : 's'} blocked`
            }
            icon={<Ban className="w-5 h-5" />}
            control={
              <Button asChild variant="outline" size="sm" className="min-h-10 rounded-xl">
                <Link href="/dashboard/settings/blocked">Manage</Link>
              </Button>
            }
          />
          <SettingsRow
            id="moderation.mutedWords"
            title="Muted words"
            description={
              settings.mutedWords.length === 0
                ? 'No muted words yet'
                : `${settings.mutedWords.length} word${settings.mutedWords.length === 1 ? '' : 's'} muted`
            }
            icon={<VolumeX className="w-5 h-5" />}
            control={
              <Button asChild variant="outline" size="sm" className="min-h-10 rounded-xl">
                <Link href="/dashboard/settings/muted">Manage</Link>
              </Button>
            }
          />
        </SettingsSection>

        <SettingsSection title="Changa contribution consent">
          <ChangaPermissionPreference />
          <div className="px-4 py-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              This is for private human review of your Kiswahili translations only, not AI training
              or public data sharing. Turning this off applies to future contributions. It does not
              withdraw past submissions.
            </p>
            <Link className="mt-2 inline-block underline" href="/privacy-policy#changa-consent">
              How to withdraw permission for a past contribution
            </Link>
          </div>
        </SettingsSection>
      </div>
    </SettingsShell>
  );
};

export default SettingsPrivacyScreen;
