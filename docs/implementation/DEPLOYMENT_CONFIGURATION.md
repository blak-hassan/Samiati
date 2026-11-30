# Web deployment configuration

Use Node `>=24.11.1 <25` for this candidate. Local verification uses 24.11.1;
`.nvmrc` and CI select major 24. Sentry is pinned to `11.11.0`. Confirm the
actual hosted build and server runtime versions before release; these files
do not change a host's runtime settings.

`next build` runs a web preflight whenever `NODE_ENV=production`. Set
`NEXT_PUBLIC_APP_MODE` explicitly to `demo` or `live` for every production
build. Demo mode is intended for offline and demonstration builds and does not
attach Clerk middleware, even if Clerk credentials are also present.

Live mode requires these web deployment variables:

| Variable                            | Requirement                                                              |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `NEXT_PUBLIC_CONVEX_URL`            | HTTPS URL without embedded credentials                                   |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Nonempty `pk_test_` or `pk_live_` key                                    |
| `CLERK_SECRET_KEY`                  | Nonempty `sk_test_` or `sk_live_` key matching the publishable key class |
| `CLERK_ISSUER_URL`                  | HTTPS origin with no path, query, or fragment                            |
| `NEXT_PUBLIC_APP_URL`               | HTTPS origin with no path, query, or fragment                            |

Test Clerk keys are allowed for staging. The preflight reports variable names
and validation rules only; it never includes configured values. Do not put
inference credentials in `NEXT_PUBLIC_*` variables. Gemini and Hugging Face
credentials are rejected if exposed under the public names
`NEXT_PUBLIC_GEMINI_API_KEY` or `NEXT_PUBLIC_HUGGINGFACE_API_KEY`.

This is the web build contract. Hugging Face and Paystack credentials belong in
Convex server configuration and are not required by the Next.js build. This
preflight does not establish Convex authorization, invite policy, worker
disablement, or provider readiness; those remain separate R05 gates.

Error monitoring is independently default-off. Server runtime delivery requires
production live mode, `SAMIATI_ENABLE_OBSERVABILITY=true` and `SENTRY_DSN`.
Browser delivery requires production live mode,
`NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY=true` and `NEXT_PUBLIC_SENTRY_DSN`.
These flags enable the reviewed error-only payload policy, not tracing/replay.
The v11 policy disables collection categories, drops logs, metrics, legacy
transactions and error attachments. An explicit zero sample rate blocks Node's
environment fallback; an always-zero sampler also vetoes sampled parents.
Sentry OpenTelemetry setup and client reports are disabled. Static trace mode
keeps the legacy transaction drop hook effective.
Build telemetry is disabled. Source-map upload and release publication separately
require production live mode and `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=true`.
Do not enable publication during local/demo checks. Actual staging delivery,
alerts, source maps and restore/rollback evidence remain required before release.

Run `node scripts/check-deployment.mjs` to validate the current process
environment without changing persistent environment settings. The command
uses the same pure validator as `next.config.ts`.
