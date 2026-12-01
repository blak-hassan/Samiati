'use client';

import SettingsHelpScreen from '@/components/screens/SettingsHelpScreen';
import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

export default function SettingsHelpPage() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isHydrated) {
    return null;
  }

  return <SettingsHelpScreen />;
}
