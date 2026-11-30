# C02C: private owner correction and immutable resubmission

Sol owns this contract and independent acceptance. Luna implements the bounded
backend leaf; the contributor correction UI is a subsequent leaf. Preserve the
accepted foundation, task/draft, contribution UI and C03A/C03B review contracts.
The canonical gate is `docs/implementation/gates/changa-correction-backend.md`
from the repository root. A missing shorter `gates/...` path is a routine path
correction, not a blocker. Root acceptance regressions live in
`tests/changa-correction-root.test.ts`; preserve their behavioral assertions.
This is contribution withdrawal and resubmission, not account erasure. No
retention policy, deletion, route activation or deployment is authorized here.

## Design and ownership

Use a **new submission ID for every submitted correction**, with immutable
predecessor links. Existing consent records, votes, decisions, processing runs,
curated examples and worker callbacks bind source submission IDs. Reusing an ID
would let old evidence or grants describe newly edited text. Keep corrections
private in a separate table until submission; do not put correction draft text
inside an ordinarily reviewable parent submission or the ordinary task draft.

Permitted changes:

- NEW `convex/changa/corrections.ts`; optional small plain helper beside it.
- Additive `convex/schema.ts` fields/indexes and `changaCorrectionDrafts` table.
  Preserve all existing validators and API references. Do not format the whole
  schema or edit generated files.
- `convex/changa/consent.ts`: extract its existing owner withdrawal operation
  into a plain reusable helper, preserving immediate eligibility closure,
  bounded grants/copies/membership cleanup and scheduled continuation behavior.
  Keep `revokeConsent`'s public contract and version-specific semantics.
- `convex/changa/submissions.ts`: narrowly export/reuse current consent-policy
  and text/velocity validation, or extract a shared plain policy module. No
  change to ordinary claim/draft/submit semantics.
- `convex/changa/processing.ts`: exclude withdrawn and private draft sources
  from duplicate candidates; narrow guards if needed so old completion cannot
  reopen a withdrawn source. Preserve existing worker/public API references.
- NEW registered-handler `tests/changa-corrections.test.ts`, focused proof,
  `CHANGA_CORRECTION_BACKEND_REPORT.md`, and the canonical leaf gate.
- Update only new-table/relationship facts in
  `ACCOUNT_LIFECYCLE_INVENTORY.md`; compute its real schema count. Exports remain
  partial and erasure disabled. No policy decisions or broad table reformat.

Tasks/taskLifecycle, reviewPolicy/validation/reputation, rights/curation,
workers, frontend, fixtures/admin/metrics, dependencies, beta scope/routes,
preview, root reports/current artifacts/PLAN/branch gates are read-only. If an
accepted interface blocks safe correction, report the precise conflict before
changing an excluded module. Preserve the extensive shared checkout. No agents,
installs, browser/server, external services, commits, push or publication.

## Data model and bounded lineage

`changaCorrectionDrafts` is owner + predecessor scoped. Store full text fields
(`targetText`, optional `contextNote`, `gloss`, `partOfSpeech`), captured source
revision/round, CAS `draftVersion`, latest save request key, timestamps, and an
immutable submitted-successor receipt/key when applicable. Draft storage is not
a consent grant. Use indexed owner/parent and owner/operation-key lookups with
two-row sentinels. Duplicate or cross-target keys fail closed.

Add optional submission lineage fields for immediate predecessor, successor,
root and correction depth; keep the root's current-leaf pointer. Add an index
on predecessor ID to detect branching with a two-row sentinel. Legacy sources
without lineage fields are roots at depth zero. Limit a lineage to **50 submitted
corrections**; validate owner, task, root, depth and reciprocal links with a
bounded traversal (at most 51 sources), rejecting loops, branches, stale root
pointers and ambiguous links. Never trust a caller-selected root/current ID or
overwrite an existing successor. Normal submission revisions are preserved;
each successor increments its predecessor revision and starts review round zero.

## Owner API

Use actual authenticated database ownership, deny guests and treat
`expectedClerkId` as a required subject assertion, never an owner selector.
New writes require intake and pilot admission, canonical text task scope and
current valid consent configuration. Owner safety cleanup remains available
when intake/pilot/cohort configuration is off. No manager may read another
account's private correction draft through these APIs.

Define these registered APIs with explicit validators and allowlisted DTOs:

