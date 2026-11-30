# Changa durable text UI — independent acceptance

Accepted locally, **3/3 gates**, 17 November 2026. This accepts the contribution
editor and its additive server interfaces; it does not open Changa routes or
claim real Clerk/Convex behavior, reviewer/admin integration or public readiness.

## Corrections and proof

The implementation candidate passed 1,033 tests but its form tests mocked the
entire draft hook. Root added integrated tests that run the real screen and hook
with synthetic transport. Ten initial cases failed, reproducing required
permissions that could not be selected, policy round-trip permission revival,
queue refresh losing the editor, global-history hydration failure, missing CAS
recovery, misleading saved status, intake-gated cleanup, uncaught direct-query
errors and input truncation. Registered tests additionally reproduced three
policy projection mismatches. A final independent review found a direct-link
navigation loop; a dedicated regression failed before correction.

Root corrected these directly:

- Required training/research controls are visible, independent and explicitly
  selected. Permission state invalidates on each policy definition transition,
  including rollback and unavailable/recovered policy. Pending submission locks
  choices, and policy changes stop later submission after a pending save.
- The active offered document remains stable outside the live queue. Account,
  task and language views have keyed state/error boundaries. Choosing another
  task opens a scoped picker excluding the dismissed task; navigation targets
  the explicitly chosen task rather than remounting an unfiltered base route.
- CAS recovery recognizes the actual changed-elsewhere error. Dirty text loses
  the saved label; oversized input remains intact for explicit validation.
  Existing claims are released directly, without an intake operation, and a
  pending claim is retained for cleanup even if its draft save fails.
- New `submissions.getMyTaskReceipt({ taskId, expectedClerkId })` queries the
  owner/task index, reads at most 101 rows and rejects above 100 or on ambiguous
  completed history. It returns only `{ submissionId, status }` or null and
  respects withdrawnAt zero. More than 100 unrelated owner records no longer
  block new-task editing or receipt restoration. The old global list API was
  not broadened; wider activity paging remains C04 work.
- Task consent projections now enforce canonical stored language, matching
  active text template/type/version and supported current required scopes.
  Save/submit retain server CAS, captured identity and separate stable keys.
  A changed answer during pending acknowledgement cannot be submitted as if
  that newer snapshot had already been saved.

The expanded tests include positive completion, late hydration, metadata
preservation, reactive updates, retry receipts, current-policy resubmission,
Strict Mode replay, task changes and A→B→A with late claim/save/submit responses.
Legacy browser bytes remain unread and unmigrated; no storage sweep was added.

## Verification

- **1,061 tests passed across 77 files**, zero failures.
- **41 UI/registered/client tests passed across five files**, including
  **18 real screen-and-hook DOM cases** and eight root server-query cases.
- Repository TypeScript and explicit strict Convex TypeScript passed.
- Scoped ESLint has zero warnings; global lint has zero errors/193 existing
  warnings. Source formatting, scoped Prettier and diff whitespace passed.
- Fresh explicit demo build: **exit 0, 77 pages, 34.896 seconds**; finished
  **17 November 2026 at 11:07:09 UTC / 14:07:09 Nairobi**. Publication and telemetry
  were disabled only in the build child process.

Measured summary: `changa-ui-root-verification.json`; complete test evidence:
`changa-ui-root-full.json`; build metadata and logs: `changa-ui-root-build.json`,
`changa-ui-root-build.log` and `changa-ui-root-build.stderr.log`. Before-failure
results use the `changa-ui-root-before`, `policy-before` and `navigation-before`
names. Central tests/build checkpoint artifacts now reflect this accepted run.

## Remaining scope

An already sent request cannot be recalled. Stale views suppress follow-up
calls and UI effects; server identity assertions reject a token for another
account. Real account/provider/browser sessions were not exercised. Receipt
history fails closed over 100 rows for one owner/task, and claim reacquisition
retains its conservative stored-history ceiling.

C01 broader role/admin readers, C02 owner correction/resubmission, C03 private
review/quorum/moderation, C04 metrics/campaign/fixture integration, media and the
final journey remain separate work. Acceptance does not authorize training or
dataset release. No flags, live services, hosted configuration, deletion,
deployment, commit or push were changed.
