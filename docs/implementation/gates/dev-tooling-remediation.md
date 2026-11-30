# Gates: development-tooling dependency repair

This accepts the compatible repair and explicitly documented unresolved requirements.
It does not close the remaining advisory or supported-major migration; those are
tracked in toolchain-support.md, with no risk acceptance or release waiver.

- [x] G1: Fresh full audit maps distinct advisory IDs to actual development-tooling paths, versions, triggers and primary-source remediation evidence; production scope stays explicit.
      EVIDENCE: ../DEV_TOOLING_REMEDIATION_REPORT.md; ../dev-tooling-pre-full-audit.json; ../dev-tooling-pre-production-audit.json; ../dev-tooling-advisory-tree.json
- [x] G2: Targeted compatible development-tooling resolution installs from a coherent lock, preserves accepted production/runtime/privacy invariants and resolves findings or records concrete unresolved requirements without forced overrides or hidden scope changes.
      EVIDENCE: Root corrected three missing optional/peer parent records from ordinary npm fixture metadata and removed orphan lock metadata; no override or new direct dependency. Complete virtual tree exits0 with no problems; final npm ci exits0. Final delta is42 existing version changes/8 additions plus root dev-spec metadata. Current audit is production0/full7moderate/0high-critical/1advisory. Stable TypeScript ESLint minimatch range and ESLint9 EOL/plugin-peer requirements remain explicit and open in toolchain-support.md. CI now checks the complete lock. See ../DEV_TOOLING_REMEDIATION_REPORT.md and ../dev-tooling-root-verification.json.
- [x] G3: Sol independently reviews the exact delta and fresh install/audit/tests/types/lint/format/demo-build evidence; local acceptance does not imply hosted CI/runtime, operational readiness or policy approval.
      EVIDENCE: Two read-only reviews and root reproduction/corrections; final locked install and virtual/installed tree commands exit0;945 tests/67files, frontend types, source/owned format, lint0errors/193warnings pass. Demo build exits0,77pages,46.9seconds,finished2026-11-16T04:24:31Z; telemetry/publication off. Three installed optional-platform residue entries are documented. Hosted CI/runtime, WASM execution, real services and policy approval remain unverified.
