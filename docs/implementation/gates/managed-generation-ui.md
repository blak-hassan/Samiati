# Gates: managed generation UI

- [x] G1: Real accounts use the durable managed start/state API with stable keys and account-bound subscriptions; guests/demo/auth-pending paths skip protected hooks.
  CHECK: npx vitest run tests/generation-client.test.ts tests/managed-generation-ui.test.tsx
  EXPECT: /12 passed/
  EVIDENCE: Start at  19:05:47 | Duration  3.50s (transform 195ms, setup 0ms, import 397ms, tests 161ms, environment 2.64s)
- [x] G2: Selected-language capability, consecutive turns, server message IDs, errors/unknown states and own-URL/draft preservation work without duplicate client persistence or legacy inference calls.
  CHECK: npx vitest run tests/managed-generation-ui.test.tsx tests/home-screen-lifecycle.test.tsx tests/dashboard-dom-review.test.tsx tests/search-performance.test.ts
  EXPECT: /29 passed/
  EVIDENCE: Start at  19:05:53 | Duration  4.26s (transform 649ms, setup 0ms, import 1.70s, tests 1.39s, environment 6.82s)
- [x] G3: Source lint/format/types and relevant tests pass; report separates local UI proof from live account/provider/cost verification.
  EVIDENCE: Full Vitest 51 files/545 tests passed; `npx tsc --noEmit --pretty false` exit 0; assigned-file ESLint exit 0 and Prettier check passed. No live account/provider/billing-cap claim.

Sol independent review: reproduced and fixed a delayed-history regression. Starting another turn now retains the prior succeeded projection in the explicit view until paginated durable history catches up, without invoking client persistence. The new actual DOM case failed before the fix. Root rerun: 37 tests across six UI/client/dashboard/search files pass; scoped UI lint is clean. Corrected the obsolete independent-question disclosure to describe recent chat context. Whole-source types/build and consent/account-data leaves are tracked separately in `text-beta-integration.md`; no global green/release claim follows from this UI checkpoint.
