# C04A: private, authoritative bounded pilot statistics

Sol owns contract/independent acceptance; Luna implements. Canonical gate:
`docs/implementation/gates/changa-metrics.md`. C02 contribution/correction and
C03 review are accepted locally. Read CHANGA_CORRECTION_UI_ROOT_REVIEW.md and
the current backend before edits. C01/C04/C06 remain open. This leaf does not
enable beta routes, media, dataset release, deletion or deployment.

## Problem and ownership

Current statistics allow an anonymous caller-selected user ID, report a capped
prefix as complete totals, count drafts/withdrawn versions as contributions and
call accept-vote frequency outcome agreement. A separate registered mutation
lets app moderators manufacture cached counts from caller booleans. Calibration
uses unbounded votes and the first curated example as supposed gold evidence.

Allowed files:

- `convex/changa/stats.ts`: its three existing registered exports.
- `convex/changa/reputation.ts`: ONLY `getReviewerCalibration`,
  `updateUserStatsAfterVote`, the unused `recordValidationStats` helper and
  related imports/comments. Accepted `getMyChangaRole`/`grantChangaRole` and
  their role logic remain unchanged.
- NEW `convex/changa/metrics.ts` (or a narrowly named plain helper) for shared
  authoritative reads/aggregation. `statsUtils.ts` may gain pure aggregation
  helpers while preserving the existing public arithmetic exports/tests.
- NEW `tests/changa-metrics.test.ts`; own `CHANGA_METRICS_REPORT.md`, prefixed
  proof and canonical gate G1/G2 only.

Schema/generated files, all frontend, campaigns/tasks/taskLifecycle, accepted
review/consent/correction/rights/processing APIs, beta/preview, dependencies,
inventory, central PLAN/runbook/checkpoint/current artifacts are read-only.
Preserve the shared checkout. No installs, agents, browser/server/preview,
services/secrets/real data, commit, push, deletion, migration or deployment.

Keep existing registered names, existing argument fields and return-field types;
add optional `expectedClerkId` assertions and additive definition/denominator
metadata. Existing numeric fields must not silently become nullable or disappear
and break callers. Explicit overflow errors are preferable to fabricated
complete totals. Frontend interpretation is a subsequent C04 consumer leaf.

## Private owner metrics

`getUserContributionStats` resolves the actual authenticated nonguest pilot
account through the accepted helper. Omitted `userId` means that account; any
foreign user ID is rejected, including an ordinary app moderator. Validate a
supplied subject assertion. No private actor IDs, records, grants or processing
bodies beyond the existing owner ID/aggregate contract are exposed.

Build a single plain bounded authoritative helper shared with recomputation:

- Read at most **1,001 owned source rows**, rejecting more than 1,000. Fetch the
  complete bounded owner history before calling metrics complete. Apply admitted
  canonical stored language, supported contributor text/task scope and withdrawal
  semantics. Audio/private-feedback/unsupported records do not count.
- Validate relevant correction lineage in memory from those owned rows: root,
  current leaf, owner/task, reciprocal links, depth/revision and no branching/
  loops. At most 50 corrections. Do not import registered correction handlers or
  perform one unbounded lineage fetch per record. Ambiguous history fails safely.
- `contributionCount` counts submitted logical contributions once through the
  current nonwithdrawn lineage leaf, excluding drafts and superseded/withdrawn
  versions. `acceptedCount` is current `validated`/`curated` work. Add `draftCount`
  (ordinary private task drafts, not extra contributions for correction drafts),
  `inReviewCount`, `needsFixCount`, `rejectedCount`, `reviewedContributionCount`.
- Define `acceptRate` as accepted / reviewed, including `needs_fix` alongside
  accepted/rejected as a reviewed outcome. Empty denominator yields numeric zero
  with an explicit denominator field; it is not proof of rejection or quality.
- Read at most **201 reviewer votes**, rejecting more than 200. Validate exact
  current source revision/round and compatible admitted text scope. Exclude
  untagged legacy/stale-round/self/withdrawn evidence. Vote edits/retries remain
  one eligible actor/source/revision/round review; duplicates are ambiguous, not
  extra reviews. Add `reviewAcceptVoteRate` separately from agreement.
- `reviewAgreementRate` compares vote families against matching immutable terminal
  decisions (`accepted`, `rejected`, `needs_fix`), not accept-vote frequency.
  Exclude unresolved/escalated/resumed rounds and contradictory/ambiguous final
  decisions; explicitly define treatment and denominators. Add
  `reviewAgreementSampleSize`. Reuse accepted `currentRevision`, `currentRound`,
  `voteFamily` and withdrawal semantics rather than inventing another mapping.
