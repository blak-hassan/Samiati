# C02E correction pass: finish the incomplete UI

Sol owns acceptance; Luna implements this correction pass. The original
`CHANGA_CORRECTION_UI_CONTRACT.md` remains the full specification. Canonical
gate: `docs/implementation/gates/changa-correction-ui.md`. Its G1/G2 remain open;
the candidate's passing 1,195 tests and demo build do not close the known gaps.
No backend interface blocker was found.

## Executable baseline

Root added `tests/changa-correction-ui-root.test.tsx`, rendering the real screen,
real hook and real activity/presentation components. Provider/transport only is
mocked. All **13 cases fail** on the candidate, recorded in
`changa-correction-ui-root-before.json`. Preserve these behavioral assertions;
do not bypass them by mocking the hook, disabling tests or weakening outcomes.
Routine harness adjustment for improved accessible labels is allowed only while
retaining the intended behavior and direct integration.

Root added the `@` source alias to the existing `vitest.config.mts` resolver so
actual activity components can load. Its existing test include/exclude semantics
are preserved. The test config and root regression file are root-owned; leave
their behavior and resolver intact. Do not add a second config or product alias
rewrite to work around tests. Candidate test fixtures that assume automatic
consent must be corrected to explicit consent, while retaining their meaningful
assertions.

## Required repairs

1. **Collection consent must be explicit.** Add an initially unchecked collection
   choice. Submit cannot infer `isGranted:true` from clicking submit. Policy-
   required training/research also start unchecked and must be explicitly
   accepted; do not coerce them with `choice || required.includes(scope)` or
   pre-check/disable a choice. Optional choices must work. The functional
   `setConsent` updater currently copies a stale runtime signature over the
   current signature, so training cannot be selected. Use the current effective
   reset consent as its base, never hidden choices from an earlier policy.
   Reset every choice for changed definitions and version round trips.
2. **Invalidate queued continuations, not just final state updates.** `submit()`
   currently awaits autosave and then captures a new generation without checking
   whether the original view/auth/source/policy still exists. Unmount or lose
   Convex auth while save is pending, acknowledge save, and an old submit RPC is
   still sent. Capture the operation's epoch/snapshot before the first await;
   validate it before every subsequent side effect. A discarded save completion
   must abort the chained submit rather than return an old version.
3. **Use real lifecycle epochs and operation tokens.** Account/requested-ID
   equality and a `mounted` boolean do not cover auth loss, source A–B–A or
   Strict Mode cleanup/replay. Invalidate old queued work and state completions;
   stale `finally` cannot unlock or clear busy state for a later operation.
   Check active auth/view/source validity at command entry too. Source/round
   changes while idle retain input in explicit blocked recovery. A pending
   submit may legitimately advance its own source before acknowledgement: freeze
   its captured frame without dropping a later acknowledged receipt.
4. **Freeze uncertain intent.** On submit timeout, the candidate re-enables text
   and consent. Text edits clear the retry object while the UI still says
   “Retry submission,” creating a new save/key after a possible commit. Consent
   edits instead change the visible choices while the old payload is retried.
   Freeze controls and retain the complete original arguments (including save
   expected version, all optional text, consent timestamp and key), or implement
   an equally strong explicitly tested immutable-attempt design. Do not silently
   switch semantics under a retry control. Uncertain save needs the same
   truthful captured-intent/reload recovery. Never show raw RPC/provider bodies.
5. **Isolate readiness failures.** The readiness `useQuery` currently lives in
   the same throwing render as owner state. An outage discards local notes and
   withdrawal. Put readiness behind its own controlled boundary/loader so owner
   text, local editor state and lineage withdrawal stay mounted. Fail writes
   closed and clear stale readiness synchronously across query failure,
   revocation, auth change and boundary cleanup/replay. No backend fallback or
   broad exception swallowing. Owner-read errors have separate controlled
   recovery and no raw runtime text.
6. **Preserve acknowledgements and explain canonical status.** The screen checks
   absent `read` before its receipt, hiding an acknowledged successor when the
   read disappears. Keep the captured submit frame/receipt independent of that
   subscription. A refreshed ancestor resolving to `submitted`, `in_validation`,
   validated/rejected/withdrawn or another canonical state needs a truthful status
   view; it must not always look like an editable needs-fix draft. No fabricated
   missing feedback. Withdrawal failure/success also needs visible safe feedback;
   swallowing its rejected Promise is not recovery.
