# Changa backend independent review — 17 November 2026

Status: local backend accepted 3/3 after independent correction and verification.
The original candidate
passed its original 986 tests across 71 files, but that suite omitted important
claim/draft and retry histories. No live behavior is inferred from these local
Convex emulator findings.

## Reproduction and root corrections

Two independent read-only source reviews informed a new registered-handler
suite, `tests/changa-backend-review.test.ts`. Its first run had 20 cases:
18 failed and two velocity boundary controls passed. Exact evidence is in
`changa-backend-review-before.json`. The failures reproduced:

- Foreign admitted reviewers and administrators could read unsent drafts.
- Exactly 50 hourly or 300 daily past submissions permitted one more submit.
- Release, skip and lease expiry preserved the draft's task reservation.
- Withdrawal left the new active draft claim reserved with pilot controls off.
- Save/start retries skipped reverse-link or submission-scope validation.
- Starting an existing draft could acknowledge a newly supplied key without
  binding it, allowing that key on a different task.
- Legacy start could create another owned draft or exceed current capacity;
  duplicate active claims were selected arbitrarily.
- Owner read/save accepted noncanonical persisted `sh` language records.

Root directly repaired the small privacy, velocity, canonical-language and
receipt issues. Drafts and withdrawn rows are owner-only in the assigned detail,
processing and list queries; this includes administrators. Submitted reviewer
DTO privacy belongs to C03 and is not claimed complete here. Exact velocity
checks now reject at the existing limit and still count withdrawn submission
history. Latest save/start receipts validate reverse linkage and scope before
returning; new start keys on an existing draft are bound or explicitly rejected.
Optional start/submit keys also reject an empty supplied value.

The review suite now has 23 cases, including positive free-capacity reacquisition
and an additional reproduced account-ceiling bypass when direct submit renews
an expired active claim. The latest combined run with the two original backend
suites is **36 tests: 28 passed, 8 failed**. Those eight failures concern
allocation, legacy start and cleanup; see `changa-backend-review-root-fixes.json`.
Root checks passed: `npx --no-install tsc --noEmit --pretty false`; explicit
strict backend checking of `tasks.ts`, `submissions.ts` and `taskLifecycle.ts`
with ES2022/DOM, ESNext, bundler resolution and skipLibCheck; changed-file
ESLint with zero allowed warnings; changed-source/test and new-document
Prettier. These are interim results and do not establish final backend
acceptance or a fresh full-suite/build checkpoint.

## Final correction review and verification

The allocation correction restored release/skip/expiry capacity, bounded
withdrawal, legacy draft uniqueness and current eligibility checks. Independent
review then reproduced two additional defects: a live draft and its claim
counted as zero reservations, and claim recovery accepted a submission whose
type/language no longer matched its task. Root added six regressions (two
reservation paths and four live/expired scope cases), observed them fail, then
fixed both defects directly. Evidence is in
`changa-allocation-root-reservation-before.json` and
`changa-allocation-root-scope-before.json`.

The complete root run now passes **1,020 tests across 72 files**, including all
**47 backend tests across three files** and **143 focused Changa tests across
eight files**. Repository types, explicit strict Convex types, scoped ESLint
with zero warnings, scoped Prettier and diff whitespace pass. A final independent
source review found no further blocking defect. Commands and measured counts
are in `changa-allocation-root-verification.json`; the complete test result is
`changa-allocation-root-full.json`. The backend leaf is accepted 3/3.

Public API signatures/shapes and consent/rights behavior remain as documented.
New private drafts remain grantless; only actual submission creates permission
and processing records. Saved text remains separate from claim capacity and
does not restore permission checkboxes. Cleanup is independent of intake/cohort
controls. Histories remain bounded: up to 100 rows per queried task status and
100 owner/task claims. Reacquisition has a stricter conservative guard: it fails
above **ten stored active claim rows**, even if some leases expired; this is not
an unlimited expired-history recovery implementation. No migration/deletion is
introduced. Released claims stay closed.

## Remaining integration

Durable contributor UI, correction/resubmission, private review/quorum, activity,
campaign administration and safe fixtures remain later Changa work. Existing
source checks, consent rights and disabled release/media controls must survive.

The last completed demo build remains the earlier 77-page checkpoint; no new
build, service, account, provider, deployment or destructive deletion operation
was performed for this review.
