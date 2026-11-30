# C02D correction readiness and private activity

Historical candidate report. Sol's accepted corrections, language/depth and
dependency-failure proof and current 1,188-test checkpoint are documented in
[CHANGA_CORRECTION_READ_MODEL_ROOT_REVIEW.md](CHANGA_CORRECTION_READ_MODEL_ROOT_REVIEW.md).
That report supersedes the candidate counts and pending-G3/outage limitations
below for local acceptance. Hosted services remain unverified.

Implemented the owner correction write-context query and private paginated
contribution history. Existing correction writes, receipts and cleanup were not
changed. The accepted `getMyCorrection` read and `withdrawMyContribution`
remain usable when intake and pilot admission are disabled.

## API and bounds

`getCorrectionWriteContext({ submissionId, expectedClerkId })` resolves the
actual non-guest Clerk owner first, follows the validated lineage to its
current leaf and throws a generic owner-safe error for missing, foreign or
malformed lineage. It returns either the contract's ready shape or a blocked
shape with one of `intake_closed`, `pilot_unavailable`, `source_unavailable`,
`scope_unavailable`, `grant_unavailable`, `claim_unavailable` or
`policy_unavailable`.

Readiness checks the current non-withdrawn `needs_fix` source, canonical text
task/language/type and non-audio/non-feedback scope, active compatible
text-only template, current supported policy/template scopes, source consent
snapshot grant and unique submitted claim. Historical source grants stay bound
to the source's policy snapshot; the projected current policy drives fresh
successor consent. Closed/full task allocation does not block repair. The
current revision and round use the accepted legacy defaults and validators;
the 50-correction lineage limit is enforced. Policy scopes are deduplicated in
the stable order collection/storage, training, research. Summary/full text and
version are projected from the active policy, with 4,000/20,000-character
text bounds and a 100-character version bound. Missing active policy projects
the existing fallback version and collection/storage scope only.

Expected grant and claim failures use distinct typed errors. Only those typed
validation errors are converted to controlled denials; database/runtime errors
from their queries are rethrown. Policy shape/bound failures are classified as
`policy_unavailable`. Readiness is a snapshot and does not reserve quota or
claim, or assert quality, provider, rights or later mutation success.

`listMyContributionHistory({ expectedClerkId, paginationOpts })` uses standard
Convex cursors, the owner prefix on `changaSubmissions.by_user_updatedAt`
(`userId`, `updatedAt`) and descending order. Page size is an integer from 1 to
100; no total or whole-history cap is applied. The DTO contains only `_id`,
`taskId`, `submissionType`, `languageCode`, `status`, `revision`, `reviewRound`,
`updatedAt`, optional `submittedAt`, optional target-text preview capped at 160
characters, and an optional immediate successor ID. Successor IDs require a
bounded lookup and reciprocal same-owner/task links; invalid links are omitted.
`withdrawnAt`, including zero, is authoritative for display status. This query
does not depend on pilot/cohort/intake configuration and copies no cached
metrics or source/grant/reviewer/processing fields.

## Verification

- New registered-handler suite: 6 tests covering ready projection and no
  writes; exact owner/guest/duplicate/subject checks; intake/pilot-off owner
  reading and withdrawal; current policy definition changes; historical grant
  snapshots; revoked/mismatched grants; ambiguous claims; unsupported and
  oversized policy; text/audio/private-feedback/template/task/depth gates;
  zero withdrawal time; reciprocal safe successor; privacy allowlist; 140
  owned submissions plus foreign records paged exactly once; cursor account
  switching; page bounds and order.
- Focused Changa matrix: 11 files, 163 tests passed, including the existing
  correction, review, draft, consent, rights and lifecycle suites.
- Full suite: 86 files, 1,183 tests passed.
- `npx --no-install tsc --noEmit`: passed.
- Explicit strict TypeScript over every `convex/**/*.ts`: passed.
- Scoped ESLint with `--max-warnings 0`: passed.
- Prettier check passed for the owned correction, activity and test files.
  `convex/schema.ts` is excluded from whole-file Prettier because the shared
  schema has inherited formatting that would reflow unrelated content; its
  only intended functional addition here is the requested index.
- `git diff --check` on owned paths: passed.

Exact commands, observed results and scope are in
`changa-correction-read-model-verification.json`. The test harness runs real
registered Convex handlers. It does not inject a storage-adapter outage; error
propagation is established by the narrow typed catches in source, not by a
mocked authority handler.

## Limits and handoff

This is not a live readiness guarantee, reservation, correction UI, complete
C04 activity/metrics integration, account erasure, policy approval or
deployment. Loaded-page counts are not authoritative totals. G1 and G2 are
supported by local proof; G3 remains for Sol's independent acceptance.
