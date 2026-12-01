# Gates: Changa pilot workflow

Scope: Direct contribution, edit recovery, review capacity, recognition, and shared pilot measurement.

- [x] G1: Open on a relevant prompt, remember language, skip without repeating completed work.
  EVIDENCE: 39 focused home, contribution route, and editor regression tests passed; cases include saved language, direct continuation, queue reorder, filtered pages, and local draft precedence.

- [x] G2: Recover edits across reload and connection failure, preserve draft conflicts, and submit only on request.
  CHECK: npx vitest run tests/changa-draft-client.test.tsx tests/changa-draft-recovery.test.ts
  EVIDENCE: 18 tests passed, including reload during a save, reconnect without submitting, conflicting edits, scoped recovery, and exact uncertain-submit retry.

- [x] G3: Task and review pages handle queues beyond their former limits, flagged work is discoverable, and intake responds to review pressure.
  EVIDENCE: 105 focused tests passed, including traversal of 126 tasks and 65 review candidates, pressure at 100 actionable items, draft and submit retries, independent matching answers, audited automatic holds, and legacy assignment recovery.

- [x] G4: Credit accepted work, show campaign outcomes, and take contributors directly to requested fixes.
  EVIDENCE: changa-pilot-journey, changa-outcome-notifications, and changa-correction-activity verify personal counts, campaign outcome isolation, and an owner-only direct fix link.

- [x] G5: Measure first submission, same-session continuation, review turnaround and seven-day return without collecting answers in telemetry.
  EVIDENCE: changa-pilot-journey verifies server-confirmed submissions, idempotent retry, two submissions in one session, terminal review timing, mature seven-day denominator, expiry, and absence of answer text.

- [x] G6: Integrated Changa changes pass the repository regression suite.
  CHECK: npm test -- --reporter=dot --silent
  EVIDENCE: Full suite exited 0 on the final changes in 56.99s.

- [x] G7: Repository TypeScript checks pass.
  CHECK: npx tsc --noEmit
  EVIDENCE: Repository TypeScript exited 0. Demo-mode production build compiled and generated all 80 static pages. Scoped ESLint had zero errors and git diff --check passed.
