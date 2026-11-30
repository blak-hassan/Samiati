# Gates: retire shared browser history consumers

- [x] G1: Profile and achievements use account-owned statistics; canonical/fallback product routes have no localConversationService readers or writers.
  CHECK: rg -n localConversationService src/app src/components
  EXPECT: No matches (rg exit 1).
  EVIDENCE: 2026-11-10 `rg -n localConversationService src/app src/components` returned no matches (exit 1).
- [x] G2: Identity-keyed profile/achievement queries assert expectedClerkId; guest/demo/provider-unavailable paths skip protected hooks; unknown counts remain unknown and bounded counts display as lower bounds.
  CHECK: npx vitest run tests/account-history-consumers.test.tsx tests/profile-billing-privacy.test.ts
  EXPECT: Exit 0, with account/auth/isolation and count-display cases.
  EVIDENCE: 2026-11-10 `npx vitest run tests/account-history-consumers.test.tsx tests/profile-billing-privacy.test.ts --reporter=verbose`: 18/18 passed. Coverage includes guest/demo hook isolation, Clerk-ID query args, auth skip, em dash/≥ displays, stale identity rejection before aggregates, and existing public privacy behavior.
- [x] G3: Scoped lint/types and parent integration review pass, without changes to the parallel session's files or automatic legacy migration.
  EVIDENCE: Sol reviewed all consumers and added six direct profile-route tests, including stale dashboard suppression; 40 combined consumer/privacy/stats/saved tests passed. Scoped lint and frontend/backend types passed; four existing fallback warnings retained. Product scan has no localConversationService imports.

## Implementation passes

1. **Implement:** replaced browser-local profile/achievement counts with account-bound `useConversationStats`; added Clerk identity assertions to profile aggregate queries; routed the fallback saved-history entry to `/dashboard/saved-conversations`.
2. **Review:** checked each assigned diff and query branch. Confirmed the protected hooks are isolated in real-account child components keyed by Clerk ID, while the guest/demo paths render without `useConvexAuth` or account queries.
3. **Defect hunt:** the focused suite exposed a conditional hook before the provider-unavailable return and mistaken assumptions about pre-aggregate user lookups; corrected both. Also adjusted bounded milestone thresholds so a lower bound below a goal stays unknown, and only a known lower bound can earn a badge.
4. **Polish:** clarified browser-history copy, used em dash for unknowns and `≥` for truncated counts, retained the public profile projection/privacy behavior, and reran focused tests, lint and TypeScript.

Sol verification 2026-11-10: Reran focused consumers/privacy/stats/saved suites (40 tests), full TypeScript with incremental disabled, strict isolated profile backend typecheck and changed-file ESLint, all exit 0. Fallback lint has four pre-existing unused-handler warnings. Added six direct profile-route checks; one exposed stale dashboard presentation while auth was not ready. Both profile/milestone consumers now explicitly hide dashboard results unless ready. Added environment cleanup to consumer tests and made optional expectedClerkId assertion strict even for an empty string. No application/component imports of localConversationService remain. Mocks establish source behavior, not a deployed two-account browser journey.
