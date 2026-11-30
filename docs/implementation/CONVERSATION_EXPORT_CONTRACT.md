# Bounded account-owned conversation text export

Luna implementation; Sol integration/review. User authorized continuing local runbook implementation. Work in the existing shared checkout; no subagents.

## Outcome and existing interfaces

The basic account export omits the primary text-beta conversations/messages. Add a separate, explicit conversation-text archive in Data & Storage without changing the existing basic export endpoint or implementing erasure/retention policy.

Use the existing typed api.chat.listConversations({expectedClerkId, paginationOpts:{numItems,cursor}}) and api.chat.listMessages({expectedClerkId,conversationId,paginationOpts:{numItems,cursor}}). Source review confirms both resolve a nonguest authenticated account, verify expected subject, and scope reads to that owner; messages additionally verify conversation ownership. They return Convex PaginationResult (page/isDone/continueCursor/pageStatus/splitCursor). Accept 1–100 items per request. The 500-message write/delete limit is not a read limit; legacy threads can have more messages. No backend, schema, generated API or new public endpoint is needed.

## Owned paths

- NEW src/lib/conversationExport.ts (pure exporter/transport contract)
- src/app/dashboard/settings/data/page.tsx
- src/components/screens/SettingsDataScreen.tsx
- NEW tests/conversation-export.test.ts; NEW tests/conversation-export-ui.test.tsx
- tests/account-data-boundary-ui.test.tsx only if extending existing fixtures is necessary; preserve existing basic-export regressions
- docs/implementation/ACCOUNT_LIFECYCLE_INVENTORY.md (only export coverage facts)
- src/components/legal/legal-content.tsx (only narrowly affected export coverage facts)
- NEW docs/implementation/CONVERSATION_EXPORT_REPORT.md; canonical gates/conversation-export.md

Do not edit backend/schema/generated files, dependencies, hooks/history writer/generation, other routes/screens, root runbook/PLAN/integration reports/checkpoint, unrelated scripts, or other session changes. Existing shared checkout has extensive accepted uncommitted work. Read AGENTS.md and installed Next docs before page edits. Preserve UTF-8.

## Archive and bounded paging

Produce NDJSON (application/x-ndjson) with a versioned header, explicit record types and a final summary. Keep whole-account complete:false; scope is conversation text only, not complete user data or a point-in-time database snapshot. Set snapshot:false and explain that concurrent edits/deletion/index movement may change results during paging. Report whether pagination finished, the stop reason, counts, omitted unsupported messages and all remaining excluded systems. Never use stored messageCount to stop reading.

Defaults/hard maxima: 50 rows per API call, 20 MiB serialized UTF-8 archive bytes INCLUDING header/footer/newlines, 20,000 emitted data records, and 1,000 API calls total. Smaller validated test limits are permitted; callers must not exceed the hard maxima. Reserve bounded footer space before appending data. At a known byte/record/request limit, stop further calls and prepare a truthfully partial archive/visible warning. Errors/auth failures, malformed page responses, repeated/nonprogressing cursors or SDK SplitRequired must stop with a controlled failure and no download; do not guess missing page ranges. SplitRecommended and empty nonterminal pages with advancing cursors are valid. Inspect installed Convex pagination types/docs before implementing. No automated retry after failure.

Conversation allowlist: ID, title, original date string, pinned state, last-active timestamp, language/languageCode/category; messageCount only as explicitly stored metadata if useful. Message allowlist: ID, matching conversation ID, sender user|ai, text, timestamp, optional translatedText/targetLanguage. Omit owner/Clerk IDs, client request/idempotency IDs, active-generation references, feedback/comments, image URLs and arbitrary future fields. Unknown legacy sender values are omitted with an explicit count/coverage warning; never treat sender as an owner identity. Validate required projection fields and reject a mismatched message conversation ID. Do not blindly reuse messageFromRecord because it includes extra fields and rejects legacy roles. JSON serialization must preserve text safely without HTML execution or private text in filenames/URLs/logs.

Keep conversation and per-conversation message cursors isolated; deduplicate stable IDs without unbounded memory/work. All sets/work must remain under the stated record/request/page bounds. Every request must include the initiating expectedClerkId. Check abort/lifecycle before and after EVERY await and before progress/output. An already sent convex.query may finish; suppress subsequent calls and all stale output/downloads. No history is written to local/session storage.

## UI and lifecycle

Preserve existing basic export props/contract and its privacy/duplicate/A-B-A tests. Add a separately labeled conversation-text export and clear coverage, size/record/request/no-snapshot limits. Provide bounded progress, explicit cancel, generic error feedback and a visible partial warning when limits/unsupported content omit records. Start only from an explicit click. No automatic export on mount or URL hydration. Protect duplicate/exclusive export activity; avoid simultaneously running unbounded basic/history jobs.

Use the existing identity-keyed Settings screen and a permanently invalidated operation lifetime/AbortController to prevent A-B-A or unmount completions from downloading. Cancel must stop further paging and suppress the in-flight completion; it does not claim recalling a sent request. Revoke object URLs even when link creation/click fails. Source records and progress must never be logged or placed in request URLs. No raw upstream error bodies in UI/logs.

Mount live export callbacks only for a real Clerk account and ready Convex authentication. Demo, signed-out and missing-provider branches keep new live hooks/calls unmounted. Use neutral loading/unverified-account copy and preserve identity-provider controls. Do not infer trusted roles or account eligibility from client metadata; server APIs remain authoritative.

## Proof and reporting

Use mocked transports for exporter tests and actual React DOM for UI/lifecycle tests. Cover multi-conversation/multi-page and >500-message threads, exact UTF-8 byte limits, record/request caps, allowlist/redaction and unknown senders, empty advancing pages, duplicate IDs, nonprogress cursors, SplitRequired/malformed responses, failure after partial reads, explicit cancel, auth readiness, A-B-A, unmount, duplicate click and object-URL cleanup. No real user export or service calls. Existing registered-handler conversation privacy tests remain relevant and should pass.

Record four passes and exact focused tests, changed-file lint/format and frontend TypeScript; leave G3 for root. Update inventory/legal facts without claiming full erasure, all-account export, physical device erasure, legal compliance, staffed support or retention decisions. No actual download of user data, browser/server/network/provider/auth session, deployment/settings, deletion/migration, secret access, commit or push.
