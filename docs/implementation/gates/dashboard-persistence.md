# Gates: primary dashboard persistence

Scope: Wire the canonical dashboard to account-owned storage without editing the parallel session's HomeSearchScreen or layouts.

- [x] G1: Authenticated dashboard uses the account-bound backend/hooks; guest/preview paths avoid provider-only hooks, and no legacy shared history is loaded or imported.
      EVIDENCE: `src/app/dashboard/page.tsx` wraps the client route in the installed Next 16.4.5 documented `Suspense` boundary for `useSearchParams`. `AccountConversationWorkspace.tsx` mounts history hooks only under the configured non-demo Clerk + Convex provider and keys account state to `user.id`; guest routes render without account hooks. There are no `localConversationService` imports or calls, and no migration/deletion of legacy keys. `tests/dashboard-history.test.tsx` server-renders the guest route with `q`/`draft` and verifies no account-history hooks or legacy reads run. Checked in this correction pass; Sol integration review is still pending.

- [x] G2: Identity-keyed state, stable new-chat request IDs, queued saves, retry/error feedback, thread paging and stale-navigation protection are covered by meaningful tests.
      EVIDENCE: Save lanes retain stable request IDs and retry payloads, serialize accepted snapshots through same-account navigation, attach the learned conversation ID to later queued payloads, and publish feedback/navigation only for the active view. A separate cancellation generation isolates account replacement and suspend/resume; completions from an older generation cannot mutate resumed lane state. A failed intermediate snapshot stays non-actionable while a newer full snapshot is pending; only the latest failed payload can be retried, with duplicate/pending retries ignored. Selected threads page from 50 in 100-item requests up to 500 messages and mount the editor only after complete hydration. Editor keys use the explicit view token, so own-save URL adoption preserves the draft lane, typed input and local messages; explicit thread/New Chat navigation resets the canvas. Coordinator and jsdom DOM tests cover these invariants with mocked providers/persistence, not live journey evidence.

- [x] G3: Focused tests, lint and types pass; Sol reviews the final route/component diff. Remaining saved-list/profile/achievement readers are explicitly tracked.
  EVIDENCE: Sol reran 26 dashboard cases including faithful ReactDOM lifecycle coverage and all prior failures; latest 411-test suite, frontend types, scoped lint and explicit-demo 76-page build passed. No product legacy-history imports remain. Live multi-account verification is separate.

## Sol review: reopened 2026-11-10

Earlier leaf self-certified evidence below is historical and superseded by this correction pass's scoped checks above. Sol's independent integration verification is still pending.

- [x] D1: Save feedback and navigation wait until all queued snapshots for the active lane complete; regression checks intermediate saving state.
  EVIDENCE: dashboard-history: does not publish a partial save while a newer visible snapshot is still queued; passed in Sol's 26-case rerun.
- [x] D2: Account replacement invalidates queued old-account jobs before their persist callback; in-flight calls cannot be recalled.
  EVIDENCE: dashboard-history: queued replaced-account writes never invoke persist; passed in Sol's rerun.
- [x] D3: Selected history remains uneditable until full hydration; loading, unavailable, and caught-error states offer new-chat and available saved-session recovery.
  EVIDENCE: dashboard DOM and connected SSR: loading/unavailable owned history mounts no editor; complete hydration mounts it with saved messages.
- [x] D4: The editor receives a fully hydrated conversation captured once per explicit selection; reactive messages/metadata do not replace its initial prop identity.
  EVIDENCE: dashboard DOM: fresh same-ID reactive data during a pending save preserves initial message plus new local answer; faithful prop-reset stub retained.
- [x] D5: Coordinator lifecycle suspend/resume supports Strict Mode replay; queued work from the earlier generation cannot continue and the resumed coordinator accepts new saves.
  EVIDENCE: Actual StrictMode DOM save succeeds; coordinator replay tests also reject old-generation queued work and pending-count contamination.
- [x] D6: Own-save URL adoption retains the draft lane/editor; explicit thread selection and New Chat advance the view token and reset the canvas.
  EVIDENCE: dashboard DOM: own-save URL adoption preserves instance, typed input, local messages, clientRequestId and learned conversation ID.
