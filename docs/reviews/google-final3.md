# Samiati UX/UI Experience Review — Final Pass 3

**Reviewer:** Independent UX/UI Review Sub-Agent
**Scope:** Desktop (`1280x800`) and mobile (`390x844`) screenshots in `docs/reviews/screenshots/` + source verification of the latest polish pass.

---

## Ratings (1–10)

| Dimension | Score | Notes |
| --- | --- | --- |
| **Overall** | **8.7 / 10** | Strong visual craft and cohesive journeys, but held back from 9.7+ by a critical regression in demo `Settings -> Account` (and sibling demo settings pages) where `SettingsRow` titles and controls do not render at all. |
| **UI looks** | **8.8 / 10** | Warm, distinctive editorial aesthetic across almost every screen; dragged down by blank/broken rows on `Settings -> Account` and minor mobile wrapping/clipping details. |
| **UX / usability** | **8.0 / 10** | Most flows are intuitive and well-proportioned, but demo `Settings -> Account` (and other demo settings sections using the same branch) renders invisible titles and missing buttons/switches, breaking core settings usability. |
| **User feel** | **9.1 / 10** | Culturally grounded, calm, and honest about demo/beta boundaries without feeling barren or generic. |
| **User journey coherence** | **8.9 / 10** | Cohesive cross-surface navigation (`Chat`, `Rada`, `Mushenee`, `Changa`, `Profile`, `Languages`, `Pricing`, `Billing`, `Onboarding`, `Auth`), interrupted only when landing in demo settings pages where controls disappear. |
| **General feel** | **8.8 / 10** | Feels close to a production-grade flagship experience once the `SettingsRow` prop mismatch is fixed. |

---

## Verification of Latest Polish Pass Fixes

