# Changa durable text contribution UI

Accepted interface extension from root review: owner receipt recovery uses
`submissions.getMyTaskReceipt({ taskId, expectedClerkId })`, returning only
`{ submissionId, status } | null` through a bounded owner/task query. It must
not require the global account submission list to hydrate an editor. See
CHANGA_DURABLE_UI_ROOT_REVIEW.md for accepted corrections and exact limits.

Sol owns interfaces and independent review; Luna implements this bounded leaf.
Read CHANGA_C01_CONTRACT.md, CHANGA_TASK_DRAFT_BACKEND_CONTRACT.md and the latest
CHANGA_BACKEND_REVIEW.md before coding. The backend is accepted 3/3 after root
corrections: 1,020 tests/72 files pass, including 47 backend regressions. Preserve
the accepted allocation, privacy, consent, retry and withdrawal behavior.

## Exclusive ownership

- `src/app/dashboard/add-contribution/page.tsx`.
- `src/components/changa/TaskContributionScreen.tsx`.
- NEW `src/hooks/useChangaDraft.ts` and, if useful, NEW small pure
  `src/lib/changaDraftSession.ts` for snapshot/retry/lifecycle coordination.
- `convex/changa/tasks.ts`: ONLY new minimal `getPilotAccess` and additive
  optional `expectedClerkId` assertions on existing UI-used handlers below.
- `convex/changa/submissions.ts`: ONLY new bounded `getTaskConsent` and additive
  optional identity assertions on existing UI-used read/cleanup handlers below.
- NEW `tests/changa-ui-contract.test.ts`, `tests/changa-draft-client.test.ts`
  and `tests/changa-contribution-ui.test.tsx` (registered handlers / real DOM).
- NEW `docs/implementation/CHANGA_DURABLE_UI_REPORT.md`, uniquely prefixed
  evidence and `gates/changa-durable-ui.md` G1/G2 only.

No edits to other task/submission semantics, taskLifecycle, schema, consent,
processing, role helpers, beta scope/routes/layout, local preview, ChangaHome,
activity/review/admin screens, navigation, shared helpers, dependencies, generated
files, root reports/PLAN/branch gates or root regression tests. Report a real
ownership/interface conflict rather than editing around it. Existing gates and
local preview remain in place; this leaf does not open the live journey.

Read AGENTS.md and relevant installed Next16.4.5 guides in
node_modules/next/dist/docs before frontend edits. Preserve Promise searchParams
and Suspense. Existing use-client/page guides describe this version.

## Minimal server additions

```ts
tasks.getPilotAccess({ expectedClerkId: string }):
  | { status: 'unavailable' }
  | {
      status: 'ready';
      languages: ('sheng' | 'sw' | 'en')[];
      taskTypes: ('lexicon_entry' | 'phrase_translation' | 'sentence_translation')[];
      canWrite: boolean;
    }

submissions.getTaskConsent({ taskId, expectedClerkId: string }): {
  policyVersion: string;
  summaryText?: string;
  fullText?: string;
  requiredScopes: ('collection_storage' | 'training' | 'research')[];
}
```

getPilotAccess uses the existing admitted-account helper, canonical configured
languages and fixed text types. Expected policy/account unavailability returns
the generic unavailable shape; unexpected database/runtime errors must not be
silently relabeled as feature closure. Return no cohort, account document,
database user ID, environment value, role grant or inferred reviewer authority.
canWrite uses the existing exact-true changaIntake capability, not client flags.

getTaskConsent asserts the current actor, canonical task/type and text-only
template scope. Exclude feedback review tasks. Reuse the bounded private
getCurrentConsentPolicy in submissions.ts and preserve its fallback semantics.
Union current policy and template required scopes; reject unsupported scopes
instead of dropping them. Return only the minimal policy projection above.
Do not call the old public consent query or duplicate its unbounded collect.
Policy/template unavailability must prevent submission without discarding an
existing answer. A scoped consent error boundary may be used to preserve the
editor; do not make consent a prerequisite for saving a private draft.

Add optional expectedClerkId to claimTask, getTask, listAvailableTasks and
getActiveTaskClaim and pass it into the existing account helper. Add optional
expectedClerkId to skipTask/releaseTaskClaim/withdrawDraftSubmission and, if used
by results, getSubmission/getSubmissionProcessingRuns. Cleanup checks the
authenticated subject assertion without depending on pilot/intake/cohort;
preserve cleanup availability with all controls off. Existing callers/validators
remain compatible. Tests must prove a stale A intent cannot write under B's
token. These assertions grant no authority on their own.

## Account and task lifecycle

1. Demo/disconnected paths never mount protected Clerk/Convex hooks, including
   explicit demo mode with a configured Convex URL. Render a truthful offline
   or unavailable state; no fabricated draft save or contribution. Connected
   paths use actual Clerk user.id and Convex authentication readiness. Avoid
   useCurrentUser's mixed mock identity semantics.
2. Mount an account-keyed workspace, with a task-keyed editor inside. Pass the
   captured real Clerk subject on every query/mutation that supports it. Ignore
   stale continuations after sign-out, account/task changes or unmount, including
   A→B→A and Strict Mode replay. Suppress later mutations/navigation as well as
   stale setState. An already sent server request cannot be recalled; report
   that limit candidly.
3. An explicit taskId resolves through getTask, not a search within the first
   50 open tasks. Support retained drafts on paused/closed/expired tasks without
   silently opening another task or renewing a lease during reading. Invalid,
   foreign, missing or unsupported IDs show a controlled unavailable state.
   With no requested ID, select an offered text task and keep that selection
   stable through reactive queue changes until explicit navigation/next action.
