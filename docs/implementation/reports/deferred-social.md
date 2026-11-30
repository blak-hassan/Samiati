# Deferred social backend boundary implementation report

## Scope and measured inventory

This leaf covers only the public registered exports in the contract-assigned Convex modules: posts, comments, communities, reposts, bookmarks, DMs, presence, Discover feed, legacy contributions, generic file upload, the specified follow/follower handlers, and notification creation.

The executable manifest in `tests/deferred-social-boundaries.test.ts` is checked against the registered runtime exports in every assigned module. At implementation time it measures **68 registered exports: 46 closed and 22 retained**. The test fails if a registered export is missing, added without classification, or changes its disposition count.

Closed exports (46):

- `posts/queries`: `feed`, `get`; `posts/mutations`: `create`, `like`, `editPost`.
- `comments/queries`: `list`; `comments/mutations`: `add`, `vote`.
- `communities/queries`: `list`, `get`; `communities/mutations`: `create`, `join`.
- `reposts/queries`: `hasReposted`, `getUserReposts`; `reposts/mutations`: `repost`, `toggleRepost`.
- `bookmarks/queries`: `isBookmarked`, `getUserBookmarks`; `bookmarks/mutations`: `bookmark`, `toggleBookmark`.
- `dms/queries`: `listConversations`, `listMessages`, `getTypingStatus`; `dms/mutations`: `send`.
- `presence/queries`: `getOnlineStatus`, `getUserPresence`; `presence/mutations`: `heartbeat`, `setTyping`.
- `discover/feed`: `getFeed`, `getCluster`, `getTrending`, `getCategoryCounts`, `trackEngagement`, `saveTopic`, `dismissTopic`, `getSavedTopics`.
- `contributions/queries`: `getUserContributions`, `getContribution`, `getPending`; `contributions/mutations`: `submit`, `moderate`.
- `files`: `generateUploadUrl`.
- `users/queries`: `getFollowers`, `getFollowing`; `users/mutations`: `follow`.
- `notifications/mutations`: `create`.

Retained exports (22), each checked in the manifest with its reason:

- Owner/moderator removal: `posts/mutations.deletePost`, `comments/mutations.deleteComment`.
- Self-only relationship/community cleanup: `communities/mutations.leave`, `reposts/mutations.unrepost`, `bookmarks/mutations.unbookmark`, `users/mutations.unfollow`.
- Participant presence/DM safety: `presence/mutations.goOffline`, `dms/mutations.markRead`.
- Notification safety: `notifications/mutations.markAsRead`, `markAllAsRead`, `deleteNotification`.
- Core profile and account operations: `users/queries.getProfile`, `getAccountSettings`; `users/mutations.updateProfile`, `store`, `storeGuestUser`, `updatePrivacy`, `updateNotificationPreferences`, `completeOnboarding`, `backfillJoinedAt`, `exportUserData`, `deleteAccount`.

The exemptions above were inspected in their existing handlers. They retain their existing identity, ownership, participant, role, or bounded-account-boundary checks. No interface reference was renamed. Root review subsequently tightened the retained public-profile projection as recorded below.

## Boundary behavior

All 46 closed handlers call the shared `requireBetaSurface` helper as the first handler statement with a fixed `social`, `discover`, or `changa` surface. The helper delegates to root-owned `config/betaScope.ts`, has no environment switch, and throws while each listed surface remains deferred. The boundary suite runs each actual registered handler with a context that throws on any access, then repeats with a mocked administrator identity and enable flags set to `true`.

Schema-backed representative RPC cases use valid IDs and verify deferred create, follow, Discover dismiss, direct notification creation, and upload requests reject without changing seeded posts, follows, Discover engagement, notifications, or rate-limit counters. The owner-removal cases verify anonymous and foreign users are rejected, the owner can remove their own post, and notification reads remain owner-bound.

`tests/feed-performance.test.ts` mocks only `requireBetaSurface` to measure the intentionally dormant feed query algorithms. This test-only diagnostic bypass is not evidence of production policy. Existing selector, ordering, result, and bounded interaction-read assertions remain in place; the new boundary tests use the real helper.

## Implementation passes and checks

Four passes were completed: (1) read the contract and canonical gate, inspect the root-owned interface, enumerate assigned registered exports and inspect retained handlers; (2) add the fixed-surface helper and first-statement guards without changing validators or references; (3) add runtime-manifest, zero-context-access, schema-backed no-write, and retained-owner safety tests, then update only the feed diagnostic fixture to mock the new helper; (4) run the affected regressions, scoped lint and strict types, check formatting, and review the changed paths and diff.

## Sol independent acceptance, 11 November

Root and an independent backend reviewer confirmed the named inventory and first-statement ordering. Root also reproduced a private-preference leak in retained users.getProfile, replaced its public blocklist with an explicit field allowlist, and verified owner data, private-profile rejection and public role display. The existing moderator/admin backfill restriction was already correct and remains unchanged; only its manifest description was clarified. Root's eight relevant suites passed 87 tests; the independent reviewer separately passed six suites / 34 tests. Strict scoped backend types and lint passed. Full integration at this checkpoint passed 849 tests in 59 files, frontend types, source formatting and global lint with zero errors and 193 warnings.

`deferred-social-semantic-review.json` records an intake comparison of 17 previously guard-only files after syntax normalization and removal of the new guards/imports. It predates the deliberate users/queries public-projection correction, so it is not a claim that the final users/queries file changes only guards. The current runtime manifest and behavioral regressions are the final boundary evidence.

The local backend gate is accepted. Frontend password placeholder correction, the next demo build, staging, hosted CI and other runbook release requirements remain separate.

Measured checks:

- `npx vitest run tests/deferred-social-boundaries.test.ts tests/feed-performance.test.ts tests/account-data-boundary.test.ts tests/new-user-privacy.test.ts tests/profile-billing-privacy.test.ts tests/settings.test.ts tests/rate-limit.test.ts` — 7 files and 59 tests passed.
- Scoped `npx eslint` over the changed backend handlers, capability helper, boundary test, and feed diagnostic fixture — passed.
- Strict `npx tsc --noEmit` over the changed backend handlers, capability helper, and boundary test — passed.
- `npx prettier --check tests/deferred-social-boundaries.test.ts docs/implementation/reports/deferred-social.md` — passed. A broader Prettier check over existing backend files reported style differences in the pre-existing files; they were not rewritten to avoid formatting non-owned content. New guards follow the surrounding indentation.
- `git diff --check` — passed.

The required independent Sol review is outstanding; canonical G3 remains pending until that review is complete.

This report does not claim a repository-wide audit. Other public producers, reads, workers, or endpoints outside the assigned modules were not exhaustively reviewed. No schema, generated API, package, AI/Changa, frontend, global configuration, environment/secret file, live service, external network, or persistent data was changed or used.
