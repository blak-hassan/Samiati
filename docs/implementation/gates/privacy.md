# Gates: profile and billing privacy

Scope: Enforce billing-event ownership and profile/Changa visibility at the actual public backend queries.

- [x] G1: Real-handler regression tests reject anonymous/foreign billing reads, preserve owner access, enforce private profiles and showChanga, and withhold draft/rejected/withdrawn content from public timelines including validation targets.
  CHECK: npx --no-install vitest run tests/profile-billing-privacy.test.ts
  EVIDENCE: Sol reran the strengthened privacy suite plus existing account/privacy suites: 61 tests across 3 files passed; this leaf now has 11 passing tests. Index-aware handler mocks cover anonymous, owner, another user/admin billing reads; missing event; owner id/handle/current-user lookup; private-profile early return; public allowlist; accepted/curated-only Changa; private and showChanga=false validation targets; anonymous private-handle lookup; moderator badge compatibility.

- [x] G2: Changed backend and test files pass ESLint.
  CHECK: npx --no-install eslint convex/profile/queries.ts convex/payments/paystack.ts tests/profile-billing-privacy.test.ts
  EVIDENCE: Exit 0, zero errors. One pre-existing warning remains at convex/payments/paystack.ts:212 (`paystackId` assigned but unused); that billing mutation code was outside this leaf's authorized change.

- [x] G3: Public profile projection excludes account/privacy-management fields; owner experience remains compatible; current callers and aggregate return contracts were checked.
  EVIDENCE: Sol inspected the diff, ProfileScreen adapters and handler tests; frontend/test TypeScript passed. Public data is explicitly projected, owner data preserved, aggregate response keys retained and private data neutralized. Actual role remains available for the established public moderator badge; no authorization derives from this presentation field. Private-profile rejection precedes aggregate reads. Changed-file ESLint passed with only the pre-existing billing warning.

Integration correction: Sol removed the unnecessary public-role neutralization and added a regression test preserving the existing public moderator badge while withholding account fields. Tests remain mocked local evidence, not deployed authorization proof.
