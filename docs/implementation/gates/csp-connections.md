# Gates: configured connection CSP

- [x] G1: Production CSP permits HTTPS/WSS for the configured Convex origin and the configured Clerk issuer in required directives, without broad new wildcards or unsafe-origin injection.
      CHECK: npx vitest run tests/security-headers.test.ts
      EXPECT: Exit 0; configured origins, websocket conversion, custom Clerk domain, invalid/credential-bearing origins and directive separation covered.
      EVIDENCE: `npx vitest run tests/security-headers.test.ts tests/deployment-preflight.test.ts` — 43/43 tests pass, including the deployment-preflight regression suite.
- [x] G2: Development loopback allowances stay development-only; existing framing, HSTS and security headers remain intact. Public config errors never expose secret values.
      CHECK: npx vitest run tests/security-headers.test.ts tests/deployment-preflight.test.ts
      EXPECT: Exit 0; production excludes dev websockets, injected directives denied and preflight preserved.
      EVIDENCE: Same 43/43 run; errors contain setting names only. Existing deployment-preflight suite remains green.
- [x] G3: Scoped lint/types and review pass; report cites official vendors and leaves staging sign-in, refresh, reconnect and captcha verification open.
      EVIDENCE: Sol independently reviewed and corrected origin validation, development loopback and deduplication. Header/preflight suites pass 49/49; the additional build-publication policy suite brings the scoped run to 55/55. Scoped ESLint, formatting and strict isolated Next configuration types pass. Official vendor references and open staging checks are recorded in CSP_CONNECTION_REPORT.md.

Sol independent review, 10 November: reproduced and corrected six cases involving development HTTP loopback, encoded origin delimiters and duplicate sources. Header/preflight tests now pass 49/49; adding the actual Next configuration build-publication policy suite produces 55/55 passing tests across three files. Scoped ESLint and strict isolated Next configuration TypeScript pass. Existing full-project errors above describe the leaf checkpoint; active managed UI work is checked separately. CSP review is accepted locally; staging authentication, refresh, reconnect and captcha remain open. Build telemetry is disabled; source-map upload and release creation/finalization require production live mode plus exact `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=true`.
