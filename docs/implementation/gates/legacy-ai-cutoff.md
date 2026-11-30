# Gates: managed-mode legacy provider cutoff

- [x] G1: legacyAi defaults off and is unconditionally off whenever textAi is enabled, even if a legacy flag is also configured. Every legacy public/internal AI dispatch rejects before quota/provider work in managed text mode.
  CHECK: npx vitest run tests/legacy-ai-cutoff.test.ts
  EXPECT: Exit 0; actual handlers and all inventoried dispatch paths have no provider/counter effects in managed mode.
  EVIDENCE: `tests/legacy-ai-cutoff.test.ts` exercises actual registered legacy handlers in managed mode with zero quota/downstream/provider calls; exact-true/exclusive flags covered. Focused legacy and managed generation suite passed.
- [x] G2: Explicit legacy-only diagnostics retain authentication/admission/quota, credential destination protection and existing response shapes; managed generation bypasses no ownership/reservation checks and remains functional.
  CHECK: npx vitest run tests/legacy-ai-cutoff.test.ts tests/inference-handlers.test.ts tests/translation-security.test.ts tests/ai-admission.test.ts tests/generation-backend.test.ts
  EXPECT: Exit 0; independent legacy-only compatibility and managed worker cases.
  EVIDENCE: Existing inference/translation compatibility and credential-egress tests passed in explicit legacy-only fixtures; AI admission and generation backend tests passed; auth/guest/quota policies remain asserted.
- [x] G3: Provider inventory, scoped lint/types and report pass; document draining inflight legacy work before cutover, no actual-invoice guarantee and no deployment changes.
  EVIDENCE: `LEGACY_AI_CUTOFF_REPORT.md` inventories all Convex fetch sites and notes unused Discover provider helper, in-flight limitation, invoice/billing bounds, and no deployment edits. Scoped ESLint: 0 errors, one unused-helper warning; `npx tsc --noEmit`: passed.

Sol verification: independently inspected every recorded provider fetch site and searched for SDK dispatch construction as well. Reran the six-file legacy/transport/admission/generation matrix (57 tests), scoped lint and strict backend TypeScript; all exit 0, one existing unused Discover-helper warning. Managed generation remains operational while legacy dispatch is disabled in text mode. Source policy is verified; no hosted cutover, invoice reconciliation or already-inflight cancellation is claimed.