### 1. Pricing header & padding — **Verified**
- **Source:** [src/app/pricing/page.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/app/pricing/page.tsx#L27-L39)
- **Screenshots:** `pricing-desktop.png`, `pricing-mobile.png`
- `PublicPageHeader` with `SamiatiLogo` and `pt-10 pb-16` main padding looks balanced and clean on both desktop and mobile.

### 2. Progress bar `max` calculation — **Verified**
- **Source:** [src/components/ui/progress.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/components/ui/progress.tsx#L8-L33), [src/demo/DemoBilling.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/DemoBilling.tsx#L22-L27)
- **Screenshots:** `billing-desktop.png`, `billing-mobile.png`
- `Progress` now computes `(clampedValue / safeMax) * 100`. The billing usage bar accurately reflects `72 of 300` (~24%) on both desktop and mobile.

### 3. Sticky header offset — **Verified**
- **Source:** [src/components/settings/SettingsShell.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/components/settings/SettingsShell.tsx#L89-L92)
- **Screenshots:** `settings-appearance-desktop.png`, `settings-account-desktop.png`
- The desktop settings rail uses `lg:top-[calc(4rem+var(--demo-toolbar-offset))]` and `lg:max-h-[calc(100dvh-4rem-var(--demo-toolbar-offset))]`, aligning cleanly beneath the demo toolbar and settings header.

### 4. `SavedConversations` mobile layout — **Verified (with minor polish remaining)**
- **Source:** [src/components/screens/SavedConversationsScreen.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/components/screens/SavedConversationsScreen.tsx#L466-L485)
- **Screenshots:** `saved-conversations-desktop.png`, `saved-conversations-mobile.png`
- Titles wrap cleanly (`line-clamp-2`) and cards no longer crush on `390px`.
- **Minor remaining issue:** In `saved-conversations-mobile.png`, the metadata separator dot (`<span className="w-1 h-1 bg-border rounded-full" />` at line 482) stays at the end of line 1 (`KISWAHILI  2 Messages ·`) while `Dec 1, 2026` wraps to line 2, leaving a dangling bullet.

### 5. `Settings -> Account` using `SettingsSection` / `SettingsRow` — **BROKEN (Critical Regression)**
- **Source:** [src/demo/ecosystem/DemoEcosystemRoute.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/ecosystem/DemoEcosystemRoute.tsx#L502-L557) vs. [src/components/settings/SettingsRow.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/components/settings/SettingsRow.tsx#L7-L25)
- **Screenshots:** `settings-account-desktop.png`, `settings-account-mobile.png`
- **Root cause:** `SettingsRow` expects `title` and `control` props, not `label` and `children`. In `DemoEcosystemRoute.tsx` (lines 507–556), every `<SettingsRow>` passes `label={...}` and puts its `<Button>` / `<Switch>` inside `children`.
- **Visible impact in screenshots:**
  - **Profile & identity:** Shows only the user icon and `amina@example.test · Nairobi, Kenya` — missing `Amina Njeri` and the `Edit profile` button.
  - **Security & preferences:** Renders an empty card containing only a shield icon — no setting title and no `<Switch>`.
  - **Password & billing:** Renders only descriptions (`Review the local password update flow`, `View usage, plans, and sample invoices`) — missing `Password`, `Plan & billing`, `Change password` button, and `Manage billing` button.
  - Because this same JSX branch renders other demo settings sections (`notifications`, `privacy`, `data`, `general`), those sections suffer the same missing-label and missing-switch bug.

### 6. `DemoNav` compact route-aware tabs — **Verified (with minor mobile clipping)**
- **Source:** [src/demo/ecosystem/DemoEcosystemRoute.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/ecosystem/DemoEcosystemRoute.tsx#L143-L219)
- **Screenshots:** `communities-*.png`, `messages-*.png`, `changa-*.png`, `profile-*.png`
- Route-aware tab groups (`Feed / Communities / Messages / Notifications`, `Changa / Review / Challenges`, `Profile / Settings`) dramatically reduce clutter.
- **Minor remaining issue:** On `390px` mobile (`communities-mobile.png`, `messages-mobile.png`), `Notifications` clips to `Notifica` at the right edge with no subtle scroll-fade cue (slightly tighter horizontal padding or gap would let all 4 tabs fit without clipping).

### 7. Community thread binding — **Verified**
- **Source:** [src/demo/ecosystem/store.ts](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/ecosystem/store.ts#L13-L20), [src/demo/ecosystem/store.ts](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/ecosystem/store.ts#L126-L136), [src/demo/ecosystem/DemoEcosystemRoute.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/ecosystem/DemoEcosystemRoute.tsx#L281-L299)
- `DemoThread` includes `communityId`, `demo-group-1` is bound to `demo-community-1`, and `DemoEcosystemRoute` resolves community threads via `communityId`.

### 8. Recovery CTA in `DemoAuthScreen` — **Verified**
- **Source:** [src/demo/DemoAuthScreen.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/DemoAuthScreen.tsx#L41-L49)
- **Screenshots:** `sign-in-desktop.png`, `sign-in-mobile.png`
- Recovery completion provides a `Continue to sign in` CTA preserving `redirect_url`, and the sign-in card cleanly links to `Try account creation`, `Account recovery`, and `Back to chat`.

### 9. Kikuyu / Dholuo starter prompts in `SuggestionSentences` — **Verified**
- **Source:** [src/components/search/SuggestionSentences.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/components/search/SuggestionSentences.tsx#L17-L26)
- Localized titles, descriptions, and queries for Kiswahili (`sw`), Kikuyu (`ki`), and Dholuo (`luo`) are in place with proper `lang` attributes and dynamic header copy (`Prompts in <Language>`).

---

## Why It Is Still Below 9.7 & What Remains to Improve

1. **Fix the `SettingsRow` prop mismatch in `DemoEcosystemRoute.tsx` (Blocker):**
   - Replace `label={...}` with `title={...}` and move child `<Button>` / `<Switch>` elements into `control={...}` across lines 507–556 of [src/demo/ecosystem/DemoEcosystemRoute.tsx](file:///C:/Users/pc/Documents/samiati-1.0/src/demo/ecosystem/DemoEcosystemRoute.tsx#L507-L556).
   - Re-verify `settings-account-desktop.png` and `settings-account-mobile.png` (plus `notifications` / `privacy` / `data` / `general`) to confirm all titles, switches, and action buttons render cleanly.
2. **Polish `SavedConversationsScreen` mobile metadata wrapping (Minor):**
   - Hide the separator dot on narrow viewports (`hidden sm:inline-block`) or keep `2 Messages · Dec 1, 2026` grouped in a `whitespace-nowrap` span so a bullet never dangles at the end of line 1 on `390px`.
3. **Polish `DemoNav` mobile tab fit (Minor):**
   - Slightly tighten mobile tab padding (`px-2.5 sm:px-3.5`) or add a subtle right-edge fade mask so `Notifications` does not clip mid-word (`Notifica`) on `390px` viewports.
