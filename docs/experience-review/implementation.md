# Samiati experience improvement pass

Date: 2026-12-02. Work is local; nothing was deployed, pushed, or published.

## Independent assessments

Scores are expert judgments, not user-study measurements or production certification. Reviewers encountered the local demo and a connected Discover feed; the workspace also changed during the reviews.

| Reviewer | Stage | UI | Usability | Feel | Journey | Overall |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Google Gemini 4 Neon | Initial review | 7.4 | 5.8 | 6.2 | 5.5 | 6.1 |
| OpenAI Codex | Initial review | 7.3 | 6.3 | 6.6 | 5.8 | 6.5 |
| OpenAI Codex, fresh reviewer | Revised app | 8.5 | 8.1 | 8.3 | 7.8 | 8.1 |
| OpenCode Big Pickle | Revised app, DOM/source review | 8.7 | 7.9 | 8.3 | 7.4 | 8.0 |

Google completed its initial review, but the final recheck failed with an individual quota error. No Google after-score is claimed. The prolonged first OpenCode run was cancelled and replaced with a completed bounded review using OpenCode Big Pickle. That model could inspect DOM, geometry and source but could not visually inspect screenshots; its visual rating has that limitation. OpenAI did not hit a rate limit, so its requested fallback was not needed.

## What felt poor and what changed

- **No clear first-use purpose.** The logo-only welcome was replaced with a visible editorial heading, a short explanation, a stronger composer hierarchy, and a named Discover action. The warm palette and existing brand were retained.
- **Unexplained navigation.** Kaanze includes “New chat”; Rada, Changa, and Mushenee explain their purpose. Deferred community features show availability before opening. Preview history explains that account history is unavailable and offers registration interest rather than an empty saved-history destination. Existing concurrent Link and memoization changes were preserved.
- **Language mismatch and oversized mobile cards.** Kiswahili now has localized card titles, descriptions, and prompt drafts. Other configured conversation languages retain the explicit English-prompt notice. Selecting an idea fills and focuses a draft without sending. Mobile cards are shorter.
- **Promises the app could not keep.** The text composer no longer advertises speaking. The preview identifies example replies before submission. Settings no longer fabricates 100% remaining usage or a reset date, and unavailable incognito mode is disabled and labelled.
- **Misleading pricing.** Proposed monthly prices are labelled as proposals, with no invented benefits or current-plan claims. Enquiries replace unavailable checkout; the selected proposal is carried into the email subject. No email was sent.
- **Clipped language picker.** The complete popover is constrained to available viewport space, with a scrolling language list and reachable search/footer.
- **Unreadable story reader.** The reader uses a flex layout with a separate, nonshrinking image and content body, eliminating photo/text overlap. Story actions describe the next step.
- **Lost or overwhelming discovery drafts.** Discover now opens a short, editable question and a separate removable Story context attachment containing the excerpt, topic and original source links. The conversation language travels with it; Kiswahili receives a Kiswahili question. Production guests continue through sign-in using only an opaque token. Demo guests restore directly. Private metadata remains bounded, expires after ten minutes, consumes once, and never sends automatically.
- **Broken fresh-chat loop.** Completed local turns can be reset. An unfinished turn remains attached to its question until it settles.
- **Trust and finishing details.** Dark destructive text uses a readable colour with a matching button foreground. Nation Africa is allowed specifically for images. Development does not load Vercel's production analytics component. Duplicated RSS footers are removed from displayed excerpts when they match the headline. Authentication notices use user-facing explanations and offer an actual account-interest link. Settings sections remain reachable on mobile.
- **OpenCode follow-up details.** Modal Close and View plans have 44px targets. The settings preview uses a neutral Preview account label, the nested preferences row is named Chat settings, and sign-out wording is consistent. Mobile Discover explicitly announces its horizontal topic strip and brings a selected topic into view.

## Verification and limits

- Baseline: 122 test files, 1,510 tests passed.
- Final full run with three workers: 125 files, 1,538 tests passed. An earlier parallel run hit one Sentry child-process timeout; that file and the final full suite subsequently passed. After the final image-host integration fix, all 35 focused image/security tests passed, including a new regression for an unlisted publisher image.
- Production build passed in demo mode, including compilation, TypeScript and static route generation; see `build-final.log`. This does not certify live deployment configuration.
- Final lint completed with 0 errors and 1 warning; the baseline had 31 warnings. The shared workspace also received concurrent cleanup, so this report does not attribute that entire warning reduction to this UX pass. See `lint-final.log`.
- Browser: inspected 1440px and 1280px desktop, 390px and 320px mobile, light and dark modes. At 390×844, the welcome main area measured 780px high with scrollHeight 780px and no horizontal overflow. Prompt selection, local answer, new chat, picker footer, reader separation, and discovery-to-editable-draft were exercised. No purchases, email sends, or real contribution writes were performed.
- The fresh OpenAI reviewer independently verified the mobile composer loop, picker and reader fixes. Its final handoff/pricing revisit was interrupted by development-wide HTTP 500s caused by missing Turbopack cache files. The parent restored the preview server and subsequently observed a successful handoff: clean `/dashboard` URL, restored draft, consumed private session record, and no automatic message send.
- Concurrent edits elsewhere in the shared workspace were preserved. This report does not claim authorship or independent verification of all those backend and performance changes.
- A later concurrent change converted publisher pictures to next/image without allowing their hosts and caused a reproducible Discover crash. The parent fixed it by sharing the reviewed image-only publisher list between CSP and Next image configuration, and skipping server optimization for unlisted publishers so they can fall back safely. The final browser check then completed a Kiswahili Discover-to-draft journey: short Kiswahili question, named Story context attachment, clean URL, consumed storage, and zero messages sent.

## Why 9.7 is not claimed

The independent revised scores are 8.1 from OpenAI and 8.0 from OpenCode. These assessments preceded the final short-context handoff and touch-target fixes; no higher after-score is invented. A 9.7 production experience still needs connected end-to-end evidence for real inference, language quality with fluent speakers, authentication, durable history, permissions and quotas. Section-to-section navigation and broader localization also need further product work. Local demo answers cannot establish these qualities. The existing owner-selected support address was retained; no replacement email address or unverified entitlement was invented.

Evidence: `google-initial.md`, `openai-initial.md`, `openai-final.md`, `opencode-review.md`, `home-mobile.png`, and the verification logs in this directory. The root acceptance ledger is `GATES.md`.
