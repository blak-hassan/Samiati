# Gates: Maktaba library workspace

Scope: Approved items 1–9 for the Maktaba page, including layout, catalogue search, share links, and provenance.

- [x] G1: Maktaba uses the shared workspace layout, compact search and filters, and consistent dataset and publisher cards.
  CHECK: npm test -- tests/maktaba-ui.test.tsx tests/maktaba-navigation.test.tsx
  EXPECT: 2 passed
  EVIDENCE: Start at  12:11:27 | Duration  14.91s (transform 1.57s, setup 0ms, import 4.85s, tests 3.56s, environment 13.43s)

- [x] G2: Connected search traverses eligible releases, linked records load independently, and private or revoked records remain outside the library.
  CHECK: npm test -- tests/maktaba-library.test.ts
  EXPECT: 1 passed
  EVIDENCE: Start at  12:11:51 | Duration  2.59s (transform 730ms, setup 0ms, import 868ms, tests 350ms, environment 0ms)

- [x] G3: Access states, sign-in returns, citation and download scope, and provenance hold in the application and test suite.
  EVIDENCE: The Maktaba UI tests cover unavailable services, disabled releases, signed-out return URLs, incomplete account setup, and linked records with version and license context. They exercise citation copying, filtered JSONL downloads, and dialog focus restoration.

- [x] G4: Full regression suite, TypeScript, lint, whitespace checks, and the production demo build pass.
  EVIDENCE: 1,710 tests passed across 137 files. The standalone TypeScript check, repository and scoped ESLint checks, git diff --check, and the production demo build all exited successfully.
