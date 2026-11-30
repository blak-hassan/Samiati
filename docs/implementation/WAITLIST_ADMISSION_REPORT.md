# Waitlist admission implementation report

Status: Luna implementation and Sol local integration review accepted on 15 November. No hosted configuration was changed. Earlier leaf-check results below are historical; the accepted integrated result is recorded at the end.

## Four implementation passes

1. **Contract and framework pass:** Read the implementation contract and canonical gate, then read the installed Next.js 16.4.5 pages and Server/Client Components guides. Kept the page as a Server Component and the interactive waitlist under its existing client boundary.
2. **Admission pass:** Added a default-off policy requiring `SAMIATI_ENABLE_WAITLIST=true` and a positive integer `SAMIATI_WAITLIST_DAILY_JOIN_LIMIT` no greater than 1000. Registered join checks policy before auth or database access, resolves the owner through `getCurrentUser`, rejects guests and expected-subject mismatches, ignores `visitorId` for identity, returns existing owner records idempotently, and advances one fixed `rateLimits` counter keyed to the server's UTC day in the same Convex mutation transaction.
3. **Public experience pass:** Added safe public policy fields to count, made status owner-only with neutral signed-out/disabled responses, and keyed the client session to the Clerk subject. Subject changes remount the state owner and invalidate pending callbacks, including an A-B-A switch. Demo and no-provider rendering return before mounting Clerk or Convex hooks. Page metadata and visitor copy describe account interest; the visible tally is labeled registrations and says it may include legacy anonymous entries.
4. **Proof pass:** Added real registered-handler Convex tests and actual React DOM tests. Ran the exact focused regressions, scoped lint and formatting checks, and the full project TypeScript check. The focused checks passed; the full TypeScript check is still blocked by diagnostics in `tests/ui-smoke.test.ts`, the disjoint smoke-test workstream.

## Exact verification

- `npx --no-install vitest run tests/waitlist-admission.test.ts tests/waitlist-route-dom.test.tsx tests/waitlist-admission-ui.test.tsx` — passed, 3 files / 12 tests.
- `npx --no-install eslint convex/waitlist/mutations.ts convex/waitlist/queries.ts convex/waitlist/utils.ts src/components/waitlist/WaitlistHero.tsx src/app/waitlist/page.tsx src/components/shared/BetaFeatureUnavailable.tsx tests/waitlist-admission.test.ts tests/waitlist-admission-ui.test.tsx tests/waitlist-route-dom.test.tsx` — passed, no warnings or errors.
- `npx --no-install prettier --check convex/waitlist/mutations.ts convex/waitlist/queries.ts convex/waitlist/utils.ts src/components/waitlist/WaitlistHero.tsx src/app/waitlist/page.tsx src/components/shared/BetaFeatureUnavailable.tsx tests/waitlist-admission.test.ts tests/waitlist-admission-ui.test.tsx tests/waitlist-route-dom.test.tsx` — passed.
- `npx --no-install tsc --noEmit` — failed only in `tests/ui-smoke.test.ts`, with fetch signature, route literal and obsolete `origin` option errors. The owned waitlist implementation and tests had no remaining TypeScript diagnostics.

## Compatibility and limits

- `visitorId` remains an optional accepted argument for compatibility but cannot create, recover or select a new owner's record. Existing anonymous rows remain unchanged and unassigned.
- Existing account records are idempotent and do not consume the daily counter. Positions continue using the existing `waitlistStats` singleton; no full waitlist scan is used to reconstruct missing historical stats.
- The configured daily limit bounds global write volume per UTC day. It does not guarantee fairness, prevent per-person automation, or cap provider billing. Abuse monitoring, real Clerk behavior and operator policy remain unverified.
- The public count may include historical anonymous records, so it is not presented as a unique-person count. Registration does not deliver email or other notifications.
- No actual registration, live provider/auth/session/network, browser/server, deployment setting, production data, secret, commit or push was used.

## Sol independent acceptance, 15 November

Root and an independent reviewer found the backend admission/ownership/counter implementation correct. Root strengthened proof with a real registered handler invoked against a context that throws on any access: disabled/malformed policies deny without touching context. A registered-handler query case also verifies a real owner registration is invisible to a foreign account despite a forged visitor argument.

Two actual DOM regressions reproduced UI defects: a full Clerk account could query before Convex authentication was ready, and a locally confirmed registration remained visible while authentication was unresolved. Private status and intake now wait for both authentication layers, and success is hidden during unresolved auth. Neutral unverified-account copy avoids falsely classifying a full account as a guest. Account-keyed state and A-B-A stale-completion suppression remain intact.

Pricing CTAs and FAQ now describe account interest without promising notification delivery, available subscriptions or Changa/voice actions that are disabled. No custom notification system was added.

The three waitlist suites pass **15 tests**; the combined waitlist/smoke batch passes **35 tests**. Full repository integration passes **900 tests / 64 files**, frontend and strict waitlist backend types, source formatting and global lint with **zero errors / 193 warnings**. A fresh explicit demo build compiled/typechecked/generated **77 pages** with telemetry/publication disabled. Earlier smoke-consumer type errors are fixed. The canonical local gate is **3/3 accepted**; deployed concurrency, real Clerk behavior, traffic fairness and abuse operations remain unverified.
