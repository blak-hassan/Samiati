# Gates: consent withdrawal and derived release eligibility

- [x] G1: Owner withdrawal immediately closes eligibility and idempotently retires derived copies and active release membership; access and feature-off safety behavior remain correct.
      CHECK: npx --no-install vitest run tests/changa-consent-derivation.test.ts
      EXPECT: Actual handler tests cover grants, ownership, repeats, high-fan-out copy/membership cleanup, and release counts.
      EVIDENCE: Passed in the requested five-suite checkpoint (86 tests total). Existing revocation timestamps are preserved and historical retired copies are cleaned.
- [x] G2: Promotion, approval, direct membership and bounded candidate extraction recheck current source and explicit versioned consent, with stricter public-release scope and no retired-copy resurrection.
      CHECK: npx --no-install vitest run tests/changa-consent-derivation.test.ts tests/changa-release-gates.test.ts tests/changa.test.ts tests/profile-billing-privacy.test.ts tests/ui-workflow-handlers.test.ts
      EXPECT: Absent, revoked, mismatched or ambiguous rights fail closed; existing feature guards remain; evaluation/training contamination is rejected.
      EVIDENCE: Passed, 5 files / 86 tests. The four root-added regressions now pass; see `CONSENT_DERIVATION_REPORT.md` for bounds and verification.
- [x] G3: Scoped types/lint, four implementation passes and independent Sol integration review pass; report states bounds and external withdrawal/account-lifecycle limits.
      CHECK: npx --no-install eslint convex/changa/consent.ts convex/changa/curation.ts convex/changa/rights.ts convex/changa/evaluation.ts tests/changa-consent-derivation.test.ts
      EXPECT: Both checks pass; Sol independently reviews the integration before acceptance.
      EVIDENCE: Scoped ESLint and strict types pass. Four passes and limits are documented in `CONSENT_DERIVATION_REPORT.md`. Sol independently accepted this bounded repair after the checks below.

Sol independent acceptance: original four failing integration regressions now pass. Root tightened remaining evaluation lookups to bounded per-example reads and added two excessive-history regressions. A separate failing regression proved that a stale status change could bypass a persistent withdrawnAt marker; current-rights checks and consent recording now honor that marker, and repeated withdrawal preserves it. Full current-source suite: 53 files / 570 tests passed; frontend and isolated strict backend types, scoped lint and global source formatting pass. Global lint: 0 errors, 194 warnings. High-fan-out cleanup and current-source eligibility are locally accepted; staging cleanup, historical count reconciliation, public/commercial rights semantics, account erasure and external withdrawal remain open.
