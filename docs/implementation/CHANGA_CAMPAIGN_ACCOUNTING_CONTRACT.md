# C04C: authoritative bounded campaign accounting read model

Sol owns definitions and independent acceptance; Luna implements. Canonical
gate: `docs/implementation/gates/changa-campaign-accounting.md`. C04B campaign
admission is accepted locally; new campaigns and approvals remain drafts.
This leaf establishes and verifies accounting before a separate integration
uses it for allocation/activation. Do not claim a read model enforces a goal.

## Owned files and compatibility

- New `convex/changa/campaignAccounting.ts`: a shared plain computation usable
  later from both query and mutation contexts, with no writes or scheduling.
- `convex/changa/campaigns.ts`: add only `getCampaignProgress`, retaining all
  six accepted handlers' behavior and validators. A small plain
  `campaignPolicy.ts` extraction is allowed if needed to share the accepted
  campaign-record validation without circular imports or policy duplication.
- New `tests/changa-campaign-accounting.test.ts` using registered Convex
  handlers; own report `docs/implementation/CHANGA_CAMPAIGN_ACCOUNTING_REPORT.md`,
  uniquely prefixed proof and canonical gate G1/G2.

Everything else is read-only, including schema/index/generated, task allocation,
claims/submissions/corrections/reviews/metrics/rights, frontend/beta/preview,
dependencies and root docs/current evidence. No installs, subordinate agents,
services, browser/server, real data, secrets/env-file reads, migrations,
deletion, commit, push or deployment. Do not edit tests supplied by root unless
root asks. All accepted campaign/root regressions must still pass.

Read C04B contract/root report, accepted taskLifecycle allocation and correction
backend/root report first. Actual correction roots can omit a self root ID.
Corrections are immutable new submission IDs with one root current pointer,
reciprocal parent/child links and one transferred submitted claim. The first
root and ancestors become withdrawn; this does not withdraw a live successor.

## Query admission and output

Add `getCampaignProgress({campaignId, expectedClerkId?})`. Require the actual
admitted nonguest pilot account and optional exact subject. Resolve the
selected stored campaign and validate its canonical configured language,
exclusively supported text types, finite integer goal 1–1,000, canonical text,
nonnegative valid timestamps and retained rewards consistently with C04B.
Ignore legacy `currentCount` as evidence, including a poisoned negative,
fractional, huge or NaN cache: authoritative reads must not use it to compute
progress or deny an otherwise valid campaign. Preserve the C04B list behavior;
only this new read model replaces the cache with derived facts.

Admitted members may read active campaign aggregates; draft/paused/completed/
archived aggregate inspection requires a pilot manager. Reads stay available
when intake alone is off. Missing/foreign/unconfigured scope must not leak
submission bodies, owner/reviewer IDs, claim IDs or account data. Return a
clearly defined aggregate DTO only, including opaque `campaignId`, `metricBasis`
(`changa-campaign-current-v1`), `complete:true`, captured `asOf`, definitions,
limits and the following numeric fields:

- `taskCount`: compatible linked task records, including closed/expired work.
- `contributionCount`: current nonwithdrawn nondraft logical contributions,
  including rejected, counted once per lineage.
- `acceptedCount`: those current leaves in validated/curated; `inReviewCount`:
  submitted/in_validation; `needsFixCount`; `rejectedCount`; ordinary private
  `draftCount` reported separately, not as contributed work.
- `goalContributionCount`: current submitted/in_validation/needs_fix/validated/
  curated leaves. Rejected and withdrawn work do not occupy goal slots, matching
  the accepted task-capacity status set. This collection-capacity convention is
  not a quality, reward, training, consent-rights or release eligibility claim.
- `liveReservationCount`: distinct live active claims not already represented
  by goal-counted submitted work. A linked private draft consumes its live
  reservation; the draft itself never creates a second contribution/slot.
- `occupiedSlots = goalContributionCount + liveReservationCount`;
  `remainingGoalSlots = max(0, goalCount - occupiedSlots)`;
  `overGoal = occupiedSlots > goalCount`. Preserve observed counts even over
  goal; only remaining capacity clamps to zero. Do not hide legacy overage.

Expose `allocationOpen:false` and `allocationReason:'accounting_not_integrated'`
in this phase. No actual slots are offered and no completion/goal enforcement
is claimed until the later task/claim integration passes its own tests.
Dates and intake are still recorded facts; they do not activate campaigns.

## Authoritative records, identity and lineage

