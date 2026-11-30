# Changa implementation plan

**30 November implementation checkpoint:** The local text pilot is complete
through its recorded gates. Pilot foundation, account-owned drafts/corrections,
private review/moderation, authoritative metrics, campaign accounting/allocation,
task/campaign admin, attributable idempotent fixtures, honest connected consumer
screens and the integrated manager → contributor → reviewer → activity journey are
accepted with recorded source evidence (`gates/changa-text-pilot.md` and
`changa-completion/GATES.md` G1–G4/G7). Latest full source: **1,421/1,421 across
107 files**, repository TypeScript exit 0 and global ESLint zero errors. A fresh
explicit demo build passes with 80 static pages. C01–C04 and text-only C06 are
closed; C05 media/cultural/dialect inputs remain deliberately fail-closed and
separately gated, as do dataset release/training, hosted and manual evidence,
erasure policy and deployment. Repository-wide formatting debt is tracked by the
tooling gate. No feature opening or live/deployment approval is implied.

**Prepared:** 17 November 2026 from a read-only frontend/backend inspection.  
**Scope:** local Changa implementation and verification. Account deletion and
deployment are left aside as requested. No application code or feature settings
were changed by this planning pass.

## First milestone

Complete one reliable text contribution cycle:

**Choose language/campaign → select task → claim → save/resume an account-owned
draft → submit → checks → authorized review → acceptance or correction → accurate
My Activity.**

Start with words, phrases and sentence translations in one reviewed language.
Existing Sheng fixtures are a starting asset, not proof of language quality.
Audio, transcription, cultural media, dialect mapping and dataset publication
follow their own completion gates. Existing code and visual design are retained
and connected where suitable.

## Foundations to preserve

- Connected Changa home, campaigns, contribution, activity and review components
  already call Convex. The separate local preview deliberately stores only
  in-memory practice answers and clears on refresh.
- Backend task templates, claims, submissions, processing records, review votes,
  moderator assignments, consent grants and curation/evaluation structures exist.
- Intake, processing workers and dataset release have independent default-off
  controls. Standard intake handlers already enforce their controls.
- Consent withdrawal and current-rights eligibility have been repaired, including
  bounded derived-copy/membership cleanup and registered-handler regressions.
  Preserve the independently accepted consent work.
- The current quick contribution screen already uses the real AudioRecorder and
  upload hook. Separate legacy challenge/entry widgets still contain simulated
  recording, map and image-upload controls; they should not become a second
  competing implementation.

The last accepted repository checkpoint is 945 tests / 67 files with a passing
demo build. This planning pass did not rerun those checks and does not claim a
fresh Changa-specific acceptance result.

## Work sequence and acceptance

| Phase                               | Deliverable                                                                                                                             | Acceptance checkpoint                                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C01 — Scope and access              | A single pilot contract for task types, language/dialect, contributor/reviewer/moderator roles, route availability and server admission | Anonymous, guest, noncohort, foreign-owner, wrong-language and disabled-feature calls are rejected at the applicable backend boundary; authorized withdrawal stays available      |
| C02 — Contribution lifecycle        | Correct claims, durable private drafts, retries, submission and correction/resubmission                                                 | Account A → B → A isolation, refresh/resume, duplicate clicks, concurrent requests, expiry, closed tasks and operation-bound idempotency pass handler/DOM tests                   |
| C03 — Review and moderation         | Private reviewer DTOs, blind peer review, configured quorum and explicit moderator resolution                                           | No self-review or unauthorized raw submission access; task thresholds, disagreement, held items, vote edits and immutable decision history behave correctly                       |
| C04 — Activity, campaigns and admin | Authoritative activity/statuses, bounded lists, honest metrics and usable campaign/task administration                                  | Counts reconcile to defined records; paginated histories work beyond the first page; private stats stay private; fixture creation is idempotent and attributable                  |
| C05 — Media and advanced tasks      | Complete existing real audio path, then transcription and dedicated cultural/dialect forms                                              | Recorded/playable media is tied to its upload owner and submission; cancellation, failed uploads and withdrawn work are handled; no simulated completion is presented             |
| C06 — Local integration and handoff | One coherent contributor/reviewer/admin experience with reproducible fixtures and recorded evidence                                     | Targeted regressions, full suite, backend/frontend types, lint, format and demo build pass; mobile/accessibility/media manual checks and remaining limits are explicitly recorded |

