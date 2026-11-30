# Gates: Changa task and private draft backend

Scope: Complete the assigned backend leaf and hand exact proof to Sol for G3.

- [x] G1: The prior missing-task, premature claim completion, and caller-selected release defects were reproduced against the pre-change handlers.
  EVIDENCE: `CHANGA_TASK_DRAFT_BACKEND_REPORT.md`, Four implementation passes, pass 1: temporary registered-handler run passed 1/1; temporary files removed.

- [x] G2: Focused Changa, feedback, consent/rights, release, lifecycle, and private-draft regressions pass.
  CHECK: npx vitest run tests/changa.test.ts tests/changa-pilot-policy.test.ts tests/changa-feedback-admission.test.ts tests/changa-consent-derivation.test.ts tests/changa-release-gates.test.ts tests/changa-task-lifecycle.test.ts tests/changa-private-drafts.test.ts
  EXPECT: /Test Files\s+7 passed \(7\)[\s\S]*Tests\s+\d+ passed/
  EVIDENCE: `docs/implementation/changa-task-draft-verification.md` — 7 files, 109 tests passed.

- [x] G3: Strict backend/frontend TypeScript and scoped ESLint pass.
  CHECK: npx tsc --noEmit && npx eslint convex/changa/tasks.ts convex/changa/submissions.ts convex/changa/taskLifecycle.ts convex/schema.ts tests/changa-task-lifecycle.test.ts tests/changa-private-drafts.test.ts --max-warnings 0
  EVIDENCE: `docs/implementation/changa-task-draft-verification.md` — both commands exit 0.

- [x] G4: Scoped implementation and new-test files pass Prettier.
  CHECK: npx prettier --check convex/changa/tasks.ts convex/changa/submissions.ts convex/changa/taskLifecycle.ts tests/changa-task-lifecycle.test.ts tests/changa-private-drafts.test.ts
  EXPECT: All matched files use Prettier code style!
  EVIDENCE: `docs/implementation/changa-task-draft-verification.md` — all matched files use Prettier code style.

- [x] G5: The full Vitest suite passes after this leaf.
  CHECK: npx vitest run
  EXPECT: /Test Files\s+\d+ passed \(\d+\)[\s\S]*Tests\s+\d+ passed/
  EVIDENCE: `docs/implementation/changa-task-draft-verification.md` — 71 files, 986 tests passed.
