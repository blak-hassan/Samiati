# Wiki disablement implementation report

Leaf: `WIKI_DISABLEMENT_CONTRACT.md` / `gates/wiki-disablement.md`  
Implementation date: 2026-11-10  
Status: implementation and G1/G2 evidence complete; G3 awaits Sol integration review.

## Implemented behavior

- `src/app/api/wiki/route.ts` retains the public Next `GET` handler and immediately returns `{ error: "Related content is unavailable" }` with status 503 and `Cache-Control: no-store`. It does not parse request input, construct a Convex client, call the public limiter, or fetch Wikipedia/Commons.
- `convex/wiki.ts` retains the public `wiki:check` mutation and its original `bucket`, `windowMs`, and `maxRequests` validators. The handler throws a controlled unavailable error before using the database. There is no feature flag, admin bypass, or counter access.
- `src/services/sunflowerService.ts` retains the exported language, Wikipedia, Commons, and related-search helper contracts. The Wikipedia and Commons helpers return empty arrays without network requests. `searchWithRelatedContent` preserves immediate aborted-signal rejection and otherwise directly returns the supplied answer operation, preserving its result or error. It creates no enrichment request, callback result, or timer.
- Added actual route and registered Convex handler coverage, including a database proxy that throws on any handler access, plus client helper and answer-operation behavior coverage. No source/image/link claims are fabricated.

## Four implementation passes

1. **Close both server boundaries:** removed route forwarding, Convex construction and external-fetch paths; retained the public Convex reference and validator while making its handler fail closed before DB use.
2. **Disable client enrichment:** retained exported signatures but made optional fetch helpers empty and the wrapper answer-only, preserving its abort and error behavior.
3. **Defect hunt:** tests exercise configured and missing Convex URL states, valid and caller-controlled limiter parameters, unchanged existing counters, no upstream fetches, answer success/error, and already-aborted signals.
4. **Polish and proof:** updated feature comments, formatted owned source/test/gate files, and ran scoped tests, regressions, lint, formatting, and TypeScript.

## Verification evidence

- `npx --no-install vitest run tests/wiki-route.test.ts tests/wiki-disablement-backend.test.ts tests/search-performance.test.ts` — **12 tests passed**.
- `npx --no-install vitest run tests/inference-handlers.test.ts tests/inference-transport.test.ts tests/home-screen-lifecycle.test.tsx tests/generation-client.test.ts tests/generation-policy.test.ts` — **57 tests passed**.
- Scoped ESLint over the route, backend handler, service, and owned tests — **exit 0, no warnings**.
- Scoped Prettier check over the route, backend handler, service, tests, and gate — **exit 0**.
- Isolated strict TypeScript over the owned route, service, Convex handler, and tests — **exit 0**.
- Full `npx --no-install tsc --noEmit --pretty false` — **blocked by two diagnostics in separately owned `src/components/chat/AccountConversationWorkspace.tsx`** (lines 146 and 460: `??` cannot be mixed with `||` without parentheses). No diagnostics point to this leaf; the other leaf's file was not changed.

All tests use local fakes or the in-memory Convex test runtime. No provider requests, credentials, live database mutations, browser/server session, deployment, commit, or push were used.

## Re-enablement boundary

This change defers optional Wikipedia/Commons enrichment. It does not claim an enabled safe integration. Re-enablement requires a separately reviewed trusted limiter design that does not let callers choose shared counter scope or policy, plus reviewed privacy and product design for sending user questions to third-party services. An enable flag must not reopen this implementation.

## Sol independent acceptance, 11 November

Accepted the disablement alternative after source and call-site review. Root ran wiki route/backend/service plus inference-handler/transport/policy regressions: six suites, 55 tests passed. Scoped strict types, lint and formatting passed. Full frontend TypeScript now passes; the earlier handoff diagnostics were an in-progress checkpoint. The public GET and limiter have no external/database work, and current client helpers never submit a question to wiki/Commons. Existing static social-icon image URLs are separate and are not claimed removed. No enabled-limiter, external-retention, live deployment or provider proof is implied.
