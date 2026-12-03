# OpenAI independent initial review

Reviewer: OpenAI Codex (gpt-6.1-sol). Date: 2026-12-02. This is an independent assessment of the initial app before the parent's implementation pass. Scores are subjective review judgments, not measured user satisfaction.

| Dimension | Score / 10 |
|---|---:|
| UI looks | 7.3 |
| UX / usability | 6.3 |
| User feel | 6.6 |
| User journey | 5.8 |
| Overall | 6.5 |

The app has a recognizable warm African-inspired identity, competent spacing, useful language support, and a surprisingly attractive editorial discovery surface. It feels like several promising prototypes joined together. The core issue is whether users can understand and trust what is actually available. Giving this 9.7 would be dishonest.

## Evidence and coverage

I inspected the running app in my own T3 preview tab at 1280×800 and 390×844. Routes visited: `/dashboard`, `/dashboard/discover`, `/dashboard/contributions`, `/dashboard/settings`, `/pricing`, `/languages`, `/sign-in`, `/dashboard/messages`. I opened the language selector and sent one harmless local demo question to inspect the queued, running, and completed response states. No paid action, account edit, contribution submission, or live model invocation was performed. The app is in local demo mode: mock identity, mock chat answer, local Changa sample content, authentication unavailable. Live AI quality, actual sign-in, account persistence, billing and multiuser behavior are not verified.

Saved baseline screenshots:

- Desktop home: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx60hj3b-ee10f649.png`
- Mobile home: `C:\Users\pc\.t3\userdata\browser-artifacts\browser-screenshot-localhost-mx60hpc4-96e317b8.png`

## Ranked findings

1. **The main screen does not explain the product.** `/dashboard`, `src/components/screens/HomeSearchScreen.tsx:585`: the only headline is screen-reader-only; a large logo repeats the sidebar logo, and the user gets no visible explanation of what Samiati can do. The prompt cards are generic writing/knowledge tasks rather than an evident African-language reason to choose this app. Replace the duplicated centerpiece with an actual welcome, clear value statement, and specific task examples.

2. **Navigation requires users to decode product nicknames and leads to unavailable features.** `src/components/shared/AppSidebar.tsx`: Kaanze, Session, Changa, and Mushenee do not explain new chat, conversations, language contribution, or messages. Mushenee opens an unavailable beta page. The strongest adjacent feature, Rada discovery, is hidden behind a compass icon with accessible label `Rada...` (`HomeSearchScreen.tsx:548`). Keep the cultural names with short descriptive subtitles, add a visible discovery label, and state unavailable features before users enter them.

3. **Availability is inconsistent and damages trust.** `/dashboard` offers no obvious demo notice until after the first question returns “Local demo answer.” `/dashboard/settings` presents Mock User, 100% remaining usage, and a reset in 706h 1m. `/sign-in` instructs the visitor to configure Clerk and Convex environment variables. Those are implementation details. Explain demo availability before the primary action, avoid implying a measured allowance, and give user-oriented recovery links.

4. **Pricing markets a purchase journey that cannot complete.** `/pricing`, `src/components/pricing/UpgradePlans.tsx`: Pro claims “Our most powerful models and agents,” offers Ksh500 / Ksh2000 without explaining the difference, and “Upgrade to Pro” navigates to billing help because billing is deferred. This is an expectation failure, not merely an absent feature. Show planned availability honestly, make the CTA request access or contact support, and describe actual plan benefits when specified by the product owner.

5. **The composer promises a nonexistent modality.** `src/components/search/SearchHero.tsx`: placeholder “Andika au ongea…” / “Type or Speak…” promises speaking, while voice is unavailable and that fact is visually hidden in `sr-only` helper text. Use text-only wording unless an actual voice callback is present. Show a brief keyboard hint when appropriate.

6. **The mobile first-use screen is unnecessarily bulky.** At 390×844, each of three prompt cards is 112px tall and they occupy 352px together. The large logo card takes another 226px. This creates an expansive reading exercise around a simple chat box. Reduce mobile card height, strengthen the single primary action, and tune the large desktop whitespace. Preserve the generous touch targets.

7. **Discovery is attractive but semantically muddy.** `/dashboard/discover` has a useful topical rail, attractive editorial typography, sources, save controls, and a sensible quick read section. However “Rada...” names both the feature and an understand action; newcomers cannot predict the result. Some feed excerpts end midword or include publisher boilerplate (“The post Braz”), and an observed lead sports article is categorized Kenya while an appointment item appears under World. Label the action “Understand” and improve content cleanup/classification. These content observations do not assert the underlying article facts are correct.

8. **The overall product loses spatial continuity.** Chat has a sidebar; discovery, settings, Changa and public pages switch to independent full-page shells with back arrows. Returning is possible, but there is no persistent simple “Chat / Discover / Contribute” mental model. A concise consistent navigation layer would improve the journey. This is a larger change than adding a cosmetic header.

## Five highest-impact improvements

1. Give the home screen a real visible purpose, a concise personal welcome, and culturally relevant examples that fill a draft rather than silently submit.
2. Add descriptive navigation labels, a visible Discover entry, and truthful availability states for deferred destinations.
3. Make demo/account/usage limitations explicit at the point where they matter; remove unsupported usage numbers and technical setup instructions from user-facing recovery.
4. Correct the voice promise and pricing CTA so both describe actions users can actually complete.
5. Compact the mobile prompt list and unify the information hierarchy across home, discovery, settings and Changa.

## What already works

- Warm brown, cream and orange palette is distinctive and fairly consistent.
- The language picker is searchable, has good touch targets, a checked current language, bounded scrolling, and clear availability explanations.
- Text chat transitions visibly from working state to a response with copy and feedback controls, with a fixed composer on mobile.
- Changa clearly labels local sample content and its practice-only persistence. Its task cards explain concrete contribution types.
- Rada is the strongest visual surface: editorial headlines, images, sources, sections and topical navigation give it substance.
- Public language browsing exposes experimental versus planned support rather than claiming everything works.

## What blocks 9.7

UI polish can plausibly improve the visible experience substantially. A 9.7 app requires the core value to work reliably, real sign-in and persistence, trustworthy language quality, genuinely usable cross-feature navigation, fully defined billing when offered, and validation with real users on mobile. Those conditions are not established by this local demo. A final reassessment should separately distinguish improved interface quality from unverified live service readiness, and should keep remaining scores below 9.7 if those gaps remain.
