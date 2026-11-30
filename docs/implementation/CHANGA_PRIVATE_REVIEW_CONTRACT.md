# C03A — private text review and explicit moderation

Accepted root amendments: assignment rows also store optional requestedBy for
actor-bound key lookup; votes/decisions use their existing actor IDs in key
indexes. Escalation accepts optional expectedRevision/expectedReviewRound and
requires both outside initial revision 1/round 0. Queue page bounds remain 50;
the separate current-vote bound is 200 so configured quorum 100 is supported.
Role read/write language validators remain optional for wire compatibility;
omitted reads return null and omitted writes deny. See the final root review.

Sol owns this contract and final review; Luna implements. Read the C01 contract,
task/draft backend contract, CHANGA_DURABLE_UI_ROOT_REVIEW.md and branch gates.
The preceding UI checkpoint is accepted: 1,061 tests/77 files and a publication-
disabled 77-page demo build. Three NEW root review regressions now deliberately
fail against the old validation backend; they are the starting reproduction,
not a failure of the accepted editor. All work remains local with routes closed.

## Exclusive ownership

- `convex/changa/validation.ts`: its seven existing registered handlers and a
  new explicit resolveModeration mutation.
- NEW `convex/changa/reviewPolicy.ts`: small plain helpers/types for admitted
  review scope, revision, quorum, minimal DTOs and bounded histories.
- `convex/schema.ts`: ONLY optional review sourceRevision/reviewRound/requestKey
  fields and necessary indexes on votes, assignments and decisions; an optional
  server-maintained reviewRound on submissions, plus an optional explicit
  resolution value on decisions for resumed-round audit. Preserve all other
  schema changes. No migrations, history rewrites, deletes or generated edits.
- `convex/changa/submissions.ts`: ONLY make getSubmission and
  getSubmissionProcessingRuns owner-only. Preserve optional expectedClerkId,
  owner shapes and every draft/receipt/consent/submission transition.
- `convex/changa/processing.ts`: ONLY retire the unused public
  getSubmissionStatus body, preserving its reference/argument validator. No
  helper, processing evidence, worker or internal mutation changes.
- `convex/changa/reputation.ts`: ONLY grantChangaRole/getMyChangaRole admission,
  canonical scope, expiry, bounded lookup and safe grant retry behavior. Other
  stats/calibration helpers remain for C04; do not broaden that ownership.
- NEW `tests/changa-private-review.test.ts`, NEW
  `tests/changa-moderation.test.ts`; existing `tests/changa.test.ts` only for
  narrow compatibility fixtures affected by the explicit retired interfaces.
- NEW `docs/implementation/CHANGA_PRIVATE_REVIEW_REPORT.md`, prefixed evidence
  and `gates/changa-private-review.md` G1/G2 only.

Root-owned `tests/changa-review-root.test.ts` and its before JSON are read/run-
only. No frontend, task allocation, UI hook, consent/rights/curation, worker,
other role/stat endpoints, dependencies, flags, generated files, root reports,
PLAN, branch gates, installs or agents. Report a genuine ownership conflict.

## Admission, permission and scope

Use the accepted requireChangaPilotAccount/Task/Reviewer/Manager helpers. Add
optional expectedClerkId assertions to existing handlers; new resolution needs
it. Every new review write requires changaIntake before context work. Real
cohort membership is required even for administrators. A peer/expert needs an
active exact-canonical-language reviewer grant; expiresAt0/nonfinite/expired
never qualifies. A language_moderator is a moderator for that exact scope.
Client fields, omitted language, proficiency and gamified level confer no role.

Review only the three canonical text types and matching submission/task/type/
language/template contract. Peer review is for current in_validation records;
self-review, draft, withdrawn status or withdrawnAt presence (including0) deny.
Reviewing already received work must not renew claims or require task/campaign
intake to remain open. Require a unique unrevoked owner collection/storage grant
matching the submission's consent-policy snapshot and isGranted state. Training
permission is NOT required for review and must not be inferred from acceptance.
Do not reuse the curation/training-rights helper as a review permission gate.

Close raw-reader bypasses: owner submission/runs queries reject every foreign
caller. Retire getSubmissionStatus and seedGoldTask with truthful errors and
unchanged references/validators; gold seeding currently fabricates consent and
curated out-of-scope validation tasks. getSubmissionAssetUrl stays closed before
storage URL/metadata work; this is a text-only pilot. No synthetic media rights.

grantChangaRole needs admitted global manager permission, intake, an explicit
canonical configured language and an existing nonguest target in the pilot
cohort. No undefined-language grants. Bound scope history to the accepted
50-row limit, preserve history and reject growth beyond it. A retry of the
same already-active role returns its existing grant without churn. getMyChangaRole
is admitted, bounded and language-specific, with finite expiry semantics; it
does not invent reviewer authority when no language was selected.

## Stable compatible DTOs

Keep existing query names/arguments and UI-required fields, but explicitly
allowlist output. No submission/document spread. Queue items/bundles may expose:
_id, taskId, submissionType, languageCode, dialectCode?, sourceText?, targetText?,
contextNote?, gloss?, partOfSpeech?, status, revision, reviewRound, requiresModerator,
voteCount, acceptCount and rejectCount. Peer/expert count fields are neutral0;
their votes and assets arrays are empty. Preserve compatible empty-array types
for the existing ValidationRunner; never populate fake records to satisfy types.
No owner/user IDs, speaker/consent snapshots, storage IDs/URLs, request keys,
raw processing results, reviewer identities or earlier vote comments for peers.