Read linked tasks using existing `by_campaign_status` prefix by `campaignId`;
read each task's complete bounded source and claim history through
`by_task_status` prefix by task ID. Do not collect tables, hydrate user profiles,
call providers, or use cached task/campaign counters. Canonical task language
and type must match the campaign's scope; reject private-feedback domain,
audio prompts/fields, incompatible/missing template contracts and malformed
task capacity/scope. Compatible inactive templates and closed/expired tasks
still define historical record counts; do not confuse new-work eligibility
with counting existing work. Template reads are cached by ID.

Validate lineages from the complete fetched submission history in memory:
same actual owner and task, root existence/default self, reciprocal links,
root current pointer, revision/depth increments, no loop/branch/missing member,
at most 50 edges per lineage. Many unrelated lineages may exceed 50 total.
Use current terminal leaf status; a withdrawn ancestor alone does not remove
the current successor. A leaf with withdrawnAt present, including zero, is
withdrawn regardless of its status. Corrections replace a logical contribution
and never manufacture extra goal slots. Source text is never returned.

For draft and submitted claim links use both directions and owner/task
identity, as in accepted task allocation. A missing explicit taskClaimId may
use exactly one reciprocal legacy link; ambiguous or foreign links fail
closed, not as zero totals. Completed unlinked legacy submissions may count
once if otherwise coherent; a dangling submitted claim must not manufacture
free capacity. Historical links to current rejected or withdrawn work do not
reserve a slot. Released/expired claims and expired active leases reserve
nothing. Distinct live active unlinked claims reserve one slot each. Reject
duplicate live user/task claims, duplicate reverse source links, dangling or
cross-owner/task references and malformed live timestamps when they prevent
authoritative accounting. A submitted claim transferred to a correction leaf
must not double count its withdrawn predecessor.

If a live active claim points at submitted goal-counted work, verify its
reciprocal identity and count the logical work once, not work plus reservation.
Do not treat task-private correction drafts as extra submission records.
Do not require currently active role/consent grants to count historical
records or invent rights/quality claims from aggregate status.

## Budgets and failure behavior

Hard limits: 100 task rows, 2,000 submission history rows **total across the
campaign**, 2,000 claim history rows **total**, 100 unique template lookups and
50 edges per contribution lineage. Each category uses one overflow sentinel.
Task query `take(101)` rejects row 101. Sequential source/claim reads reserve
the remaining shared budget and request at most remaining+1; stop immediately
on overflow, so each category reads at most 2,001 rows including its global
sentinel. Do not give every task an independent 2,001-row allowance or issue
parallel reads against an unreserved shared budget. Empty later queries may
probe one row after remaining becomes zero. No per-record N+1 account or
uncapped pointer joins; complete task histories supply in-memory links.

Limits are operational supported windows, not complete-account export or a
guarantee of latency/read-byte availability. Unexpected storage errors and
platform limits propagate. Any missing/ambiguous history, scope or overflow
fails explicitly with no writes, no partial result labelled complete, no
silent fallback to `currentCount` and no destructive repair. Document exact
budgets and any conservative legacy-data denial.

## Evidence and completion

Four passes: implement completely, expert reread, defect hunt/fix, final clean
reread. Registered-handler tests must distinguish old cache values from actual
records and prove:

1. Anonymous/guest/noncohort manager/subject mismatch/language denials;
   ordinary active read, manager draft inspection and intake-off read; no
   bodies, owner/reviewer/claim IDs or hidden metadata in the DTO; zero writes.
2. All statuses, withdrawnAt zero, current corrections from actual accepted
   correction APIs, root-without-self-ID, unrelated lineages, 50/51 edges,
   broken/branched/cross-owner/task histories and poisoned cache independence.
3. Active unlinked claim, live private draft, expired/released/expired-active,
   submitted current work, rejection/withdrawal, transferred correction claim,
   reciprocal legacy link and each ambiguous/dangling/foreign link; no double
   count or invented availability. Over-goal history is shown truthfully.
4. Task/text/template scope and historical inactive template handling;
   exact 100/+1 tasks, 2,000/+1 total source and claim rows spanning multiple
   tasks, remaining-budget/sentinel behavior, lookup cache and no writes.

Run focused accounting and accepted campaign/Changa regressions, full suite,
repository/strict owned backend TypeScript, scoped ESLint/Prettier/whitespace.
No backend-only build is required. Mark G1/G2 with exact evidence, leave G3 for
Sol. Report API, formulas, supported legacy behavior, budget arithmetic and
remaining allocator/goal activation/admin/fixtures/UI/final journey work.
