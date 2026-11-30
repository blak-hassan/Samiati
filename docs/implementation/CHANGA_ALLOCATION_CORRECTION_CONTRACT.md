# Changa allocation and legacy-start correction

Read CHANGA_C01_CONTRACT.md, CHANGA_TASK_DRAFT_BACKEND_CONTRACT.md and
CHANGA_BACKEND_REVIEW.md first. This corrects the unaccepted backend candidate;
it does not widen the pilot or introduce UI, review, media or dataset behavior.

## Exclusive ownership

- `convex/changa/tasks.ts` and `convex/changa/taskLifecycle.ts`.
- `convex/changa/submissions.ts` ONLY allocation, claim recovery, legacy-start
  uniqueness/history and draft-withdrawal logic. Preserve root's privacy,
  canonical-language, velocity and request-binding corrections.
- `tests/changa-task-lifecycle.test.ts`, `tests/changa-private-drafts.test.ts`:
  add registered regressions; preserve existing assertions and controls.
- NEW `docs/implementation/CHANGA_ALLOCATION_CORRECTION_REPORT.md`, prefixed
  verification evidence and canonical `gates/changa-task-draft-backend.md` G1/G2.

`tests/changa-backend-review.test.ts` and its before/root-fixes JSON evidence are
root-owned, read/run-only. No schema or other source changes, generated files,
installs/dependencies, flags, root reports, shared PLAN or branch-gate edits.

## Required behavior

1. Private unsent text survives release/skip/expiry without indefinitely holding
   capacity. A correctly linked draft uses its single active unexpired claim
   reservation; do not count both. Accepted/submitted work remains counted.
   Known withdrawn work must not become an orphan completed reservation. Fail
   closed on malformed/ambiguous histories instead of adopting or deleting them.
   Keep every query/read fan-out bounded and indexed. State the exact limits.
2. Renewing/reacquiring any lease, including claimTask, legacy start and direct
   submit, checks current task/template/campaign scope, remaining capacity and
   the ten-active-claim account ceiling. An expired active claim must follow
   the same checks as an explicitly expired claim. A retained draft cannot
   bypass another owner's current reservation. Reuse an unambiguous original
   claim where safe; never reopen a released claim. No renewal during read or
   mere draft editing. Empty-capacity positive recovery must still work.
3. Legacy start and new save enforce the same one-live-draft-per-owner/task and
   complete forward/reverse claim/task/type/language binding. Starting with an
   unlinked or ambiguous historical draft must fail closed or follow an
   explicitly proven unique recovery path. Query bounded owner/task history
   before creating anything or returning a legacy receipt. Do not create a
   second draft through an old entry point or return an arbitrary active claim.
   getActiveTaskClaim must also reject ambiguity. Preserve separate bound keys,
   current consent and exactly-once grant/processing behavior.
4. Owner draft withdrawal remains available with all controls/cohort/languages
   closed. Release its correctly linked active or legacy prematurely-submitted
   claims using bounded history; never release another owner's claims. Preserve
   text and existing rights behavior. Remove the touched unbounded collect and
   define a safe fan-out limit; no destructive legacy migration.
5. Task creation and every allocation transition agree on text-only templates
   and active matching campaigns, timing, expiry, capacity and current scope.
   Reject legacy templates needing audio or unsupported consent scopes before
   inserting unusable tasks. Test task expiry and template version/active/type,
   campaign language/type/status/start/end/goal, and ambiguity/over-capacity.

## Proof and handback

Root has already reproduced 18 initial failures and repaired small issues.
Latest root evidence: 36 combined tests, 28 passing and 8 failing. First run
those tests unchanged and record reproduction. Add meaningful positive and
negative registered-handler cases for this correction, particularly safe
reacquisition, no over-allocation, duplicate legacy claims/drafts, cleanup with
controls off, template/campaign eligibility and bounded large histories.

Complete four passes: reproduce, implement, domain review, verify/polish. Run
the root review suite plus existing Changa/policy/feedback/consent/release suites,
full tests, strict frontend and Convex types, changed-file ESLint and Prettier.
No need to repeat the demo build for a backend-only correction. Record exact
counts, tests and limitations; G3 remains Sol's independent review. Do not claim
UI/all C01/C03/C04 complete or treat old build evidence as a fresh result.

No subagents, browser/server, live services/accounts, hosted configuration,
credential reads, deployment, deletion, commit or push. Preserve all unrelated
and accepted shared-checkout changes.
