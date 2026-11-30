# C04A metrics backend report

Implementation scope: private pilot owner statistics, bounded current reviewer
evidence, bounded language progress, authoritative recomputation, and retirement
of caller-asserted incremental statistics. Existing review/correction/rights
handlers, role grants, schema, UI, campaign-goal enforcement, account policy,
release and deployment remain outside this leaf.

## API compatibility and definitions

`getUserContributionStats` retains the `userId?` argument and existing fields
and types: numeric `contributionCount`, `acceptedCount`, `validationCount`,
`acceptRate`, `reviewAgreementRate`, `trustScore`, `streakDays`; nullable numeric
`lastActiveAt`; nullable string `lastActiveDate`; string-array `topLanguages`
and `badges`; and `userId`. It adds optional `expectedClerkId`.

It resolves an admitted, authenticated, nonguest pilot account. An omitted
`userId` means that account. Any other selected ID fails, including for a
moderator. Counts use up to 1,001 owner-indexed submission rows and reject row
1,001. Each linked task is fetched at most once, with at most 1,000 task lookups.
Only canonical permitted language and supported text task records with matching
task language/type qualify. Private AI feedback, prompt audio, audio fields and
incompatible task-template contracts are excluded by one shared task predicate.
Historical compatible templates need not remain active for record counts.
Owner and reviewer template reads are cached at 1,000 and 200 respectively.
Drafts, withdrawn records, media/transcription,
unsupported sources and noncurrent correction ancestors do not contribute.
Correction lineage is validated in memory from the complete bounded owner
history: owner/task identity, reciprocal links, root/current pointers, depth,
revision, no loop or branch, and at most 50 correction edges per lineage. A root
without an explicit self `correctionRootId` is valid, matching real resubmission
writes. More than 50 edges across unrelated lineages is supported. A malformed or
ambiguous lineage fails explicitly.

`contributionCount` counts each submitted logical contribution at its current
nonwithdrawn lineage leaf once. `acceptedCount` counts current `validated` or
`curated`; `inReviewCount` counts `submitted` or `in_validation`;
`needsFixCount` counts `needs_fix`; `rejectedCount` counts `rejected`;
`reviewedContributionCount` counts accepted, rejected and needs-fix outcomes.
`draftCount` counts ordinary nonwithdrawn text-task drafts; correction drafts
are not separate submission contributions. `acceptRate` is
`acceptedCount / reviewedContributionCount`, or numeric zero when its explicit
denominator is zero.

Reviewer history reads at most 201 indexed vote rows and rejects more than 200.
Votes count only for the authenticated reviewer and an owned, nonself, nonwithdrawn,
supported text source with matching task language/type and exact current
`sourceRevision`/`reviewRound`. Private drafts and superseded sources are excluded.
Untagged and stale evidence is excluded. A single
eligible row represents an edited/retried vote; duplicate actor/source/revision/
round rows are ambiguous and excluded. Source submissions are fetched through
a per-ID cache, with at most 200 unique lookups; reviewer task lookups are also
cached and capped at 200.

`reviewAcceptVoteRate` is eligible votes in the accepted vote family divided by
eligible current tagged votes. `reviewAgreementRate` is matching vote families
divided by eligible votes with one matching immutable terminal outcome. Accepted
decisions match current `validated`/`curated`, rejected decisions match current
`rejected`, and needs-fix decisions match current `needs_fix`. A terminal row is
usable when `resolution` is absent or exactly equals `decision`; unresolved,
escalated, resumed, contradictory, duplicate-terminal and status-mismatched
outcomes do not enter the sample. Families come from accepted `voteFamily`:
`accept`, `reject` (including its classified reject values), and `minor_fix`.
`reviewAgreementSampleSize` is the agreement denominator. Both rates remain
numeric zero for empty denominators; returned `denominators` includes numerator,
denominator and formula definitions.

Decision history uses indexed current-source/revision/round reads, at most 201
rows per target to detect the 200-row limit. Reads are sequential and reserve
against a 2,000-row total cap before each next read; one global sentinel read
detects evidence beyond the total. Any per-target or total overflow fails before
cache writes. Other owner/account/scope bounds are 1,000 owner rows, 1,000 owner
task lookups, two identity-account rows, and the pilot policy's bounded admitted
subject/language configuration.

`lastActiveAt`, `lastActiveDate` and `streakDays` use finite nonnegative
`submittedAt` values no later than query time from counted current contributions.
Future and out-of-range values make timing unavailable rather than constructing
an invalid date or manufacturing a streak. If any counted record
lacks valid timing, timing is explicitly unavailable (`timingAvailable: false`,
`lastActiveAt`/`lastActiveDate: null`, `streakDays: 0`). Timestamp zero remains
valid. `topLanguages` uses those same current contributions. `badges` is always
empty because no award provenance is available. `trustScore` retains the
existing point arithmetic and is labeled `pilot-heuristic-v1`; it is not
calibration, verified quality, role authority or training permission. Every
owner result adds `complete: true`, `metricBasis: 'changa-pilot-current-v1'`,
definitions and explicit limits. Overflow/ambiguity never returns a capped
prefix as a total.

