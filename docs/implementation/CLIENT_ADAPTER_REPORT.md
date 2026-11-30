# Conversation client review

9 November 2026. Luna implemented new record adapters, account-bound persistence and Convex hooks; Sol reviewed and strengthened them. Existing UI/routes were not changed by this leaf.

The writer validates the complete transcript before I/O, preserves message IDs/timestamps/languages, chunks within backend limits and retries using the same create/message keys. Every request includes expectedClerkId; account changes are checked around awaits. Selected conversation language is persisted without relabeling old turns. The hook exposes save plus account-bound metadata actions.

Sol added tests of the actual hooks, not only their pure helper: separate account query keys, skipped unauthenticated queries, hiding cached data after auth loss, and waiting for owned metadata before requesting messages. Missing/foreign records expose an unavailable state. Auth references are invalidated on unmount. Date presentation matches existing cards and unknown categories are not blindly cast.

Verification: 23 client/hook cases passed; changed-file lint and TypeScript passed; combined suite 273 passed, and updated-dependency production build passed. New files are formatted. Hook tests use server rendering with mocked Convex functions, not a live browser session or full effect lifecycle simulation.

Still required: an identity-keyed route workspace, queued saves with visible success/failure/retry, complete active-thread pagination, durable saved-list operations, and retirement of all shared localStorage readers (including profile/achievements/fallback routes). Active UI storage privacy is not fixed until those are integrated. No browser storage was migrated or deleted; no remote backend was deployed.
