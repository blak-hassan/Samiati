# Gates: conversation backend integration

Scope: Implement account-owned durable conversation APIs and regression checks; UI migration is a separate leaf and remains a launch blocker until completed.

- [x] G1: Real-handler tests verify auth and ownership for every operation, paging, idempotent create/append, update/delete and rejected invalid or oversized data.
  EVIDENCE: Sol expanded the candidate from 5 to 45 passing tests, covering all seven operations for anonymous/unresolved/guest and mismatched-account requests, account ownership and request IDs, page continuation/bounds, duplicate conflicts, limits and exact deletion. The actual public role validator is checked.

- [x] G2: Schema changes are additive, use existing conversations/messages tables, preserve sendMessage and avoid hand-written generated API modifications.
  EVIDENCE: Integrated only convex/chat.ts, additive conversation/message schema fields/indexes and the new test. Existing sendMessage and generated files untouched. Optional expectedClerkId assertion binds future query cache keys and queued writes to a sign-in. No migration or deployment executed.

- [x] G3: Sol reviews and integrates only the owned backend/schema/test diff, then reruns focused and combined verification with no regression in the foundation security paths.
  EVIDENCE: Full Vitest: 21 files / 250 tests passed. Frontend/test typecheck, strict convex/chat.ts typecheck, changed-file ESLint and production build (76 pages) all exited 0. Root reviewed ownership, idempotency, pagination, deletion and validator contracts. UI migration remains outstanding.
