# C03B — Changa account bound review UI

Sol accepted this leaf after further corrections; see
[independent acceptance](CHANGA_REVIEW_UI_ROOT_REVIEW.md). The ledger below is
the original candidate evidence, superseded by 1,145 passing tests and the fresh
39.791-second root demo build. The moderator issue-code bound is now 10, matching
the accepted vote writer; composite UI identity now also includes the review
lane. Root corrections and exact current limits are in that acceptance report.

## Proof ledger

- **C03B-BASELINE:** Before UI edits, the accepted private review, moderation, root review, and existing Changa UI suites passed **62/62 tests across 5 files**.
- **C03B-DOM:** The actual `ValidationRunner` and `useChangaReview` rendered together in React DOM tests. The new UI/client/contract tests plus the narrowly updated review handler fixtures passed **75/75 tests across 7 files**.
- **C03B-FULL:** `npm test` passed **1,128/1,128 tests across 83 files** after implementation, including the unchanged root/backend suites.
- **C03B-TYPES:** `npx tsc --noEmit` passed for the repository. `npx tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --skipLibCheck convex/changa/validation.ts` passed for the assigned backend module.
- **C03B-STYLE:** Scoped ESLint passed for the changed implementation and test files. Scoped Prettier `--check` passed. `git diff --check` exited 0.
- **C03B-BUILD:** The publication disabled demo build exited **0** in **28.78 seconds**. Next reported **78 app routes**; **73** prerendered HTML pages were present. Build child environment: `NEXT_PUBLIC_APP_MODE=demo`, `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false`, `NEXT_TELEMETRY_DISABLED=1`, and empty `SENTRY_AUTH_TOKEN`. Log: `%TEMP%\C03B-next-build.log`.

## UI and authority behavior

`ValidationRunner` keeps its existing `languageCode` and `goBack` props and adds optional `mode: 'review' | 'moderation'`. The validation page remains a thin adapter inside its existing Suspense boundary. The moderation route is a moderator-only adapter to the same workspace and also retains a Suspense boundary for `useSearchParams`.

In connected mode, the screen uses Clerk `user.id` and Convex auth readiness. It calls `getPilotAccess({ expectedClerkId })`, offers only returned languages, and waits for `getMyChangaRole({ expectedClerkId, languageCode })` before making a queue request. Queue and bundle reads include the captured actor and explicit language. Unqualified users and non-moderators on the moderation route do not mount queue or bundle reads. Demo and disconnected screens return before protected hooks, including demo mode with a configured Convex URL.

Peer/expert review contains prompt, text answer, optional text comment, accept/minor-fix/issue-code verdicts, and required-reason escalation. It sends captured revision and round assertions plus a stable `requestKey` for votes. Moderator work uses `resolveModeration` with one of `accepted`, `rejected`, `needs_fix`, or `resume_peer_review`, a required reason capped at 1,000 characters, captured revision/round, and a separate stable request key. Moderator-only queue and bundle context is server-derived. The UI does not use reviewer assets, retired status readers, identities, fake aggregates, or audio.

The accepted `escalateSubmission` API has no `requestKey` argument. The UI keeps the same semantic snapshot and local retry identity after an uncertain response; the backend's accepted escalation behavior is state-idempotent and records the reason only when it opens the current-round work. A retry does not claim to edit an existing reason.

## Safe moderator projection

`getValidationBundle` additively returns `viewerRole`, `canResolve`, and moderator-only `moderationContext`. `canResolve` requires current moderator authority, an unassigned or actor-owned current assignment, and a resolvable submission state. Context contains only quality flag strings, processor/status pairs, bounded escalation reasons, and current-round vote issue/comment evidence.

The query rejects excessive evidence rather than silently presenting a partial moderator view: **50** quality flags (each at most **100** characters), **10** processing runs, **200** current decisions (with no more than **20** escalation reasons), **200** current votes, at most **8** issue codes per vote (each at most **100** characters), and comments/reasons at most **1,000** characters. It exposes no processing result/error/provider body, model or input reference, storage identifier/URL, contributor/reviewer identity, or consent record. Stored processor completion is labeled as status evidence and never as a passing check. The registered contract test exercises peer privacy, private-data sentinels, and excessive-run failure.

## Lifecycle and limits

Review session state is scoped by account, explicit language, route mode, and current role. Each item/form identity includes submission ID, revision, and review round. A resumed same-ID round starts with a fresh form. Queue ordering keeps the active composite target anchored through harmless reorder.

Synchronous locks suppress duplicate clicks. The hook freezes the selected item and bundle while a mutation is pending or uncertain, so reactive queue/bundle removal cannot discard the in-flight frame. Vote/resolution retries reuse the same payload/key. Escalation retry reuses its captured payload, as described above. A successful response produces a local receipt; disappearance by itself never implies success. Late results are suppressed after account/language/mode/role scope changes, including A→B→A. Private comments/reasons remain in component state only. Query failures render a controlled reload/retry screen; mutation failures retain the exact intent and offer retry or explicit reload/discard.

Tests cover positive peer vote and escalation; all four moderator resolutions; demo with configured URL, disconnected, guest, unqualified, explicit language selection, moderator-only queue, role revocation, and intake closure; stale vote/escalation/resolution across account changes; harmless reorder; item removal before acknowledgement; same-ID resumed round; stable retry after uncertain transport; text privacy; and bounded moderator projection.

## Compatibility and remaining work

The edit adds no dependencies, routes, flags, assignments administration, owner correction, media review, or training/export semantics. Existing backend vote, escalation, moderation, queue, consent, revision/round, and authority behavior remains the source of truth. The route stays closed to live launch decisions; the demo build and mocked-provider DOM tests do not verify live Clerk/Convex configuration or provider behavior.

Owner correction, C04 metrics/stat recomputation, media work, live account/provider verification, route activation, and Sol's independent G3 acceptance remain separate. No deployment, deletion, commit, or push was performed.
