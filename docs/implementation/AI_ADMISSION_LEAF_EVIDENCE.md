# AI admission gate

Scope: `convex/lib/aiSecurity.ts`, `convex/lib/betaAccess.ts`, `tests/ai-admission.test.ts`, `docs/implementation/AI_ADMISSION.md`, and this gate only.

## Acceptance checks

- [x] Gate the actual registered internal `enforceAiQuota` mutation before any `rateLimits` query or write.
- [x] Resolve the identity to the current database user; deny anonymous, missing, guest, mismatched subject, malformed/empty policy, and noninvited accounts.
- [x] Exact server-side allowlist only, bounded to 200 ASCII IDs of at most 128 characters; diagnostics do not disclose IDs or policy values.
- [x] Administrator role does not bypass admission; caller does not select identity or tier.
- [x] Chat/search/translate check the existing `textAi` server capability before counters; voice `tts`/`asr` remains under the separate existing voice switch and still requires account admission.
- [x] Preserve the existing internal arguments/result shape and existing hourly/daily quota algorithm.
- [x] Handler tests retain the invariant that quota denials cause zero provider fetches (inference and translation suites).
- [x] Document operator-controlled enablement and its R06/R07/R08 evidence prerequisites without reading or recording real allowlist values.
- [ ] Root Sol final review pending.

## Evidence

- Four implementation passes completed: (1) read the repository/leaf contract and mapped the registered quota mutation and auth helpers; (2) implemented server admission, docs, and actual-mutation tests; (3) ran the focused suites, fixed the fake indexed-query semantics found in that run, and reran all checks; (4) reviewed the owned diff/scope, verified Convex action auth propagation, and recorded the evidence below.
- `npx vitest run tests/ai-admission.test.ts tests/inference-handlers.test.ts tests/translation-security.test.ts` — 3 files, 30 tests passed. Includes actual registered internal mutation coverage with fake auth/database operations; existing inference and translation action tests assert quota denials make zero provider fetches.
- `npx eslint convex/lib/aiSecurity.ts convex/lib/betaAccess.ts tests/ai-admission.test.ts` — passed with no diagnostics.
- `npx tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler convex/lib/aiSecurity.ts convex/lib/betaAccess.ts` — passed.
- `git diff --check` — passed; Git printed existing checkout line-ending normalization notices.

These are local source checks. Do not count mocks as deployed policy, provider readiness, language validation, budget controls, atomic request deduplication, or spend accounting. Do not claim that this gate covers SMS's separate internal path.
