# Gates: explicit demo mode and web deployment preflight

This is the web configuration portion of R05. Backend feature gates, invite policy, workers and provider readiness remain separate obligations.

- [x] G1: Production builds require explicit demo/live mode. Live mode requires valid web auth/backend/application configuration and rejects unsafe public inference-secret variables without echoing values.
      CHECK: npx vitest run tests/deployment-preflight.test.ts
      EXPECT: Exit 0; explicit demo, valid live, missing/invalid mode, missing keys, malformed/unsafe URLs and secret-redaction cases.
      EVIDENCE: 16 focused tests pass, including missing mode/live keys, HTTPS and origin constraints, Clerk class mismatch, public-secret rejection, and value redaction. Offline CLI accepts injected demo and rejects missing mode.
- [x] G2: App/proxy honor explicit demo; production live never falls back to mock identity on missing keys. Unconfigured local development stays usable. CI explicitly chooses demo for its offline build.
      EVIDENCE: covered by focused fake-environment tests; CI build sets `NEXT_PUBLIC_APP_MODE: demo`.
- [x] G3: Focused tests, scoped lint/types and config loading pass; documentation distinguishes web env from Convex server env, and records the remaining R05 work.
  EVIDENCE: Sol reran 20 preflight cases, CLI positive/negative checks, scoped lint and strict config/proxy types. Explicit-demo Next16.4.5 build passes all 76 pages after correcting the password-recovery provider boundary. This does not verify live credentials.

Sol verification 2026-11-10: Reviewed pure validation, direct public-env inlining and proxy mode selection; confirmed installed Sentry ./config export and Next config/env docs. Added four whitespace regressions because validating trimmed values while SDKs receive raw values could falsely pass bad configuration. Focused preflight now 20/20, combined preflight/deferred suites 41/41, isolated strict config/proxy TypeScript and scoped lint pass. Independently spawned CLI with only injected demo, absent mode, and incomplete live environments: exits 0, 1, 1. Full integration build remains separately pending; sibling source changes are not covered by this scoped gate.
