# Gates: foundation integration

Scope: Sol reviews and verifies combined tooling/translation/privacy changes before advancing the runbook. This gate is not production-launch approval.

- [x] G1: All three leaf gate files have actual verification evidence and no unmet gates.
  CHECK: node .agents/skills/unlazy/scripts/gate-check.mjs --status docs/implementation/gates/tooling.md docs/implementation/gates/translation.md docs/implementation/gates/privacy.md
  EXPECT: ALL MET
  EVIDENCE: All three leaves completed; Sol independently checked their diffs and reran relevant tests/lint, with additional regression coverage and corrections recorded in each leaf.

- [x] G2: Combined unit suite passes.
  CHECK: npm test
  EVIDENCE: npm test exited 0: 20 files, 205 tests passed on 2026-11-09. Count includes tests added by the confirmed parallel session.

- [x] G3: Frontend/test TypeScript passes without disabling checks.
  CHECK: npx --no-install tsc --noEmit --incremental false
  EVIDENCE: npx --no-install tsc --noEmit --incremental false exited 0 after all leaf edits. A separate strict noEmit check of convex/translate.ts, convex/profile/queries.ts and convex/payments/paystack.ts also exited 0.

- [x] G4: Production build completes.
  CHECK: npm run build
  EVIDENCE: npm run build exited 0: compilation, TypeScript and generation of 76 pages completed. No deployed/browser/provider verification is implied. Existing format/dependency release blockers are outside this initial foundation gate.

- [x] G5: Root reviews the final combined diff for authorization, credential egress and compatibility; relevant backend types/callers checked, limitations and remaining launch blockers recorded.
  EVIDENCE: Sol reviewed the eight owned source/test/config files, checked actual Convex export implementation and ProfileScreen consumers, preserved moderator badge behavior, strengthened private-status/target/anonymous assertions and validator/quota tests. FOUNDATION_REPORT.md records scope and remaining blockers. Unrelated concurrent edits are user-confirmed and preserved.
