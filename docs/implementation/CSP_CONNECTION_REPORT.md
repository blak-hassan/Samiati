# Configured connection CSP report

## Change

The security header builder now accepts an environment object and derives CSP sources only from `NEXT_PUBLIC_CONVEX_URL` and `CLERK_ISSUER_URL`. It accepts exact HTTPS origins, rejects paths, queries, fragments, credentials, whitespace, control characters and semicolon injection, and reports only the setting name in errors. A configured Convex origin adds its exact HTTPS origin plus the same host and port over WSS. The Clerk issuer origin is added to `script-src`, `connect-src`, `img-src` and `frame-src`. The Cloudflare challenge host is explicitly included in script and frame directives because Clerk's CSP guide lists it for bot-protection challenges.

Loopback HTTP and WebSocket allowances remain development-only. Existing baseline CSP sources, framing, HSTS, referrer, permissions and content-type headers remain in place. This does not change the existing `unsafe-eval` policy or migrate CSP to per-request nonces.

## Vendor guidance and limits

- Next.js 16.4.5 documents `headers()` as an async or synchronous function returning path/header rules: [Next.js headers configuration](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers).
- Convex documents that the frontend client receives the deployment URL and that the React client connects over WebSocket: [Convex deployment URLs](https://docs.convex.dev/client/react/deployment-urls), [Convex React client](https://docs.convex.dev/client/react/overview).
- Clerk documents that the Frontend API host belongs in `script-src` and `connect-src`, `https://img.clerk.com` in `img-src`, and `https://challenges.cloudflare.com` for challenge scripts and frames. It also documents `https://*.protect.clerk.com` sources (with a port wildcard for `connect-src`) for abuse and fraud protection: [Clerk CSP guidance](https://clerk.com/docs/guides/secure/best-practices/csp-headers).

The configured Clerk issuer origin is exact and does not grant sibling hosts. The Clerk guide also recommends its shared Protect host patterns, which this narrowly scoped change does not add because they are broad wildcards. Staging verification must establish whether this app's sign-in, token refresh, session refresh/reconnect, and captcha flows require those Protect endpoints under the deployed Clerk configuration. Those browser-level checks remain open. The current implementation and mocked tests do not prove provider availability, staging authentication, or production behavior.

## Evidence

- `npx vitest run tests/security-headers.test.ts tests/deployment-preflight.test.ts`: 43 tests passed across 2 files, including the existing deployment-preflight regressions.
- Scoped ESLint and Prettier checks passed for the owned config, test and report files.
- Strict isolated TypeScript check passed for `next.config.ts` and the security header declaration.
- Full `npx tsc --noEmit` is blocked by duplicate `requestKey` and `setRequestKey` declarations in sibling `src/hooks/useManagedGeneration.ts` at lines 40 and 54; these files are outside this leaf's ownership.

Automated checks use fake origins only; no environment files, live provider requests, browser sessions or secrets were read. Sol's final integration review remains pending.

## Sol integration review, 10 November

Accepted locally after reproducing and fixing six cases: configured development HTTP loopback (IPv4, localhost and IPv6), encoded authority delimiters and duplicate sources. Production remains HTTPS-only; configured development Convex HTTP uses its matching WS origin. Decoded hostnames are validated before CSP interpolation. Scoped header/preflight tests pass 49/49; with the actual Next build-publication policy suite, 55 tests pass across three files. Scoped lint, formatting and strict isolated Next config types pass. Full integration and staging checks remain separate from this accepted local config review.

The Sentry build wrapper disables build telemetry. Uploading source maps and creating/finalizing a release require production live mode and exact `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=true`. Default/demo verification does not authorize uploads even if credentials exist in the process. Runtime error monitoring is a separately reviewed opt-in lane.
