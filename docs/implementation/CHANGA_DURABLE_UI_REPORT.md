# Changa durable text UI leaf

**Root acceptance update:** The candidate below required additional corrections.
Sol reproduced and fixed integrated form/lifecycle/query/navigation defects and
accepted the expanded leaf 3/3. The final run passes 1,061 tests/77 files; the
fresh root demo build generates 77 pages in 34.896 seconds. See
`CHANGA_DURABLE_UI_ROOT_REVIEW.md` and `changa-ui-root-verification.json`.
Counts and build details below describe the earlier implementation candidate.

## Result

This leaf adds an admitted, account-bound text contribution workspace. Drafts are stored on the server as grantless private snapshots; consent is loaded for the selected task and is only submitted with the final contribution. The route remains unchanged in demo/disconnected mode and still uses its Promise `searchParams` with a Suspense boundary.

## Four implementation passes

1. **Reproduced the pre-change path by source inspection.** The old screen read, wrote and removed `changa_draft_<taskId>` browser storage, treated a browser value as the owner draft, required consent-policy loading before private save, selected explicit IDs from a 50-row queue, and displayed processing-derived `accepted`/retry states. This was a source-path reproduction rather than a pre-fix executable regression; the new DOM suite now installs a legacy-storage sentinel that throws on any read and verifies it is never touched.
2. **Implemented the leaf.** Added the two minimal server projections, optional captured-subject assertions, a server-backed snapshot hook with serialized CAS saves and stable retries, direct requested-task resolution, stable offered-task selection, task-scoped consent, and receipt-only result rendering. Existing optional context/gloss/part-of-speech values are preserved in full snapshot saves.
3. **Reviewed security and lifecycle behavior.** Protected hooks mount only after a real Clerk subject and Convex auth readiness; demo mode, including demo with a configured URL, stays offline. Account/task changes remount the workspace and stale continuations are checked before later mutations, state updates and navigation. Cleanup identity checks remain independent of pilot/intake admission. The consent panel has its own error boundary so an unavailable policy pauses submission while retaining the editor and private save path.
4. **Verified and polished.** Registered-handler and real DOM regressions, the unchanged full test suite, repository and isolated strict backend types, scoped lint, Prettier/source format checks and a child-process-only publication-disabled demo build passed. Exact evidence is listed below.

## Server interface changes

- `tasks.getPilotAccess({ expectedClerkId })` returns only `unavailable` or the canonical configured languages, the three fixed text task types and an exact-true intake `canWrite` projection. Expected admission/identity denials become the generic unavailable shape; unexpected errors propagate.
- `submissions.getTaskConsent({ taskId, expectedClerkId })` validates the admitted actor, canonical text task and text-only template, then unions bounded current-policy and template required scopes. It returns policy version, optional summary/full text and only supported required scopes. Unsupported scopes reject.
- Optional captured subject assertions were added to UI-used task reads/claiming, task cleanup, owner submission reads/withdrawal and the bounded owner submission list. Existing callers remain compatible. The new UI passes the real Clerk subject on every supported protected call.
- `listUserSubmissions` is used only as a bounded owner query after the draft query confirms there is no draft. It lets refresh and uncertain-submit recovery render an existing server receipt without an unbounded status or processing query.

## Verification evidence

- Focused batch: **39 tests across 6 files passed**, including the new registered-handler projection suite, client snapshot/retry/double-submit/account-switch tests, real DOM editor/route tests, and unchanged lifecycle/private-draft/release suites.
- Full suite: **1,033 tests across 75 files passed**.
- `npx tsc --noEmit --pretty false`: passed.
- Isolated strict Convex TypeScript for `tasks.ts`, `submissions.ts` and the unchanged `taskLifecycle.ts`: passed.
- Scoped ESLint on all owned source/test files with `--max-warnings 0`: passed.
- `npm run format:check` and scoped Prettier on Convex and tests: passed.
- Explicit `npm run build`: exit **0**, **54,537 ms**, **77 static pages**. Only the build child received `NEXT_PUBLIC_APP_MODE=demo`, `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false`, `NEXT_TELEMETRY_DISABLED=1`, and an empty `SENTRY_AUTH_TOKEN`. Logs and machine-readable evidence are `changa-durable-ui-build.log`, `changa-durable-ui-build.stderr.log`, `changa-durable-ui-build.json` and `changa-durable-ui-verification.json` in this directory.

## Limits and handoff

- CAS requests preserve edits made while a save is in flight; each semantic snapshot uses its own opaque retry key. A sent request cannot be recalled after an account/task switch; stale continuations suppress subsequent mutations and UI effects.
- Task capacity remains bounded by the backend at 100. Histories are bounded; reacquisition conservatively rejects more than ten stored active-claim rows even if some leases have expired.
- The leaf supports only `lexicon_entry`, `phrase_translation` and `sentence_translation`. It adds no media, code-switching, public attribution or correction/resubmission controls. A receipt means submitted/received, not accepted, quality-passed or training-authorized.
- Broader C01 producers/review/admin/profile/media and release surfaces remain deferred. C02 correction/resubmission and C03/C04 integration are not claimed complete. The Changa home/activity/review journey and live Clerk/Convex behavior were not opened or exercised. Account deletion has no approved policy and remains aside; no deployment or deletion was performed.
- G3 remains for Sol’s independent review. This report does not mark the branch pilot-ready.
