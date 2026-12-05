
# Samiati morning review · 6 December 2026

**Review only.** The changes are based on the production revision that served samiati.com when the audit started. The demo preview does not use real payment credentials, produce real AI responses, accept real contributions, or change production. Use its **Morning review** page to open test journeys.

## What to try first

| Area | Review the change | What still needs a connected test |
| --- | --- | --- |
| Payments | Open Pricing and Checkout. In live mode Checkout will explain that upgrades are paused instead of returning a guest 404. The old browser return no longer implies that a payment succeeded. A backend check blocks creation of pending paid subscriptions when billing is off. | Reconcile displayed KES prices with provider minor units; verify merchant and phone eligibility; implement and test signed provider verification, idempotency, entitlements and refund/renewal handling in Paystack test mode. No live charges or test-provider transactions ran in this audit. See [billing readiness](billing-readiness-20261206.md). |
| Chat and voice | Check the sidebar, select a supported language, and inspect the dictation consent and unavailable states. Confirm that bringing an older message into the composer does not replace a typed draft, and that a failed send can be recovered. | Live OpenRouter response, real mic permission/audio/transcription on Android, and account conversation access were not exercised. The translation pipeline and unsupported languages are unchanged. |
| Rada | Choose a tab or publisher, refresh or share its URL, and check the view persists. Guest sign-in from Saved and Following should return to the exact intended tab. | Live Google round trip and account-specific saved/followed feeds remain unverified. |
| Changa and Maktaba | Open the workshop from the demo sidebar. Check the calendar's accepted-count explanation. In Maktaba, open a dataset; browser Back should close the detail before leaving the library where that journey is available. | Production contribution submission, signed-in review, microphone uploads and friend sharing were not enabled or tested. |
| Sign-in and Settings | The live signed-out Google buttons rendered in a fresh browser before any changes. Review the Samiati branding, guest account handoff and Settings search, including switching results on one page. | The live Google OAuth callback, signed-in privacy changes and session management require an authorized account test. |
| Search and sharing | The candidate adds a public sitemap, restores crawler access to robots.txt and uses a real PNG for link previews. The demo blocks indexing. | Verify the live domain and submit its sitemap only after approval; listing pages does not guarantee appearance in Google. |

## Audit baseline

Anonymous read-only checks across 47 production URLs: 40 served an HTML or app response with HTTP 200, three redirected as expected, and four returned 404. The four were Checkout, Billing Settings, robots.txt, and sitemap.xml. The checkout and metadata changes are in this review. Billing Settings remains authenticated by design; a signed-out 404 there is not an invitation to make account data public.

The coverage included entry/legal pages, sign-in and recovery, Chat history, Rada, Changa contribution and moderation entry points, Maktaba, account/Settings, feedback, pricing, and deferred social/call routes. A route returning HTML does not prove that its authenticated actions or third-party systems work. No payment, provider charge, production contribution, feedback post, membership change, or app data edit was performed. Existing gates for payments, social/calls, Changa friend sharing, connected reminders, and language-request submissions were not opened.

## Approval order

1. Review the visual and navigation fixes in the protected demo.
2. If approved, stage the safe app changes using production settings, verify the public URL and a signed-in test account, then switch the domain.
3. Keep paid upgrades off. Treat test-mode payments and verified entitlements as a separate go/no-go decision.

References: [Next.js robots](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/robots), [Next.js sitemap](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap), and [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