```ts
getMyCorrection({ submissionId, expectedClerkId })
saveCorrectionDraft({
  parentSubmissionId, expectedClerkId, expectedRevision, expectedReviewRound,
  expectedDraftVersion, requestKey, targetText, contextNote?, gloss?, partOfSpeech?
})
submitCorrection({
  parentSubmissionId, expectedClerkId, expectedRevision, expectedReviewRound,
  expectedDraftVersion, requestKey, consent, consentPolicyVersion
})
withdrawMyContribution({ submissionId, expectedClerkId })
```

The read returns owner-safe source/current IDs, text/task scope, source
revision/round/status, current draft/version and a bounded current-round
`needs_fix` explanation. It may follow an owned old ID to report the current
source. Return stored relevant decision reasons and/or vote comments without
reviewer identities, raw documents, grants, processing bodies or fabricated
feedback. Automated peer `needs_fix` can lack a decision reason; state that
truthfully. Reuse existing evidence indexes/bounds (200 current votes/decisions)
with sentinels; do not silently truncate mandatory context. Document the exact
DTO so the next UI leaf can consume it. Recovery reads may remain owner-only
when new writes are closed; do not grant unrelated pilot visibility.

Save only against the owned current canonical `needs_fix` source with a valid
unrevoked collection grant, exact revision/round and a uniquely linked submitted
claim. Reuse accepted text length validators and preserve full optional text.
CAS starts at zero when no correction draft exists. Exact latest save retry
returns its original receipt; changed content/scope under that key rejects.
Saving creates no submission, consent record, processing run, claim or slot.

## Atomic submit and retry

Submission uses the saved full snapshot, exact draft version and a **fresh
explicit consent payload under the current policy**. Validate current supported
task/template/policy scopes without forcing training unless those scopes
require it. Reuse the normal 50/hour and 300/day submission budget; historical
withdrawn versions still count. Include corrections in the same budget, with
indexed bounded sentinel reads.

This is repair of already allocated work: require the existing uniquely owned
submitted claim and reciprocal task/source links. Do not acquire a new lease,
reserve another slot or reopen a released claim. A task's full capacity,
closed/expired intake window or exhausted new-task allocation does not alone
block repair; current pilot/intake authorization and supported task/template
consent remain mandatory. Document this distinction and test it.

In one mutation: validate current parent/draft/lineage/claim; withdraw predecessor
and revoke its grants through the shared helper; create the successor with the
saved text, fresh grant, incremented revision, round zero and clean checks;
transfer the same submitted claim's current submission pointer; write reciprocal
lineage/root-current pointers and the correction-draft submission receipt; run
the accepted deterministic processing pipeline exactly once on the **new ID**.
Keep predecessor text, decisions/votes/runs/grants as historical evidence. No old
grant, flags, votes or completed processing result becomes successor evidence.
Withdrawal must close derived release eligibility synchronously even if copy
cleanup needs scheduled batches. No derived-copy deletion or external erasure.

An exact actor/parent/revision/round/draft-version/payload-bound submit retry
returns the same successor, including after the parent became withdrawn. Check
the immutable receipt before requiring the parent still be `needs_fix`, but
validate its lineage and all bindings. Do not create a second child or bypass
fresh-state checks with a different key. Concurrent save/submit/withdraw and
two submit keys must serialize safely under Convex transactions.

`withdrawMyContribution` is explicitly lineage-wide owner safety: resolve and
validate the bounded owned chain, withdraw its current source through the same
helper and close any remaining eligible versions. Old `revokeConsent(oldID)`
continues to mean that version only. Exact retry is harmless. No correction may
revive a withdrawn lineage, including `withdrawnAt: 0`, and stale writes or old
worker completions cannot reactivate current rights or modify successor text.

## Proof and handback

Use real registered Convex handlers in `convex-test` with synthetic records.
Prove owner/foreign/guest/cohort/language/control denials, private draft isolation,
stale revision/round/CAS, exact and conflicting operation keys, fresh-policy
consent, no training requirement unless configured, closed/full-task repair,
unchanged claim/capacity, concurrent one-successor behavior, old/new evidence
isolation, duplicate predecessor exclusion, immediate derived eligibility
closure and continuation over 50 copies/memberships, `withdrawnAt: 0`, late old
completion, lineage-wide withdrawal/races and malformed/oversize lineage bounds.
Preserve existing rights, allocation, private review and UI regressions.

Perform four passes: implement, domain review, defect hunt, verify/polish. Record
commands and exact bounds, new schema/API facts and practical limits. Run focused
Changa checks, full tests, repository and explicit strict backend types, scoped
lint/format and whitespace checks. A backend-only leaf need not rebuild the UI.
Mark G1/G2 only with actual evidence; G3 is Sol's independent acceptance.
