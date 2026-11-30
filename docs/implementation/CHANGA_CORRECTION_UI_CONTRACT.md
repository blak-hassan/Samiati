# C02E: account-bound correction editor and private activity UI

Sol owns this contract and independent acceptance; Luna implements. Canonical
gate: `docs/implementation/gates/changa-correction-ui.md`. C02C writes and C02D
read models are accepted locally; read their root acceptance reports and current
code before editing. Keep beta/default-off controls and the other session's
preview untouched. No live services, account erasure, publication or deployment.

## Ownership and entry points

- `src/app/dashboard/add-contribution/page.tsx`: add optional
  `correctionSubmissionId` routing before mounting the ordinary task workspace.
  Preserve installed Next promise/searchParams/use/Suspense conventions and the
  existing normal task flow. Read relevant `node_modules/next/dist/docs/` guides.
- NEW `src/components/changa/CorrectionContributionScreen.tsx` and
  `src/hooks/useChangaCorrection.ts`; optional NEW small pure helper and typed
  API-reference file under `src/lib/`. Reuse the established visual components.
- `src/components/changa/MyChangaActivity.tsx`: replace pilot-gated whole-history
  and cached-stat readers with accepted paginated owner activity. Keep public
  props/style and existing route adapter; do not add a second activity screen.
- NEW `tests/changa-correction-client.test.tsx` and
  `tests/changa-correction-ui.test.tsx`, optional separate activity DOM suite.
- Own `CHANGA_CORRECTION_UI_REPORT.md`, prefixed logs/evidence and the gate only.

All backend/schema/generated/dependency/config/beta/preview, normal task editor
and hook, review screens/hooks, exports/legal, central PLAN/runbook/checkpoint/
current artifacts are read-only. No new storage or migrations. Preserve shared
work. Do not install, spawn agents, start browsers/servers, use services/secrets,
commit, push, deploy or delete. Use typed public function references where
generated API declarations omit these modules; no broad `any` casts or generated
file edits. Type imports must not bundle server handlers into the browser.

Use `/dashboard/add-contribution?correctionSubmissionId=<submissionId>`. Reject
arrays, empty/ambiguous parameters and simultaneous task/correction selection.
Only opaque IDs appear in URLs. Include the correction parameter in route view
and account keys. Do not mount normal task hooks to resolve a correction.

## Account and source boundaries

Demo/disconnected UI stays outside all protected Clerk/Convex hooks, including
demo with a configured URL. Connected reads/writes require loaded actual Clerk
`user.id` and ready Convex authentication, never mock identity. Pass that subject
as `expectedClerkId` on every call and key mounted private state by account/view.

Use `getMyCorrection` for owner text, status, canonical current ID, feedback and
draft. It resolves ancestor URLs to current. Use the separate
`getCorrectionWriteContext` for authoritative source/task/revision/round and
current policy readiness. Require both snapshots to describe the same current
source/revision/round before enabling save/submit. A ready snapshot is not a
reservation or a guarantee that the later write succeeds.

Owner reading and `withdrawMyContribution` remain usable when readiness is
blocked, loading or fails. Isolate policy/readiness query errors from the owner
read/editor/withdrawal boundary; fail writes closed without leaving a stale ready
state behind. Missing/foreign/malformed owner reads show controlled recovery,
not raw Convex errors. Do not expose reviewer identities or processing bodies.

Hydrate once from a matching private correction draft; otherwise prefill current
source text. Preserve full target/context/gloss/part-of-speech fields in every
save snapshot. Check draft source revision/round; an old draft cannot silently
become a draft for a new round. Different account/view clears private state.
Reactive source/round changes while idle preserve unsaved text in a blocked
recovery view until explicit reload; do not silently apply it to a successor.

## Durable editor, consent and exact retries

Bind editor operations to account, view, task, canonical parent, revision and
round. Synchronous locks serialize save/submit/withdraw and prevent double
clicks. Freeze editable controls while an operation is pending or uncertain,
or provide equally strong immutable snapshot proof. Reject stale setter/callback
work after scope change, authentication loss or unmount, including A–B–A and
Strict Mode cleanup/replay. An RPC already sent cannot be recalled.

Save sends the full captured snapshot, expected draft version and stable key.
Advance the acknowledged version only after success. Do not mark changed text
saved. Submit waits for latest save acknowledgement and submits exactly that
version/snapshot; never submit unsaved later text or use ordinary task submit.
Both endpoints may reject stale policy, version, source or authority despite a
prior ready read. Keep notes and truthful retry/reload recovery on rejection.