C01–C04 and text-only C06 form the first candidate. C05 expands it after the text
cycle works. Dataset release and model training remain a separate later gate.

## C01: establish the pilot boundary first

Define an explicit server-owned contributor and reviewer cohort, allowed
languages/task types, guest handling and role permissions. The existing AI
admission design is a useful pattern; it is not currently a Changa admission
policy. Reviewer assignment and language eligibility must be enforced by the
backend, rather than inferred from a visible review button.

Include every intake producer. The source inspection found that
`convex/feedback.ts`'s `promoteToChanga` can create and process Changa work without
the intake guard used by the standard submission handlers. Close that path while
preserving valid feedback behavior and the existing withdrawal controls.

Keep the local preview, disconnected-service state and connected candidate
distinct. A development preview flag must not become the production access
control. Reconcile `/dashboard/changa`, contribution/activity/campaign/review
routes and legacy redirects around one user journey; retain the current design.

## C02: make contributing reliable

Confirmed source issues to address:

- `TaskContributionScreen.tsx` uses `changa_draft_` plus task ID as a shared
  localStorage key. It does not namespace restoration by account. The answer is
  browser-stored while a backend draft record is created separately.
- Starting a claimed submission marks the claim submitted while the submission
  is still a draft. Caller-supplied release status and current task eligibility
  need tighter transition rules.
- Existing idempotency keys are not consistently bound to the operation and
  target. A draft key can collide with submit behavior.
- Claimed and legacy draft paths do not apply identical required-consent checks.

Implement durable owner-checked text drafts and precise save/resume/error
feedback. Do not automatically assign old task-only browser drafts to a newly
signed-in account. Suppress stale reads, saves and completion callbacks when the
account or task changes. Saving a draft must not manufacture a consent grant.
Submission must use the current policy and explicit permissions; do not restore
a consent checkbox as approval for a later submission.

Agree the state contract before changing shared schema/API types. Define claim
expiry/release, draft editing, submission, processing, review, acceptance,
correction/rejection and withdrawal. Bind retry keys to the authenticated owner,
operation and target; make duplicate requests and concurrent completion safe.
Recheck task availability, limits and applicable consent at the actual operation.

## C03: complete review and moderator decisions

The current validation queue/bundle responses spread full submission records.
Replace them with explicit reviewer-safe fields; keep owner, speaker and consent
metadata private unless the role and operation actually require them. Keep peer
votes blind and enforce cohort/language/assignment eligibility.

Use each task's configured review threshold. Current vote handling uses a fixed
two-vote threshold even where seeded tasks require three. Define adjudication for
disagreement rather than treating the presence of an expert vote as a resolution.
Align open/assigned moderator queues so assigned work remains visible.

Held processing results need a moderator path with reasons and revision-linked
evidence. The ordinary peer flow currently accepts only in-validation items, so
a held submission can remain stranded. Define accepted, returned-for-correction,
rejected and escalated behavior. Review or retry must never reopen withdrawn
eligibility or duplicate decision/reputation effects.

## C04: truthful activity and useful administration

- Page user history, task-claim history and review queues; replace unbounded
  reads and cap velocity/concurrency lookups with appropriate indexes/counters.
- Use the same authoritative status definitions on home, activity, campaign and
  reviewer screens. A first-page count must not be advertised as a complete total.
- Restrict private user statistics. Define completed contributions separately
  from drafts/withdrawn work, and reviewer agreement separately from accept-vote
  rate. Vote edits must update prior effects without adding another review.
- Reconcile campaign progress and leaderboard inclusion against agreed statuses;
  do not expose raw user IDs or manufacture campaign totals.
- Provide the minimum campaign/task administration needed to create, edit,
  pause and inspect pilot work using real records. Review proposal defaults:
  the current UI hardcodes Sheng plus text/audio task types.
