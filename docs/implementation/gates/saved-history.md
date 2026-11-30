# Gates: durable saved-history list

Scope: Canonical saved-conversation route and compatible list UI, using account-owned metadata/mutations and preserving the other session's files.

- [x] G1: Real account-keyed route uses conversation hooks, skips guest/preview/provider-unavailable cases and performs no legacy storage reads/imports.
  EVIDENCE: `src/app/dashboard/saved-conversations/page.tsx` gates provider hooks behind Clerk loading/sign-in and demo-mode checks; the connected subtree and its error boundary are keyed by Clerk user ID. It passes that ID to both history hooks. `rg -n "localStorage|localConversationService|saveAll" src/app/dashboard/saved-conversations/page.tsx` returned no matches. `tests/saved-history.test.tsx` verifies demo and signed-out branches skip history hooks and that the signed-in Clerk ID is used.

- [x] G2: Pin/rename/delete and paging use account-bound server actions with visible pending/error feedback; loaded counts/search/previews do not pretend metadata is a full transcript.
  EVIDENCE: Route callbacks invoke only `actions.rename`, `actions.pin`, and `actions.delete` for the requested conversation ID; no list snapshot is persisted or diffed. `onLoadMore` requests 100 and the screen shows only `loadedCount`, `hasMore`, and loading-more state. Metadata mode searches title/language/category only and displays “Open to read saved messages” when `messageCount > 0`. The mocked suite covers target IDs, paging, metadata copy, pending lifecycle, and safe failure feedback.

- [x] G3: Meaningful mocked route/action tests, scoped lint and typechecks pass; Sol reviews compatibility with remaining screen callers.
  EVIDENCE: Sol reviewed caller compatibility and auth readiness; 6 focused tests, scoped lint and frontend TypeScript passed. Latest 411-test suite and demo build pass; browser auth remains unverified.

Sol verification 2026-11-10: Reviewed explicit operations and legacy optional prop compatibility; added an authentication-readiness guard and regression. Reran the focused suite (6/6), changed-file ESLint (exit 0), and full TypeScript with incremental disabled (exit 0). The earlier five-test result is historical. Browser interaction and deployed auth remain unverified.
