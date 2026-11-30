# Changa task and private draft backend

**Scope:** Text-only Changa task allocation, claim lifecycle, private draft persistence, and submission consent/idempotency. G3 remains with Sol.

**Root review status, 2026-11-17:** This is the historical implementation
candidate report, not final acceptance. Independent registered regressions
reproduced 18 failures. Root corrected the small privacy, velocity, language
and retry defects; eight allocation/cleanup cases remain failing. G1/G2 were
reopened pending correction and fresh verification. See
[CHANGA_BACKEND_REVIEW.md](CHANGA_BACKEND_REVIEW.md). The report was moved from
the workspace root to the contract-owned documentation directory.

## Four implementation passes

1. **Baseline reproduction:** Loaded the `HEAD` versions of the task and submission handlers into a temporary registered-handler regression and reproduced three defects: a missing task still created a draft, starting a submission changed the claim to `submitted`, and `releaseTaskClaim({ status: "submitted" })` wrote the caller-selected state. The temporary baseline files and regression were removed after the 1/1 reproduction passed.
2. **Implementation:** Added pilot-admitted task/template APIs, bounded allocation checks, claim recovery, durable owner drafts, server-owned draft versions, distinct request-key indexes, consent-on-submit for grantless drafts, and strict legacy grant validation. Closed the unused `createDraftSubmission` writer without changing its reference or argument validator.
3. **Domain review:** Checked feedback-generated task privacy, expired and withdrawn drafts, campaign/template eligibility, capacity reservations, field limits, current consent scopes, duplicate history, and cleanup with controls disabled. Adjusted the implementation to keep feedback review tasks out of contributor allocation and reject ambiguous or excessive histories.
4. **Verification and polish:** Ran the scoped Changa/feedback/consent suite, strict TypeScript, scoped ESLint/Prettier, and the complete Vitest suite. Recorded exact results below.

## Public API and state behavior

`getMyTaskDraft({ taskId, expectedClerkId })` returns only the authenticated owner’s task snapshot, with `draftVersion` defaulting to `0`; it omits consent state. `saveTaskDraft({ claimId, expectedClerkId, expectedDraftVersion, requestKey, targetText, contextNote?, gloss?, partOfSpeech? })` creates a grantless draft on the first snapshot and uses version compare-and-swap for edits. Repeating the latest key with the same snapshot returns the same receipt. Reusing it with changed content, submitting an older version, or binding a key to another target fails. The retry record is intentionally bounded to the latest draft save per submission.

The existing `startClaimedSubmission` and `submitSubmission` references and returned IDs remain. The old start path still requires explicit current consent and keeps an immutable consent grant snapshot; it now leaves the claim active until submit. New grantless drafts require explicit current consent at submit. Task/template/policy scopes are checked together, and scopes that the text consent shape cannot express are rejected. Separate `startRequestKey` and `submitRequestKey` values are owner and target bound; the historical `clientIdempotencyKey` field remains but is not used as a cross-operation receipt shortcut.

Claim release and skip remain authenticated-owner cleanup while pilot and intake controls are off. Release only accepts omission or `released`; it cannot write `active`, `submitted`, or `expired`. Withdrawal and rights implementations were left unchanged. `attachSubmissionAsset` keeps its reference, validators, and intake-first guard, then rejects before storage or database access because media attachment belongs to a later leaf.

## Schema and allocation limits

`changaSubmissions` gained optional `draftVersion`, `lastDraftRequestKey`, `taskClaimId`, `startRequestKey`, and `submitRequestKey`, with bounded indexes for owner/task/status, draft/start/submit request keys, and owner/submitted time. Existing client keys and historical records remain. The accepted shared conversation/generation schema changes were preserved.

Pilot task capacity is restricted to positive safe integers up to **100**. Task/template/submission history reads fail closed at cap+1; ordinary task/submission lists accept bounded limits up to **100**. The claim lease remains **20 minutes** and the live-account claim ceiling remains **10**. Draft saves do not count against submission velocity; submit uses the owner/submitted-time index and cap+1 checks at **50/hour** and **300/day**.

## Verification

- Baseline reproduction: temporary registered-handler harness passed **1/1** and was removed.
- Focused Changa, feedback, consent/rights, release-gate, lifecycle, and private-draft regressions: **7 files, 109 tests passed**.
- `npx tsc --noEmit`: passed with exit code **0** under the repository configuration. Root discovery excludes `convex`; explicit strict backend checking is required separately and recorded in the root review.
- Scoped ESLint including `convex/schema.ts`: passed with `--max-warnings 0`.
- Scoped Prettier check for the implementation and new test files: passed.
- Full `npx vitest run`: **71 files, 986 tests passed**.

`convex/schema.ts` was not passed through a whole-file Prettier write: the pre-existing file also fails `prettier --check`, and whole-file formatting would rewrite unrelated shared schema. Its lint check passed and its added fields/indexes follow the surrounding schema style.

## Remaining work

The following UI leaf must connect `claimTask`, `getMyTaskDraft`, and `saveTaskDraft`, send the expected Clerk assertion/version/request key, and collect current consent only at submit. This leaf does not implement media, review workflow, feedback promotion, other Changa admin/role/campaign/leaderboard/statistics surfaces, dataset release, or all C01 readers. C03/C04 and broader C01 integration remain separate. **G3 is reserved for Sol’s independent verification and interface review.**