- Make text fixtures idempotent and tied to an explicit fixture actor. Current
  seeding inserts repeatedly and can use the first account or create an admin
  system user. Do not automatically seed real accounts or publish placeholder
  English prompts as ready local-language audio work.

## C05: audio and advanced inputs

Reuse the existing real recorder, playback and upload path. Connect or retire
legacy simulated controls from the active journey only after their replacements
are ready; preserve the existing components and styling during implementation.

Before accepting audio, add upload ownership records/tickets tying storage IDs
to the submitting account and submission, server-enforced type/size constraints,
recording limits, playback, permission-denied and retry states. Track orphaned
uploads without introducing destructive cleanup in this scope. Transcription
needs an actual authorized playable prompt asset; its exclusion from the quick
flow today is intentional.

Processing workers need claim/lease, retry and cancellation rules and a fresh
withdrawal check before provider use. Existing ASR is reusable. Other processing
records must describe the evidence actually produced: declared language is not
language identification, a recent-window duplicate scan is not corpus-wide
deduplication, and a manual-review marker is not a completed quality assessment.

Dedicated dialect/cultural forms require language/dialect input, provenance,
appropriate location precision and supported permissions. Keep them unavailable
until their complete submit/review path exists.

## Later curation and training gate

Preserve current withdrawal/derived-rights controls and default-off release.
Later work must require complete revision-specific processing/review evidence,
provenance, current permissions, accurate release membership/counts and split
checks by source/near-duplicate/speaker groups. Existing example-ID separation
alone does not establish a clean train/evaluation split. Dataset publication and
training need their own quality and rights decision; no model improvement is
claimed from merely collecting contributions.

## Agent ownership and working rhythm

Sol owns the workflow/schema/API contracts, access policy, integration gates and
independent review. Luna handles bounded implementation leaves:

1. Backend admission/state/draft operations.
2. Contributor UI and account lifecycle using the agreed interfaces.
3. Review/admin and regression coverage after the first interfaces stabilize.

Parallel work is allowed only with disjoint owned files. Sol coordinates shared
schema/constants and reviews each leaf before the next integration checkpoint.
Every leaf records changed paths, regressions, checks and remaining limits. Do
not remove unrelated work from the shared checkout.

The implementation order was C01 → C02 → C03 → C04/text C06 → C05 → later
curation/training. C01 is complete (committed at ec48bfa); C02 and C03 are
complete. Remaining: C04 → C06 → C05 → later curation/training. UI completion can overlap backend work after contracts exist.
First demonstrate one text task completed, reviewed and reflected in activity;
expand task types after that checkpoint passes.

## Planning estimate

Budget approximately **5–7 active engineering days for the reviewed text pilot**
with Sol/Luna parallel work, and roughly **2–4 additional days for the audio path**
if the existing storage/provider contracts hold. These are scope estimates, not
measured completion times or deployment dates. Cultural/dialect workflows and
training are outside that estimate. Re-estimate after C01/C02 regressions expose
the exact migration and compatibility work. Native-language review and real
device/provider evidence depend on the reviewers and access available.

## Source anchors

- `config/betaScope.ts`; `src/components/shared/DashboardAvailability.tsx`.
- `src/components/changa/LocalChangaPreview.tsx`, `ChangaHome.tsx`,
  `TaskContributionScreen.tsx`, `MyChangaActivity.tsx`, `ValidationRunner.tsx`,
  `ChangaCampaigns.tsx` and legacy `inputs/*`.
- `convex/changa/tasks.ts`, `submissions.ts`, `validation.ts`, `stats.ts`,
  `reputation.ts`, `campaigns.ts`, `seedSheng.ts`, `processing.ts`, `worker.ts`.
- `convex/feedback.ts`, `convex/files.ts`, `convex/schema.ts`.
- `convex/changa/consent.ts`, `rights.ts`, `curation.ts`, `evaluation.ts`.
- `docs/implementation/CONSENT_DERIVATION_REPORT.md` and existing Changa tests.

Findings are from local source inspection, not demonstrated production behavior
or a whole-application audit. Implementation must reproduce each targeted defect
and verify its correction before treating that work as complete.
