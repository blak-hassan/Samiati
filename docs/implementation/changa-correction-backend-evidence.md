# C02C backend leaf evidence

Recorded 2026-11-17 from the local synthetic-data test suite.

- The three pre-supplied handler acceptance assertions pass unchanged. Nine added correction regressions cover foreign/guest/cohort/language/control denials, stale source revision/round, operation-key reuse after later save, required training scopes, late predecessor processing, concurrent submits and withdrawals, zero-valued withdrawal timestamps, >50 copies/memberships, oversize/branched lineage, legacy review feedback and reviewer-identity isolation.
- Focused Changa: 21 files and 280 tests passed with `npx vitest run tests/changa`.
- Full suite: 85 files and 1,157 tests passed with `npx vitest run`.
- Repository TypeScript passed with `npx tsc --noEmit --pretty false`. This repo config is `strict: true` and excludes Convex, so the assigned Convex modules also passed the explicit strict command recorded in the backend report.
- Owned ESLint, Prettier and whitespace checks passed. `convex/schema.ts`, `consent.ts` and `processing.ts` retain four-space indentation and double quotes in their existing style.
- The schema contains 59 tables, counted from `defineTable(` declarations after adding the private correction draft and operation receipt tables.

G1 and G2 are supported by this proof. G3 remains Sol's independent acceptance. No build, deployment, account erasure, retention-policy decision, generated-file update or external service was part of the backend leaf.
