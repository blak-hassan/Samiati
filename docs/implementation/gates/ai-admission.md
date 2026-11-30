# Gates: invite-only AI admission before quota

- [x] G1: AI quota entry resolves the authenticated non-guest account and verifies the requested subject against it; missing/malformed/empty server invite policy denies without quota writes.
  CHECK: npx vitest run tests/ai-admission.test.ts
  EXPECT: Exit 0; anonymous/unresolved/guest/foreign subject/noninvited/admin-noninvited cases deny, exact allowlisted subject passes, no client identity override.
  EVIDENCE: Sol reviewed actual registered-mutation admission and exact bounded allowlist policy; anonymous/unresolved/guest/foreign/noninvited accounts deny before quota. Focused integration rerun: 107 tests passed across nine suites.
- [x] G2: Chat/search/translate require server textAi capability before quota counters; voice still obeys its separate action switch and admission policy. Existing quota behavior and public handler responses remain compatible.
  CHECK: npx vitest run tests/ai-admission.test.ts tests/ai-quota.test.ts tests/inference-handlers.test.ts tests/translation-security.test.ts tests/deferred-cost-gates.test.ts
  EXPECT: Exit 0; denied admission performs no rate-limit writes or provider calls; admitted requests use existing counters.
  EVIDENCE: Sol confirmed chat/search/translate require textAi before rate-limit queries; voice admission remains separate from action capability. Actual handler tests establish no fetch following denied quota.
- [x] G3: Scoped lint/types and relevant regression checks pass; docs state all AI is closed by default and operators must satisfy model/budget/language gates before enabling.
  EVIDENCE: Sol reran scoped lint and strict backend TypeScript successfully on security, beta access, capabilities and Changa handlers. Operator docs close policy by default and defer live/model/language/budget verification. Misplaced leaf gate preserved as AI_ADMISSION_LEAF_EVIDENCE.md and removed from root gates/.
