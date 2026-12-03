# Populated local demo

The explicit demo mode provides fictional content and local interactions throughout Samiati. It uses the existing chat composer, saved-session screen, Discover reader, language editor, appearance controls and public page design. Community, review and deferred account screens use a separate demo adapter so connected pages never mount their backend hooks.

## Run it

Set `NEXT_PUBLIC_APP_MODE=demo` in `.env.development.local`, then run `npm run dev` and open `http://localhost:3000/dashboard`. The local development configuration already selects demo mode. Restart Next after changing this variable.

The demo starts as Amina Njeri (`amina@example.test`), with local sample history and a Pro plan. Use fictional details when testing forms. A persistent **Demo data** toolbar identifies the mode on every page.

## Content and actions

| Area | Populated content and supported tests |
| --- | --- |
| Chat and saved sessions | Six starter conversations with transcripts, language metadata and pinned examples. Send prepared replies; create, open, search, rename, pin and delete sessions. History survives reloads. |
| Discover / Rada | Twelve fictional stories covering every topic, three writers, local artwork and three initial saved stories. Read, save/unsave, filter and bring a short question plus separate source context into chat. |
| Community | Posts, replies, likes, communities and memberships. Create posts and communities; join/leave and reply locally. |
| Messages and notifications | Fictional direct/group threads and unread examples. Add contacts/groups, send local messages and mark notifications read. |
| Changa and review | Contributions in draft, review, approved and revision states; sample review notes, practice tasks and challenges. Submit samples, approve/request revisions, and inspect the resulting activity and notification. |
| Profile and settings | Fictional biography, location, cultural background, languages, achievements, analytics, blocked/muted examples, feedback and preferences. Edit the profile/languages, change local settings, export the community fixture dataset and vote on suggestions. |
| Authentication and onboarding | Local sign-in/out, sign-up, recovery and first-use screens. No password is collected, and no email is sent. Private Discover handoffs survive the simulated sign-in destination. |
| Plans and billing | Fictional usage, plans, payment method and invoices. Simulate a plan change/checkout and see a local receipt. No card entry or payment request. |
| Public interest and languages | Fictional registration count and local interest/language requests. No mailing-list submission or email. |
| Calls | Start/end a visual call simulation. No microphone, camera, phone connection or media transmission. |

Every entry in `DASHBOARD_ROUTE_POLICY`, including its existing aliases, has an explicit demo destination. Unknown routes remain unavailable. The route coverage and backend-mount boundary are exercised in `tests/demo-workspaces.test.tsx` and `tests/beta-routes-dom.test.tsx`.

## Reset the test data

Click **Reset → Reset demo data** in the toolbar. This clears `samiati:demo:*` entries and the six specifically listed legacy fixture keys in `src/demo/reset.ts`, clears the pending session handoff, and returns to the dashboard with starter data. It preserves unrelated browser keys and device preferences such as appearance and preferred language. A reset does not delete files or any real backend/account data.

Changes are stored only in this browser/origin. A different browser, port or profile starts with its own fixtures. The demo does not instantiate a Convex client or attach Clerk, and production demo previews omit analytics. There is no database seed command and no production cleanup to run.

## Disable or remove later

1. Reset the demo in each browser/profile used for testing if its sample data is no longer needed.
2. Set `NEXT_PUBLIC_APP_MODE=live`, configure the existing Clerk/Convex deployment variables, and restart/rebuild. Public environment variables are compiled into Next bundles, so changing a running process alone does not switch an existing build. Live mode restores the existing authentication, beta availability and billing restrictions.
3. To remove the source fixtures completely, first remove the demo-only imports/branches from `ClerkClientProvider`, `ConvexClientProvider`, `DashboardAvailability`, the chat/saved routes, Discover and feedback views, auth/onboarding/pricing/billing pages, account preferences, language explorer and waitlist. Use `rg -n '@/demo|/demo/|isDemoMode' src` as the removal inventory.
4. Then remove `src/demo/`, `public/demo/`, the demo provider/context and `useDemoGeneration` once their remaining imports are removed. Retain mode/configuration guards needed by the live application; do not replace live deferred screens with simulated behaviour. Remove or adapt demo-specific tests, then run tests, lint, TypeScript and a configured live build.

## Verification and limits

Recorded checks are in this directory: `tests.log`, `targeted-final.log`, `lint-full.log`, `typecheck.log`, `build.log` and `BROWSER-CHECKS.md`. The gates ledger is `GATES.md`.

Prepared replies test rendering, language selection and conversation lifecycle. They do not establish live AI accuracy, authentic translation quality, real sign-in, multi-device account persistence, delivery, billing or production readiness. The demo adapter also does not establish the final design of deferred community/moderation screens. Mock data alone cannot substantiate a 9.7 production score.
