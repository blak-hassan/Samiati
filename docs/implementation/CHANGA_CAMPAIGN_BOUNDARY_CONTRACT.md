# C04B: bounded private pilot campaigns and proposal admission

Sol owns this contract and independent G3 acceptance. Luna implements the
bounded backend leaf. Canonical gate:
`docs/implementation/gates/changa-campaign-boundary.md`.

C02 contribution/correction, C03 private review, and C04A metrics are accepted
locally. C01/C04/C06 remain open. This leaf closes campaign bypasses without
opening Changa routes or enabling a campaign before reliable goal accounting.

## Problem and owned paths

`campaigns.ts` currently permits a nonguest-independent proposal write, global
moderator campaign creation outside pilot/intake policy, automatic active
campaign creation on approval, public campaign reads and public raw-user-ID
leaderboards. Reads collect complete tables before slicing. Campaign
`currentCount` is not maintained by the accepted submission lifecycle, so a
new active campaign would imply a goal ceiling the code does not establish.

Allowed edits:

- `convex/changa/campaigns.ts`, preserving its six registered export names and
  existing validators/argument fields/return types. Optional `expectedClerkId`
  may be added. A small plain `campaignPolicy.ts` helper is allowed.
- New `tests/changa-campaign-boundary.test.ts`, registered-handler `convex-test`
  tests. Preserve every root assertion if supplied later.
- Own `docs/implementation/CHANGA_CAMPAIGN_BOUNDARY_REPORT.md`, uniquely prefixed
  proof artifacts, canonical gate G1/G2 only.

All schema/index/generated files, frontend, accepted task/claim/draft/review/
correction/metrics/roles/consent/rights handlers, dependencies, beta scope,
local preview, central docs/current artifacts and other checkout changes are
read-only. Existing indexes suffice. No installs, agents, browser/server,
services, real data, secrets, deletion, migration, commit, push or deployment.

## Admission and record policy

Use actual `requireChangaPilotAccount`, `requireChangaPilotLanguage`,
`requireChangaPilotManager`, supported text task types and exact-true
`requireCapability('changaIntake')`. Never replace those with `getCurrentUser`,
role inference from metrics, client IDs, a role grant alone or a frontend gate.
All three mutations require intake before database reads/writes; all retained
reads require admitted nonguest actual account and optional subject assertion.
Reads remain available when intake alone is off. Configured pilot languages
remain mandatory; stored records must be canonical. Input `sh` may normalize
to `sheng`, while persisted `sh` or absent language cannot authorize work.

Validate completely before the first write, including revalidating stored
proposals at review. Do not silently slice invalid strings or repair legacy
records during reads. Reject:

- Blank/whitespace title or description; title over 200 characters,
  description or rationale/review note over 2,000. Trim nonempty inputs and
  document the stored canonical representation. Optional blank notes may
  normalize to absent consistently for exact retries.
- Omitted/unconfigured/unsupported language, empty or duplicate task types,
  more than three types, or any nonpilot text type (including mixed audio).
- Non-safe-integer goals outside 1–1,000.
- Nonfinite, fractional, negative or out-of-JavaScript-date-range timestamps;
  an end not strictly after start. Capture default start/created time once.
- Reward profiles: if retained, XP values must be safe integers 0–10,000,
  multipliers finite 1–10. No monetary entitlement/award is implied.

Create requires a pilot manager, derives `createdBy`, and initializes
`currentCount: 0`. **Only draft campaigns may be created in this leaf**:
omitted status defaults to `draft`; any other explicit status rejects before
writes. Keep the old status validator/reference; do not add an activation
handler or turn off existing records. This is an explicit temporary backend
boundary, pending the separate reservation/goal-accounting contract.

Proposal submission requires an admitted member (no inferred trust threshold),
derives `proposedBy`, inserts pending only, and canonicalizes validated scope.
No client-selected actor or default hardcoded language. Existing signature has
no operation key: do not claim duplicate proposal submissions are idempotent.

