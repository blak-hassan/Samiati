# Consent withdrawal and derived release eligibility report

## Scope

Corrected the bounded R11 consent and release integration in the consent, curation, rights, and evaluation handlers. Existing intake and dataset release capabilities remain default off. This repair changed no schema, generated, package, UI, configuration, account-data, or deployment files.

## Behavior delivered

- Owner withdrawal changes the source to `withdrawn` before cleanup continues. That status immediately closes current-rights eligibility, including candidate and release-member reads. Repeated withdrawal retains the original `withdrawnAt`; existing consent `revokedAt` values, including zero, are preserved.
- Consent recording rejects withdrawn sources, policy versions that do not match both the active policy and source snapshot, missing required scopes, mismatched legacy consent, ambiguous grants, and re-grant after revocation. Grant snapshots remain immutable.
- Promotion, release candidate extraction, approval, direct release membership, and active release-member reads recheck current source and unique current grant rights. Export requires `public_release` and `commercial_use`. Attribution and text license do not grant release rights.
- Evaluation item insertion rejects retired or currently ineligible examples and examples with a training membership. Every path that creates or changes a training membership checks evaluation membership, including approval and direct release membership. Evaluation mutations that produce or change data and release extraction paths use the existing `datasetRelease` capability. These guards do not implement full near-duplicate, source, or speaker split validation.
- Release membership transitions reconcile release counts from actual membership rows. A legacy `datasetReleaseId` alone does not create or remove a membership. Missing release rows do not block membership cleanup.
- Candidate reads are limited to 1..100 rows (default 50) with indexed `take`; release-member reads use the same finite bound. Rights filtering can return fewer rows, and content is returned only for eligible sources.

## Bounds and continuation behavior

- Current grant uniqueness reads at most 2 rows. Promotion reads at most 51 processing runs, 2 historical curated copies, and 51 assets.
- Release membership transitions read at most 51 membership rows and fail closed above 50.
- Each withdrawal pass paginates at most 50 consent grants. Copy cleanup uses the indexed `by_sourceSubmission` cursor and processes at most 50 copies per pass, including rows already marked retired. For each copy it probes at most 51 membership rows and removes at most 50. If more remain, the copy cursor stays before that same copy; the next pass removes the next first batch before advancing. Since completed membership rows are deleted, the bounded first batch makes forward progress without relying on a cursor anchored to a deleted row.
- Grant and copy cleanup keep independent cursors and `done` flags. A completed grant stream does not restart while copy cleanup continues, and vice versa. Internal continuations are scheduled only for unfinished work. The source is withdrawn in the owner mutation before any continuation is scheduled.
- Release counts are adjusted once per removed membership row, with missing release rows safely skipped. This reconciles transitions for membership rows actually visited; it does not repair arbitrary historical count drift or create a full inventory from legacy pointers.

## Four implementation passes

1. **Ownership and guards:** kept edits within consent, curation, rights, evaluation, the assigned regression test, this report, and the canonical gate. Preserved moderator and owner checks and default-off capability controls.
2. **Consent authority:** reviewed active policy and source snapshots, unique grant history, revocation timestamps, attribution snapshots, explicit scope checks, and the conservative public-plus-commercial export rule.
3. **Lifecycle and bounds:** traced promotion, approval, release membership transitions, frozen evaluation contamination, repeated withdrawal, already-retired copies, missing releases, and high fan-out. Added independent grant/copy cursor progress and bounded cleanup continuation.
4. **Behavior and scope:** ran registered-handler regressions and the five requested suites, scoped lint and strict backend types; reviewed the assigned diff and updated the canonical gate. G3 remains open for independent Sol review.

## Measured verification

- `npx --no-install vitest run tests/changa-consent-derivation.test.ts tests/changa-release-gates.test.ts tests/changa.test.ts tests/profile-billing-privacy.test.ts tests/ui-workflow-handlers.test.ts` — passed, 5 files / 86 tests.
- `npx --no-install eslint convex/changa/consent.ts convex/changa/curation.ts convex/changa/rights.ts convex/changa/evaluation.ts tests/changa-consent-derivation.test.ts` — passed, no warnings.
- `npx --no-install tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --skipLibCheck convex/changa/consent.ts convex/changa/curation.ts convex/changa/rights.ts convex/changa/evaluation.ts tests/changa-consent-derivation.test.ts` — passed.

## Limits and operator decision

Requiring both `public_release` and `commercial_use` is a conservative technical control while the model's public-versus-commercial semantics await an operator decision; it is not a legal determination. Existing release counts may already disagree with membership rows, and legacy `datasetReleaseId` pointers may be stale. This repair adjusts counts as actual memberships are added or removed but does not claim a full historical reconciliation; an operator migration/audit is required before enabling release on inconsistent legacy data.

Withdrawal does not delete source assets, purge external/provider copies, revoke downloaded releases, or complete account deletion/export. Cleanup beyond the first bounded pass is asynchronous after eligibility has already closed. These are separate account lifecycle and legal/operational tasks.

## Sol independent acceptance

Accepted the scoped local repair after independently rerunning the five-suite 86-test candidate and examining actual cleanup progress and membership transitions. Root bounded remaining inverse-contamination/duplicate lookups by example (51-row probe, fail closed above 50), and changed the post-transition member lookup to its exact example index. Two additional registered-handler cases cover excessive release/evaluation history. Root also reproduced and fixed eligibility after a stale workflow changed status while leaving a prior withdrawnAt marker: that marker is now authoritative in rights checks, recording and continuation, and its original timestamp survives repeated withdrawal.

The full integrated suite passes 570 tests across 53 files. Scoped lint and isolated strict backend types pass; frontend types, source formatting and global lint pass (0 errors, 194 warnings). Earlier leaf counts above are historical checkpoints. The local gate is accepted; external and lifecycle limits remain as stated.

Pagination review used the installed Convex SDK and the vendor server implementation: the multiple-paginated-call restriction is conditional on query functions in [query_page](https://github.com/get-convex/convex-backend/blob/main/crates/isolate/src/environment/udf/async_syscall.rs#L2316). Cleanup here uses mutations. This is source inspection with emulator tests, not proof of the target deployment runtime; staging cleanup remains required.
