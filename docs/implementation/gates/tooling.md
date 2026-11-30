# Gates: tooling recovery

Scope: Remove the known duplicate-property build blocker, bound ESLint to maintained application code, and add unit tests to CI without removing existing gates.

- [x] G1: Existing UI workflow handler tests pass after the duplicate mock key is removed.
  CHECK: npx --no-install vitest run tests/ui-workflow-handlers.test.ts
  EVIDENCE: Passed; 1 test file and all 8 tests passed.

- [x] G2: Changed tooling/test files pass ESLint.
  CHECK: npx --no-install eslint eslint.config.mjs tests/ui-workflow-handlers.test.ts
  EVIDENCE: Passed with exit code 0 and no diagnostics.

- [x] G3: CI runs unit tests; unused public inference-key wiring is removed; ESLint excludes tool checkouts/generated artifacts without suppressing application rules or removing existing CI checks.
  EVIDENCE: Added `npm test` to CI. Removed `NEXT_PUBLIC_GEMINI_API_KEY` and `HUGGINGFACE_API_KEY` from the frontend build environment; lint, format, type-check, and build steps remain. ESLint now globally ignores generated build/coverage output, nested agent worktrees, bundled agent tool directories, and `.github/skills`, while retaining the existing Next.js rule sets and coverage of `src`, `convex`, and `tests`. `npm run lint` passed with 0 errors and 194 existing warnings. Workflow and config were reviewed locally; hosted GitHub Actions was not run from this checkout.
