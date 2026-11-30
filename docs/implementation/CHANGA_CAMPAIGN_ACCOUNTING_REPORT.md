# C04C: campaign accounting read model

Implemented the private, bounded `getCampaignProgress` query in
`convex/changa/campaigns.ts`. It requires the admitted nonguest Changa pilot
account and supports the existing optional `expectedClerkId` subject assertion.
Members can inspect active campaign aggregates; a pilot manager is required for
draft, paused, completed, or archived campaigns. Intake being off does not
disable reads.

The query returns an aggregate-only DTO: opaque campaign ID, validated
campaign scope and dates, `metricBasis: "changa-campaign-current-v1"`,
`complete: true`, captured `asOf`, definitions, limits, and derived counts. It
does not return campaign text, contribution text, owner/reviewer IDs, claim
IDs, or account data. It performs no writes. `currentCount` is ignored, absent
from the DTO, and cannot make otherwise valid accounting fail.

## Counting rules

- A logical contribution is the current nonwithdrawn, nondraft terminal leaf
  of one coherent correction lineage. Rejected leaves count as contributions
  but not as goal occupancy. Withdrawn records, including `withdrawnAt: 0`, do
  not count. Corrections replace their predecessor and count once.
- `acceptedCount` counts validated/curated leaves; `inReviewCount` counts
  submitted/in_validation; needs-fix and rejected each have their own count.
  `draftCount` reports ordinary private drafts separately. Correction drafts
  are not submission rows and are not counted as task drafts.
- `goalContributionCount` counts current submitted, in_validation, needs_fix,
  validated, and curated leaves. A live unexpired active claim reserves one
  slot unless it is already represented by goal-counted work. A linked live
  draft consumes its claim reservation without creating a contribution.
  Expired, released, submitted, and expired-active claims do not independently
  reserve. `occupiedSlots` is the sum of goal contributions and live
  reservations; remaining slots clamp at zero while `overGoal` preserves
  observed overage.
- This is a collection-capacity measure only. The DTO always says
  `allocationOpen: false` and
  `allocationReason: "accounting_not_integrated"`. It does not enforce goals,
  activate campaigns, establish quality/reward/training/consent/right/release
  eligibility, or promise task capacity.

## Scope and bounded history

The query reads no more than 101 campaign tasks and rejects task 101. It reads
each task's complete indexed source and claim history sequentially, reserving
from shared campaign-wide budgets: 2,000 submission rows and 2,000 claim rows
each, plus at most one global overflow sentinel. Each query requests at most
the currently remaining allowance plus one; a category stops immediately on
overflow. It does not grant each task its own 2,001-row window or race parallel
reads against an unreserved budget. It caches at most 100 unique template
lookups. Each correction lineage is limited to 50 edges; unrelated lineages
are not combined into that limit.

Compatible closed/expired tasks and inactive templates count as historical
work. Text task type and canonical configured language must match the campaign.
Private-feedback tasks, audio prompts/fields/transcripts, malformed task
capacity/scope, missing or incompatible template contracts, ambiguous links,
dangling references, cross-owner/task links, malformed live timestamps,
duplicate live user/task claims, and incomplete/branched/looped correction
lineages fail closed. Storage and platform errors propagate. There is no partial
result, counter fallback, table scan, profile hydration, provider call, write,
repair, or unbounded pointer lookup.

Supported legacy history includes a correction root without an explicit
self-valued `correctionRootId`, optional root revision/depth interpreted as
zero where the accepted correction rules do so, completed unlinked legacy
submissions that are otherwise coherent, and a missing source-side claim ID
when exactly one reciprocal claim points back with matching owner/task. Drafts
must have a unique reciprocal claim link. Ambiguous or dangling legacy records
are denied rather than converted into free availability.

The 100-task ceiling means the 100-template lookup ceiling is reachable but
not exceeded by one campaign. Inactive templates are cached and still count
when their text contract and version remain compatible. These row ceilings
define an operational supported window; they do not promise complete-account
export, query latency, or read-byte availability.

## Four implementation passes

1. Implemented shared query/mutation-compatible accounting computation and
   registered query with allowlisted output and bounded sequential reads.
2. Reread campaign access and status policy against C04B, task capacity and
   claim reciprocity against `taskLifecycle.ts`, and correction shape against
   the accepted correction API. Verified actual correction submission,
   transferred claim, root-without-self-ID, current pointer, and withdrawn
   predecessor behavior in a registered-handler test.
3. Exercised poisoned cache values, zero withdrawal time, all contribution
   statuses, live draft/claim overlap, legacy reciprocal link, expired/released
   leases, foreign/dangling/duplicate links, 50/51 correction edges, compatible
   inactive template history, and global task/source/claim budget sentinels.
   Fixed the test fixture transaction nesting issue before final verification.
4. Rechecked the final DTO and query for raw source/owner/claim leakage, writes,
   uncapped joins, cached count use, unreserved parallel reads, and accidental
   edits to the six C04B registered handlers. Scoped formatting, types, lint,
   whitespace, Changa, and full suite checks passed.

## Verification

- Campaign accounting plus both accepted C04B campaign suites: **50/50 across
  3 files**.
- `npx vitest run tests/changa`: **451/451 across 31 files**.
- `npx vitest run`: **1,328/1,328 across 95 files**.
- Repository TypeScript and strict owned backend/test TypeScript passed.
- Scoped ESLint passed with no diagnostics; scoped Prettier and whitespace
  checks passed.
- See the `changa-campaign-accounting-*.json` evidence files in this directory.

G1/G2 are implementation/evidence complete. G3 remains with Sol for
independent acceptance. Goal enforcement and activation, campaign/task admin,
attributable idempotent fixtures, consumers/UI, and the final text-pilot
journey remain separate work. No deployment, hosted readiness, or live
availability is established here.
