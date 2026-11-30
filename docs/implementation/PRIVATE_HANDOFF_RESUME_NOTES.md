# Private handoff completion after interrupted leaf

Original authoritative contract: PRIVATE_HANDOFF_CONTRACT.md. On 10 November the requested Luna implementation stopped on a usage limit after partial edits. Those edits are preserved in the shared checkout. This is completion/correction work, not permission to reset or rewrite sibling work.

Root checkpoint on 11 November: chat-handoff, sign-in-handoff, Home lifecycle, dashboard DOM and UI workflow suites pass 39 tests; full frontend TypeScript passes. Existing passing tests are not full acceptance: report/gates and some boundaries are incomplete.

Finish the original contract and four passes, with particular attention to:

- Fallback state in DashboardContent is not account-keyed. fallbackHandoffDraft is currently passed into the anonymous Home branch and can survive an account switch in missing-provider mode. Reproduce this and prevent prior account text from entering guest/other-account state. Prefer waiting for a real ready account; do not consume in demo or render a permanent restoring spinner when no provider can become ready. Existing connected account/view-key behavior must survive.
- tests/sign-in-handoff.test.ts still asserts a raw question in a generated authentication URL. Replace it with the correct opaque path test and add rejection cases for legacy raw-text, external and encoded redirects. Extend ownership narrowly to ONLY the SIGN_IN/SIGN_UP handling in src/hooks/useNavigation.ts if needed for defense in depth: generated auth navigation must accept only the validated internal opaque return path, dropping prompt-bearing and external return paths. Preserve every unrelated route case and normal prefetch/push behavior.
- Check actual sign-in and sign-up components preserve that validated opaque return path using the installed Clerk props. Actual live Clerk behavior remains staging proof, not a mock claim.
- Verify Strict Mode, changed handoff IDs in the same mounted route, account A-to-B-to-A, logout, unmount, edited composer and blocked storage. Restored or legacy URL text is a draft only; no automatic generation.
- Utility checks should bound serialized input before parsing, reject stale/future/malformed records, and remove consumed data. The ten-minute TTL limits restoration eligibility; do not claim exact physical erasure at ten minutes in an inactive browser tab. Only one tab record, no localStorage fallback or prompt in storage keys/errors/URLs.

Own the paths in the original contract plus the narrowly scoped navigation cases and sign-in-handoff test described above. Do not edit wiki/service/backend/packages/schema/config/settings/legal/lifecycle inventory or unrelated route navigation. Root has accepted the wiki sibling; preserve it.

Complete actual behavioral tests (real React DOM for lifecycle cases), scoped lint/types/format and pertinent suites; write PRIVATE_HANDOFF_REPORT.md and canonical docs/implementation/gates/private-handoff.md. G3 remains pending independent root review. No secret files, browser/server/live provider, commit/push/deploy or actual data operations. If the requested model still has a usage cap, report that exact blocker rather than switching models/providers.
