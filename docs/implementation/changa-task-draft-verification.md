# Changa task draft backend verification

Historical candidate evidence. Root reopened G1/G2 on 2026-11-17 after new
registered regressions reproduced defects; G3 remains open. See
`CHANGA_BACKEND_REVIEW.md` and the root review JSON results. The counts below
precede those new regressions and are not current acceptance evidence.

## Registered regressions

- Baseline handler reproduction: temporary registered-handler regression passed **1/1**, demonstrating the missing-task draft write, premature claim completion on start, and caller-selected release state. Temporary files were removed; details are in `CHANGA_TASK_DRAFT_BACKEND_REPORT.md`.
- Focused command: `npx vitest run tests/changa.test.ts tests/changa-pilot-policy.test.ts tests/changa-feedback-admission.test.ts tests/changa-consent-derivation.test.ts tests/changa-release-gates.test.ts tests/changa-task-lifecycle.test.ts tests/changa-private-drafts.test.ts` — **7 files, 109 tests passed**.
- Full command: `npx vitest run` — **71 files, 986 tests passed**.

## Static checks

- `npx tsc --noEmit` — exit code **0** (repository configuration). The configuration excludes `convex` from root discovery; explicit strict backend checking is recorded separately by root.
- `npx eslint convex/changa/tasks.ts convex/changa/submissions.ts convex/changa/taskLifecycle.ts convex/schema.ts tests/changa-task-lifecycle.test.ts tests/changa-private-drafts.test.ts tests/changa-release-gates.test.ts --max-warnings 0` — exit code **0**.
- `npx prettier --check convex/changa/tasks.ts convex/changa/submissions.ts convex/changa/taskLifecycle.ts tests/changa-task-lifecycle.test.ts tests/changa-private-drafts.test.ts` — passed.
- The baseline `HEAD:convex/schema.ts` also fails whole-file Prettier check. No whole-file schema rewrite was made; schema lint passes and only Changa additions plus accepted pre-existing shared changes remain.

## Interface handoff

The APIs and limits are documented in `CHANGA_TASK_DRAFT_BACKEND_REPORT.md`. This leaf leaves media attachment, review/admin integration, dataset release, broader C01 integration, and the UI leaf to follow-up work. No G3 completion is claimed.
