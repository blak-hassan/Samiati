'use client';

import { useSettings } from '@/hooks/useSettings';
import { PRODUCT_LANGUAGES } from '@/lib/productLanguages';
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Key, Save, Undo2, User as UserIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { NotificationBell } from '@/components/shared/NotificationBell';
import SettingsSection from '@/components/settings/SettingsSection';
import AccountPageHeader from '@/components/settings/AccountPageHeader';
import SettingsField from '@/components/settings/SettingsField';
import SettingsRow from '@/components/settings/SettingsRow';
import LanguageEditor from '@/components/profile/LanguageEditor';
import { Screen, User, LanguageSkill } from '@/types';
import { ProfilePatch, PROFILE_FIELD_LIMITS } from '@/lib/profile';
import { CULTURAL_BACKGROUNDS } from '@/lib/languages';

/** The fields the profile can be updated with. */
export type { ProfilePatch };

interface Props {
  navigate: (screen: Screen) => void;
  goBack: () => void;
  unreadCount?: number;
  user: User;
  languages: LanguageSkill[];
  /** Persists the profile. Rejects with a message when the save fails. */
  canUploadPhoto?: boolean;
  onSave: (patch: ProfilePatch, photo?: File | null) => Promise<string | void>;
}

const MAX_NAME_LENGTH = PROFILE_FIELD_LIMITS.name;
const MAX_BIO_LENGTH = PROFILE_FIELD_LIMITS.bio;
const MAX_LOCATION_LENGTH = PROFILE_FIELD_LIMITS.location;

interface Draft {
  name: string;
  bio: string;
  location: string;
  culturalBackground: string;
  avatar: string;
  languages: LanguageSkill[];
}

/**
 * Edit profile.
 *
 * This screen used to be a mock-up: the name was hard-coded to
 * "Amina Diallo", the avatar was a hard-coded Google URL, the proficiency
 * buttons offered "Beginner / Intermediate / Fluent" — levels the data model
 * does not store — and the "Save Changes" button had no handler at all.
 *
 * It is now a real editor: it loads the current values, tracks unsaved
 * changes, validates them, and saves through the `updateProfile` mutation
 * (which enforces the same limits server-side).
 */