Moderators may see bounded vote/issue evidence through a separate allowlisted
projection, with no unnecessary contributor/account data. Submitted snippets
are review content, not public profile data. Preserve callers' necessary types
without allowing raw-record access as a shortcut. Do not edit frontend here.

Queues require a selected permitted review language or explicitly derive only
languages where the actor has proven authority; never broaden omitted language
to all records. Include open unassigned moderation work and the actor's assigned
work, while excluding foreign assignees/self/withdrawn rows. Assigned and open
must both work. Use indexed bounded queries with sentinels, reject invalid list
limits and report exact candidate/vote/assignment/decision/read fan-out bounds.

## Votes, quorum and evidence

Effective quorum honors positive configured task and matching-template minima
(use their maximum); if both are0 use the conservative default2. Values must be
finite integers0..100 and the effective quorum1..100. Zero never auto-accepts.
Count distinct eligible current-revision reviewers once. Quorum agreeing votes
can resolve to validated/rejected/needs_fix only without conflicting verdict
families. Different reject reasons are the same reject family. Any disagreement
between accept/reject/minor-fix routes to moderation regardless of expert
presence; an expert vote is not an implicit adjudication override.

Tag NEW votes, assignments and decisions with server-derived sourceRevision
and reviewRound (initial round0).
Current revision defaults to1 only for initial legacy submissions, otherwise
requires a positive safe integer. Add optional expectedRevision/requestKey to
ordinary votes for compatibility; also add optional expectedReviewRound and
reject stale assertions. For revisions>1 or rounds>0 a caller must explicitly
name both. Untagged legacy votes/decisions must
not silently count as trusted current evidence. Preserve them for a later audit;
a fresh admitted vote may create current evidence. Document legacy handling.

One vote per reviewer/current revision, with indexed duplicate detection. Before
terminal resolution, an explicit edit recomputes current outcome without adding
another vote or inflating stats. Exact retries return the same result with no
new side effects; a reused key with changed payload/target rejects. Final
decisions cannot be changed by another ordinary vote; exact final retries may
return a receipt. Bound/validate comments, issue codes and optional confidence.
Do not fabricate agreement while an outcome is pending. Remove the unsafe
recordValidationStats call from this repaired flow; leave cached metric
recomputation to C04 and disclose that it remains incomplete.

Write immutable revision-bound decisions only on actual state transitions.
Retries must not create duplicate decisions/assignments or revise processing
evidence. Mixed outcomes create one live moderation assignment for the revision.
Do not mark an assignment completed merely because a moderator cast a vote.

## Explicit moderator resolution

```ts
resolveModeration({
  submissionId,
  expectedClerkId,
  expectedRevision,
  expectedReviewRound,
  resolution: 'accepted' | 'rejected' | 'needs_fix' | 'resume_peer_review',
  reason,
  requestKey,
});
```

Require current exact-language moderator permission, no self-review, a valid
current assignment/revision, a bounded nonempty reason and operation/actor/
target/payload-bound retry semantics. Held submitted records with explicit
moderation assignments must be readable/resolvable without pretending ordinary
peer voting was open. Preserve their quality flags and original processing
evidence; a human decision must never fake completed/passed processors or clear
hard flags to manufacture release eligibility. Acceptance is a review outcome,
not training/curation/export authorization. resume_peer_review completes the
old assignment, records its explicit resolution, advances the server reviewRound
and reopens peer review with zero current-round votes. Preserve earlier votes/
decisions without recounting them. New votes require the current revision/round;
late intents and exact receipts from an old round cannot vote in the new one.
Legacy UI callers remain compatible in initial revision1/round0; resumed-round
voting needs the later review UI leaf to pass the explicit assertions.

Assignment creation derives open/assigned from assignee presence. A target must
be a distinct, admitted, qualified moderator for that exact language; neither
the contributor nor a foreign/unqualified actor qualifies. Reject caller-chosen
completed/skipped states or unsupported required roles. Duplicate retries are
idempotent. Reassignment must preserve history and prevent the old assignee from
resolving. Complete current live assignments only as part of explicit resolution.
Fail closed for ambiguous/unversioned histories rather than retroactively
attributing unknown evidence; disclose any operator audit needed.

## Verification and handoff

First run unchanged root review tests: three failures are already reproduced
in changa-review-root-before.json (unqualified read, raw identity/consent return,
quorum3 resolving after2). Keep that baseline evidence. Four passes: reproduce,
implement, domain review, verify/polish. Add registered Convex handler tests with
real admitted and denied accounts/roles/grants, privacy sentinels and alternate
read denials. Cover self/guest/default-off/noncohort/expired grants, quorum3,
training-opt-out review, mixed expert verdicts, vote edits/exact retries, held
and assigned work, wrong/self assignees, resolution reason/identity/revision/key
conflicts, immutable decisions, no repeated stats effects, withdrawnAt0 and
large bounded histories. Do not mock away policy, consent or state checks.

Run root and existing Changa/consent/UI suites, full tests, repository and
explicit strict assigned-backend TypeScript, scoped lint/format and diff checks.
No new demo build is required for this backend-only leaf. Preserve source styles
outside owned sections and don't reformat the whole schema/processing/reputation
files. Record exact APIs, bounds, legacy behavior, tests and limitations; G3
stays for Sol. Report that current cached stats, owner correction/resubmission,
broader C01/admin/fixtures, media and live readiness remain separate work.

No schema backfill, browser/server/live services/accounts, credentials, hosted
settings, training/release, deployment, deletion, commit or push.