- Direct reviewed source lookups are capped at 200 and cached per ID. Current
  decision reads use indexed sentinels, at most 200 per target and **2,000 rows
  total** (+ one global overflow sentinel). Enforce the aggregate budget before
  launching further reads; avoid unreserved parallel reads multiplying it.
  State all other task/account/scope lookup bounds explicitly.

Preserve the existing owner return fields. Add `complete:true`, a versioned
`metricBasis`, count/rate denominator metadata and `trustScoreFormulaVersion`.
No prefix/lower bound may masquerade as complete; any exceeded/ambiguous budget
must produce an explicit controlled failure. These are documented pilot query
limits; scalable lifetime aggregates are not claimed by this leaf.

Derive top languages, last-active timing and streak from the defined submitted
activity, using finite valid submission timestamps. Do not use draft edits or a
cached last-active date as submitted activity. Missing/invalid timing must be
explicitly unavailable rather than fabricated. Return no cached badges without
award provenance. Preserve numeric `trustScore` through the existing point
formula using corrected inputs and label its version/heuristic nature; it is
not calibration, role authority, verified quality or training permission.

## Recompute and retired writers

`recomputeTrustScore` preserves its argument/result contract, adds an optional
subject assertion, requires intake plus admitted owner or explicit pilot manager
authority, and validates any foreign target as an existing nonguest cohort
account. Compute from the same helper. Repeated recomputes are idempotent with
respect to counts/rates; never increment a metric on recomputation. Stored
statistics are caches, not source evidence. Cache lookup uses a two-row sentinel
and rejects duplicate rows before upsert. Do not derive metrics from poisoned
cache fields or make writes on authorization/overflow/ambiguity failure.

Keep `updateUserStatsAfterVote` registered and its old validator fields, but
retire execution with an explicit error and **zero writes** regardless of role
or flags. Caller booleans cannot establish actual review outcomes. No current
frontend or accepted vote handler uses it. Retire the unused incremental
`recordValidationStats` writer too, retaining its symbol/signature if needed;
remove the false comment claiming the accepted vote pipeline invokes it.

`getReviewerCalibration` retains its argument fields and `{sampleSize,
goldAccuracy}` shape. Require admitted owner/scope checks, reject foreign actor
selection and validate any explicit permitted language. Return
`{sampleSize:0,goldAccuracy:null,available:false,
reason:'no_revision_bound_gold_evidence'}` until audited version-bound gold
evidence exists. Do not scan votes/curated data or pretend first-match free-text
`reviewSummary` is a gold standard. This does not remove manual role grants.

## Language progress

`getLanguageProgressStats` requires pilot admission, optional subject assertion
and an explicit permitted canonical language (normal input alias normalization
is allowed; persisted data must be canonical). Preserve existing numeric fields
and add `complete:true` / versioned `metricBasis` and precise definitions.

Use at most 1,001 indexed rows per category, rejecting above 1,000, with bounded
cached source/task/account validation. Count compatible text `open` task records,
current nonprivate/nonwithdrawn submitted sources, nonretired approved/exported
curated examples with valid current nonwithdrawn text source, and language-scoped
active text campaign records. Define exact inclusion/status rules. Exclude
private drafts, unsupported/media/feedback, superseded/withdrawn and retired
examples. These are stored pilot record counts, not available allocation slots,
campaign-goal enforcement, publication, release membership or rights approval.
No raw user IDs, source text, cache authority or public global scans.

## Proof and handback

Use registered `convex-test` handlers with synthetic records. Prove anonymous,
guest, noncohort, foreign-owner/moderator, wrong subject and language denial;
valid current records; unsupported/media/feedback exclusion; drafts and timestamp
zero withdrawal; immutable corrections counted once; edited/retried versus
duplicate votes; exact versus old-round/legacy/unresolved decisions; accept-vote
rate differing from outcome agreement; empty denominators; poisoned caches;
idempotent owner/manager recompute and zero writes for denial/overflow/retired
booleans; unavailable calibration without scans; exact limits and limit+1
overflow including the total decision budget. Preserve existing arithmetic and
all accepted Changa review/correction/rights regressions.

Complete implement/domain-review/defect-hunt/verify passes. Run focused Changa,
full tests, repository and explicit strict owned-backend TypeScript, scoped
lint/format/whitespace. No backend-only build is required. Record exact API
fields, definitions, bounds, compatibility and unavailable/scalability limits.
Mark only G1/G2 with actual proof; G3 belongs to Sol. Campaign admission/goal
counters, consumer UI/admin/fixtures and full C01/C04/C06 remain separate.
