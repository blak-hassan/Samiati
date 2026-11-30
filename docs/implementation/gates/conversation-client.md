# Gates: conversation client adapter

Scope: Typed record adapters, account-bound async persistence and reactive hooks. Existing UI/routes remain untouched until a separate integration leaf.

- [x] G1: Tests verify stable message IDs/dates/languages, roles/bounds, retry/chunk behavior and stale-account rejection around asynchronous requests.
  CHECK: npx --no-install vitest run tests/conversation-client.test.ts
  EVIDENCE: Sol ran 23 passing tests across conversation-client.test.ts and conversation-hooks.test.tsx, including actual hook argument/cache gating, unavailable conversations, auth loss, mutation/save binding and selected-language metadata. Full suite passed 273 tests after integration.

- [x] G2: Hook query/mutation arguments include expectedClerkId, skip unresolved/unauthenticated accounts and avoid browser storage; loading/pagination states are explicit.
  EVIDENCE: Sol added suppression of cached data while auth is unavailable, deferred message querying until metadata confirms ownership, unavailable state, auth-ref cleanup on unmount and validated save access through the hook. Hooks do not read/write browser storage. Route identity remounting and migration remain next work.

- [x] G3: Changed files pass lint/typechecks and Sol review; existing UI/backend/dependency files are untouched.
  EVIDENCE: Changed-file ESLint and frontend TypeScript passed; new files formatted. Sol reviewed and strengthened the original adapter/hooks; no existing UI/backend files changed by this leaf. Dependency files were integrated separately under their own gate. Build with updated dependencies passed. See CLIENT_ADAPTER_REPORT.md for runtime verification limits.
