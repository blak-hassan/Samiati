# Settings & Profile

> Unified settings area for Samiati, modelled on T3 Chat's settings page.

## Current status

The settings area is working correctly. All screens are wired to real data sources:

| Area | Persistence | Source of truth |
|------|-------------|-----------------|
| Device settings | `localStorage` + `useSyncExternalStore` | `src/hooks/useSettings.ts` |
| Account settings | Convex `users` row, mirrored then pushed | `src/hooks/useAccountSettings.ts` + `AccountSettingsSync.tsx` |
| Appearance | Applied to `<html>` globally | `SettingsApplier.tsx` (root layout) |
| Profile fields | Convex `updateProfile` | `EditProfileScreen.tsx` |
| Password / 2FA / sessions / delete | Delegated to Clerk | `SettingsAccountScreen.tsx` |

## Two scopes

| Scope | Where it lives | Which settings |
|-------|---------------|----------------|
| **Device** | `localStorage` key `samiati:settings:v1` | Appearance, chat behaviour, data usage, muted words, blocked accounts |
| **Account** | Convex `users` row | Notification preferences, privacy and consent flags |

Device settings use `useSettings()` (`useSyncExternalStore`). Account settings are mirrored by `AccountSettingsSync` then pushed via `updateNotificationPreferences` / `updatePrivacy`.

## File map

### Foundation

| File | Purpose |
|------|---------|
| `src/lib/settings.ts` | Types, defaults, settings catalogue, search scoring |
| `src/lib/accountSettings.ts` | Account-scoped mirror + pending-change queue |
| `src/hooks/useSettings.ts` | Device settings store, `useApplySettings`, reset helpers |
| `src/hooks/useAccountSettings.ts` | Read/update account settings |

### Shared UI

| File | Purpose |
|------|---------|
| `src/components/settings/SettingsShell.tsx` | Header + section navigation rail |
| `src/components/settings/SettingsRow.tsx` | Row: icon, title, description, control, reset |
| `src/components/settings/SettingsSection.tsx` | Grouped card, "Advanced" disclosure |
| `src/components/settings/SettingsSelect.tsx` | Styled native select |
| `src/components/settings/SettingsSearch.tsx` | Search across settings |
| `src/components/settings/RestoreDefaultsButton.tsx` | "Restore defaults" dialog |
| `src/components/settings/SettingsApplier.tsx` | Applies theme/accent/scale to `<html>` |
| `src/components/settings/AccountSettingsSync.tsx` | Mirror ↔ Convex sync |

### Screens

| Route | Screen | Status |
|-------|--------|--------|
| `/dashboard/settings` | `SettingsScreen` | Searchable directory, uses `SettingsShell` |
| `/dashboard/settings/appearance` | `SettingsAppearanceScreen` | Theme, accent, type scale, layout, accessibility, chat behaviour |
| `/dashboard/settings/account` | `SettingsAccountScreen` | Real Clerk email, 2FA, sessions, delete (delegated to Clerk) |
| `/dashboard/settings/notifications` | `SettingsNotificationsScreen` | Persisted to account via Convex |
| `/dashboard/settings/privacy` | `SettingsPrivacyScreen` | Visibility, consent, safety |
| `/dashboard/settings/data` | `SettingsDataScreen` | Data saver, media quality, export, delete |
| `/dashboard/settings/muted` | `SettingsMutedScreen` | Persisted muted words |
| `/dashboard/settings/blocked` | `SettingsBlockedScreen` | Persisted blocked accounts |
| `/dashboard/settings/help` | `SettingsHelpScreen` | AI help chat + FAQ |
| `/dashboard/settings/languages` | `ManageLanguagesScreen` | Persisted via `updateProfile` |

Outside `/dashboard/settings`:
- `/dashboard/profile` — `ProfileScreen` (privacy shares account-settings mirror)
- `/dashboard/edit-profile` — `EditProfileScreen` (validation + save via `updateProfile`)
- `/settings/billing` — placeholder, not wired to auth

## Appearance settings

Driven from `useApplySettings` (`src/hooks/useSettings.ts`), writes to `<html>`.

| Setting | Effect |
|---------|--------|
| `theme` | `system` / `light` / `dark` |
| `accent` | Rewrites `--active-accent` / `--active-accent-hover` |
| `textSize` | `html[data-text-size]` → `--app-font-scale` |
| `chatWidth` | `html[data-chat-width]` → `--app-content-width` |
| `reduceMotion` | `html.reduce-motion` |
| `highContrast` | `html.high-contrast` |

## Account management

Password, 2FA, sessions, deletion are owned by Clerk. The Account screen shows real values and hands those actions to Clerk's panel via `openUserProfile()`.

## Tests

`tests/settings.test.ts` covers: unique catalogue ids; valid routes; real setting keys; all device settings catalogued; all profile fields catalogued; search ranking/matching; language vocabulary; account mirror persistence.

## Known minor items

- `SettingsHelpScreen` uses `material-symbols-outlined` for the AI avatar icon — cosmetic only.
- `/settings/billing` uses `userId="current" as any` — not wired to auth.
