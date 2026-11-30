# Changa pilot foundation implementation report

## Scope completed

Implemented the internal Changa policy/admission/reviewer/manager helpers in
`convex/lib/changaPilot.ts` and integrated intake, pilot-account, stored-language,
and fixed text-task checks only into `feedback.promoteToChanga` in
`convex/feedback.ts`.

Added dedicated tests in `tests/changa-pilot-policy.test.ts` and
`tests/changa-feedback-admission.test.ts`, operator guidance in
`CHANGA_PILOT_ACCESS.md`, and G1/G2 evidence. The disabled-intake bypass was
reproduced in the registered handler before adding the guard.

## Four implementation passes

1. Reproduced the disabled feedback intake bypass: the authenticated mutation
   created submission records while intake was off.
2. Added the bounded policy parser, canonical language/type checks, server-owned
   account admission, exact bounded reviewer grants, manager authorization, and
   dedicated policy tests.
3. Added the feedback handler guards and registered API coverage for denied and
   admitted promotion behavior.
4. Added operator/report/evidence docs, updated G1/G2 gate status, and ran
   focused regressions, strict type checks, scoped lint, and full tests.

## Verification results

- `npx vitest run tests/changa.test.ts tests/changa-release-gates.test.ts tests/changa-consent-derivation.test.ts tests/changa-pilot-policy.test.ts tests/changa-feedback-admission.test.ts tests/sentry11-privacy.test.ts tests/retained-profile-review.test.ts tests/profile-history-review.test.tsx tests/profile-billing-privacy.test.ts tests/new-user-privacy.test.ts`
  — 120 tests across 10 files passed.
- Policy suite: 10 tests passed. Feedback admission suite: 13 tests passed.
- `npx tsc --noEmit --strict --skipLibCheck --target ES2022 --lib ESNext,DOM --moduleResolution bundler --module ESNext --types node convex/lib/changaPilot.ts convex/feedback.ts`
  — strict isolated backend types passed.
- `npx tsc --noEmit --strict --pretty false` — strict root/frontend types
  passed.
- `npx eslint convex/lib/changaPilot.ts convex/feedback.ts tests/changa-pilot-policy.test.ts tests/changa-feedback-admission.test.ts`
  — scoped lint passed.
- `npm test -- --reporter=dot` — 968 tests across 69 files passed.
- The new suites contain 23 tests: 10 policy tests and 13 feedback admission
  tests.

Detailed evidence: [G1](CHANGA_PILOT_FOUNDATION_G1_EVIDENCE.md) and
[G2](CHANGA_PILOT_FOUNDATION_G2_EVIDENCE.md).

## Limits and handoff

Only `feedback.promoteToChanga` is integrated. No other Changa producer,
reader, lifecycle path, UI route, worker, media flow, dataset/evaluation
surface, schema, dependency, hosted flag, or setting was changed. Existing
consent/version/velocity/processing behavior remains in the valid path. No live
auth, provider, app, telemetry, or data operations were performed.

Sol independently accepted the scoped foundation gate after the corrections and
checks below. C01 is not globally complete; other producers/readers, claims,
drafts, review and UI integration remain separate work.

## Sol review and corrections

Root reproduced two defects before correcting them:

- The internal account helper returned the whole user object despite its minimal
  declared return type. A synthetic private-profile sentinel regression failed;
  the return now explicitly projects only identity/role fields. This was an
  internal shape issue, not a demonstrated external profile disclosure.
- A duplicate Clerk identity made `.unique()` throw an error containing record
  IDs. A registered-handler regression reproduced that error. The helper now
  reads at most two accounts and denies generically unless exactly one matches.

Independent review also identified weaker test fixtures: noncohort callers had
not actually been stored as accounts, and expiry equality used advancing wall
time. Root seeded the real outside-cohort member/admin with owned, eligible
feedback; froze the expiry clock and added finite-future coverage; and added
enabled-policy anonymous and inconsistent stored-identity tests. No permission
or privacy assertion was relaxed.

Final root checks pass: **28 tests across the two new suites**, **973 tests
across 69 files** in the full run, strict frontend and isolated backend types,
scoped ESLint and owned-file formatting. Earlier counts above are the child
checkpoint. See [root verification](changa-pilot-foundation-root-verification.json).
No fresh demo build was required/run for this backend-only leaf; the previous
accepted build remains dated evidence. No deployment, real account, provider,
policy configuration or user-data operation occurred.
