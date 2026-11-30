# Changa correction editor repair report

## Delivered

- Added explicit, initially unchecked collection consent. Training and research are independently opt-in, including policy-required scopes. Consent state resets for definition edits and policy version round trips.
- Reworked editor operations around captured snapshots and lifecycle tokens. Save retries retain the exact parent, source assertions, CAS version, key, and text; submit retries retain the exact key, version, policy version, consent choices, and timestamp. Queued autosave-to-submit work stops when auth, source, account, or view validity changes.
- Kept form fields and displayed choices frozen during uncertain operations. An uncertain save can be retried exactly after readiness disappears; an uncertain submit remains tied to its captured request and receipt frame.
- Matched owner-read and write-context snapshots before writes, blocked stale drafts and source changes, and retained idle text in explicit recovery. Readiness errors now have an isolated boundary; owner-read errors have safe retry recovery. Both preserve safe withdrawal access.
- Added truthful canonical status, retained only acknowledged receipts, and surfaced safe withdrawal success/failure feedback.
- Verified that the correction route dispatches before ordinary task queries and rejects empty, array, and simultaneous selection parameters. The existing route already met that behavior, so its source did not need a rewrite.

## Changed files

- `src/hooks/useChangaCorrection.ts`
- `src/components/changa/CorrectionContributionScreen.tsx`
- `tests/changa-correction-client.test.tsx`
- `tests/changa-correction-ui.test.tsx`
- `tests/changa-correction-editor-lifecycle.test.tsx` (new)
- `docs/implementation/CHANGA_CORRECTION_EDITOR_REPAIR_REPORT.md` (new)
- `docs/implementation/changa-correction-editor-repair-proof.txt` (new)
- `docs/implementation/gates/changa-correction-editor-repair.md`

`src/app/dashboard/add-contribution/page.tsx` was within the lane and was verified by the route DOM matrix; it did not require an implementation change. Root-owned tests/config and activity-owned files were left untouched.

## Observed proof

The selected real DOM suites passed **39 tests across 4 files**; 3 sibling activity regressions were skipped by the test-name filter. All 10 root editor acceptance regressions passed. Repository `tsc`, owned ESLint, Prettier check, and scoped `git diff --check` passed. Exact commands and matrix coverage are recorded in [the scoped proof](changa-correction-editor-repair-proof.txt).

The proof uses the actual screen, hook, and route with auth/query/mutation providers mocked. It does not claim a live account journey. The full repository suite and fresh publication-disabled demo build remain for root integration after the activity leaf settles. G3 remains for Sol's independent acceptance and the combined gate.
