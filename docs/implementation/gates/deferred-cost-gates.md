# Gates: deferred provider actions and recurring jobs

Scope: server-side default-off controls for new checkout, voice/SMS and deferred recurring work. Existing records, transaction verification/cancellation and consent withdrawal must remain available. This does not complete public social gates, invite policy, intake/export or all of R05.

- [x] G1: Shared server capability controls default off, accept only explicit true, and block public ASR/TTS/SMS/new checkout plus internal ASR before provider/quota side effects.
  CHECK: npx vitest run tests/deferred-cost-gates.test.ts
  EXPECT: Exit 0; actual registered-handler denials make zero fetch/downstream/quota calls; enabled cases retain authorization.
  EVIDENCE: `npx vitest run tests/deferred-cost-gates.test.ts tests/deferred-worker-gates.test.ts` passed 21 tests; full requested focused regression command passed 126 tests. Disabled ASR/TTS/SMS/checkout handlers made zero quota/provider/downstream calls. Enabled auth checks rejected anonymous ASR/TTS/checkout and invalid SMS secret.
- [x] G2: Renewal, Changa processing and Discover recurring entry points no-op while disabled, including already scheduled direct invocations; cron registrations use the same controls.
  CHECK: npx vitest run tests/deferred-worker-gates.test.ts
  EXPECT: Exit 0; no provider/action/db work in disabled workers, no recurring registrations for disabled features, existing safe cleanup preserved.
  EVIDENCE: Same focused run passed 21 new tests (included in 126 total). Disabled direct worker calls made zero query/mutation/action calls; cron mock verified safe cleanup registrations remain and deferred jobs are omitted/enabled by exact flag values.
- [x] G3: Focused/existing relevant tests, scoped lint and backend types pass; flags are documented without claiming runtime configuration or deployment.
  EVIDENCE: Seven relevant test files passed (126 tests); scoped ESLint exited 0 with two existing warnings (`convex/discover/cron.ts` unused `v`, `convex/payments/paystack.ts` unused `paystackId`); assigned backend strict isolated typecheck exited 0. `DEFERRED_FEATURE_CONTROLS.md` documents defaults and remaining R05 scope; no deployment/runtime configuration was inspected or changed.

Sol verification 2026-11-10: Independently inspected capability helper, actual action/worker entry guards and cron definitions. Reran 21 new controls cases together with preflight and existing billing/privacy/Changa/quota/SMS suites: 142 tests passed before four additional preflight cases; latest controls/preflight 41/41. Scoped backend strict TypeScript passed; ESLint exit 0 with two existing warnings. Registration and runtime behavior are mocked; no deployment env or hosted schedules were changed or verified.