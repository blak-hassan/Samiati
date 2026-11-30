# Sentry11 patched-chain migration

Luna implementation; Sol review. Local shared checkout. Do the work yourself without subagents.

## Target and evidence

DEPENDENCY_DISPOSITION_REPORT.md records five moderate affected production package entries and two advisories. Root checked the primary advisories and registry metadata: exact @sentry/nextjs@11.11.0 already provides the patched glob14/minimatch11 chain and its Next16 peer range includes installed Next16.4.5. Local Node is24.11.1; CI currently selects20. Apply the coherent consumer upgrade, not an out-of-range glob/minimatch override. Use exact11.11.0, not an unreviewed caret/latest11.12 replacement. Preserve Next/React/Zod and all unrelated dependency versions unless npm's legitimate lock resolution necessarily updates transitive entries; explain that churn.

Read the full applicable v10-to-v11 guide pinned at https://github.com/getsentry/sentry-javascript/blob/11.11.0/MIGRATION.md and release11.11.0. Node/TypeScript/browser/framework and default-collection changes matter. Read AGENTS.md and installed Next docs for config/instrumentation changes. Use the installed v11 types as the implementation contract after install; do not silence errors with any/ts-ignore.

## Owned paths

- package.json/package-lock.json: coherent Sentry consumer change and explicit project Node engine >=24.11.1 <25
- NEW .nvmrc containing24; .github/workflows/ci.yml node-version24 only (retain all jobs/checks/demo environment)
- src/lib/observabilityPrivacy.ts; src/instrumentation.ts; src/instrumentation-client.ts; sentry.server.config.ts; sentry.edge.config.ts; src/app/global-error.tsx ONLY migration compatibility/privacy changes
- next.config.ts ONLY Sentry wrapper/options if required; preserve CSP, preflight and other config
- tests/error-monitoring.test.ts; tests/error-monitoring-dom.test.tsx; tests/build-observability-policy.test.ts ONLY migration fixture/assertion changes
- NEW tests/sentry11-privacy.test.ts
- NEW docs/implementation/SENTRY11_MIGRATION_REPORT.md; NEW sentry11-audit.json/sentry11-tree.json under docs/implementation; canonical gates/sentry11-migration.md

No backend/schema/generated files, product flows, retention/deletion/export changes, other dependencies, runbook/PLAN/checkpoint/root reports or unrelated user edits. Founder confirmed no retention/public-content policy approved; deletion remains disabled. Preserve all extensive accepted uncommitted source.

## Runtime and installation

Declare the tested Node24 project runtime (engine >=24.11.1 <25, .nvmrc24, CI24) so CI/developer selection matches the verified local major. Do not install/change a global Node runtime or hosted settings. The actual deployed Node version remains a release check. Obtain an npm lock through the normal consumer install and verify npm ci from it. No audit-fix force, arbitrary transitive overrides, or blanket update. Do not stop other sessions/processes or delete unrelated paths if an install meets file locks; report the exact blocker. Keep coherent source/manifest/lock and document all commands/results. No root/global installation or secret reads/prints.

## Privacy and instrumentation contract

- Production + explicit live mode + exact opt-in + DSN remain required separately for server/browser. Demo/missing/default-off branches initialize nothing.
- Version11 removed sendDefaultPii and broadens default dataCollection. Remove unsupported legacy options and explicitly disable all documented categories: user info, cookies, request/response headers/bodies, query params, stack variables/context, database data, queues, GraphQL documents/variables and GenAI inputs/outputs. Inspect actual types; do not rely solely on type acceptance or drop a restriction to make it compile.
- Keep defaultIntegrations:false and the minimal explicit browser GlobalHandlers integration. No automatic database/queue/AI/cron instrumentation, tracing, span sampling, logs, metrics, replay or profiles. Preserve empty trace propagation targets and the strict beforeSend/error-event allowlist. Do not add navigation tracing just to remove a build advisory.
- Preserve runtime error capture/recovery and safe initialization failure. Build telemetry stays false; map upload/release publication stays separately opt-in live production. No maps/releases/uploads/alerts are actually sent.
- Add a meaningful installed-SDK test using a synthetic DSN and custom in-memory transport (for example a BrowserClient) so captured malicious error/scope/request sentinels cannot bypass the final allowlist. Guard against real network. Flush/close the isolated test client; no shared global telemetry client or real event delivery. Prove disabled categories and absence of private data/tracing/logging/replay in the resulting safe envelope. Existing default-off browser/server/Edge and build-publication tests must continue to pass.

## Verification and boundary

Run locked install, npm ls/explain for the actual Sentry/glob/minimatch tree, fresh npm audit --omit=dev --json, focused actual-SDK/mocked privacy checks, frontend types, scoped lint/format, full npm test and a production demo build with NEXT_PUBLIC_APP_MODE=demo, SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false, empty SENTRY_AUTH_TOKEN and NEXT_TELEMETRY_DISABLED=1. Preserve compact artifacts and exact counts. Any dev-only residuals are distinct from production and must be reported honestly. If the patched tree cannot be obtained or SDK privacy cannot be preserved, leave the gate open with concrete findings rather than weakening safeguards.

Record four passes, behavior/migration changes, runtime prerequisites, lock churn, actual audit/tree/tests/build evidence and open limits. G1/G2 may close on evidence; G3 remains for Sol. No browser/server/app/provider/auth/staging sessions, actual telemetry/registration/export/deletion, production data, hosted configuration, deployment, commit or push. Registry installs and primary vendor documentation reads are authorized. Root independently reviews the result before accepting it.