Proposal review requires an admitted pilot manager and a canonical configured
stored proposal. Approved/adapted/rejected meanings remain explicit. Approval
creates exactly one **draft** campaign atomically with the proposal transition;
adapted/rejected create none. Review notes are bounded and actor server-owned.
An exact retry of the same terminal decision by the same reviewer with the
same canonical note returns the existing proposal ID without another write or
campaign. Changed decision/actor/note rejects; no terminal rewrite. Revalidate
scope before even an exact retry so disabled language/pilot/intake denies.
An adapted decision does not claim that unimplemented edits were applied.

## Bounded private reads

Keep existing array shapes; document bounded-window behavior and no complete
history promise. Validate every limit as a safe integer 1–100; defaults 20 for
active campaigns, 20 owner proposals/50 manager proposals. Use descending
existing indexes and **at most 201 rows per query** with a supported window of
200. Detect row 201 and fail explicitly before returning a prefix. No
`.collect()`, broad table scans, N+1 user hydration or uncapped joins.

`listActiveCampaigns`: admitted pilot only. If a language is supplied, validate
and normalize it and use `by_language_status`; otherwise use `by_status` and
filter to the configured canonical languages. Return only valid canonical
supported-text active campaign records. Validate finite goal/current count,
date ordering and scope; malformed or unavailable records do not appear.
`currentCount` remains a legacy stored field and is **not authoritative
progress, accepted-count, availability, quota or goal enforcement**. Document
that limitation for the later consumer/goal leaf; do not manufacture counts.

`listCampaignProposals`: member uses `by_proposedBy` first (never scans others
then filters); manager uses `by_status`. Default requested status is pending.
Member results include only own rows; manager sees only canonical configured
pilot scope. Both reject invalid limit/status via preserved validators. Filter
scope/status inside the bounded indexed window, then apply the result limit.
No foreign owner raw proposal disclosure.

`getCampaignLeaderboard` retains its registered reference and validator but
always throws a clear unavailable error **before accessing context**. Do not
return fabricated empty rankings or expose contributor IDs. Public attribution
and cohort leaderboard consent/design are not approved in this leaf.

## Required registered evidence and completion

Four implementation passes: complete, expert reread, hunt/fix defects, final
no-improvement reread. Record actual results and limitations. Tests must invoke
registered handlers through Convex, without mocking the policy under test.
Demonstrate:

1. Anonymous, guest, noncohort admin/moderator, wrong subject, ordinary member
   management, missing/invalid/off pilot and intake denials; rejected mutations
   preserve all campaign/proposal rows byte-for-byte.
2. Canonical Sheng alias input, persisted alias rejection, exact permitted
   language scope, invalid bounds/goals/times/mixed media/rewards, stored
   malformed proposal review zero writes, all explicit nondraft creation denied.
3. Valid admitted member proposal, valid manager draft creation/approval,
   truthful adapted/rejected state, exact terminal retry and changed retry/
   actor/language/intake denial, no duplicate campaign on retry or concurrent
   review. Creation and approval never produce active work.
4. Owner-indexed private reads, admitted manager reads, no unrelated scope,
   disabled-intake read availability, safe 1/100 limits and invalid values,
   exact 200/+1 overflow for every indexed window, count-field limitations.
5. Leaderboard context getters that throw remain untouched on invocation;
   no database/network calls or user-ID rows escape the retired handler.

Run new focused tests, related Changa suites/full regression suite, repository
TypeScript, strict backend TypeScript, owned ESLint/Prettier and whitespace.
No backend-only build is required. Do not rewrite unrelated formatting. Mark
only G1/G2 with commands/evidence after passing; G3 stays for Sol. Report changed
paths, API compatibility, exact indexed read bounds, reproduced defects,
verification and remaining goal-accounting/admin/fixture/UI/live work.
