# Gates: account-owned history statistics

- [x] G1: getConversationStats authenticates the resolved account, verifies optional expectedClerkId, and queries only owned metadata with an explicit bound.
  CHECK: npx vitest run tests/conversation-stats.test.ts
  EXPECT: Exit 0; anonymous/guest/foreign binding rejected; no foreign or message-body aggregation; 1001-row read bounds a 1000-row lower bound.
  EVIDENCE: Exit 0; 4 tests passed. Covers anonymous/unresolved/guest/mismatched identities, empty and mixed-owner counts, no messages/unbounded collection, bounded 1001-row probe and exact 1000-row completeness.
- [x] G2: useConversationStats includes account identity in query arguments, skips until authenticated, and hides stale results while not ready.
  CHECK: npx vitest run tests/conversation-stats-hooks.test.tsx
  EXPECT: Exit 0; account switching, auth readiness and complete/lower-bound cases covered.
  EVIDENCE: Exit 0; 6 tests passed. Covers separate account args, auth-pending/signed-out/no-account skip and stale suppression, complete/lower-bound data, and pending query state.
- [x] G3: Focused tests, changed-file lint and typechecks pass; Sol reviews compatibility and bounded-count semantics.
  EVIDENCE: Sol reviewed owner-only take(1001), completeness and account-keyed hooks; 10 focused tests, scoped lint and strict backend types passed. Latest frontend TypeScript and demo build pass.

Sol verification 2026-11-10: Inspected owner index and 1001-row probe, exact/lower-bound semantics and auth-readiness suppression. Reran 10 focused stats tests and scoped lint, strict isolated chat backend typecheck and full frontend TypeScript (incremental disabled), all exit 0 after sibling corrections. Earlier sibling TypeScript failure above is historical. No real backend queries were made.
