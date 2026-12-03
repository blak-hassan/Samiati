# Samiati — independent experience review

**Reviewer:** OpenCode (independent review sub-agent)
**Date:** 2026-12-02
**Scope:** Current app at `http://localhost:3000` — desktop home, mobile home at 390 px, Discover feed and story-brief dialog, Discover → chat draft handoff, Settings, and Pricing.
**Method:** Live rendered DOM and accessibility tree, computed layout/style checks, and targeted source sampling of the seven files named in the brief. No source files were changed. No messages were sent and no account, payment, or userdata writes were performed.

## Scores

| Dimension | Score | One-line judgment |
|---|---:|---|
| UI looks | **8.7 / 10** | Distinctive, warm, editorial identity with strong typography and consistent controls; Discover is visually overstuffed. |
| Usability | **7.9 / 10** | Core chat composition is clear and touch targets are mostly good; mobile topic discovery, handoff editing, and several small controls create friction. |
| User feel | **8.3 / 10** | Welcoming, culturally grounded, and honest about beta limits; “Mock User” and an exposed internal prompt break the spell. |
| User journey | **7.4 / 10** | Home → prompt is excellent. Discover → brief → draft works technically but hands the user a long, technical prompt in the wrong language. |
| **Overall** | **8.0 / 10** | A genuinely good, differentiated product experience. It is not a 9.7 yet because the strongest visual moment is followed by avoidable journey friction. |

These are my independent judgments against a high bar, not an average of other reviews. The visual score is informed rather than pixel-verified: this model cannot accept image input, so screenshots could not be visually inspected. I used rendered geometry, computed styles, the accessibility tree, and source instead. The baseline screenshot could not be assessed for the same reason.

## What I actually observed

### Desktop home (1280 × 800)

- The persistent 260 px sidebar and centered 768 px content column produce a calm, editorial first impression. The headline uses Instrument Serif at a large display size; body/UI text uses Be Vietnam Pro. The warm dark palette and restrained borders feel intentional rather than generic.
- The primary path is obvious: headline → language-aware composer → example prompts. The composer is pre-focused by hierarchy, not autofocus, and the send button is correctly disabled when empty.
- Sidebar navigation combines Kiswahili product names (`Kaanze`, `Rada`, `Changa`, `Mushenee`) with English descriptors. That is culturally distinctive, but four named destinations plus Sessions and Settings is a lot of vocabulary for a first-time user.
- “Account history isn’t available in this preview” and “Register interest” are honest and well placed. “Mushenee — Soon” is still a link to `/dashboard/feed`; from source, the “Soon” state does not disable navigation. That is a likely dead-end/beta-expectation mismatch.
- Source confirms the home screen is built around a scrollable main region with a sticky-feeling header and composer, `100dvh` containment, and mobile navigation in a sheet. The structure is sound.

### Mobile home (390 × 844)

- No horizontal overflow: document and body width both measured 390 px. The desktop sidebar is correctly removed (`display: none`), replaced by a 44 px menu button.
- All above-the-fold essentials fit: header, 36 px headline, supporting copy, 142 px composer, preview disclosure, and all three prompt starters (the last ends at about y=750 within the 844 px viewport).
- Controls are consistently 44 px high: menu, language selector, attach, send, and prompt rows. This is better than many polished consumer apps.
- The desktop-only eyebrow (“A little curiosity…”) is hidden on mobile, so the page opens directly on the headline. That is the right call.

### Discover / Rada mobile

- The editorial structure is visually ambitious: masthead, topic strip, lead story, “quick read,” “more to explore,” “follow the thread,” extra sections, and a footer. It communicates curation rather than a raw feed.
- **Observed usability defect:** the topic strip is wider than the viewport. At 390 px, “Technology” begins at x=372 and “World” at x=481. They are clipped with no visible scroll affordance, fade, chevron, or partial-card cue strong enough to say “swipe.” Users can miss two whole topics.
- The feed loading state is a bordered status card, then content arrives. There were no console errors in the session.
- The mobile page avoids page-level horizontal overflow, so the clipped topic strip is contained rather than breaking the layout. The fix is discoverability, not a global layout bug.
- Density is high. Several sections repeat the same card anatomy and the same “Ask Samiati” action. On a phone this becomes a long, repetitive scroll rather than a sequence of distinct editorial moments. The strongest section is the lead story + quick read; the weakest are the lower “follow the thread” and publisher repetition.

### Discover story brief → draft

- Tapping a story title opens a 358 × 760 dialog. Its content is internally scrollable (992 px content in a 758 px client area), and the primary actions are 44–48 px high. The brief clearly labels the publisher, date, excerpt limitation, and original-reporting link. This is a strong trust pattern.
- **Observed accessibility issue:** the dialog’s Close control measured only 16 px high. Even if the icon is visually small, its hit area should be at least 44 px.
- The “Explore in your language” action does complete the handoff to `/dashboard`, but the resulting composer contains roughly 700–800 characters of prompt-engineering text: “Help me understand…”, “Topic:…”, “Publisher excerpt (not the full article):…”, “Please cite these sources, distinguish the excerpt from background knowledge, and be clear about what is uncertain.”
- That prompt is useful for answer quality but wrong for user experience. It reads like an internal system instruction, not something the person would say. It also forces editing or scrolling before sending.
- **Observed language mismatch:** the home session opened in Kiswahili, but after “Explore in your language” the draft composer showed “Your message in English / English.” Whether this is handoff state loss or an intentional reset, it directly contradicts the CTA’s promise and makes the product feel less language-first.
- Source confirms the handoff stores a generated question and navigates to chat. The label “in your language” overpromises if the language is not carried with the draft.

