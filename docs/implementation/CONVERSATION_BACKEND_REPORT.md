# Conversation backend integration

Date: 9 November 2026. Luna implemented the isolated candidate; Sol reviewed, strengthened and integrated it locally. Nothing was committed or deployed.

Existing `convex/chat.ts` now exposes account-owned list/get/messages/create/append/update/delete handlers. Ownership derives from the resolved Convex account ID. Existing `sendMessage` is unchanged. Optional fields/indexes extend the conversations/messages tables without migrating legacy browser data or ambiguous owner strings.

Every new API accepts optional `expectedClerkId`. Clients must include their Clerk account ID on every query/mutation, producing separate cache keys and rejecting queued work authenticated as another account. This is an assertion, never an owner selector.

Limits: 1-100 records/page, 50 messages/append, 10,000 characters/message, 100,000 characters/append and 500 messages/conversation. Identical retries are idempotent; conflicting message IDs fail before inserts. Server maintains counts/last activity. Deletion removes owned messages/metadata or refuses oversized legacy conversations without orphaning records.

Sol expanded five broad tests to 45 cases, including every handler's auth/account binding, account-specific request IDs, page continuation, duplicate conflicts and limits. An invalid-role test that failed incidentally on an existing message ID was replaced with inspection of the actual exported Convex validator.

Observed: full Vitest 21 files / 250 tests passed; frontend/test and strict affected-backend TypeScript exited 0; changed-file ESLint exited 0; production build exited 0 with 76 pages. Tests use mocked auth/database contexts. Live deployment, concurrency and platform resource behavior remain staging checks.

Active UI/history/profile/achievements still read browser storage. Backend readiness does not fix those paths until client integration removes shared legacy reads. No automatic legacy migration is allowed. User-supplied transcripts are not attestation of model generation. Invitation/storage quotas, AI request accounting and universal lifecycle cleanup remain separate work; oversized legacy deletion requires a support-assisted path.
