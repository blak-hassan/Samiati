# Changa task, claim and private text-draft backend

Sol owns this interface; Luna implements and leaves G3 for root review. Follow
CHANGA_C01_CONTRACT.md and the accepted changaPilot helpers. This is the next
local text-pilot backend leaf, not complete Changa, UI access or deployment.

## Ownership

- convex/changa/tasks.ts and convex/changa/submissions.ts.
- convex/schema.ts ONLY additive Changa draft/request fields and necessary
  indexes described below; preserve every other schema field/index/table.
- Optional NEW convex/changa/taskLifecycle.ts to share plain mutation helpers
  and avoid circular task/submission imports.
- NEW tests/changa-task-lifecycle.test.ts and tests/changa-private-drafts.test.ts.
- tests/changa-release-gates.test.ts ONLY compatibility fixtures/assertions
  affected by the explicitly changed legacy-writer/admission behavior.
- NEW CHANGA_TASK_DRAFT_BACKEND_REPORT.md and changa-task-draft-prefixed evidence
  under docs/implementation; gates/changa-task-draft-backend.md G1/G2 only.

No frontend, other Changa modules, feedback, admitted helper, consent/rights/
curation, worker/processing, generated code, dependencies, CI, flags or root
reports/PLAN/gates. Report ownership conflicts; don't edit around them.

## Admission and read boundaries

All assigned pilot task/template/claim/submission entry points use admitted
accounts and canonical configured language/fixed text type as applicable. New
writes also require changaIntake before context access. Creation/admin reads
require manager permission. List arguments are finite bounded integers; queries
are indexed/bounded and never broaden across unconfigured languages/types.
Preserve current result shapes where callers exist.

Validate the submission/claim/task binding and canonical language/type agreement
at each transition, including legacy rows. Two individually allowed text types
are not interchangeable. attachSubmissionAsset remains outside this text pilot:
reject it before storage metadata/write work while preserving its reference and
the existing intake-first guard. Media ownership is handled in its later leaf.

Owner release/skip/withdraw remain authenticated-owner cleanup with every flag
off and no cohort/language/media restriction. Release accepts only an actual
release transition: the public optional status validator/reference may remain
for compatibility, but caller-provided active/submitted/expired values must not
change server state. Cleanups cannot reopen a claim or withdrawn submission.

Task browsing must not expose feedback-generated tasks/prompts as ordinary
contributor work. They are review-only; respect AI_CORRECTION_DOMAIN and owner/
authorized reviewer access for direct reads. Ordinary task responses must not
expose another contributor's private submission or profile metadata. Do not
break frontend types by silently replacing existing required task fields.

## Claim and state invariants

- Claim → draft is not claim → submitted. Only a successful submit marks the
  linked claim submitted. Keep the existing20-minute lease and10-active-claim
  account ceiling unless source constraints prove a conflict.
- Recheck current task existence, canonical scope, open/expiry/template policy
  and capacity for new claims, new drafts and submission. A missing task must
  never fall through validation. Campaign restrictions must be honored when a
  task belongs to one.
- Counts must not double-count a draft and its linked claim. Accepted/submitted
  work and other live reservations cannot exceed target capacity. Use bounded
  indexed reads; fail closed on invalid/ambiguous history or excessive fan-out.
  Pilot task capacity may be constrained to positive integers<=100 for safe
  reads; report this limit explicitly rather than claim unlimited scale.
- One active draft per owner/task. Reuse only an unambiguous owned link. Never
  merge another account's draft, overwrite ambiguous legacy drafts, delete old
  records or silently select an arbitrary matching row.
- Owner drafts can be read after a lease expires. Define safe reacquisition of
  the same draft/claim before submission when the task is still eligible; expiry
  or a closed task must not silently erase an answer or count a contribution.
- Both status withdrawn and the presence of withdrawnAt (including0) are
  authoritative. No draft save, start retry or submit may reopen them.

## New stable public interfaces for the following UI leaf

In submissions.ts:

```ts
getMyTaskDraft({ taskId, expectedClerkId }): null | {
  submissionId, taskId, claimId?, targetText, contextNote?, gloss?, partOfSpeech?,
  draftVersion, updatedAt
}

saveTaskDraft({
  claimId, expectedClerkId, expectedDraftVersion, requestKey,
  targetText, contextNote?, gloss?, partOfSpeech?
}): { submissionId, draftVersion, savedAt }
```

