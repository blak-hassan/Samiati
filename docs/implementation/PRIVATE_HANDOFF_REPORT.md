# Private guest draft handoff completion

## Implementation

- Guest sign-in captures a trimmed draft into the existing single `sessionStorage` record and navigates with only `/dashboard?handoff_id=<UUID>`. Records are bounded to 5,000 JavaScript characters, validated before exposure, consumed once, and rejected when malformed, stale, future-dated, oversized, or token-mismatched. Serialized input is length-bounded before JSON parsing, including JSON escape expansion.
- Storage failures keep the text in the composer, show the copy-before-sign-in message, and do not navigate. No prompt fallback was added to persistent storage, diagnostics, auth URLs, or storage keys.
- Dashboard restoration waits for a loaded account (and protected account hooks where available), removes the token from the URL, and scopes the fallback value to the account and editor view. Logout/account changes and view changes cannot pass the prior draft into another editor. Demo mode drops the token without consuming storage and does not remain on a restoring screen.
- A changed handoff on a mounted editor updates an untouched initial draft while preserving a user's edits. Legacy `q`/`draft` and handoff hydration remain drafts; sending still requires an explicit action.
- Sign-in and sign-up navigation validate return paths before pushing. Only the dashboard path with exactly one valid opaque handoff ID survives; raw prompt paths, external paths, encoded paths, and extra query parameters fall back to `/dashboard`.

## Four implementation passes

1. Read the contract, resume notes, canonical gate, repository instructions, installed Next `useSearchParams` guidance, and installed Clerk redirect prop declarations before editing.
2. Audited utility, auth navigation, dashboard fallback, and connected editor behavior for text leaks, token replay, parser bounds, account isolation, and completion semantics; fixed the identified boundaries.
3. Added controlled-storage utility coverage, real React DOM account/view/token lifecycle cases, same-view draft update/edit preservation, opaque auth route assertions, and storage-blocked/no-auto-send coverage.
4. Re-ran relevant suites and scoped static checks; recorded G1/G2 evidence below. G3 remains for independent Sol review and staging evidence.

## Verification

- Relevant Vitest suites: 7 files, 67 tests passed (`chat-handoff`, `sign-in-handoff`, Home lifecycle, dashboard DOM lifecycle, dashboard history, UI workflow handlers, dashboard integration review).
- `npx tsc --noEmit`: passed.
- Scoped ESLint: passed with no warnings on the final owned source and test paths.
- Scoped Prettier check: passed on the final owned source, tests, report, and gate paths.
- Installed Clerk declarations for the pinned package expose `forceRedirectUrl`, `signUpUrl`, and `signInUrl`; the auth routes use the supported props and validate the value they pass. The installed Next guidance requires a Suspense boundary around client `useSearchParams` usage; both auth routes already provide one.

## Limits and remaining evidence

- G3 stays open for independent Sol review and an actual live Clerk sign-in/sign-up staging check.
- The ten-minute TTL controls whether a record can be restored. It cannot guarantee physical deletion at minute ten while a browser tab is inactive; removal occurs when the handoff is handled. This design does not control inbound caller-provided URLs already logged by a host, or copies made outside this app.
- No live provider, browser/server, secrets, external data, commit, push, or deployment was used.

## Changed paths

- `src/lib/chatHandoff.ts`
- `src/components/chat/history.ts`
- `src/hooks/useNavigation.ts` (only SIGN_IN/SIGN_UP handling)
- `src/components/chat/AccountConversationWorkspace.tsx`
- `src/components/screens/HomeSearchScreen.tsx`
- `src/app/sign-in/[[...sign-in]]/page.tsx`
- `src/app/sign-up/[[...sign-up]]/page.tsx`
- `tests/chat-handoff.test.ts`
- `tests/sign-in-handoff.test.ts`
- `tests/dashboard-dom-review.test.tsx`
- `tests/home-screen-lifecycle.test.tsx`
- `docs/implementation/PRIVATE_HANDOFF_REPORT.md`
- `docs/implementation/gates/private-handoff.md`

## Sol independent acceptance, 11 November

Root reproduced and fixed a malformed-URL lifecycle case: duplicated handoff parameters produced null, matching the initial token ref and preventing cleanup forever. The refs now use a distinct unhandled sentinel. Actual DOM tests cover both a configured account workspace and a missing-provider fallback; neither is left blank or restoring indefinitely. Seven pertinent suites now pass 69 tests. Full integration passes 601 tests across 55 files, frontend TypeScript, scoped lint and source formatting; a fresh explicit demo build generated 76 pages with telemetry/publication disabled. A compatibility-argument unused warning was corrected. The local gate is accepted; real Clerk sign-in/sign-up and other external release evidence remain open.
