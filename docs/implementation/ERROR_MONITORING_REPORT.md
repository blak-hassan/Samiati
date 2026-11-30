# Error monitoring implementation report

The initial implementation below records Sentry 10 behavior at that checkpoint.
The accepted current candidate uses exact Sentry 11.11.0; see
[the migration report](SENTRY11_MIGRATION_REPORT.md) for explicit v11 collection
controls, dropped log/metric/transaction/attachment payloads, tracing vetoes,
and installed-SDK regressions. Current local tests are not live alert evidence.

## Implemented locally

- Added Next.js 16.4.5 browser instrumentation at `src/instrumentation-client.ts` and server instrumentation at `src/instrumentation.ts`. Server registration imports the Node or Edge setup only after the opt-in predicate passes; the supported `onRequestError` hook delegates to `Sentry.captureRequestError` only when that same predicate passes.
- Server monitoring requires `NODE_ENV=production`, `NEXT_PUBLIC_APP_MODE=live`, `SAMIATI_ENABLE_OBSERVABILITY=true`, and a non-empty `SENTRY_DSN`. Browser monitoring requires production, explicit live mode, `NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY=true`, and a non-empty `NEXT_PUBLIC_SENTRY_DSN`. All other combinations, including demo with ambient DSNs, remain disabled.
- Removed the legacy `sentry.client.config.ts`. The installed `@sentry/nextjs` 10.78 plugin still detects and injects this legacy client entry when present, while its installed browser SDK warns that initializing from it as well as `instrumentation-client.ts` initializes Sentry twice. Server and Edge config modules remain as guarded modules imported from `register()`.
- Shared policy in `src/lib/observabilityPrivacy.ts` uses a strict event allowlist. It retains only a safe event ID, timestamp, severity, a fixed platform label, a small built-in error-type allowlist, and validated `src/` source locations with bounded line and column numbers. It drops raw messages and exception values, all request/user/header/cookie/body data, URL data, breadcrumbs, tags, contexts, extras, SDK metadata, source context, stack variables, function names, and all unknown event fields. Unsafe events or sanitizer failures return `null`.
- SDK defaults for integrations, PII, cookies, request data, stack variables, query collection, logs, metrics, breadcrumbs, tracing, replay, and profiling are disabled. `global-error.tsx` captures in a React effect only after the browser opt-in predicate passes.

The allowlist limits the SDK payload. It cannot guarantee that the telemetry provider never sees network metadata such as a connecting IP address.

## Local verification

- `npx vitest run tests/error-monitoring.test.ts`: 16 tests passed. Tests use a mocked SDK and cover disabled demo/missing opt-in paths, guarded client/server setup, the supported request-error hook, SDK options, and sensitive sentinel removal from messages, exceptions, URLs, headers, cookies, users, breadcrumbs, contexts, extras, frame variables, and source context.
- Strict TypeScript check of the owned monitoring source and test files: passed.
- ESLint for owned monitoring source and test files: passed.
- Prettier check for owned monitoring source and test files: passed.
- Full project TypeScript check was rerun and reports only two sibling UI fixture errors: `tests/home-screen-lifecycle.test.tsx` lines 101 and 187 refer to `onLanguageSelect`, which is absent from the current `LanguageSelector` prop type. These files are owned by the parallel Home UI work. No monitoring-owned type errors remain.
- Four implementation passes completed: installed API/plugin verification; privacy and opt-in policy implementation; mocked regression tests and corrections; final owned-file type/lint/format and source review. No production build or live telemetry request was run.

## Root integration and operational evidence still required

- Root must review `next.config.ts` and the installed Sentry build plugin's source-map upload behavior before any production build. The existing config wraps Next with `withSentryConfig`; this implementation does not change or claim to fix source-map upload policy. No production build was run.
- Before enabling live monitoring, verify deployment values are configured without recording them in this report, then send one synthetic staging event and confirm the configured alert reaches its intended operator. This leaf did not contact Sentry or send external messages.
- Verify the deployment's CSP connections with the CSP owner and perform R10 staging authentication/reconnection checks independently.
- Convex-side function failures, usage/quotas, deployment health and provider-side failures need separate monitoring and alert coverage; this browser/server SDK does not provide those guarantees.
- Exercise restore and rollback procedures and complete privacy/legal review, including provider retention, access, deletion, and incident response requirements, before enabling production delivery.

## Sol review checkpoint, 10 November

Local implementation accepted after independent corrections and checks. The browser now explicitly enables only the installed `GlobalHandlers` integration for uncaught errors and unhandled promise rejections; disabling all default integrations had also disabled these handlers. Server capture continues through Next's request-error hook. The global error screen accepts unknown thrown values, captures in an effect without breaking recovery if reporting throws, and uses the installed Next 16.4.5 `retry` recovery callback. Real React DOM tests verify live/demo capture and the recovery button. Source normalization now accepts only direct `src/` locations or the known webpack-internal source format; arbitrary URL paths containing `/./src/` cannot masquerade as source locations.

The monitoring suites pass 20/20. Combined monitoring, CSP, deployment preflight and build-publication policy checks pass 75/75 across five files. Scoped ESLint and strict TypeScript using the app's `moduleResolution=bundler` pass. Full source formatting/build integration follows the managed UI lane.

Root reviewed the build wrapper: build telemetry is disabled; source-map upload and release creation/finalization require production live mode plus exact `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=true`. They remain disabled during demo verification, even with ambient credentials. Enabling source-map publication is separate from runtime monitoring opt-in. No upload, live event delivery, alert, restore or deployment has been performed. The operational checks above remain required; the earlier upload-review item is now resolved locally.

## API references checked

- Installed Next.js 16.4.5 guides: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md`, `instrumentation-client.md`, and `node_modules/next/dist/docs/01-app/02-guides/instrumentation.md`.
- Installed Sentry 10.78 types and plugin source: `node_modules/@sentry/core/build/types-ts3.8/types/options.d.ts`, `types/datacollection.d.ts`, `types/event.d.ts`, and `node_modules/@sentry/nextjs/build/esm/config/webpack.js`.
- Public references: [Next.js instrumentation API](https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation), [Next.js client instrumentation API](https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation-client), [Sentry Next.js setup](https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/), and [Sentry JavaScript event filtering](https://docs.sentry.io/platforms/javascript/configuration/filtering/).