7. **Finish private activity boundaries.** Demo plus configured URL currently
   enters Clerk/Convex hooks even though demo providers may be absent. Guard demo
   before protected hooks. Add account-keyed local first/later-page error/retry
   recovery. Preserve actual server `withdrawn` status alongside replacement
   links instead of masking it as “Replaced.” The backend uses withdrawn status
   for replaced predecessors too; showing both facts is truthful. Link to safe
   successors when present, not only an unreachable `status === 'superseded'`
   branch. Page beyond 100 records and clear pagination/private content on account
   changes; no legacy cached metrics or arbitrary totals.

## Missing integration matrix

In addition to all 13 root regressions, finish the original contract's real DOM
matrix. The current two test files have only seven cases and no actual route or
activity tests. Add cases for:

- Actual add-contribution route: correction dispatch before normal task queries,
  ambiguous/array/empty/simultaneous params, configured demo/disconnected/auth
  loading/guest, account/view keys and ancestor canonical IDs.
- Matching read/context snapshots; stale draft version/round; own reactive
  successor/removal before ack; receipt refresh; no success from query movement.
- Same-version policy definition change, P1–P2–P1 reset, required/optional choices,
  no resurrected hidden choices, exact uncertain retries with original timestamp.
- Account A–B–A, source/round A–B–A, auth loss, Strict Mode and unmount during
  save, autosave-submit and submit; old completion/error/finally suppression.
- Double clicks, retained full metadata, latest saved snapshot, CAS conflict,
  oversized paste without truncation, pending/uncertain setter guards and
  readiness errors/revocation with owner withdrawal still usable.
- Activity with 100 then 101+ rows, actual load-more handler and account-key reset,
  loaded-only counts, correct action URLs, loading/empty and first/later-page
  failure recovery. Mock transport primitives, not the whole correction hook.

## Scope and handback

### Parallel ownership for the completion pass

Sol splits the work at the existing editor/activity boundary to avoid another
oversized handoff. Both leaves are shared-checkout work and must preserve each
other's files:

- **Editor leaf:** owns `useChangaCorrection.ts`,
  `CorrectionContributionScreen.tsx`, add-contribution route, existing correction
  client/UI tests and NEW editor/route lifecycle tests; owns
  `CHANGA_CORRECTION_EDITOR_REPAIR_REPORT.md` and
  `gates/changa-correction-editor-repair.md`. Typed API references are read-only
  unless Sol identifies a concrete type-only interface need. It must make all
  10 `root correction UI acceptance regressions` pass and finish the missing
  editor/route/auth/consent/lifecycle matrix. Activity is read-only.
- **Activity leaf:** owns `MyChangaActivity.tsx`, NEW
  `tests/changa-correction-activity.test.tsx` and optional activity-only test
  helpers, `CHANGA_CORRECTION_ACTIVITY_REPAIR_REPORT.md` and
  `gates/changa-correction-activity-repair.md`. It must make all three
  `root private activity acceptance regressions` pass and finish route-link,
  paging/loading/error/account/demo proof. Editor/hook/route/helpers are read-only.
- Root owns `tests/changa-correction-ui-root.test.tsx`, `vitest.config.mts`, this
  contract, the original combined UI report/gate, all parent/current artifacts
  and final integration. Neither child edits those files. Narrow own-fixture
  changes are allowed; root behavioral assertions remain intact.

Each child runs scoped tests/types/lint/format/whitespace and records sibling
failures honestly without editing them. Do not run a full suite or build while
the sibling is changing source. Root runs those after both leaves settle.
Children may mark only their own G1/G2 with evidence; all G3 and the combined UI
gate stay for Sol. A leaf is complete only when its scoped contract is met.

Use the original allowed UI/helper/test/report paths, plus the new tests needed
for this matrix. Root regressions, test config, all backend/schema/generated/
dependency/config/beta/preview and normal task editor/hook are read-only. No
services, installs, browser/server/preview, real data/secrets, erasure, commit,
push or deployment. The last accepted checkpoint remains C02D (1,188 tests);
the failing new tests are intentionally unaccepted C02E work.

Implement and re-read all scoped flows; hunt defects; finish proof/polish. Each
child runs its root/new/existing scoped DOM tests, types and owned lint/format/
whitespace. Root then runs the combined full suite and a fresh publication-disabled
demo build after both children settle. The full suite must exit
zero without unhandled errors. Keep exact generation/HTML counts separate and
use prefixed evidence. Do not overwrite root current artifacts. Mark only the
assigned leaf's G1/G2 when its full scope and observed proof are met; G3 and the
combined gate belong to Sol. Do
not end with known scoped gaps when the accepted backend supports the work.
