# Settings & Profile

> Unified settings area for Samiati, modelled on T3 Chat's settings page.
> Covers all routes, screens, primitives, data flows, and current status.

## Current status

The settings area is working correctly. All screens are wired to real data sources:

| Area | Persistence | Source of truth |
|------|-------------|-----------------|
| Device settings (theme, accent, text size, chat width, accessibility, muted, blocked, data) | `localStorage` + `useSyncExternalStore` | `src/hooks/useSettings.ts` |
| Account settings (notifications, privacy, consent flags) | Convex `users` row, mirrored locally then pushed | `src/hooks/useAccountSettings.ts` + `AccountSettingsSync.tsx` |
| Appearance (theme/accent/type-scale/accessibility) | Applied to `<html>` globally | `SettingsApplier.tsx` (mounted in root layout) |
| Profile fields (name, bio, avatar, location, cultural background, languages) | Convex `updateProfile` | `EditProfileScreen.tsx` |
| Password / 2FA / sessions / delete | Delegated to Clerk identity provider | `SettingsAccountScreen.tsx` |

## Two scopes

| Scope | Where it lives | Which settings |
|-------|---------------|----------------|
| **Device** | `localStorage` key `samiati:settings:v1` | Appearance, chat behaviour, data usage, muted words, blocked accounts |
| **Account** | Convex `users` row (`notificationPreferences`, `profileVisible`, `showChanga`, `voiceDataAllowed`, `culturalDataAllowed`) | Notification preferences, privacy and consent flags |

Device settings are read through `useSettings()` (a `useSyncExternalStore` store, so writes from other tabs and the reset button stay in sync). Account settings are mirrored locally by `AccountSettingsSync` so the UI is instant, then pushed to Convex with the existing `updateNotificationPreferences` and `updatePrivacy` mutations.


## Appearance settings

Driven from `useApplySettings` (`src/hooks/useSettings.ts`), which writes to `<html>` so choices apply on every screen and survive navigation.

| Setting | Effect |
|---------|--------|
| `theme` | `system` / `light` / `dark` — `system` follows `prefers-color-scheme` live |
| `accent` | Rewrites `--active-accent` / `--active-accent-hover` |
| `textSize` | `html[data-text-size]` → `--app-font-scale` |
| `chatWidth` | `html[data-chat-width]` → `--app-content-width`, used by the chat column |
| `reduceMotion` | `html.reduce-motion` |
| `highContrast` | `html.high-contrast` |

## Account management

Password, two-factor authentication, active sessions and account deletion are owned by the identity provider (Clerk), not by Samiati. The Account screen shows the real values and hands those four actions to the provider's account panel via `openUserProfile()`, rather than faking them.

## Tests

`tests/settings.test.ts` covers:

- every catalogue id is unique;
- every catalogue entry points at a route that exists (`SETTINGS_ROUTES`);
- every catalogue entry maps to a real setting key;
- every device setting is catalogued (so a new setting cannot be added without appearing in search);
- every editable profile field is catalogued;
- search ranking, keyword matching and the empty/unmatched cases;
- the language vocabulary: the levels match the data model, each level has its own icon, and an unknown level falls back safely;
- the account mirror persists changes, queues them for the server, and does not let a stale server snapshot overwrite an unsaved local edit.

## Known minor items

- `SettingsHelpScreen` uses `material-symbols-outlined` for the AI avatar icon (`auto_awesome`) — this is the only remaining non-lucide icon in the settings area and is cosmetic only.
- `/settings/billing` uses `userId="current" as any` and is not wired to auth; it's outside the `/dashboard/settings` scope.
- `FAQItem` keeps an unused `isOpen` state (the SettingsSection-based FAQ doesn't toggle open/closed); harmless but could be simplified.
