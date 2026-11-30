# Gates: source lint and formatting recovery

- [x] G1: HomeSearchScreen passes React lint through correct lifecycle/state ownership, preserving finished search/enrichment, account privacy and draft behavior without disabling the rules.
  CHECK: npx vitest run tests/home-screen-lifecycle.test.tsx tests/dashboard-dom-review.test.tsx tests/search-performance.test.ts tests/sign-in-handoff.test.ts
  EXPECT: Exit 0; real React lifecycle and search regression checks.
  EVIDENCE: Gate command passed: 16 tests across four files, including four actual React DOM lifecycle regressions. `npx eslint src/components/screens/HomeSearchScreen.tsx tests/home-screen-lifecycle.test.tsx` exited 0. No lint suppressions added.
- [x] G2: Source formatting is normalized without unrelated semantic edits; full lint and source format checks pass.
  CHECK: npm run lint
  EXPECT: No lint errors; existing warnings may remain documented.
  EVIDENCE: `npm run lint` exited 0 with 194 warnings. `npm run format:check` exited 0. Ran the requested `npm run format` glob across `src/**/*.{ts,tsx,css}`; HomeSearchScreen is the only semantic source edit.
- [x] G3: Full tests/types and scoped diff review confirm formatting did not change source behavior; no dependency/backend edits in this leaf.
  CHECK: npm run format:check
  EXPECT: Exit 0.
  EVIDENCE: Sol reran the full 448-test suite across 43 files and full TypeScript with incremental disabled, both passed. Global lint exits 0 with 194 warnings and source formatting exits 0. Canonical Prettier comparison of 207 tracked files outside 18 known functional paths found no unexpected changes; format-semantic-review.json. Generation backend code remains a separately unreviewed candidate.

Sol review correction: actual Home DOM regression reproduced loss of typed text when an initial draft URL was removed. The internal draft key no longer depends on initialDraft/initialQuery. Five actual Home cases plus wrapper/search/handoff/admission rerun passed 30 tests. The older four-test and type-failure evidence above is historical.
