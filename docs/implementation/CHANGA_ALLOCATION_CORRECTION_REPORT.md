# Changa allocation correction report

Date: 17 November 2026  
Status: implementation and local verification complete; independent G3 review remains open.

**Root acceptance update:** Sol subsequently reproduced and fixed a zero-slot
live-draft reservation regression and missing draft scope checks on claim
recovery. The expanded root suite passes 1,020/1,020 across 72 files; the backend
leaf is now 3/3 accepted. See `CHANGA_BACKEND_REVIEW.md` and
`changa-allocation-root-verification.json`. Counts below describe this report's
earlier implementation candidate. Reacquisition conservatively fails above ten
stored active claim rows, including expired leases; the ten-live-claim ceiling
is not the only history restriction.

## Four implementation passes

1. **Reproduce.** Ran the root review suite and both original backend suites unchanged. The baseline was 36 tests: 28 passed and 8 failed. Exact failure categories and command are recorded in `changa-allocation-correction-reproduction.json`.
2. **Implement.** Corrected capacity accounting, lease recovery, claim/draft uniqueness, legacy start checks, task/template/campaign eligibility, and withdrawal cleanup. Added registered regressions in the two owned Changa suites.
3. **Domain review.** Reviewed every touched allocation and recovery entry point for current scope, forward/reverse links, status transitions, capacity reservation, and bounded reads. Tightened completed-submission link checks and stale campaign time handling found in this review. The root-owned review suite remained read-only.
4. **Verify and polish.** The root review plus original suites pass 41/41; focused Changa/policy/feedback/consent/release coverage passes 137/137 across 8 files; the full suite passes 1,014/1,014 across 72 files. Frontend TypeScript, explicit strict Convex TypeScript, scoped ESLint, and scoped Prettier all exit 0. Commands and results are in `changa-allocation-correction-verification.json`.

## Allocation and recovery behavior

- A valid task has a positive integer target capacity no greater than **100**. Task history reads use indexed status queries with a **101-row sentinel** and fail closed above 100 rows per queried status. Per task, capacity inspection is bounded to at most 100 drafts, 100 rows for each of five counted submission statuses, and 100 claims per each of active, submitted, released, and expired status. Draft and completed-submission links are checked in both directions. A submitted claim whose linked submission is known withdrawn does not become an orphan reservation.
- A nonwithdrawn unsent draft is not completed work. It consumes one slot only through its uniquely bound, active, unexpired claim; that draft and claim are counted once. Releasing/skipping/expiring a claim leaves the owner’s text intact and releases its reservation. Submitted and accepted work remains counted. Ambiguous or malformed draft/claim links, excessive indexed history, and over-capacity legacy state fail closed.
- Recovery reuses the original unambiguously linked claim when its status is active-but-expired or expired. `claimTask`, legacy start, and direct submit recheck current task/template/campaign eligibility, capacity, and the account ceiling of **10 live claims** before renewing. Another owner’s reservation blocks recovery when capacity is full. A released claim is never reopened. Editing an existing private draft does not renew its lease.
- One live draft per owner/task is enforced. `startClaimedSubmission` now checks owner/task claim and draft history before returning a key receipt or creating a row. It verifies forward and reverse claim/submission binding and scope, rejects unlinked or duplicate legacy drafts and duplicate active claims, and validates capacity before creation. `getActiveTaskClaim` rejects multiple active claims rather than selecting an arbitrary row. Existing save/start key binding and empty-key protections remain intact.
- Withdrawal remains available with pilot/intake/cohort/language controls disabled. It reads at most **101 owner/task claims**, fails above 100, validates the claim’s reverse link and ownership, and releases a correctly linked active or prematurely submitted claim. It never scans all claim history or touches another owner’s claim.

## Eligibility and compatibility

Task creation and each allocation/recovery transition enforce canonical configured language, fixed text task type, open task status, finite future expiry, active matching template type/version, text-only input/output and supported consent scopes, and an active matching campaign with current start/end window, task type, language, and remaining positive goal. Legacy audio or unsupported-consent templates are not allocatable. New task capacity remains capped at 100.

No public API signature or result shape changed in this correction. Existing consent and rights snapshots, exactly-once grant and processing behavior, disabled media/release controls, and the root-owned privacy, velocity (50/hour and 300/day), canonical-language, and start/save receipt-binding corrections remain covered by the passing suites. The root review suite and root before/fix evidence were read/run-only.

## Remaining work and limits

This result is a local backend candidate for Sol’s independent G3 review; it is not deployment or live-readiness approval. The task history bound is per indexed status and intentionally fails closed beyond 100 records; no retention or deletion policy is added. The work does not complete durable contributor UI, all C01 integration, submitted-reviewer privacy/quorum work in C03, or media/release work in C04. No new build was run for this backend-only correction. Deployment and account deletion remain aside.