`recomputeTrustScore` keeps its `userId` argument and ID result, and adds optional
`expectedClerkId`. Recompute requires the default-off Changa intake capability
before context access, including for managers. It uses the same aggregation for owners and explicit pilot
managers. A manager's foreign target must exist, be nonguest and belong to the
configured cohort. The cache is consulted only after aggregation, with a
two-row sentinel; duplicate rows fail before writes. Recompute writes derived
cache fields idempotently and clears an unavailable cached activity date. Cache
values and badges never serve as evidence.

`getLanguageProgressStats` keeps `languageCode` and its existing numeric fields;
it adds optional `expectedClerkId`, `complete: true`, versioned `metricBasis`,
definitions and limits. Input aliases normalize to a permitted canonical
language; stored records must use that canonical value. Each indexed category
(open tasks, submissions, curated examples, active campaigns) reads at most
1,001 rows and rejects above 1,000. Task/source joins are cached and bounded at
1,000 additional task reads beyond the already loaded open-task category and
1,000 unique source IDs. At most 2,000 task records and 2,000 template reads are
considered; source reads reuse the submission category. Counts include supported text
open tasks; current nonwithdrawn text submissions in `submitted`,
`in_validation`, `validated`, `curated`, `rejected` or `needs_fix`; approved or
exported examples with a current nonwithdrawn validated/curated text source;
and active language campaigns carrying exclusively supported text task types. These are
stored pilot record counts, not allocation, rights, release-membership or
campaign-goal enforcement claims.

`getReviewerCalibration` keeps `userId?`, `languageCode?` and its
`{sampleSize, goldAccuracy}` types, and adds optional `expectedClerkId`,
`available: false` and `reason: 'no_revision_bound_gold_evidence'`. It requires
the admitted actual owner, rejects foreign selection and validates any supplied
language. It performs no vote or curated-example scans and returns
`sampleSize: 0`, `goldAccuracy: null` until audited revision-bound gold evidence
exists. `updateUserStatsAfterVote` keeps its registered name and old validator
fields but always fails with zero writes. The unused `recordValidationStats`
symbol keeps its callable signature and always throws before reads/writes. The
false claim that vote handling calls that helper is removed.

## Candidate verification (before independent root corrections)

- Focused Changa suite: `npx vitest run tests/changa-metrics.test.ts tests/changa.test.ts tests/changa-correction-root.test.ts tests/changa-review-root.test.ts tests/changa-release-gates.test.ts` — **117 passed, 5 files**.
- Full suite: `npx vitest run --reporter=dot` — **1,262 passed, 92 files**, exit 0.
- Repository TypeScript: `npx tsc --noEmit` — exit 0.
- Strict owned-backend TypeScript: `npx tsc --noEmit --strict --skipLibCheck --target ES2017 --module esnext --moduleResolution bundler --lib dom,esnext --types node convex/changa/stats.ts convex/changa/metrics.ts convex/changa/reputation.ts` — exit 0.
- Scoped ESLint: `npx eslint convex/changa/stats.ts convex/changa/reputation.ts convex/changa/metrics.ts` — exit 0, zero warnings.
- Repository ESLint: `npx eslint` — exit 0, **0 errors / 192 warnings**.
- Scoped format: `npx prettier --check convex/changa/stats.ts convex/changa/metrics.ts tests/changa-metrics.test.ts` — pass. `reputation.ts` retains the accepted role functions' existing local formatting unchanged.
- Whitespace: `git diff --check -- convex/changa/stats.ts convex/changa/reputation.ts` — exit 0.

Registered `convex-test` proofs cover anonymous, guest, noncohort moderator,
cohort moderator foreign selection, wrong subject/language, current contribution
and correction counts, timestamp zero and missing timing, drafts/withdrawal/media
exclusion, vote retry/duplicate/stale/untagged cases, actual outcome agreement
versus accept-vote rate, contradictory/unresolved decisions, exact and +1 owner,
reviewer and language bounds, per-source and total decision overflow, poisoned
cache/idempotent owner and manager recompute, duplicate cache rows, zero writes on
denied/overflow/retired paths, and unavailable calibration.

## Independent root review

Root reproduced 13 additional failures, corrected the actual-write lineage
contract, per-lineage depth, intake guard, shared text-task scope and current
review-source/timing exclusions, then added three more bound/ownership cases.
The root metrics file now has 34 passing cases, including 16 added by root.
The fresh full suite passes 1,278 tests across 92 files. See
[CHANGA_METRICS_ROOT_REVIEW.md](CHANGA_METRICS_ROOT_REVIEW.md) for final checks
and acceptance; the candidate numbers above remain historical evidence.

No frontend, campaign-goal enforcement, new build, service, real-data, release
or deployment behavior is claimed by this backend leaf.
