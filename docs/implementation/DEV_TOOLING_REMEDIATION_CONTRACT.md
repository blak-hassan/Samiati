# Development-tooling dependency repair

Luna implements; Sol reviews. Use the existing shared checkout and do the work
yourself without subagents. Preserve all extensive accepted uncommitted work.

## Starting evidence and invariants

The current production audit is clean. The final Sentry checkpoint passes
945 tests / 67 files, frontend TypeScript, source formatting, global lint
0 errors / 193 warnings and a 77-page demo build. Read
`SENTRY11_MIGRATION_REPORT.md` and `sentry11-root-full-audit.json` before editing.
The full audit has 13 development-scope affected-package entries (10 moderate,
3 high), involving Vite/Vitest and transitive ESLint tooling. This is not a
count of distinct advisories. All entries currently report a non-force fix.

Preserve exact Next16.4.5, React/React DOM19.2.3 and Sentry11.11.0; preserve
other production dependency specifications, Node engine >=24.11.1 <25,
.nvmrc24, CI24 and all privacy/build policies. No telemetry, provider request,
real user operation, deletion, deployment, commit or push. Founder confirmed
no retention/public-content policy is approved; deletion stays disabled.

## Owned paths

- package.json and package-lock.json: only justified development dependency
  repairs; do not change unrelated direct specifications.
- NEW docs/implementation/DEV_TOOLING_REMEDIATION_REPORT.md and compact/raw
  advisory/tree artifacts prefixed dev-tooling- in that same directory.
- canonical docs/implementation/gates/dev-tooling-remediation.md.

No source, tests, backend/schema, CI, environment files, root reports, runbook,
PLAN or other gates. Read AGENTS.md. No skill/root gate modifications. A genuine
compatibility fix outside the owned files must be reported to Sol for a new
bounded decision rather than silently expanding scope.

## Work and proof

1. Capture fresh full and production audits. Deduplicate actual advisory IDs,
   record installed paths, affected/fixed versions, triggers and repository
   reachability. Read primary vendor advisories/docs; distinguish local test,
   build and dev-server exposure. Do not treat dev scope as proof of safety.
2. Snapshot the starting manifest/lock to a task-specific temporary directory
   so the final delta is attributable despite the shared uncommitted baseline.
   Use ordinary targeted npm resolution within the existing supported tooling
   majors/ranges. No force audit fix, overrides, blanket latest update or new
   direct transitive dependency. Review the proposed delta before applying it;
   explain any necessary lock churn. If a major upgrade or incompatible source
   change is needed, keep the gate open and report the concrete candidate and
   blocker rather than weakening tests or policy.
3. Validate npm ci, npm ls/explain, fresh production/full audits, full npm test,
   frontend TypeScript, source format and lint. Preserve compact counts/output.
   Do not overwrite root tests-current/lint-current/build-current artifacts;
   use dev-tooling-prefixed evidence. Do not install/change global Node or
   inspect/print secrets. Avoid concurrently installing and running checks.
4. Run a demo production build with process-local NEXT_PUBLIC_APP_MODE=demo,
   SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false, empty SENTRY_AUTH_TOKEN and
   NEXT_TELEMETRY_DISABLED=1. No real SDK delivery, source-map upload or release
   publication. Record actual pages/status/duration; no browser/server run.

Record four passes, exact pre/post versions and audit scopes, dependency delta,
verification counts and remaining limits. G1/G2 may close on real evidence;
G3 remains for independent Sol review. Any unresolved finding needs a concrete
action and scope; neither residual risk acceptance nor public launch is granted.
