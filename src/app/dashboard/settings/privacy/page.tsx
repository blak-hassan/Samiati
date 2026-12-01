'use client';

import SettingsPrivacyScreen from '@/components/screens/SettingsPrivacyScreen';
import { useAccountSettings } from '@/hooks/useAccountSettings';

export default function SettingsPrivacyPage() {
  const { privacy, setPrivacyPreference } = useAccountSettings();

  return <SettingsPrivacyScreen privacy={privacy} onChange={setPrivacyPreference} />;
}
