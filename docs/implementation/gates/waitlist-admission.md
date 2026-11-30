# Gates: bounded account-owned waitlist admission

- [x] G1: Default-off registration rejects before context access; enabled intake derives a nonguest account from auth, asserts any expected subject, remains idempotent and uses an atomic server-owned UTC-day global limit.
      CHECK: npx --no-install vitest run tests/waitlist-admission.test.ts
      EXPECT: Exit 0; no anonymous, forged-ID, disabled, malformed-policy or over-cap write; existing account registration does not consume another slot.
      EVIDENCE: Passed in the combined focused run: 5 registered-handler cases cover disabled/malformed denial, guest/anonymous/mismatched subject rejection, forged visitor IDs, untouched legacy rows, idempotence, owner-only status and UTC-day cap/reset.
- [x] G2: Public waitlist copy describes account interest without promising email updates. Demo stays provider-free; closed, guest, loading, error and account-change states cannot report false registration success.
      CHECK: npx --no-install vitest run tests/waitlist-route-dom.test.tsx tests/waitlist-admission-ui.test.tsx
      EXPECT: Exit 0; authenticated ready account uses explicit owner assertions, signed-out users cannot invoke intake, and stale completions are suppressed.
      EVIDENCE: Passed in the combined focused run: 7 React DOM cases cover provider-free demo, policy loading/closed, signed-out/guest, ready/success/error, explicit expected subject and A-B-A stale completion suppression.
- [x] G3: Focused regressions, types/lint/format and independent Sol review pass; fairness, real Clerk, abuse operations and hosted policy remain separate evidence.
      EVIDENCE: Sol accepted on 15 November after independent review and two root-reproduced auth-readiness regressions were corrected. Root also proves closed policy before any context access, verifies actual foreign-account status denial and aligns pricing with interest registration. The three waitlist suites pass 15 tests; the combined waitlist/smoke batch passes 35 tests. Full integration passes 900 tests / 64 files, frontend and strict waitlist backend types, source format, and lint (0 errors / 193 warnings). A fresh explicit demo build generated 77 pages with telemetry/publication disabled. Earlier smoke-test typing errors are resolved. Real Clerk, deployed concurrency, fairness and abuse operations remain separate release evidence.
