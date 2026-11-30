# Changa private text review and moderation — C03A

**Root acceptance update:** Sol corrected further consent, quorum/bounds, retry,
queue, role and stale-escalation defects. Final local acceptance is3/3:
1,103 tests/80 files, including226 Changa tests/16 files, types and scoped checks
pass. See `CHANGA_PRIVATE_REVIEW_ROOT_REVIEW.md` and
`changa-private-review-root-verification.json`. Candidate counts/bounds below
are historical and superseded where they differ.

Implementation is local and backend-only. It follows
`CHANGA_PRIVATE_REVIEW_CONTRACT.md`; Sol's G3 review remains pending.

## Implemented API and boundaries

- `validation.listValidationQueue` now requires an admitted cohort member, an
  explicit configured language and an exact-language reviewer role. The queue
  contains open peer work and the moderator's assigned/open moderation work;
  it excludes the contributor, withdrawn records, assignments held by another
  moderator and submissions that lack a valid collection/storage grant.
- `validation.getValidationBundle` returns a blind allowlisted text DTO. Peer
  and expert vote arrays and counters are empty/zero. Moderator evidence is
  separately projected to vote and timestamp only. Asset arrays stay typed but
  empty, and the asset URL API denies before storage access.
- `validation.submitValidationVote` validates the current task/template scope,
  exact language authority, non-self/non-withdrawn state and collection grant.
  It counts distinct current-revision/current-round reviewers, defaults quorum
  to two only when task and template minima are both zero, and finalizes only a
  unanimous verdict family at quorum. Any mixed family creates/retains live
  moderator work. It does not write rolling stats.
- `validation.resolveModeration` requires an exact-language moderator, a live
  assignment, current revision/round, a bounded reason and a target/payload
  bound request key. It can resolve held `submitted` work without rewriting
  quality flags or processing runs. `resume_peer_review` completes the current
  assignment, records the explicit resolution and advances the server round.
- Assignment creation derives `open`/`assigned`, accepts only qualified cohort
  moderators, rejects self/foreign targets and caller-completed states, and
  keeps prior rows when reassigning. Exact retries return the stored row.
- `reputation.getMyChangaRole` is now explicitly language-scoped and bounded.
  `grantChangaRole` requires intake, a global manager, an explicit configured
  language and an existing non-guest cohort target. Scope history is capped at
  50; retrying an already-active role returns it without churn.
- `submissions.getSubmission` and `getSubmissionProcessingRuns` are owner-only.
  `processing.getSubmissionStatus` and `validation.seedGoldTask` retain their
  registered references and argument validators but return truthful retired
  errors. `validation.getSubmissionAssetUrl` remains closed for this text-only
  pilot.

The schema adds optional `reviewRound` to submissions; optional
`sourceRevision`, `reviewRound` and `requestKey` plus indexes to votes and
assignments; and the same fields plus explicit `resolution` to decisions. No
backfill, migration, history rewrite or deletion was performed.

## Bounds and legacy behavior

- Queue limit defaults to 25 and accepts only integers 1–50. It reads at most
  51 `in_validation` and 51 held `submitted` candidates, so the pre-filter
  candidate cap is 102 and returned rows never exceed the requested limit.
- Per candidate, task/template reads are at most two, consent-grant reads at
  most two, and current vote/assignment histories each stop at 51; 51 rows fail
  closed. Role scope reads also stop at 51, enforcing a 50-row maximum. A
  current revision/round decision check stops at 51. Idempotency lookups stop
  at two rows. No assets are read for review.
- Vote comments and moderation reasons are at most 1,000 characters; issue
  codes are at most 10 entries of at most 100 characters; confidence is finite
  in 0–100; request keys are nonempty and at most 128 characters.
- Missing legacy submission revision/round values mean revision 1/round 0.
  Invalid revisions/rounds fail closed. Untagged legacy votes and decisions do
  not count as current evidence. Untagged assignments are not treated as
  current assignments; an operator must audit and explicitly reassign ambiguous
  legacy work. There is no silent attribution or migration.
- Vote edits replace the reviewer row before a final outcome and do not create
  another vote or stats update. The row stores only its latest request key, so
  the idempotency receipt window is the latest vote snapshot; no unbounded key
  ledger was added. Exact current receipts remain payload-bound, including
  after a final status. Old-round vote attempts fail after moderation resumes.
- Review acceptance is only a review status. It does not create training,
  curation, export or release permission. Hard quality flags, consent snapshots
  and processing evidence are unchanged. Cached reviewer statistics are not
  recomputed here; broader C04 stats/calibration work remains separate.

## Verification

- The unchanged root regressions reproduced all three failures before edits,
  matching `changa-review-root-before.json`; they now pass unchanged.
- The final full run passed **1,076 tests across 80 files**. The focused Changa
  run passed **199 tests across 16 files**, including review, moderation,
  consent, drafts, compatibility and UI suites.
- Repository TypeScript and strict assigned-backend TypeScript passed.
- Scoped ESLint passed without diagnostics. Scoped Prettier passed. The owned
  diff whitespace check passed; Git emitted only its configured LF-to-CRLF
  working-copy notices.
- No demo build was run because this is a backend-only leaf. No live service,
  auth/provider, browser, deployment, hosted flag, account, deletion, training,
  commit or push action was performed.

Evidence: `changa-private-review-g1-evidence.md`,
`changa-private-review-g2-evidence.md`, and
`changa-private-review-verification.json`. G3 is reserved for Sol's independent
review. Owner correction/resubmission, cached metrics, admin/fixture expansion,
review UI/media and live journey readiness remain separate work.