Retain **complete operation arguments** for an uncertain retry. Save includes
the original expected draft version; submit includes the original full consent
object and `grantedAt`, plus request key/source assertions. Never rebuild a
timestamp or change semantics under an existing key. A fresh action requires a
fresh key. Do not copy the normal draft hook's signature assumptions.

Fresh collection consent starts unchecked. Training/research are opt-in unless
current policy/template scopes require them; attribution is not preselected.
Use the projected policy version/summary/full text and supported required scopes;
do not invent terms or infer consent from predecessor grants. Reset consent on
any policy-definition change, including same-version changes and version round
trips. Create `grantedAt` only when capturing a new submit intent; exact retries
reuse it. Validate text limits visibly without truncating pasted input: target
5,000, context 1,000, gloss 500, part of speech 50; empty drafts may save but
submission requires an answer. No `maxLength` that silently discards notes.

During pending/uncertain submit, reactive lineage advancement may arrive before
the acknowledgement. Retain the captured parent/form/operation frame so this
does not discard a legitimate receipt. Do not infer success from disappearance
or a changed query alone. Only an acknowledged successor ID yields
“Correction received; awaiting review.” It does not mean accepted, trained or
curated. Do not reopen the predecessor editor after receipt; refresh of an
ancestor URL shows current canonical status. No automatic URL adoption is needed.

Withdrawal explicitly covers this contribution and its corrections; call the
lineage endpoint, not draft withdrawal/claim release. Keep it available when new
intake/cohort/policy access is closed. Give a clear user-initiated confirmation
and explain that prior externally shared copies cannot be recalled. Success is
rights withdrawal with possible continuing derived-copy cleanup, not erasure.

## Private activity integration

Mount `listMyContributionHistory` only in a ready authenticated account workspace,
key pagination by actual Clerk account, and load further standard Convex pages
(up to 100 items per request). Do not read localStorage, pilot-gated legacy
history, public profiles or cached Changa stats. No fake trust/streak/XP/global
acceptance totals. Preserve existing visual language with truthful loaded-row
counts and “Load more”/loading/error/empty states. More than 100 items must be
accessible. Counts/search, if present, describe loaded rows only.

Current `needs_fix` rows link to the correction parameter; other rows may offer
owner details/history through the same route. Superseded rows are labeled as
replaced and may link to their safe successor ID; that page resolves current
again. Withdrawn timestamps are already reflected in server display status.
Preview text is labeled/treated as a preview, not an export. Keep activity
available when pilot/cohort/intake closes. Existing metric/campaign/admin and
other admission work remains C04; this leaf does not approve it.

## Required proof and handback

Use real React DOM tests rendering the **actual screen and correction hook**;
mock only provider/transport primitives, not the entire hook. Prove:

- Demo/disconnected/guest/auth-loading boundaries; actual Clerk assertions;
  ambiguous route rejection and ancestor resolution.
- Saved full metadata hydration; draft/source/round mismatch recovery; account,
  task, parent and round changes/unmount suppress delayed saves/submits/receipts.
- Matching read/readiness snapshots; readiness denied/loading/error preserves
  owner text/withdrawal and blocks all writes; revocation and policy round trips.
- Positive CAS save and fresh-consent submit; required/optional scope behavior;
  same-key exact retries including timestamp and expected version; double-click
  serialization, stale save conflicts and input preserved without truncation.
- Own reactive successor/removal before submit acknowledgement does not discard
  pending state or fabricate success; refresh and acknowledged receipt behavior.
- Lineage withdrawal with admission closed; no stale completion across A–B–A.
- Activity action URLs, >100 paged records, truthful loaded counts, account-switch
  isolation, no cached metrics and safe error/empty states.

Complete implement/domain review/defect hunt/verify passes. Run focused DOM and
existing task/editor/review regressions, full tests, repository types, owned lint/
format and a fresh publication-disabled **demo** build. Record Next's generation
units and actual HTML files separately, not one ambiguous page count. Disable
build telemetry and release/source-map upload only in the child process; do not
print or edit real configured values. Keep prefixed evidence, never overwrite
root current artifacts. G1/G2 require observed evidence; G3 is Sol's independent
acceptance. Report exact files/checks/limits; live journeys remain unverified.
