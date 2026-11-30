# Gates: managed generation backend foundation

- [x] G1: Authenticated owner-bound start/recovery has idempotent request keys, atomic admission/quota/budget reservation, one execution claim and safe states.
  CHECK: npx vitest run tests/generation-backend.test.ts tests/generation-policy.test.ts
  EXPECT: Exit 0; owner/conflict/duplicate/claim/budget/rollback tests with mocked provider.
  EVIDENCE: Sol independently reviewed actual reserve/claim/finalization, owner projection, quota/budget transactions and expiry. 16 generation tests pass; full suite 453 tests/43 files and frontend types pass.
- [x] G2: Scheduled generation uses bounded owned context and canonical selected language; atomic completion persists one valid pair before success, handles expiry/deletion/late completion safely and scrubs transient documents.
  CHECK: npx vitest run tests/generation-backend.test.ts
  EXPECT: Exit 0; durable worker lifecycle, context, language, message identity and failure-state cases.
  EVIDENCE: Sol added two failing regressions and fixed newest-first context selection under the character budget and stale messageCount repair from bounded actual rows. Added provider failure and policy-close-before-worker cases; no error answers/refunds and document scrubbing verified.
- [x] G3: Scoped lint/types and relevant conversation/admission/transport regressions pass; report clearly separates reservation-policy limits from actual provider billing, active UI and legacy-path cutoff.
  EVIDENCE: Scoped lint and strict backend TypeScript pass. Full source snapshot: 453 tests and frontend types pass. UI migration, legacy dispatch cutoff, actual billing/hosting, external quality and staging proof remain explicitly separate.