### Settings

- The compact 480 px card is coherent on mobile. Profile, usage, preferences, and sign-out are clearly grouped, and the destructive action has a confirmation dialog.
- “Mock User / mock@example.com” is visible product chrome. In a preview it is understandable, but it reads as unfinished and weakens trust more than a neutral “Preview account” would.
- “Usage summary unavailable” occupies a full section without giving a next step. Honest, but it spends prime attention on a non-action.
- The Preferences list contains a row literally named “Settings” inside the Settings page. That is ambiguous; “Chat settings” or “Preferences” would be clearer.
- “View plans” is only 36 px high (`min-h-9`), below the otherwise consistent 44 px touch target.
- Copy is inconsistent around sign-out: the page button says “Sign out,” the dialog asks “Log out of Samiati?”, and the action says “Log Out.” Small, but noticeable in a careful product.

### Pricing

- The beta framing is unusually honest: paid plans and checkout are unavailable, prices are explicitly proposed, and enquiry does not create a subscription. The gradient Pro card creates a clear visual hierarchy without pretending a purchase exists.
- At 390 px the two cards stack cleanly and actions are 44 px or taller. No overflow or console errors were observed.
- The page is information-poor where it matters: “features, usage limits, and differences between plans are still being defined,” and the Free CTA is “Explore languages” rather than a clear next step into the product or waitlist. It is trustworthy but not yet helpful for a decision.
- The “Pro & teams” card mixes a Pro price toggle with a “Business” tab whose content is only “pricing to be confirmed.” That is a lot of interaction for little differentiation.

## What works well

1. **A real identity.** The serif/sans pairing, warm dark surface, and Kiswahili naming do not look like a generic AI wrapper. This is the app’s biggest asset.
2. **The home composer.** Language is visible in the field label and placeholder; examples are concrete; the model does not need a tutorial to start.
3. **Touch sizing.** Most controls are 44 px, and mobile layout does not overflow. This is consistent enough to feel deliberate.
4. **Trust language.** “Example replies,” “chats aren’t saved,” article-excerpt disclaimers, original-source links, and proposed-price labels are unusually candid.
5. **The story brief itself.** Publisher, date, excerpt scope, and original reporting are presented in the right order. It is the best-designed trust moment in the app.

## Why this is not 9.7 yet

The gap is not visual polish in the abstract; it is the handoff between beautiful surfaces. Home makes a promise — “start in the language you call home.” Discover makes a promise — “explore in your language.” The draft then arrives in English with a long machine-authored instruction. That single transition turns a warm, human product into an operator console.

Discover also tries to be a magazine, a briefing, a recommendation engine, and a conversational entry point at once. The result is impressive but tiring on mobile. A 9.7 experience would feel curated, not exhaustive: fewer sections, stronger sequencing, and one obvious next action.

## Remaining top five concrete fixes

1. **Make Discover → chat feel like a person wrote it.** Replace the long generated prompt with a short natural question (one or two sentences). Keep excerpt, topic, and source URLs as collapsed “context” chips or hidden metadata, not user-visible instructions. Preserve the language selected before the handoff and focus the composer with a “Draft ready” confirmation.
2. **Fix mobile topic discoverability.** Add an edge fade plus chevron or visible partial next chip to the Rada topic strip, auto-scroll the active topic into view, and consider reducing the default set to four topics plus “More.” Do not rely on an invisible horizontal swipe.
3. **Edit Discover down.** Keep the lead story, three-item quick read, and a bounded “More to explore”; move the extra trending/publisher/writer blocks behind “Load more” or remove them on small screens. The current length and repetition dilute the editorial hierarchy.
4. **Turn Pricing from honest to useful.** Give each proposed plan a short “who it is for / what it will include” sentence, make one primary CTA (“Join the waitlist” or “Tell us what you need”), and demote the Business toggle until it has distinct content.
5. **Polish trust and touch details.** Replace “Mock User / mock@example.com” with a neutral preview identity; collapse the unavailable usage block into one line with a plans link; rename the ambiguous “Settings” row; enlarge the modal Close target and “View plans” to at least 44 px; normalize “Sign out / Log out” copy; and make “Soon” destinations visibly unavailable rather than normal links.

## Limits

- No screenshot or baseline image was visually inspected; this model does not accept image input. Visual conclusions are based on rendered geometry, computed styles, accessibility semantics, and source.
- No chat message was submitted, so response quality, streaming behavior, and post-answer layout were not evaluated.
- No signed-in, saved-list, moderation, or payment flow was exercised. Paid/userdata writes were intentionally avoided.
- The source sample was limited to the seven files in the brief; route-level behavior outside them is inferred where noted.
