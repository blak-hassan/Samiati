# Managed generation UI report

## Implementation

- Added a validated client adapter for capability and request projections, including checks that a `start` response matches its original request key, language, question, and any supplied conversation ID.
- Added an account-only managed-generation hook. It skips protected queries while demo, unauthenticated, auth-loading, or without configured Convex; binds reads and starts to the current Clerk ID; scopes local state and delayed completions to the account and explicit view; recovers reopened work through the owned latest-request query; and never creates a replacement request during recovery.
- Replayed transport uses the original request ID and identical payload. When a start result cannot be confirmed, the UI asks the user to check history before allowing a new deliberate request.
- Migrated HomeSearchScreen off `api.sunflower.search`, ASR, and TTS actions. It renders the backend's deterministic message IDs and terminal state, never calls the manual save callback for a managed pair, and shows failure/unknown states without an assistant message. Composer text is independent of generation state.
- Connected the account workspace to server-configured text languages and generation state. A first server conversation ID is adopted without changing the explicit editor view key. Complete server snapshots are merged by message ID so completed turns remain visible through later turns and reactive updates.
- Kept Wikipedia and Wikimedia Commons content as optional related reading through the existing bounded, cancelable `sunflowerService` helper. It is never sent as generation grounding. Voice remains unavailable on this path. Language controls show a truthful unavailable state when capabilities are missing or empty and only allow configured choices.

## Verification

- Managed client and hook gate: 2 files, 12 tests passed.
- Managed UI lifecycle gate: 4 files, 29 tests passed.
- Full test suite: 51 files, 545 tests passed.
- `npx tsc --noEmit --pretty false`: passed.
- Assigned-file ESLint: passed with no diagnostics. Repository ESLint: 0 errors, 194 warnings.
- Assigned-file Prettier check: passed. `git diff --check` reported no whitespace errors.
- Actual React DOM/jsdom tests cover Strict Mode, account/view stale completions, auth/demo query skipping, stable retries, pending/success/reopen/unknown states, language forwarding, persisted message IDs, two turns, URL draft adoption, and related-content cancellation.

## Limits

All identity and Convex transports in tests are controlled mocks. No live account, provider, browser, deployment, or billing behavior was exercised or is claimed. Capability configuration is not proof of provider readiness or language quality, and this UI does not establish a hard billing cap.

The checked-in Convex generated type declaration does not yet list the new generation module. This leaf uses Convex's dynamic function references for the managed endpoints and validates their returned DTOs locally; generated files were outside this leaf's ownership.

The working tree contains other parallel implementation changes. The UI gate is complete locally; final Sol review and integration acceptance remain pending.

## Sol independent review

Reproduced and fixed loss of a completed turn when the next request projection arrived before the paginated history subscription. The composer now retains server-owned completed messages during the next explicit submit event; view/account keys still control lifetime. It merges these with authoritative snapshots and the current request by ID, without saving the pair again. The actual React DOM regression failed before correction. Root rerun passed 37 tests across six client/UI/dashboard/search suites, and scoped UI lint passed. The obsolete independent-question copy now accurately describes recent chat context. Full-source integration is recorded separately in `gates/text-beta-integration.md`; external limitations above remain.
