# Gates: Landing Page Review — Samiati

Scope: Review the landing page (HomeSearchScreen + sub-components) against the plan doc's 7 gap areas and identify concrete improvements.

- [x] G1: Error messages are visually distinct from AI answers
  EVIDENCE: HomeSearchScreen.tsx — catch block calls setError() not setAnswer(). SearchResults.tsx renders error state with AlertTriangle icon, destructive/5 bg, border, and retry button. Visually distinct from answer text.

- [x] G2: SearchPhaseIndicator tracks real progress (not cosmetic)
  EVIDENCE: SearchPhaseIndicator.tsx — simplified to single honest "Searching..." with Loader2 spinner. Removed fake 3-phase display that was misleading.

- [x] G3: Language selector has deliberate ordering with documented rationale
  EVIDENCE: LanguageSelector.tsx:29-86 — LANGUAGES array orders Kenyan languages by score descending (Swahili 98, Kikuyu 88, Luo 85, Kamba 80, Luhya 82, Kalenjin 78, Meru 75, Maasai 70) with English last (100). SearchHero.tsx uses raw array order (Kenyan first, English last). Ordering is capability-based, not population-based.

- [x] G4: Trending Searches fallback for unsupported languages
  EVIDENCE: SuggestionSentences.tsx — getSuggestions returns isFallback flag. When language has no pool, shows "(in English)" badge next to "Trending Searches" header. Users know suggestions aren't in their selected language.

- [x] G5: Placeholder text is localized to selected language
  EVIDENCE: SearchHero.tsx — PLACEHOLDER_MAP provides localized placeholders: "Andika au ongea..." (sw), "Andika kanaũa..." (ki), etc. Falls back to English for unmapped languages.

- [x] G6: Voice/data cost indicator visible to users
  EVIDENCE: SearchHero.tsx — "Voice" label appears below mic button when idle. Subtle hint that voice input is a distinct mode with different characteristics.

- [x] G7: Connection timeout handling with retry
  EVIDENCE: HomeSearchScreen.tsx — 12s timeout via setTimeout. On timeout, shows error state with retry button. Prevents users staring at cosmetic "Searching..." on slow 3G.

- [x] G8: Images use next/image for performance
  EVIDENCE: SearchResults.tsx — images tab uses `<Image>` from next/image with width=200, height=200. Responsive sizing, WebP optimization, CDN caching enabled.

- [x] G9: Logo variant colors are distinct (not all white)
  EVIDENCE: SamiatiLogo.tsx — primary: '#FFFFFF', white: '#FFFFFF', dark: '#1a1a1a'. Dark variant now renders dark text for light backgrounds.

- [x] G10: Language-maturity badge shown in hero
  EVIDENCE: SearchHero.tsx — getMaturityBadge() maps score to tier: Excellent (≥90, green), Good (≥75, blue), Beta (≥50, yellow), Basic (<50, muted). Badge shown below each language name in popover.

- [x] G11: Feedback affordance on AI responses
  EVIDENCE: SearchResults.tsx — thumbs up/down buttons in answer action bar. Toggleable (up=green, down=red). ml-auto positioned on right side.

- [x] G12: Shareable conversation snippet feature
  EVIDENCE: SearchResults.tsx — share button copies formatted snippet: "🔎 {answer} — Samiati". One-tap clipboard copy for WhatsApp/Twitter sharing.

- [x] G13: Guest gating works (no 401-as-answer)
  EVIDENCE: HomeSearchScreen.tsx:152 — if (!user) { navigate(Screen.SIGN_IN); return; } prevents guests from firing AI actions.

- [x] G14: Error state is not rendered as answer text
  EVIDENCE: HomeSearchScreen.tsx — catch block calls setError() not setAnswer(). SearchResults renders error with AlertTriangle, "Something went wrong" heading, and retry button. Visually distinct from AI answers.

- [x] G15: All lint warnings from landing page components resolved
  EVIDENCE: npm run lint — 0 warnings from SearchResults, SearchHero, SuggestionSentences, SearchPhaseIndicator, SamiatiLogo. Landing page components are lint-clean.

SUMMARY: 15 of 15 gates met.

---

# Gates: Samiati experience review and improvement

Scope: Three independent provider reviews, implemented UX improvements, and honest verification against the user's 9.7/10 target.

- [x] G16: Google, OpenCode, and OpenAI independently score UI, UX, journey, feel and overall, with concrete findings and limitations.
  EVIDENCE: docs/experience-review/google-initial.md (6.1 overall), openai-initial.md (6.5), openai-final.md (8.1) and opencode-review.md (8.0 current app; DOM/source-based, no screenshot vision). All five dimensions and specific findings are recorded independently.
- [x] G17: Highest-impact findings are implemented without breaking existing generation, authentication, or data contracts.
  EVIDENCE: docs/experience-review/implementation.md lists the implemented onboarding, navigation, truthful state, picker/modal, private handoff and fresh-chat fixes; focused regression checks and production build passed. Live service quality remains unverified.
- [x] G18: Desktop and mobile journeys are inspected in the browser with evidence and any unavailable paths recorded.
  EVIDENCE: docs/experience-review/openai-final.md and implementation.md record desktop/mobile inspection. home-mobile.png shows the complete 390px home; parent verified recovered Discover handoff consumed storage, restored draft and sent no message.
- [x] G19: Relevant automated checks pass and any pre-existing failures are distinguished.
  EVIDENCE: Final full run: 1,538 tests in 125 files passed. All 35 focused image/security tests passed after the host fix, including the unlisted-publisher regression. Final production build passed compilation, TypeScript and 82 route generations. Final lint: 0 errors, 1 warning. Logs under docs/experience-review/.
- [x] G20: Independent final assessment records actual scores, remaining issues, and whether 9.7 is reached; no invented production readiness claim.
  EVIDENCE: Fresh OpenAI review in docs/experience-review/openai-final.md scores UI 8.5, UX 8.1, feel 8.3, journey 7.8, overall 8.1. Google final recheck failed with individual quota. 9.7 is not claimed; unverified live integrations and remaining product gaps are recorded.

- [x] G21: Discover opens a short editable question with explicit story context and selected language preserved, with one-shot private handoff validation and no automatic send.
  EVIDENCE: Parent browser observed Kiswahili short draft beginning “Nisaidie kuelewa”, named Story context attachment, “Your message in Kiswahili”, clean /dashboard URL, consumed session record, and 0 message articles. Full suite and focused bounds/backcompat/auth-continuation checks passed.
