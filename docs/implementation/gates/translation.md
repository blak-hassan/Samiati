# Gates: translation egress protection

Scope: Remove caller-controlled translation destinations and prevent credential forwarding through redirects while preserving intended server configuration.

- [x] G1: Regression tests call the real handler with mocked transport and prove callers cannot select a credential destination, auth still applies, and redirect responses are not followed.
  CHECK: npx --no-install vitest run tests/translation-security.test.ts
  EVIDENCE: Sol reran the strengthened suite: 1 file / 8 tests passed, using fake identity/token/quota and mocked fetch. Sol corrected the public-validator assertion to parse Convex's JSON export and inspect its actual field map, added quota-rejection/no-fetch coverage, and made environment cleanup reversible. Other coverage includes arbitrary caller URL injection, anonymous no-fetch, fallback and both configured directions, invalid configuration and redirect:error. The combined checkout suite passed 205 tests.

- [x] G2: Translation implementation and regression tests pass ESLint.
  CHECK: npx --no-install eslint convex/translate.ts tests/translation-security.test.ts
  EVIDENCE: 2026-11-09: passed with zero errors or warnings.

- [x] G3: Only server-owned endpoint configuration remains; no real credential or live network was used; compatibility and unverified provider-contract risks reported to Sol.
  EVIDENCE: 2026-11-09: `rg -n "modelUrl" src convex tests` found no application/frontend callers; remaining matches are limited to the regression test deliberately injecting an extra handler property. Only SUNFLOWER_MT_KIK_URL, SUNFLOWER_MT_KIK_EN_URL, and the existing Hugging Face fallback choose destinations. Only a fake token and mocked fetch were used. Public validator removal may reject clients that previously sent modelUrl; none were found in this checkout. Provider availability/contract remains unverified and outside this mocked security fix.
