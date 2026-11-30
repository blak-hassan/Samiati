# Gates: text inference transport contract

Scope: R06 offline transport/compatibility work. Live model hosting, evaluation, owned conversation context, invite/capability admission and atomic accounting remain separate gates.

- [x] G1: Text inference uses a server-owned HF chat-completion endpoint and full model ID, bounded validated inputs, redirect refusal, a finite end-to-end deadline and safe typed output/errors.
  CHECK: npx vitest run tests/inference-transport.test.ts
  EXPECT: Exit 0; request shape, malformed/config/auth/provider/redirect/deadline errors and redaction covered without live calls.
  EVIDENCE: `npx vitest run tests/inference-transport.test.ts tests/inference-handlers.test.ts` passed (39 tests total); mocked fetch only.
- [x] G2: Legacy sunflower/search/chat handlers share the transport, retain current caller response shapes, and never expose upstream bodies or turn failures into apparent successful answers.
  CHECK: npx vitest run tests/inference-handlers.test.ts tests/conversation-security.test.ts tests/translation-security.test.ts
  EXPECT: Exit 0; public auth/quota preserved and successful/failed mocked provider compatibility checked, conversation CRUD unchanged.
  EVIDENCE: `npx vitest run tests/inference-transport.test.ts tests/inference-handlers.test.ts tests/conversation-security.test.ts tests/translation-security.test.ts` passed (92 tests total). Existing conversation CRUD/stats code was not edited.
- [x] G3: Independent source review, scoped lint/backend types and focused tests pass; documentation identifies exact protocol and unresolved availability/accounting/context constraints.
  EVIDENCE: Sol reviewed transport bounds/redaction/compatibility and fixed the valid question+attachment regression. 40 transport/handler tests plus 26 dashboard tests passed (66 total). Strict backend types/scoped lint and latest full 411-test/demo build passed. Live model availability and request accounting remain separate.

Sol integration verification 2026-11-10: Reviewed fixed server endpoint, full model ID, redirect denial, body/deadline bounds, safe failures and legacy shapes. Added and reproduced a compatibility regression for a valid 5000-character question plus 8000-character attachment: the adapter per-message bound was too small for their composed server prompt. Raised the transport-only message bound to 20000 while retaining caller-specific limits and 50000 total. Full 411-test suite, frontend types and explicit-demo build pass; backend strict types and scoped lint independently checked. The optional upstream request ID is not an owned logical request ledger; the reported model is the requested identifier, not a verified revision. Model hosting, real provider usage/cost, invite/capability policy and owned-context integration remain unverified/separate.