Use proper Convex ID validators/types. expectedClerkId is required on these new
APIs; it asserts the current authenticated actor and never grants ownership.
Draft text is a complete snapshot. Validate finite nonnegative safe integer
versions and bounded opaque request keys. Preserve text while editing; reject
oversized fields explicitly instead of silently truncating a saved answer.
Use existing field limits (target5000, context1000, gloss500, partOfSpeech50).
Source/prompt text is server-owned and cannot be changed through a save.

Use server-owned draftVersion CAS semantics. A new draft starts at0 before its
first saved version. Repeating the latest request with the same semantic
snapshot returns the same receipt; changing its payload/target must reject.
An older request after a newer save fails as stale and never rewinds content.
Document this bounded retry window; no unbounded request ledger is needed.

New unsent drafts use the existing explicitly false consent snapshot and create
NO consent grant, processing run, vote, contribution count or training rights.
The query returns no consent checkbox state. Existing owned draft edits can be
preserved independently of lease renewal, but new creation/submit must satisfy
current allocation policy. Return clear conflict/unavailable errors for the UI.

Add only optional draftVersion, lastDraftRequestKey, taskClaimId, startRequestKey
and submitRequestKey fields as necessary, plus owner/task/status, owner/start-key,
owner/submit-key and owner/submittedAt indexes. Keep clientIdempotencyKey and
historical records; don't use the shared legacy key as an unvalidated shortcut.
Shared schema is exclusively owned by this leaf while it runs.

## Existing API compatibility and consent

Keep existing startClaimedSubmission/submitSubmission references and result IDs.
Optional expectedClerkId assertions may be added. Existing start requires its
explicit consent/version; preserve that path only after validating current task,
active policy AND task/template required scopes. Do not manufacture unsupported
commercial/public-release/voice permissions from attribution/training booleans.

Extend submitSubmission with optional consent, consentPolicyVersion and
expectedDraftVersion for the new UI. A new grantless draft requires explicit
current consent on submit. For the old start flow, only a unique, unrevoked,
current-policy versioned grant whose required scopes/snapshots match may satisfy
the existing permission. Legacy default consent or no grant cannot bypass this.
An explicit supplied refusal/stale policy never falls back to older permission.
Existing grant snapshots remain immutable; ambiguous/revoked grants fail closed.
Preserve all existing withdrawal/derived-rights behavior and release controls.

Start and submit idempotency are operation/owner/target-bound. Use separate new
request fields/indexes, validating target ownership/link/scope before returning
any receipt. Reusing a start key for another claim, or a submit key for another
submission, rejects; a start key cannot cause submit to return an unsent draft.
Retries must not duplicate grants, revisions, processing or claim completion.
Semantic payload changes under the same request key reject.

Root found no src caller of createDraftSubmission. Close this unused legacy
writer with its reference/argument validator preserved and a truthful message
directing callers to the claim/draft flow; no side effects. Preserve the intake
guard at entry. Tests must still prove missing/foreign/closed task validation
through the supported endpoints rather than drop those protections.

Submission processing stays text-only and uses existing enqueue/inline checks
once per actual submitted revision. No paid provider, worker flag, new quality
claim, auto-curation or dataset release is introduced. Do not modify processing
implementation or its evidence semantics in this leaf.

Bound intake velocity queries through an owner/submittedAt time index and a
cap+1 sentinel (current limits50/hour,300/day). Draft creation/saves do not count
as submissions. Withdrawal does not erase past submission velocity. Do not scan
all historical user rows or add a new retention/deletion policy.

## Verification and handoff

Registered-handler/emulator regressions must cover all new API shapes and:
default-off/cohort/guest/language/type/foreign denials; real manager vs ordinary
member; cleanup with switches off; arbitrary release-status rejection; current
task/template/campaign/expiry/capacity; draft vs submitted claim state; duplicate
claims and concurrent requests; CAS conflicts/latest retry/changed payload/old
retry; operation and target key collisions; missing/ambiguous legacy links;
grantless drafts; current required consent, explicit refusal, revoked/ambiguous
grants and withdrawnAt0; single processing revision; bounded large histories.

Reproduce the old state/key defects before changing them. Keep valid-schema
arguments and index-aware fixtures. Do not mock away policy/consent/state checks.
Use existing convex-test and fake identities/data; no services or live accounts.

Run focused existing/new Changa/feedback/consent/rights tests, strict backend and
frontend types, scoped lint/format and full tests. Do not weaken assertions or
change unrelated fixtures to manufacture a pass. Use prefixed evidence, leave
root *-current results untouched. Report four passes, exact counts, schema/API
changes, legacy compatibility and remaining C01/C03/C04/UI work; G3 is Sol's.

No installs, browser/server, live app/auth/provider/telemetry/data actions,
external/hosted flags, deployment, deletion, commit/push or secret reads.
