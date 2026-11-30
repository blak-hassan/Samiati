# R14 selected alternative: disable optional wiki and related media

The text beta does not require Wikipedia/Commons. Select the runbook's explicit disablement alternative rather than exposing the known fail-open route and caller-controlled public limiter. This leaf does not build or claim a trustworthy enabled limiter. Re-enablement is a separate reviewed design; no flag may reopen the old implementation.

## Ownership

Own `src/app/api/wiki/route.ts`, `convex/wiki.ts`, `src/services/sunflowerService.ts`, `tests/wiki-route.test.ts`, `tests/search-performance.test.ts`, a new backend wiki-disablement test if useful, report and canonical `docs/implementation/gates/wiki-disablement.md`. No Home/workspace/auth/settings/legal/config/schema/package or generated changes. Another agent owns private handoff in Home/auth and another owns consent/evaluation. Preserve other session's completed search responsiveness and cancellation behavior unrelated to removing optional enrichment.

## Required behavior

- The public wiki route returns a controlled unavailable response with no-store caching before any Convex client, quota mutation or external fetch. Keep existing Next route shape; no actual provider calls. Remove dead unsafe forwarding/limiter implementation rather than leaving it accidentally reachable behind a setting.
- Existing public convex wiki.check keeps its public reference and old argument validator for safe old-client rejection, but fails closed before rateLimits reads/writes. Caller-controlled bucket/window/max can no longer consume/change shared counters. No enabling flag or admin bypass. No unrelated rate-limit helper changes.
- All current product paths to optional Wikipedia/Commons fetching are disabled. Keep exported client helper names/types compatibly if needed, returning empty optional results without network. searchWithRelatedContent must still call its supplied answer operation, preserve errors and immediate aborted-signal behavior, and never delay an answer or allocate unused enrichment timers. Do not disable managed inference or change Home generation policy. No question is sent to /api/wiki, Wikipedia or Commons automatically by this helper.
- No fabricated links/images/sources or claims of grounding. Fix service comments to reflect disabled optional content. Document this as feature deferral, not an enabled safe wiki integration.
- Test actual route and registered backend handler with fake fetch/DB that would fail if invoked. Invalid/custom limiter arguments and missing/configured Convex environments must never touch counters/upstream. Test client helpers and answer success/error/cancellation without enrichment. Existing active inference/durable history tests remain green. Installed Next route docs must be read first.

Four implementation passes; scoped tests/lint/types/format and honest report. G1/G2 may close with proof; G3 awaits Sol. No secrets/env files, external service, browser/server, deployment, actual data/limiter mutation, commit or push.
