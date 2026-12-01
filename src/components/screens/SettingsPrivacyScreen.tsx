'use client';

import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import SettingsRow from '@/components/settings/SettingsRow';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingsShell from '@/components/settings/SettingsShell';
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

        <SettingsSection title="Data consent">
          <div className="px-4 py-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Your data contributions on Changa will be used to train the model.
            </p>
          </div>
        </SettingsSection>
      </div>
    </SettingsShell>
  );
};

export default SettingsPrivacyScreen;
