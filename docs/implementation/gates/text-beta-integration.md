# Gates: local managed text integration

This is a local code integration checkpoint, not beta launch authorization. Live provider/language quality, deployment, staging auth/two-account/two-device behavior, observation, complete account lifecycle, rights and operations remain separate runbook gates.

- [x] G1: Root reviews managed UI/backend/cutoff/config/monitoring interfaces and resolves reproduced implementation defects.
      EVIDENCE: Root accepted all scoped interfaces after fixing delayed-history retention, stale export lifecycle and consent/evaluation defects. Current rights, bounded cleanup, default-off release and immutable withdrawal audit markers were reviewed; individual gates record proof.
- [x] G2: Full test suite, frontend/backend types, lint and source formatting pass on the integrated source snapshot.
      CHECK: npm test
      EXPECT: Exit 0; no known failing consent or account-data regressions.
      EVIDENCE: Full npm test passed: 53 files / 570 tests. Frontend and strict changed-backend types passed. Global lint passed with 0 errors and 194 warnings; source format passed. The previously failing consent/account boundaries are corrected and independently accepted.
- [x] G3: Explicit demo production build completes with telemetry/publication disabled and without external provider activity; current dependency audit and remaining release limits are recorded.
      EVIDENCE: Root npm run build exited 0: Next 16.4.5 compiled/typechecked/generated 76 pages with process-local demo mode, source-map upload off, empty Sentry auth token and Next telemetry disabled. Production audit: 0 high/critical, 5 moderate; JSON and limits recorded in TEXT_BETA_INTEGRATION_REPORT.md. Root repeated the build after the accepted consent/account corrections: compilation, types and 76 pages passed again. Future handoff/wiki changes require affected rechecks.
- [x] G4: Detailed runbook and integration report reflect delivered behavior, observed evidence and remaining founder/staging/operator tasks; current dates do not imply a guaranteed launch date.
      EVIDENCE: TEXT_BETA_INTEGRATION_REPORT.md and the latest PRODUCTION_RUNBOOK.md checkpoint record measured evidence, accepted local behavior and unresolved external/operational requirements. New private-handoff/wiki leaves retain their own open gates.
