'use client';

import React, { useMemo, useState } from 'react';
import { Check, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NotificationBell } from '@/components/shared/NotificationBell';
import SettingsSection from '@/components/settings/SettingsSection';
import AccountPageHeader from '@/components/settings/AccountPageHeader';
import LanguageEditor from '@/components/profile/LanguageEditor';
import { NavigateFn, LanguageSkill } from '@/types';

interface Props {
  navigate: NavigateFn;
  goBack: () => void;
  unreadCount?: number;
  languages: LanguageSkill[];
  deviceOnly?: boolean;
  /** Persists the language list. Rejects with a message when the save fails. */
  onSave: (languages: LanguageSkill[]) => Promise<void>;
}

/**
 * Manage the languages on your profile.
 *
 * The old version only updated local component state — in production that
 * meant the list was thrown away on the next render. It now shares the
 * language editor with the edit-profile screen and saves through the
 * `updateProfile` mutation.
 */
const ManageLanguagesScreen: React.FC<Props> = ({
  navigate,
  goBack,
  unreadCount = 0,
  languages,
  deviceOnly = false,
  onSave,
}) => {
  const [saved, setSaved] = useState<LanguageSkill[]>(languages);
  const [draft, setDraft] = useState<LanguageSkill[]>(languages);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const isDirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);

  const handleSave = async () => {
    if (!isDirty || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSave(draft);
      setSaved(draft);
      setSavedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your languages.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AccountPageHeader
        title="Languages"
        onBack={goBack}
        actions={
          <>
            {isDirty && (
              <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                Unsaved
              </span>
            )}
            <NotificationBell unreadCount={unreadCount} onNavigate={navigate} />
          </>
        }
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl space-y-5 px-4 pt-6 pb-32 sm:px-8"
      >
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4"
          >
            <p className="text-sm font-bold text-destructive">{error}</p>
          </div>
        ) : null}

        {savedAt && !isDirty && !error ? (
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-rasta-green/30 bg-rasta-green/5 p-4"
          >
            <Check className="w-5 h-5 text-rasta-green shrink-0" />
            <p className="text-sm font-bold text-foreground">
              {deviceOnly
                ? 'Your demo languages have been updated.'
                : 'Your languages have been updated.'}
            </p>
          </div>
        ) : null}

        <SettingsSection
          title="Your languages"
          description={
            deviceOnly
              ? 'Add your languages and proficiency. Changes apply to this demo profile in this browser.'
              : 'Add the languages you speak and set your level in each. These appear on your profile.'
          }
        >
          <div className="p-4">
            <LanguageEditor languages={draft} onChange={setDraft} />
          </div>
        </SettingsSection>
      </main>

      <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur-md border-t border-border z-40 px-4 sm:px-6 py-4">
        <div className="mx-auto flex max-w-4xl gap-3 sm:px-4">
          <Button
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="min-h-11 flex-1 rounded-xl"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving…' : 'Save Languages'}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setDraft(saved)}
            disabled={!isDirty || isSaving}
            className="min-h-11 rounded-xl px-5 text-muted-foreground"
          >
            <Undo2 className="w-4 h-4" />
            Discard
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ManageLanguagesScreen;
