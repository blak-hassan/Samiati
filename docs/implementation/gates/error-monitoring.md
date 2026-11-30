# Gates: opt-in error monitoring and redaction

- [x] G1: Installed Next/Sentry instrumentation covers browser and server/edge error entry points; initialization is disabled unless explicitly live, production, configured and opted in.
  CHECK: npx vitest run tests/error-monitoring.test.ts
  EXPECT: Exit 0; fake SDK initialization and hook tests show disabled demo/missing-config paths make no capture/transport calls.
  EVIDENCE: `tests/error-monitoring.test.ts` passed 16/16 with mocked SDK initialization, request-error hooks and disabled demo/missing-config cases.
- [x] G2: Shared before-send privacy policy drops user identifiers, headers/cookies, bodies, URLs with query/credentials, breadcrumbs, extra/context data and raw error text; only useful safe error metadata remains.
  CHECK: npx vitest run tests/error-monitoring.test.ts
  EXPECT: Exit 0; sensitive sentinel fields absent from sanitized payload; tracing/replay/log capture disabled by default.
  EVIDENCE: `tests/error-monitoring.test.ts` passed 16/16; sentinel scan found no private values in the sanitized event. SDK logs, metrics, traces, replay and profiling are disabled by configuration.
- [x] G3: Scoped lint/types/format and source review pass; report documents live synthetic event/alert and source-map/Convex-monitoring/restore evidence as still open.
  EVIDENCE: Sol independently reviewed installed SDK and Next APIs, added the minimal browser GlobalHandlers integration, tightened source scheme filtering, and tested actual React DOM recovery. Monitoring suites pass 20/20; combined monitoring/header/preflight/build-policy checks pass 75/75 across five files. Scoped ESLint and strict TypeScript with the repository's bundler resolution pass. Root upload-policy review is complete: disabled by default, exact live/production opt-in required. Actual staging delivery/alert/source-map upload, Convex monitoring, restore/rollback and privacy/legal remain open.

Sol local acceptance: G1/G2 original 16-test evidence is the leaf checkpoint. Root added four behavioral cases and integration assertions, bringing monitoring coverage to 20 tests. Automatic browser capture explicitly enables only uncaught-error/unhandled-rejection handlers; tracing, replay, breadcrumbs and other default integrations remain disabled. Full build/type integration is tracked with the managed UI lane.
