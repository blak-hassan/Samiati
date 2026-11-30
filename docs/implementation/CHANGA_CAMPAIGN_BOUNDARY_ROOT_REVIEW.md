# C04B independent acceptance: private campaign admission

Sol accepted this bounded backend leaf locally on 18 November 2026. Canonical
gate [changa-campaign-boundary.md](gates/changa-campaign-boundary.md): **3/3 met**.
Campaign accounting/enforcement, broader administration and C04 integration
are still unfinished. New campaigns and approvals remain drafts.

## Executable findings and corrections

The candidate passed six tests and the 1,284-test full suite. Independent root
review added 31 cases and reproduced **11 failures**:

- Negative start timestamps were admitted, including the negative JavaScript
  date boundary. Both input and stored dates now require nonnegative valid
  integer timestamps; the positive maximum remains supported.
- Canonicalization could hide oversized padded titles/descriptions and blank
  notes/rationales. Raw lengths are checked before trimming or blank-note
  normalization, before any write.
- Active records with invalid dates, blank/oversized text, malformed rewards or
  fractional counts were returned. The read predicate now excludes those
  records without rewriting or deleting them. Legacy count values remain
  stored facts, not authoritative campaign progress.

The [before report](changa-campaign-root-before.json) records 20 passing / 11
failing root cases. Four additional cases complete admission/valid-bound proof;
the final campaign matrix passes **41/41 across two files**, including **35
root-added registered-handler cases**.

Root proves actual anonymous/guest/noncohort admin/moderator and subject/pilot
configuration denials on all five admitted handlers; intake-off write denials
and read availability; exact valid field/date/reward bounds and all nondraft
create statuses; malformed stored proposal approval with zero writes; exact
200-row success, limit 100 and 201st-row rejection for all four indexed
windows; owner reads unaffected by 201 unrelated owners' records; and terminal
retry binding to note, manager, current language and intake. A direct throwing
context proxy proves the retired leaderboard does not touch any context
property, alongside the candidate's registered-query rejection.

An independent read-only Sol reviewer found no additional functional defect
beyond the root findings and identified the candidate's missing evidence.
Root filled those gaps. Final root source reread found no remaining blocker
within this contract.

## Verification

Full source suite: **1,319/1,319 across 94 files**, exit 0. Repository and strict
owned backend/test TypeScript pass. Owned ESLint has zero warnings; global
lint passes with **0 errors / 192 warnings**. Source/scoped format and scoped
whitespace pass. The first root type check exposed test fixture ID/return-type
inference errors; root corrected those, then reran both type checks, owned
lint/format and all 41 campaign tests. Production behavior was unchanged by
that final test-only correction.

Evidence: [full tests](changa-campaign-root-full.json),
[process result](changa-campaign-root-full-result.json),
[final focused tests](changa-campaign-root-focused.json),
[initial checks](changa-campaign-root-checks.json),
[corrected final checks](changa-campaign-root-final-checks.json),
[verification manifest](changa-campaign-root-verification.json), and the
[implementation report](CHANGA_CAMPAIGN_BOUNDARY_REPORT.md).

The six registered handler names and old argument/response types remain.
Five protected handlers accept optional `expectedClerkId`. Every retained
read requests at most 201 indexed rows and rejects a window over 200, before
filtering and result limits of 1–100. Owner proposals use `by_proposedBy`,
managers use `by_status`, active campaigns use `by_status` or
`by_language_status`. There are no table collections, user joins or provider
calls in these handlers. Full-history pagination and proposal-submission
deduplication are not provided by these legacy signatures.

## Remaining implementation

Only `tests-current.json` is promoted. No backend-only rebuild ran; the last
accepted C02E demo UI build remains 38.582 seconds, 77 generation units and
73 HTML files at its 1,244-test checkpoint. No deployed API or hosted readiness
is established by this local work.

[C04C accounting contract](CHANGA_CAMPAIGN_ACCOUNTING_CONTRACT.md) defines the
next leaf: a bounded private read model for current contribution and claim
occupancy. After independent acceptance, a separate integration will use it
to enforce allocation and support activation. Current cache fields are not a
goal ceiling. Task/campaign admin, attributable idempotent fixtures, honest
consumer UI and final text-pilot journey remain open. Media/release controls,
deployment and account erasure are unchanged; erasure remains disabled without
an approved retention/public-content policy.
