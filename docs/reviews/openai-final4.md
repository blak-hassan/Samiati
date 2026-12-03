# Samiati Round 4 UX/UI review

**Overall demo experience 8.7/10**

I inspected all 30 supplied production captures, 15 at 1280 × 800 and 15 at 390 × 844, and checked the implementation behind the requested fixes. No Next.js dev badge was visible. The scores cover the delivered local demo interface. I did not replay the flows in a browser or assess live-service readiness.

| Dimension | Score | Rationale |
| --- | ---: | --- |
| UI looks | 9.1 | Warm surfaces, expressive serif headlines, and Rada's illustrations give the product a recognizable identity. Compact metadata, subdued controls, and similar card treatments make some screens slower to scan. |
| UX / usability | 8.5 | Chat starts clearly, Account exposes the expected controls, and mobile community navigation fits. Later Settings destinations are still easy to miss, and Messages gives little preview context beyond the first two lines. |
| User feel | 8.9 | Language-first prompts, culturally specific stories, and a named demo persona make the workspace feel inviting. The experience feels less personal when interest choices leave Chat unchanged. |
| User journey coherence | 8.4 | Onboarding leads to Chat, and Rada's Ask Samiati action gives reading a plausible next step. The interest picker promises more than the implementation delivers, and Mushenee and Changa rely on English descriptions to clarify their roles. |
| General feel | 8.7 | The same visual language carries from Chat to the editorial and account surfaces. Secondary screens rely heavily on stacked brown cards and small labels, especially on mobile. |

## Round 4 verification

- **Settings Account and siblings.** Account renders Amina's identity, Edit profile, the two-factor toggle, password, and billing. On mobile, billing begins below the fold. All four SettingsRow call sites in DemoEcosystemRoute.tsx use title and control. Sibling preference sections reuse the corrected switch row. Appearance is separately visible in the captures. The supplied set does not show every sibling section.
- **Mobile DemoNav.** Feed, Communities, Messages, and Notifications appear fully on one row in the 390 px Messages and Communities captures. The source uses 13 px text, reduced horizontal padding, and 44 px minimum height. Horizontal scrolling remains available for tighter layouts.
- **Mobile SettingsShell.** The source adds a pointer-transparent right-edge gradient over the horizontal navigation. In the Account capture there is only a faint glimpse of the next icon after Account. The cue exists, but a first-time visitor can still read the first three destinations as the entire menu. The gradient is unconditional at mobile widths, so it conveys no distinct end state.
- **Mobile Saved Conversations.** Language can wrap separately, while the count, dot, and date stay together in a nonbreaking group. The capture shows readable two-line metadata without a stranded separator. The long-title session still has room for its overflow action.
- **Mobile Profile, Messages, and Changa.** The demo Profile shows Contributions, Posts, and Streak in a single three-column grid. Messages uses a two-line clamp and keeps names, unread state, and previews distinguishable. Changa now gives contribution title, status, language, type, excerpt, and the open action distinct places. Its top actions wrap onto two rows at 390 px, pushing the second contribution mostly out of view.
- **Onboarding payoff.** DemoOnboarding saves the selections to the same storage key SuggestionSentences reads. Culture and Stories each replace the first starter and surface a tailored label. Everyday learning, Community, and Language practice have no dedicated payoff, and the first matching supported interest wins when several are selected. Kiswahili, Kikuyu, and Dholuo have localized titles, excerpts, and submitted prompts in source. The supplied Chat captures show generic Kiswahili starters and do not demonstrate the personalized state after onboarding. The other language choices fall back to explicitly labeled English examples. Linguistic naturalness was outside this review.
- **Language notes.** All 12 entries in productLanguages.ts have distinct notes. Eleven open with a greeting. English has its own practical note without an explicit greeting, so the strict claim of 12 unique greetings is only partially met. The screenshots show the explorer and its opening entries, while the full catalog check comes from source.
- **Rada artwork and fold.** The category mapping in the demo Discover store references distinct artwork under public/demo for Africa, Culture, Technology, and World, alongside the stories art shown in the lead capture. The lead media is capped at 290 px. Ask Samiati and the reading-list control are fully visible at 800 px, close to the bottom edge. The default captures do not show each category selected.
- **Desktop Chat chrome.** The top bar has no redundant Samiati title or Rada button at desktop width, and Rada remains available in the sidebar. The welcome composer shows a single enclosing border, consistent with SearchHero's outer field styling. A small Preview badge still occupies an otherwise mostly empty header row. The supplied Chat capture is the welcome state, so the compact composer was checked in source.

## What keeps it below 9.7

1. Carry every offered onboarding interest through to a visible first-use outcome, then verify the journey with each interest and a multi-select combination. That would give the onboarding question a dependable purpose.
2. Make later mobile Settings sections discoverable with a clearer overflow affordance that indicates when more sections are available. Account and Appearance currently draw attention almost entirely to the first three tabs.
3. Strengthen the hierarchy of dense mobile screens. Give the primary Changa action a predictable position, separate secondary status and metadata from actionable controls, and improve the visibility of Rada's reading and saving actions. Check readability and tap behavior in both themes.
4. Verify the click-through journeys before awarding near-production demo UX scores. The supplied evidence covers layout and source wiring, while task completion, focus order, and feedback after actions remain unobserved. Live authentication, billing, and generation are separate readiness questions.

The local demo now has a clear identity and credible first-use screens. The biggest remaining experience gap is the difference between what onboarding asks users to choose and what those choices change.
