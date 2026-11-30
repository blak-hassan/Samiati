# Stable TypeScript ESLint advisory remediation

Luna implements; Sol reviews. Shared checkout, preserving all extensive accepted
uncommitted work. Do the work yourself without subagents.

## Current evidence and target

On 17 November root checked registry metadata and the primary release:
https://github.com/typescript-eslint/typescript-eslint/releases/tag/v8.73.0
Stable typescript-eslint8.73.0 is now published and typescript-estree8.73.0
declares minimatch ^11.0.1. It fits eslint-config-next16.4.5's existing ^8.56.0
range. The vendor advisory GHSA-g3hv-75wg-m249 patches at11.0.1. Replace the
previous stable8.72.2 tooling subtree through ordinary compatible resolution;
do not add a direct transitive dependency or force/override its range.

The previous local checkpoint has945 passing tests/67files, source/owned
formatting and frontend types pass, lint0errors/193warnings, a77-page demo
build and clean production audit. Full audit has7 moderate entries on the
one minimatch advisory. No retention/public-content policy is approved and
deletion remains disabled. This leaf does not authorize any data operation.

## Ownership and invariants

Owned:

- package-lock.json ONLY the compatible TypeScript ESLint/minimatch resolution
  and required coherent metadata. package.json should remain byte-identical;
  no manifest change is expected or authorized without reporting a blocker.
- NEW docs/implementation/STABLE_TYPESCRIPT_ESLINT_REPORT.md and evidence
  prefixed stable-typescript-eslint- in that directory, EXCEPT root's existing
  stable-typescript-eslint-config-before.json (read-only baseline).
- docs/implementation/gates/stable-typescript-eslint.md G1/G2 only; G3 is Sol's.

No source/tests/config/CI/other gates, runbook, PLAN, root reports or *-current
evidence changes. Preserve exact Next16.4.5, React/React DOM19.2.3,
Sentry11.11.0, Vitest4.1.12, ESLint9.39.5, all direct specifications,
Node>=24.11.1<25 and the current lint config/rules/coverage/ignores. No
ESLint10 switch, plugin substitution, rule disablement, prerelease lint
tooling, force audit fix, overrides, blanket updates or global runtime change.
The separate supported-major problem remains open; root owns that research.

## Required work and proof

1. Read AGENTS.md, the installed Next ESLint guide and existing
   DEV_TOOLING_REMEDIATION_REPORT.md plus dev-tooling-root-verification.json.
   Capture current manifest/lock in a task-specific temporary directory before
   changes for an attributable delta, and fresh full/production audits.
2. Use targeted ordinary npm update/lock resolution to select stable8.73.0
   across the TypeScript ESLint subtree. Inspect proposed delta. Preserve the
   corrected optional WASM/emnapi and isolated Vitest esbuild records documented
   in dev-tooling-wasm-lock-provenance.json. Require the COMPLETE virtual tree
   to pass, not just a host subset. If npm normalization drops still-required
   records, preserve their exact resolver-derived metadata only when the parent
   requirements are unchanged; never invent hashes or override versions.
3. npm ci; complete virtual and installed npm ls --all checks; fresh full and
   production audits; full tests, frontend TypeScript, source formatting and
   lint. Avoid overlapping installs/checks. Record exact status/counts and any
   optional installed residue separately. The intended audit result is zero
   in both scopes; report new findings rather than silently calling them fixed.
4. Compare effective config before/after for ALL seven recorded representative
   files in stable-typescript-eslint-config-before.json: rules including options,
   parser options, linter options and ignore outcomes must match. Parser version
   metadata may change. Hash eslint.config.mjs must match. Do not weaken new
   diagnostics to obtain a pass. New experimental project-service/native IPC
   options must remain unconfigured.
5. Demo build under process-local NEXT_PUBLIC_APP_MODE=demo,
   SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false, empty SENTRY_AUTH_TOKEN,
   NEXT_TELEMETRY_DISABLED=1. Record measured pages/status/duration. No browser,
   server, staging, actual auth/provider/telemetry, registration/export/deletion,
   hosted configuration, deployment, commit or push. Never inspect/print secrets.

Record four passes, exact pre/post dependency paths/versions, actual lock delta,
primary references, checks/config equivalence and remaining supported-ESLint
limits. Mark G1/G2 only on evidence; leave G3 for Sol's independent acceptance.
