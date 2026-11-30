# Gates: dependency remediation integration

Scope: Review and integrate the isolated smaller-agent dependency patch without unrelated source changes or automatic major upgrades.

- [x] G1: Candidate package/lock changes address the audited vulnerable versions with compatible stable releases and record advisory/remaining-risk evidence.
  EVIDENCE: Sol reviewed manifest/lock diff: Next/eslint-config-next 16.4.5, Sentry 10.78.0, Zod 4.6.7; React remains 19.2.3. Four direct entries changed; all resolved origins are registry.npmjs.org. Installed versions verified with npm ls. Residual advisories are documented in DEPENDENCY_INTEGRATION_REPORT.md.

- [x] G2: Sol reviews the exact dependency diff, installs the locked candidate and reruns unit/type/build checks after integration.
  EVIDENCE: Worktree npm ci passed. Shared npm ci was blocked by in-use Windows native modules; npm install --ignore-scripts --no-audit recovered successfully without stopping another session. Parent lock SHA256 exactly matches reviewed worktree candidate. Full suite 273 tests, TypeScript and Next 16.4.5 production build passed. New lint findings are recorded, not suppressed; no global lint pass is claimed.

- [x] G3: A fresh production dependency audit records zero unresolved applicable high/critical findings or an explicit evidence-backed mitigation; no force-fix or silent suppression is used.
  EVIDENCE: Parent npm audit --omit=dev reports 0 high, 0 critical, 5 moderate. Original updated report retained in dependency-audit-updated.json. Sentry nested glob/minimatch findings remain visible and require a separately tested major/tooling decision.
