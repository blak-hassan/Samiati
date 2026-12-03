# Browser verification — 2 December 2026

Used the shared T3 preview against the local Next development server in explicit demo mode. No real account, backend, message, payment or media action was performed.

## Viewports and coverage

- **1280 × 800:** populated chat/sidebar, illustrated Discover feed and story reader. Images loaded from `/demo/stories.svg`; the reader displayed readable content on its own surface.
- **390 × 844:** chat, community feed, saved sessions, account settings, direct message, contribution review, billing, sign-in and onboarding. Inspected chat and community screenshots.
- **320 × 740:** chat toolbar plus Discover, communities, messages, Changa, notifications, profile, profile editor, language editor, appearance, recovery step, checkout, public interest and public languages.

The route checks found a main region and heading, no document-level horizontal overflow and no external resource requests. Both toolbar actions remained 44px high at 320px width. The chat workspace reserved the toolbar height correctly. Raw route observations are in `browser-evidence.json`.

## Interactions observed

1. Sent a Kiswahili sample question. A prepared response appeared, and the session count grew from six to seven with the transcript stored locally.
2. Opened a Discover brief and selected Explore. Chat restored a short Kiswahili question and separate story context; it did not send automatically or expose an internal prompt in the composer.
3. Opened a saved-session action menu, renamed a session and committed with Enter. Confirmed the new title in the local chat store. The shared saved-session controls now have named buttons, 44px touch targets and keyboard opening.
4. Confirmed sign-out, then submitted the populated demo sign-in form. The local identity and toolbar changed between guest and signed-in states without an external request.
5. Confirmed Reset demo data. It returned to `/dashboard`, removed the changed chat and identity fixture keys, and rendered clean starter content. The device-preference fingerprint matched before and after reset.

Unit/DOM tests additionally exercise chat create/open/rename/pin/delete and reload, reading-list save/unsave, all 68 ecosystem route renders, post creation/likes, local messages, contribution review, community membership, simulated calls, feedback, billing and provider isolation. Native demo destinations bring the total explicit dashboard coverage to 78 routes/aliases.

## Limits

Development HMR produced a transient stale-chunk 404 while files were changing; subsequent navigation and stable checks completed. The production demo build passes. Mock replies and visual call/billing/auth flows cannot establish production service quality or a 9.7 score. Deferred community/account pages are demonstrated with the isolated adapter described in `README.md`.
