# C04A independent acceptance: authoritative private pilot metrics

Sol accepted this backend leaf locally on 18 November 2026. Canonical gate:
[changa-metrics.md](gates/changa-metrics.md), **3/3 met**. C04 as a whole remains
open. No frontend, campaign-goal enforcement, live service, deletion or
deployment acceptance is implied.

## Corrections established by executable review

The candidate passed 18 metrics tests and 1,262 full tests. Root added 13
registered-handler regressions that all failed before correction. The saved
[before report](changa-metrics-root-before.json) records 18 passed / 13 failed.
Root then added three ownership/depth cases; all **34 metrics tests** pass.

- Real `saveCorrectionDraft`/`submitCorrection` output is accepted: the first
  root can omit a self root ID. Counting does not demand a synthetic lineage
  shape that real writes never produce. The 50-correction bound applies per
  lineage; unrelated histories may together exceed 50. Exact 50 and denied 51
  are covered, with reciprocal identity/revision/root checks retained.
- Owner and manager cache recomputation requires Changa intake before context
  access. Denials do not write. Read-only owner/language metrics remain
  available when intake alone is disabled.
- A shared bounded predicate excludes private AI-feedback tasks, audio prompts,
  audio fields and incompatible task templates from owner, reviewer and
  language counts. Historical compatible templates need not remain active.
  Mixed media campaigns do not become text-pilot counts.
- Draft, superseded and ownerless peer sources do not inflate reviewer counts
  or agreement. Current tagged votes are compared with one matching immutable
  terminal decision; accept-vote frequency remains a separate metric.
- Future or out-of-range activity timestamps make timing unavailable. They
  cannot cause invalid-date exceptions or manufacture an active streak.

Plain numeric trust remains a versioned heuristic, not quality calibration or
role authority. Badges have no award source and return empty. Calibration is
explicitly unavailable. Registered caller-asserted statistic writers remain
closed. Duplicate/ambiguous evidence is excluded with explicit denominators;
bounded-history or lineage overflow fails rather than presenting a prefix as
a complete total.

## Verification and actual limits

Root observed **1,278/1,278 tests across 92 files**, exit 0. The related Changa
matrix passes **133/133 across five files**. Repository TypeScript, strict
metrics/stats/reputation backend TypeScript, owned lint with zero warnings,
global lint (**0 errors / 192 warnings**), source/scoped formatting and scoped
whitespace pass. Final source edits after the full run clarified metric
definitions/budget metadata; the 133-case matrix reran on those edits.

Evidence: [full tests](changa-metrics-root-full.json),
[full process result](changa-metrics-root-full-result.json),
[matrix](changa-metrics-root-matrix.json),
[static checks](changa-metrics-root-checks.json), and
[verification manifest](changa-metrics-root-verification.json).

Owner history is limited to 1,000 rows plus a sentinel; reviewer history and
source/task/template joins to 200. Owner task/template joins are cached at
1,000 each. Decision evidence is limited to 200 per source and 2,000 total,
with sequential remaining-budget reads and an overflow sentinel. Language
categories each read at most 1,001 rows; 1,000 additional task reads may join
the already loaded 1,000 open tasks. Templates are cached at 2,000 and example
sources at 1,000, reusing the submission category. These are stored-record
counts, not allocation, current rights, release membership or campaign goals.
See [API definitions](CHANGA_METRICS_REPORT.md).

Sol performed the final source review and registered-handler verification
independently of Luna's implementation. Two auxiliary review attempts ended
at a usage limit after partial findings; neither is represented as a completed
final review. Root confirmed and repaired their actionable findings. The final
root reread found no additional blocker within this contract.

## Checkpoint and next scope

Only the accepted test evidence is promoted to `tests-current.json`. This
backend-only leaf did not trigger a build. The last accepted UI build remains
the C02E demo build completed at 02:55:58 UTC, 18 November: 38.582 seconds,
77 generation units and 73 HTML files, at its 1,244-test UI checkpoint. It does
not establish deployed Convex behavior or a new build including these changes.

Next is [campaign admission](CHANGA_CAMPAIGN_BOUNDARY_CONTRACT.md). Existing
campaign progress fields are not authoritative, proposal approval currently
creates active work, and public leaderboards lack an approved attribution
design. The next leaf closes those boundaries and keeps new campaigns as
drafts pending reliable goal accounting. Broader task/admin/fixtures, metrics
consumers, C01/C04/C06 integration, media and all live/human readiness remain.
Account erasure remains disabled because no retention/public-content policy
has been approved. Deletion and deployment remain aside.
