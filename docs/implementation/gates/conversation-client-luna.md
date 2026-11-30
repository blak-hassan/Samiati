# Conversation client implementation gate

Scope: new typed conversation adapters, account-bound persistence, and reactive hooks. This record covers Luna's leaf only; integration/review remains with Sol.

- [x] G1: Adapters map conversation and message IDs, timestamps, roles, metadata, and per-message target language. Save validation runs before writes, chunks at 50 records and 100,000 characters, and uses stable request/message IDs for retries. Retry after partial failure and account switches during create/append are covered.
  CHECK: `npx --no-install vitest run tests/conversation-client.test.ts`
  EVIDENCE: exit 0; 1 test file, 12 tests passed (9 November 2026).

- [x] G2: `useConversationList` and `useConversationThread` use Convex reactive pagination/query APIs; their arguments include `expectedClerkId`, and unresolved, unauthenticated, or loading auth state uses Convex `skip`. Hooks expose loading, pagination status, and `loadMore`. `useConversationActions` forwards the expected Clerk ID on each mutation and checks auth identity before and after awaited requests. No browser storage or legacy import is used.
  EVIDENCE: reviewed `src/hooks/useConversationHistory.ts`; API signatures typecheck against installed Convex declarations. Hooks require the application's Convex provider with Clerk auth integration.

- [x] G3 implementation checks: changed-file ESLint and frontend TypeScript pass; only assigned source/test files were added by this leaf, plus this gate file. Sol integration review is pending.
  CHECK: `npx --no-install eslint src/lib/conversationRecords.ts src/hooks/useConversationHistory.ts tests/conversation-client.test.ts`
  EVIDENCE: exit 0, no warnings. `npx --no-install tsc --noEmit --pretty false` exited 0 (9 November 2026).

Known boundary: these adapters/hooks are not wired into active UI. They do not migrate browser history and do not demonstrate that shared legacy browser-history privacy exposure is fixed. Client history remains subject to authenticated server binding and mocked local checks until deployment/staging verification.
