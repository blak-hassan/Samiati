'use client';

import { useState } from 'react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { ShieldCheck } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { isDemoMode } from '@/lib/appMode';
import { Switch } from '@/components/ui/switch';
import SettingsRow from '@/components/settings/SettingsRow';

const title = 'Remember private-review permission';

function PermissionRow({
  remember = false,
  message,
  onChange,
  pending = false,
}: {
  remember?: boolean;
  message: string;
  onChange?: (remember: boolean) => void;
  pending?: boolean;
}) {
  return (
    <SettingsRow
      id="privacy.changaRememberPermission"
      title={title}
      description={message}
      icon={<ShieldCheck className="size-5" />}
      control={
        <Switch
          checked={remember}
          disabled={!onChange || pending}
          onCheckedChange={onChange}
          aria-label={title}
          aria-busy={pending}
        />
      }
    />
  );
}

function ConnectedPreference() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const preference = useQuery(api.changa.permissionPreferences.get, isAuthenticated ? {} : 'skip');
  const setRemember = useMutation(api.changa.permissionPreferences.setRemember);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  if (isLoading || (isAuthenticated && preference === undefined)) {
    return <PermissionRow message="Loading your Changa preference…" />;
  }
  if (!isAuthenticated || preference?.status !== 'ready') {
    return <PermissionRow message="Sign in to manage this preference on your Samiati account." />;
  }

  async function change(remember: boolean) {
    setSaving(true);
    setError(false);
    try {
      await setRemember({ remember });
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PermissionRow
        remember={preference.remember}
        message={
          !preference.remember
            ? 'Changa asks for permission with each contribution.'
            : preference.remembered
              ? 'Changa remembers the permission you gave for private human review.'
              : 'Changa will remember your choice only after you agree to private human review.'
        }
        onChange={change}
        pending={saving}
      />
      {error && (
        <p role="alert" className="px-4 py-3 text-sm text-destructive">
          Could not save your Changa preference. Try again.
        </p>
      )}
    </>
  );
}

export default function ChangaPermissionPreference() {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <PermissionRow message="This preference is available when connected to your Samiati account." />
    );
  }
  return <ConnectedPreference />;
}