4. Wait for complete owner draft hydration before enabling edits. Hydrate once
   per account/task lifecycle; later reactive data must not overwrite local
   typing or manufacture a successful save. Existing optional context/gloss/
   part-of-speech fields must survive a full snapshot even if not exposed in
   this editor. Clear consent on account/task changes and restoration.
5. Retire every active task-only changa_draft_ localStorage reader/writer in this
   screen. Never read, migrate or assign old bytes to the signer. No broad
   storage clearing/deletion. New answer text and permission choices are never
   persisted to browser storage or encoded in URLs/telemetry.

## Saving and submitting

- Use getMyTaskDraft/saveTaskDraft with proper IDs, full snapshots, captured
  expectedClerkId and server draftVersion CAS. Save must work without any
  consent grant/checkbox. New creation needs a safe claim; existing edits must
  not silently renew expired leases or reopen released claims.
- Serialize mutations and guard duplicate clicks synchronously. Each logical
  save gets a stable opaque request key; retry an uncertain response using the
  same semantic snapshot/key. Do not reuse a key for another answer or target.
  Preserve edits made while a save is in flight; only the captured snapshot is
  acknowledged, and newer local text stays dirty. Do not claim saved until the
  server receipt arrives. Errors preserve the editor and allow honest retry.
- CAS conflicts preserve local text and offer an explicit reload/recovery
  action; never automatically overwrite server or local content. Explain when
  a reload replaces unsaved local changes. No fake version increments or
  blind optimistic rebasing.
- Submit waits for the latest editor snapshot to be acknowledged, then calls
  submitSubmission with expectedDraftVersion, expectedClerkId, a separate stable
  submitRequestKey and explicit current consent/policyVersion. It never calls
  legacy start or creates a grant for draft saving. Revalidate the active
  account/task/policy before each async continuation. A stale policy or failed
  save stops submission with text intact. Retries cannot duplicate processing.
- Permission controls start unchecked and are never restored from drafts.
  Collection/storage permission is explicit. Training is opt-in and required
  only if the current policy/template requires it; otherwise allow submission
  without training permission. Research defaults false and is asked explicitly
  if currently required. Public attribution stays false in this leaf. Unsupported
  scopes block submit; do not invent public/commercial/voice permissions.
- Policy changes reset permission choices without clearing answer text. Render
  current policy summary/full text or an honest fallback reference. Policy load
  errors cannot become silent version guesses or consent success.
- Validate field limits without silently truncating an answer. Existing server
  limits remain authoritative. Skip/back/withdraw controls report actual results;
  no fabricated completion on a failed mutation. Keep owner cleanup available
  when invoked without a new intake operation.

## Supported form and result

Keep the existing visual style, accessible labels, visible status/error text,
keyboard controls and touch targets. Offer only the three pilot text types.
Remove/hide audio upload/recording and the unsaved code-switching picker in this
pilot. Do not alter the shared recorder/upload implementation or simulate media.

Replace SubmitResult's old processing.getSubmissionStatus query. If showing
reactive results, use the bounded account-asserted owner reads above. A completed
processor is not proof of a passed check; acceptance does not confer training
rights. A truthful receipt-only result is also acceptable if clearly labeled
received rather than accepted. Do not offer a working correction/resubmission
control before that later backend contract exists. Preserve the submitted record
on refresh or uncertain responses; never report success from a local boolean.

## Verification and handback

Complete four passes: reproduce the old storage/API defects, implement, review
as a contributor/security maintainer, verify/polish. Registered tests cover the
minimal projections, denied actors/identity mismatch, configured language/type,
current policy/template scope, preserved cleanup exemptions and bounded policy
history. Do not mock away the backend admission/consent checks in those tests.

Use real React DOM/jsdom tests for route/editor lifecycle with mocked transport:
demo with URL, guest/disconnected, delayed hydration, refresh, A→B→A, task switch,
reactive updates preserving local edits, stable retries, duplicate clicks, CAS
conflicts, submit waiting on the latest save, failed saves, current policy reset,
fresh unchecked consent, safe retained closed/expired draft handling, and legacy
storage sentinels never read/submitted. Test stale async continuations at every
claim/save/submit stage and positive current-account completion. Pure helper
tests may supplement these; do not substitute string scans for DOM behavior.

Run unchanged root/backend tests, focused new DOM/registered tests, the full
suite, repository and explicit strict backend TypeScript, scoped ESLint/Prettier,
source format check and the existing explicit demo production build with
publication/telemetry disabled. Capture prefixed evidence without overwriting
root *-current proof; don't install or change dependencies. No browser/server
or live auth/provider/network checks. Report exact counts, API additions,
tradeoffs and remaining C01/C02 correction/C03/C04/live journey limits.

G1/G2 may be checked with passing evidence; G3 stays for Sol. Do not mark the
branch pilot ready or open its gates. No feature/hosted settings, credentials,
deployment, deletion, commit/push, new agents or unrelated edits.

For the build child process only, set NEXT_PUBLIC_APP_MODE=demo,
SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false, NEXT_TELEMETRY_DISABLED=1 and an empty
SENTRY_AUTH_TOKEN. Do not print or read credential values. Capture exit, duration,
page count and log under a changa-durable-ui prefix. These overrides must not
change files or hosted settings; explicit demo mode stays authoritative.
