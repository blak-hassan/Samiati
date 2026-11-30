# Consent withdrawal and derived release eligibility

- [x] G1: Owner withdrawal immediately closes eligibility and idempotently retires derived copies and active release membership; access and feature-off safety behavior remain correct.
      CHECK: `npx --no-install vitest run tests/changa-consent-derivation.test.ts`
      EVIDENCE: Registered-handler tests cover default-off owner withdrawal, foreign/anonymous rejection, repeated revocation, grant revocation, copy retirement, and release count cleanup.
- [x] G2: Promotion, approval and bounded candidate extraction recheck current source and explicit versioned consent, with stricter public-release scope and no retired-copy resurrection.
      CHECK: `npx --no-install vitest run tests/changa-consent-derivation.test.ts tests/changa-release-gates.test.ts tests/changa.test.ts tests/profile-billing-privacy.test.ts tests/ui-workflow-handlers.test.ts`
      EVIDENCE: All five suites passed (77 tests). Coverage includes missing/revoked/mismatched/duplicate grants, private candidate filtering, scope checks, finite bounds, count transitions, retirement, and stale-source filtering.
- [ ] G3: Scoped types/lint, four implementation passes and independent Sol integration review pass; report states bounds and external withdrawal/account-lifecycle limits.
      EVIDENCE: Scoped ESLint and strict backend TypeScript passed; four implementation review passes and bounds/limits are recorded in `docs/implementation/CONSENT_DERIVATION_REPORT.md`. Independent Sol integration review remains pending.
