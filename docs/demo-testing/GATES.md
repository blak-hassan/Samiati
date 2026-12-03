# Gates: populated demo testing

Scope: deterministic mock content across the app, local interactions, reset/removal, and verified separation from live services.

- [x] G1: Demo mode renders populated chat and durable local saved history, with working create/open/rename/pin/delete.
  CHECK: npx vitest run tests/demo-chat-lifecycle.test.tsx tests/demo-data-stores.test.ts tests/demo-discover-handoff.test.tsx
  EXPECT: passed
  EVIDENCE: tests.log and targeted-final.log pass; store test reimports persisted transcripts and dates after rename/pin, then deletes. BROWSER-CHECKS.md records sending and renaming through the UI.
- [x] G2: Discover has local stories for every topic, writers and reading-list interactions without live queries.
  CHECK: npx vitest run tests/demo-data-stores.test.ts tests/discover-handoff.test.tsx tests/demo-discover-handoff.test.tsx
  EXPECT: passed
  EVIDENCE: tests.log passes coverage for every topic, save/unsave persistence and guest/signed-in handoffs. Browser feed and reader load local artwork without a Convex provider or external requests; browser-evidence.json.
- [x] G3: Community, profile, contribution, moderation, account and settings routes show consistent fictional data and local test actions.
  CHECK: npx vitest run tests/demo-workspaces.test.tsx
  EXPECT: passed
  EVIDENCE: route-results.json reports 68 passing ecosystem renders plus route coverage, unknown-route protection and interaction tests. Ten native paths bring policy coverage to 78. Mobile route observations are in browser-evidence.json.
- [x] G4: Demo authentication, billing and public interest flows simulate locally; no real account, payment, message or backend write occurs.
  CHECK: npx vitest run tests/demo-root-isolation.test.tsx tests/waitlist-route-dom.test.tsx tests/beta-routes-dom.test.tsx
  EXPECT: passed
  EVIDENCE: tests.log passes provider-construction/mount boundaries, no-fetch auth/checkout/feedback and unchanged live availability tests. Demo message/call tests pass; browser sign-in/out and route checks observe no external requests.
- [x] G5: Visible demo controls reset only fixture-owned storage; disabling demo restores existing live boundaries, with a removal guide.
  CHECK: npx vitest run tests/demo-root-isolation.test.tsx
  EXPECT: passed
  EVIDENCE: reset test preserves device/account keys. Browser reset clears changed fixtures and preserves the device-preference fingerprint. README.md documents activation, coverage, reset, live-mode restoration and ordered source removal.
- [x] G6: Relevant tests, production demo build and desktop/mobile route checks pass, with limitations recorded.
  CHECK: npm test
  EXPECT: 1622 passed
  EVIDENCE: tests.log: 128 files, 1622 tests passed. build.log: optimized demo build, TypeScript and all 82 static pages generated successfully. lint-full.log and lint-final.log: exit 0, no findings. BROWSER-CHECKS.md records desktop/mobile checks and service-quality limits.