- [x] D7: View-epoch changes suppress stale callbacks while already accepted same-account queued writes continue; account changes use a separate cancellation generation.
  EVIDENCE: dashboard-coordinator-review: same-account selection within the mounted workspace completes both snapshots without old-view onSaved callbacks.
- [x] D8: Success and failure completions check their captured cancellation generation before changing lane counters, IDs or retry state.
  EVIDENCE: dashboard-coordinator-review: old lifecycle completion cannot decrement resumed pending count; Saved waits for final deferred completion.
- [x] D9: The editor key is the explicit view token only; draft-query removal during own-save URL adoption does not remount the editor.
  EVIDENCE: dashboard DOM: removing initial draft URL on save retains the exact editor instance and typed input.
- [x] D10: Intermediate errors stay hidden while a newer full snapshot is pending; retry stores only the latest failed payload and rejects retries while writes are pending.
  EVIDENCE: dashboard-coordinator-review: latest failed snapshot only is retried; pending/duplicate retries ignored and intermediate failures remain saving.

CHECK: `npx vitest run tests/dashboard-coordinator-review.test.ts tests/dashboard-dom-review.test.tsx tests/dashboard-history.test.tsx tests/dashboard-integration-review.test.tsx`
RESULT: Exit 0, 4 files / 26 tests passed. The three coordinator regressions reproduced as failures before the correction. DOM tests use React `createRoot`/`act` in jsdom and cover selected-thread hydration, saved URL adoption, local input/message retention, reactive refresh during a pending save, explicit navigation, account change and Strict Mode replay.

## Correction passes

1. Implemented the queue, lifecycle, hydration, adoption, navigation, and recovery fixes in the assigned workspace/helper files.
2. Reviewed assigned diffs against D1-D6 and the untouched `HomeSearchScreen` prop-reset behavior; no edits were made to that component or other parallel-session paths.
3. Added regression coverage for Strict Mode replay, reactive-refresh stability, own-save lane/URL adoption, explicit navigation reset, queued conversation-ID propagation, and recovery controls; all focused checks passed.
4. Formatted the assigned changes and reran focused tests, changed-file lint, and TypeScript. Sol's final integration review remains pending.

## Sol second integration review: corrected locally, independent review pending

Original 14 dashboard cases and broader 330-test suite pass, but new tests/dashboard-coordinator-review.test.ts has three failing cases:

- D7: Navigation advances the view epoch and silently cancels same-account queued snapshots. Cancel account/lifecycle work independently of view feedback; user navigation must not discard the latest queued messages.
- D8: An old in-flight completion after suspend/resume decrements the resumed lane pending counter, allowing premature Saved while a newer job still runs.
- D9: Editor key includes draftQuery. Own-save URL replacement removes that parameter and remounts the editor, losing newly typed input despite retaining the view token.
- D10: A failed earlier snapshot publishes an actionable retry while a newer full snapshot is queued. Retrying stale language/title metadata after newer work can overwrite the newest state. Wait for the newest snapshot to settle and guard duplicate/stale retries.
- Review coverage: connected integration mocks omit actions.authenticated and thread.authenticated, so accountReady is always false. Set realistic ready values and verify successful connected editor mounting with actual React effects. Add DOM integration checks for own-save URL/draft preservation and stable hydration, rather than testing only helper return values.

Four bounded passes were completed: reproduce the three coordinator failures; implement the epoch/generation, pending/error and editor-key corrections; add connected-auth and real React DOM lifecycle regressions; rerun focused tests, scoped lint, types and formatting. D7-D10 are locally addressed and the focused suite passes. Sol's independent rerun/review is still required before G3 can close.

Sol integration verification 2026-11-10: Independently reran 26 dashboard cases, including all original failed regressions and actual ReactDOM/jsdom lifecycle tests. Strengthened the screen stub to reproduce the actual child's unconditional activeConversation identity reset, including same-ID reactive refreshes; tests still pass. Full suite now 411 tests across 38 files; frontend TypeScript and explicit-demo Next16.4.5 build pass (76 pages). Scoped dashboard lint passes. All remaining app/component legacy readers were separately removed and verified in history-consumers.md. This is local implementation approval, not a live two-account/two-device test. A provider operation already in flight cannot be recalled; route/account disposal cancels pending lifecycle work. Same-account selection within the mounted workspace finishes queued writes while hiding stale callbacks. R08 server-durable generation is still required; no public production-ready claim.
