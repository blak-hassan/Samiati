# C03B independent acceptance: review and moderation UI

Accepted locally by Sol on 17 November 2026 after corrections. The shared
workspace now serves both review routes using actual account, canonical language
and server role authority. C03A backend and C03B UI complete the local C03 review
branch; owner correction, broader C01/C04 integration and C06 remain open.

## Reproduced defects and corrections

Sol added 17 regressions to the actual screen/hook DOM suite and registered
bundle tests. Before the fixes, the two-file run had **40 tests: 23 passed and
17 failed** (`changa-review-ui-root-before.json`). The failures established:

- Independently refreshed queue and bundle snapshots could describe different
  IDs, revisions, rounds or moderation lanes. A stale moderator bundle could
  remain visible after a downgrade to peer. Bundle display and actions now
  require matching ID/revision/round/lane/language/viewer role.
- Verdict state outlived its item or round; forms now own the verdict under the
  same composite identity as comments, reasons and retry keys.
- After choosing a language, denied, empty and active views had no language
  chooser. All those states now allow another server-returned language.
- Textarea `maxLength` silently discarded pasted notes. Full notes remain in
  state, with a visible count/error and blocked submission above 1,000
  characters. Comment and required-reason checks also run before a mutation.
- A moderator's peer-vote acknowledgement could hide newly assigned moderation
  on the same source/version/round. Reviewed identities now include the review
  lane, so the moderator assignment remains actionable.
- A fallback selection after source removal could jump again on a reorder and
  discard the new item's notes. The chosen fallback is now anchored.
- The moderator projection rejected 9 or 10 issue codes although the accepted
  vote writer allows 10. The read bound now matches the writer at **10**; two
  registered positive tests use votes accepted by that writer.

Unmount cleanup invalidates pending completion tokens. Pending and uncertain
actions retain their captured bundle/item/payload/key; permission queries remain
active. Language switching intentionally discards the local attempt, disclosed
on the screen; an RPC already sent can still complete. Stable server keys and
source assertions remain the backend authority. Escalation has no server request
key and retains only state-idempotent backend semantics with a frozen local
retry payload. It cannot edit an existing escalation reason.

The older shallow workflow fixture was adapted to the hook-owned verdict, and
one moderator fixture was corrected to report its real viewer role. Behavioral
assertions were retained; the new regressions render the actual screen and hook
together rather than deriving lifecycle proof from that shallow fixture.

## Observed verification

- Focused screen/hook/client/projection/workflow run: **50/50**, four files.
- Full Vitest: **1,145/1,145**, 83 files, zero failures.
- Repository TypeScript and explicit strict `validation.ts` TypeScript pass.
- Global ESLint: **zero errors / 192 warnings**. Source format and scoped
  implementation/test format checks pass. Diff whitespace check passes.
- Fresh root demo build: **exit 0, 39.791 seconds**, completed
  **16:27:22 UTC / 19:27:22 Nairobi**. Build telemetry and source-map/release
  publication were disabled. Next's static-generation counter finished at
  **77 units**; the output contains **73 prerendered HTML files**. The app-path
  manifest has 81 entries and the prerender manifest 74 routes. These measure
  different things and must not all be described as page counts.
- A final independent read-only Sol review of the corrected lifecycle and
  projection found no additional concrete blocking finding in that scope.

Raw evidence: `changa-review-ui-root-focused.json`,
`changa-review-ui-root-full.json`, `changa-review-ui-root-checks.json`,
`changa-review-ui-root-verification.json`, and `changa-review-ui-root-build.json`
with its stdout/stderr logs. The candidate's original build/test report is
historical; these root results supersede it for acceptance.

## Bounds and remaining scope

Moderator evidence still rejects excess: 50 quality flags of at most 100
characters, 10 processing runs, 200 current decisions and votes, at most 20
escalation reasons, 10 issue codes per vote of at most 100 characters, and
1,000-character comments/reasons. It exposes no actor identities, grants,
processing bodies/errors, storage references or raw source documents. Stored
processor completion is status evidence, not a quality clearance.

Demo/disconnected paths remain outside protected hooks. Real Clerk/Convex
delivery, product accessibility on devices, operator grants, route activation
and live contribution journeys are unverified. All selected beta/default-off
controls remain in place. No live services, real user data, deployment,
deletion, dependency changes, commit or push occurred.

Next: `CHANGA_CORRECTION_BACKEND_CONTRACT.md` defines a private correction draft
and immutable successor submission. Its consent and review evidence cannot be
silently inherited from the predecessor. Contributor correction UI follows
backend acceptance; C04 activity/metrics/campaign administration follows it.
