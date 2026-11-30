# C02E independent acceptance: correction journey and private activity

Accepted locally by Sol on 18 November 2026. This completes the local C02
contribution/correction branch alongside the previously accepted task/draft and
C02C/C02D backend work. C03 review is also locally complete. Wider C01 admission,
C04 metrics/campaign/admin/fixtures and C06 final journey remain open. No beta
route, service, deployment, account erasure or retention policy was enabled.

## Review and corrections

The original UI candidate passed 1,195 tests but left known gaps. Root rendered
the actual editor/hook/activity and reproduced **13/13 failures** for collection/
optional consent, invalidated autosave-to-submit, mutable uncertain intent,
readiness failures, receipt recovery, raw errors and activity boundaries.
The expanded baseline had 1,195 passing / 13 failing cases; only the new root
file failed. Root added source-alias resolution to the existing Vitest config,
preserving test include/exclude rules so real presentation could be exercised.

Luna repaired editor and activity in separate disjoint lanes. Root reviewed both
and strengthened activity proof to check a pagination instance's owner at mount
across A–B–A, and to inject a later-page failure after the actual Load more click.
Readable status labels retain both withdrawal and replacement facts.

Final editor integration review then reproduced **five additional failures**:
13 prior root cases passed while auth/readiness interruption reopened an
unconfirmed save, changed readiness coordinates did not stop a queued submit,
and readiness changes suppressed withdrawal acknowledgement/error feedback.
Root fixed these directly:

- Pending saves become frozen uncertain attempts when invalidated. Retry retains
  the original CAS version/key/full text and reconciles acknowledgement before
  reopening the editor.
- The complete readiness frame participates in operation scope; queued submit
  checks latest matching coordinates before sending. Entry/completion guards
  validate mounted account/view/auth plus operation tokens.
- Owner withdrawal is independent of readiness changes. Its acknowledgement or
  uncertain outcome remains visible without claiming an unacknowledged request
  left the contribution unchanged.
- Readiness publishes through a layout effect and clears on loader unmount;
  owner state and withdrawal stay mounted during readiness failure.
- A further auth regression hides an existing receipt while Convex authentication
  is unavailable, while an acknowledged receipt still survives missing owner
  query data. Canonical status and absent feedback are stated plainly.

The final root suite has **19 cases**: the original 13, five reproduced
integration cases and the added receipt/auth case. Two independent read-only
reviews identified the integration defects; the final review of root fixes found
no further blocker and independently passed 36 client/root cases.

## Observed verification

- Correction editor/hook/route/activity focused matrix: **56 passed**, five files,
  with no sibling cases skipped in the combined run.
- Final full suite: **1,244/1,244**, 91 files, process exit 0.
- Repository TypeScript, global ESLint (**zero errors / 192 warnings**), source
  formatting and scoped UI/test/config formatting pass. Whitespace check passes.
- Fresh root publication-disabled demo build: **exit 0 in 38.582 seconds**,
  completed **18 November 02:55:58 UTC / 05:55:58 Nairobi**. Next's counter reached
  **77 static-generation units**; the built app has **73 HTML files**. App-path
  manifest entries: 81; prerender manifest routes: 74. Those are different
  denominators and are not all page counts. Telemetry and release/source-map
  publication were disabled in the child process only.

Raw proof: `changa-correction-ui-root-before.json`,
`changa-correction-ui-root-baseline-full.json`,
`changa-correction-ui-root-integration-before.json`,
`changa-correction-ui-root-focused.json`, `changa-correction-ui-root-full.json`,
`changa-correction-ui-root-full-result.json`, `changa-correction-ui-root-checks.json`,
`changa-correction-ui-root-build.json` and
`changa-correction-ui-root-verification.json`, with prefixed logs. Earlier
candidate/leaf reports are historical; this is the combined acceptance.

## Delivered behavior and limits

Correction URLs contain only IDs and dispatch before ordinary task hooks.
Account-keyed private views use actual Clerk assertions and matching owner/
readiness snapshots. Full target/context/gloss/part-of-speech text is preserved
with visible limits and no paste truncation. Collection and required/optional
training/research consent start unchecked and reset for changed definitions or
version round trips. Exact uncertain retries retain timestamp, version and key.
Acknowledgement means a received correction, not acceptance or training rights.

Private activity pages beyond 100 records, reports loaded-row counts and has
local first/later-page recovery. Demo/disconnected/auth-loading paths stay
outside protected query mounts. Owner reading and lineage withdrawal remain
available with new intake/readiness closed. Canonical state, replacement links,
stale-source recovery and withdrawal outcomes are explicit.

Proof uses React DOM, provider/transport mocks and separate registered backend
tests. It does not establish real Clerk delivery, hosted Convex transactions/
cursors/schedulers, device accessibility or a live journey. Already-sent RPCs
cannot be recalled. Retained private operation receipts have no approved erasure
schedule. Default-off media/release/paid/social controls and the other session's
preview remain unchanged. No real data, services, install, commit, push,
deletion or deployment occurred.

Next: C04 private authoritative metrics and retirement of caller-forged cached
statistics, then campaign/admin/fixture and remaining consumer integration.
