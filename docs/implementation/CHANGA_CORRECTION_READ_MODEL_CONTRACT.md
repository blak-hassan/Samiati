# C02D: correction readiness and private paginated activity

Sol owns this contract and independent acceptance; Luna implements the backend
read-model leaf. The durable correction UI follows this stable API. The
canonical gate is `docs/implementation/gates/changa-correction-read-model.md`.
This is local work; no feature opening, live services, deletion or deployment.

## Why this leaf

C02C correction writes and owner reads are accepted after root corrections.
The owner read remains available when pilot/cohort/intake controls close, but it
does not prove write readiness or provide current consent-policy presentation.
Existing activity uses pilot-gated history and cached statistics. The next UI
must read its private history and withdraw safely even when new intake is
closed. Add those backend projections without changing accepted write behavior.

## Ownership

- `convex/changa/corrections.ts`: add the query below. Narrow plain helper
  extraction/type widening to `QueryCtx | MutationCtx` is allowed to reuse
  checks; do not change mutation semantics, operation receipts or cleanup.
- NEW `convex/changa/activity.ts`: owner-only paginated metadata query below.
- `convex/schema.ts`: add only `changaSubmissions.by_user_updatedAt` index on
  `['userId', 'updatedAt']`. No other schema or generated-file changes.
- NEW `tests/changa-correction-read-model.test.ts`, own report
  `CHANGA_CORRECTION_READ_MODEL_REPORT.md`, prefixed proof and the canonical gate.

All frontend, tasks/submissions/consent/processing/worker/rights/review modules,
stats/campaign/admin/fixtures, preview/beta scope, dependencies, inventory,
central PLAN/runbook/checkpoint/current evidence are read-only. Read accepted
`CHANGA_CORRECTION_BACKEND_ROOT_REVIEW.md` and the current source. Preserve all
shared changes. Do not install, run agents, browse, start servers, use real
services/data/secrets, commit, push, deploy or delete anything.

## Owner-only write context

```ts
getCorrectionWriteContext({ submissionId, expectedClerkId })
// Ready:
{
  status: 'ready', currentSubmissionId, taskId, revision, reviewRound,
  policy: {
    policyVersion, requiredScopes: ('collection_storage'|'training'|'research')[],
    summaryText?: string, fullText?: string
  }
}
// Controlled denial:
{ status: 'blocked', currentSubmissionId,
  reason: 'intake_closed' | 'pilot_unavailable' | 'source_unavailable' |
          'scope_unavailable' | 'grant_unavailable' | 'claim_unavailable' |
          'policy_unavailable' }
```

Authenticate actual nonguest account with duplicate-user sentinel and exact
required Clerk assertion before any controlled-denial handling. Missing/foreign
source and malformed or ambiguous lineage must throw a generic owner-safe
error. Resolve an owned old ID to its verified current leaf, just like the
accepted owner read. Do not let this query return another user's private data.

Readiness must check all current state required to attempt a **new** correction:
intake, pilot cohort/language/text scope, current canonical `needs_fix` source
without withdrawal, supported non-audio/non-feedback task and active compatible
template, uniquely linked submitted claim, valid historical source collection
grant matching its source consent snapshot, supported current policy/template
scopes, and remaining correction depth. Keep existing indexed sentinel bounds.
Closed/full/expired allocation alone does not block repair. Do not require the
historical source grant to use today's policy version: the successor requires
fresh current consent at submit. Source/grant revocation and timestamp zero
remain authoritative.

Project the same active policy/version/summary/full text and merged supported
required scopes as ordinary task consent, always including collection/storage.
Do not invent policy text, checkbox state or training/research permission.
Unsupported scopes or malformed/oversize policy state fail safely.
Deduplicate required scopes and return a deterministic order. A current policy
definition change under the same version must change this projection so UI can
reset consent. No mutation, consent grant, claim, run, receipt or slot is created.

Expected policy/admission/source denials return the enum above without raw error
strings or configured values. Avoid catching unrelated runtime/database failures
and turning them into a misleading denial. Reuse plain validation where
appropriate or introduce typed expected-denial errors rather than swallowing
every exception. Document any intentionally conservative state classification.

Readiness is a snapshot, not a guarantee that a later mutation will succeed.
Quota/velocity, policy changes and races are revalidated by the mutation. Do not
label it a reservation or provider/quality/rights approval. Keep the accepted
`getMyCorrection` read and `withdrawMyContribution` callable when readiness is
blocked or its query fails.

## Paginated private activity

```ts
listMyContributionHistory({ expectedClerkId, paginationOpts })
// Standard Convex paginated result; each page item is an allowlisted DTO:
{
  _id, taskId, submissionType, languageCode, status, revision, reviewRound,
  updatedAt, submittedAt?, previewText?: string,
  correctionSuccessorId?: Id<'changaSubmissions'>
}
```

Use `paginationOptionsValidator`; validate page size as an integer 1–100 before
the query. Resolve owner from actual nonguest auth and exact subject assertion,
never a user ID argument. Reading remains available with pilot, cohort and
intake off. Use owner prefix on the new updated-time index with descending order
and bounded pagination; do not collect all rows, scan other accounts, cap the
whole history at 100 or return global totals. Preserve standard cursor/isDone
metadata; account switches must not make foreign records readable through an
old cursor. No source/grant/reviewer/processing/raw document spreads.

`previewText` may be an explicit at-most-160-character projection of the owner's
target text. It is a preview, not a full export. Source revision defaults to one
and round to zero using accepted validators; `withdrawnAt` including zero yields
withdrawn display status. An immediate successor link is enough: the correction
screen resolves any old ID to current. Never follow a link to return foreign
text or authority. If projecting a successor ID, validate its owner/task and
reciprocal predecessor link with a bounded lookup, or omit an invalid link.
Statuses and counts in UI will describe only loaded rows until C04 defines
authoritative aggregates. Cached trust/streak/acceptance metrics are not part of
this API and must not be copied into it.

## Proof and handback

Use registered `convex-test` handlers with synthetic records. Prove owner-ready
and foreign/anonymous/guest/duplicate-account/subject denials; closed admission
still permits owner history/read/withdraw; supported fresh policy changes and
historical source policy; revoked/mismatched source grant; ambiguous claim,
stale source, wrong language/type/template, audio/private feedback, unsupported
policy scopes and depth limit; ready projection is side-effect free. Verify
unrelated database errors are not converted into ready/ordinary denial.

Create more than 100 owned history rows plus foreign rows. Page through them,
check exact membership/no duplicates, bounded ordered pages, owner-bound cursor
behavior, size rejection, allowlist/privacy sentinels, zero withdrawal timestamp
and safe successor links. Preserve all existing correction/review/draft rights
regressions. Use typed function references if generated API declarations lack a
new module; do not hand-edit generated files.

Complete implementation, domain review, defect hunt and verify/polish passes.
Run focused Changa checks, full tests, repository and explicit strict backend
TypeScript, scoped lint/format/whitespace; no backend-only build is required.
Record exact DTOs, bounds, commands and practical limits. Mark G1/G2 only with
observed evidence; G3 is Sol's independent acceptance. Frontend remains a later
leaf and no complete C04 or live-readiness claim is made.