const EditProfileScreen: React.FC<Props> = ({
  navigate,
  goBack,
  unreadCount = 0,
  user,
  languages,
  onSave,
  canUploadPhoto,
}) => {
  const [saved, setSaved] = useState<Draft>(() => ({
    name: user.name ?? '',
    bio: user.bio ?? '',
    location: user.location ?? '',
    culturalBackground: user.culturalBackground ?? '',
    avatar: user.avatar ?? '',
    languages,
  }));
  const [draft, setDraft] = useState<Draft>(saved);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const { settings, updateSetting } = useSettings();
  const [photo, setPhoto] = useState<File | null | undefined>();
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!photo) return;
    const reader = new FileReader();
    reader.onload = () => setPreview(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(photo);
    return () => {
      reader.onload = null;
      reader.abort();
    };
  }, [photo]);

  const draftChanged = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(saved),
    [draft, saved]
  );

  const isDirty = draftChanged || photo !== undefined;
  const nameError =
    draft.name.trim().length === 0
      ? 'Your name cannot be empty.'
      : draft.name.length > MAX_NAME_LENGTH
        ? `Your name can be at most ${MAX_NAME_LENGTH} characters.`
        : null;
  const bioError =
    draft.bio.length > MAX_BIO_LENGTH
      ? `Your bio can be at most ${MAX_BIO_LENGTH} characters.`
      : null;
  const locationError =
    draft.location.length > MAX_LOCATION_LENGTH
      ? `Your location can be at most ${MAX_LOCATION_LENGTH} characters.`
      : null;
  const avatarError =
    draft.avatar.trim() !== '' &&
    draft.avatar !== saved.avatar &&
    !/^https?:\/\//i.test(draft.avatar.trim())
      ? 'The avatar must be a link starting with http:// or https://'
      : null;

  const hasValidationError = Boolean(nameError || bioError || locationError || avatarError);

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const handleDiscard = () => {
    setPhoto(undefined);
    setDraft(saved);
    setError(null);
  };

  const handleSave = async () => {
    if (!isDirty || isSaving || hasValidationError) return;
    setIsSaving(true);
    setError(null);
    try {
      const avatar = await onSave(
        {
          name: draft.name.trim(),
          bio: draft.bio.trim(),
          location: draft.location.trim(),
          culturalBackground: draft.culturalBackground,
          avatar: draft.avatar.trim(),
          languages: draft.languages,
        },
        photo
      );
      const next = { ...draft, avatar: avatar ?? draft.avatar };
      setDraft(next);
      setSaved(next);
      setPhoto(undefined);
      setSavedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AccountPageHeader
        title="Edit Profile"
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

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 pt-6 pb-32 sm:px-8">
        <fieldset disabled={isSaving} className="min-w-0 space-y-6">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
            <Avatar className="size-28 border border-border/70">
              <AvatarImage
                src={photo === null ? undefined : photo ? preview : draft.avatar || undefined}
                alt={draft.name}
                className="object-cover"
              />
              <AvatarFallback className="text-3xl">{draft.name[0] ?? '?'}</AvatarFallback>
            </Avatar>
            {canUploadPhoto && (
              <label className="text-sm font-semibold">
                Change photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={isSaving}
                  className="mt-2 block w-full max-w-xs text-sm"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    if (
                      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
                      file.size > 5 * 1024 * 1024
                    ) {
                      setError('Choose a JPG, PNG or WebP image under 5 MB.');
                      return;
                    }
                    setError(null);
                    setPreview('');
                    setPhoto(file);
                  }}
                />
              </label>
            )}
            {(photo || (draft.avatar && photo !== null)) && (
              <Button
                variant="ghost"
                disabled={isSaving}
                onClick={() => {
                  setPhoto(canUploadPhoto ? null : undefined);
                  update('avatar', '');
                }}
              >
                Remove photo
              </Button>
            )}
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4"
            >
              <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-destructive">Could not save your profile</p>
                <p className="text-xs text-muted-foreground mt-1">{error}</p>
              </div>
            </div>
          ) : null}

          {savedAt && !isDirty && !error ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-2xl border border-rasta-green/30 bg-rasta-green/5 p-4"
            >
              <Check className="w-5 h-5 text-rasta-green shrink-0" />
              <p className="text-sm font-bold text-foreground">Your profile has been updated.</p>
            </div>
          ) : null}

          <SettingsSection title="Profile">
            <SettingsField
              title="Full name"
              description="How your name appears across Samiati."
              htmlFor="profile-name"
              error={nameError ?? undefined}
            >
              <Input
                id="profile-name"
                value={draft.name}
                onChange={(event) => update('name', event.target.value)}
                maxLength={MAX_NAME_LENGTH + 20}
                className="min-h-11 rounded-xl border-input bg-background px-4"
                placeholder="Enter your full name"
              />
            </SettingsField>

            <SettingsField
              title="Bio"
              description="A short introduction for other members."
              htmlFor="profile-bio"
              error={bioError ?? undefined}
              hint={`${draft.bio.length} / ${MAX_BIO_LENGTH}`}
            >
              <textarea
                id="profile-bio"
                value={draft.bio}
                onChange={(event) => update('bio', event.target.value)}
                rows={4}
                placeholder="Tell the community about yourself and the languages you care about…"
                className="w-full resize-y rounded-xl border border-input bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
            </SettingsField>

            <SettingsField
              title="Location"
              description="Where you are based. Optional."
              htmlFor="profile-location"
              error={locationError ?? undefined}
            >
              <Input
                id="profile-location"
                value={draft.location}
                onChange={(event) => update('location', event.target.value)}
                maxLength={MAX_LOCATION_LENGTH + 20}
                className="min-h-11 rounded-xl border-input bg-background px-4"
                placeholder="Nairobi, Kenya"
              />
            </SettingsField>

            <SettingsField
              title="Cultural background"
              description="The culture you most identify with."
              htmlFor="profile-culture"
            >
              <select
                id="profile-culture"
                value={draft.culturalBackground}
                onChange={(event) => update('culturalBackground', event.target.value)}
                className="min-h-11 w-full rounded-xl border border-input bg-background px-4 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <option value="">Not set</option>
                {CULTURAL_BACKGROUNDS.map((background) => (
                  <option key={background} value={background}>
                    {background}
                  </option>
                ))}
              </select>
            </SettingsField>

            <SettingsField
              title="Profile picture"
              description="A direct link to your profile picture."
              htmlFor="profile-avatar"
              error={avatarError ?? undefined}
            >
              <Input
                id="profile-avatar"
                value={draft.avatar}
                onChange={(event) => {
                  setPhoto(undefined);
                  update('avatar', event.target.value);
                }}
                className="min-h-11 rounded-xl border-input bg-background px-4"
                placeholder="https://example.com/photo.jpg"
              />
            </SettingsField>
          </SettingsSection>

          <SettingsSection
            title="Languages"
            description="The languages you speak and the level you are at in each."
          >
            <div className="p-4">
              <label className="mb-4 block text-sm font-semibold">
                Default chat language on this device
                <select
                  className="mt-2 block w-full rounded-xl border bg-background p-3"
                  value={settings.preferredLanguage}
                  onChange={(event) => updateSetting('preferredLanguage', event.target.value)}
                >
                  {PRODUCT_LANGUAGES.filter(
                    (language) =>
                      language.text === 'configured' || language.code === settings.preferredLanguage
                  ).map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name}
                    </option>
                  ))}
                </select>
              </label>
              <LanguageEditor
                languages={draft.languages}
                onChange={(next) => update('languages', next)}
              />
            </div>
          </SettingsSection>

          <SettingsSection title="Account">
            <SettingsRow
              title="Username"
              description={`${user.handle.replace('@', '')} — managed by your sign-in provider`}
              icon={<UserIcon className="w-5 h-5" />}
            />
            <SettingsRow
              title="Change password"
              description="Update the password you sign in with"
              icon={<Key className="w-5 h-5" />}
              onClick={() => navigate(Screen.CHANGE_PASSWORD)}
            />
          </SettingsSection>
        </fieldset>
      </main>

      {/* Sticky action bar */}
      <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur-md border-t border-border z-40 px-4 sm:px-6 py-4">
        <div className="mx-auto flex max-w-4xl gap-3 sm:px-4">
          <Button
            onClick={handleSave}
            disabled={!isDirty || isSaving || hasValidationError}
            className="min-h-11 flex-1 rounded-xl"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving…' : 'Save Changes'}
          </Button>
          <Button
            variant="ghost"
            onClick={handleDiscard}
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

export default EditProfileScreen;
