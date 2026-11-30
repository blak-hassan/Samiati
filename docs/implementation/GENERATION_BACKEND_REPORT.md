# Managed generation backend report

## Scope delivered

Implemented the backend ledger specified in `GENERATION_CONTRACT.md`:

- Added owned generation request and UTC-day reservation tables, indexes, and an optional conversation lock.
- Added `api.generation.start`, which validates the stable request keys and bounded input, hashes the canonical payload, and atomically reserves the request before scheduling its worker and expiry.
- Added owner-only request projections and safe language/configuration capabilities in `generationState`.
- Reserved existing free-chat hourly/daily quota, the active thread lock, room for two messages, and configured global reservation units in the same transaction. Existing requests recover by owner and key without another charge, even if policy changes after reservation.
- Added one-attempt claim, bounded owner-thread context, selected-language instruction, a single inference call, atomic user/assistant pair completion, and terminal failure/unknown handling. Expiry and provider timeout keep the reservation, scrub transient document text, and never append an error as an assistant message.
- Added the managed-generation lock check to `chat.appendMessages` and an inference-configuration readiness predicate that returns only a boolean.

The new configuration names are `SAMIATI_ENABLE_TEXT_AI`, `SAMIATI_AI_ALLOWED_CLERK_IDS`, `SAMIATI_TEXT_LANGUAGE_CODES`, `SAMIATI_AI_DAILY_BUDGET_MICROUSD`, `SAMIATI_AI_RESERVATION_MICROUSD`, `HUGGINGFACE_API_KEY`, and optional `SAMIATI_CHAT_MODEL`. Language and budget policies fail closed. The public capabilities query does not expose allowlist contents, credentials, or budget amounts.

## Four implementation passes

1. **Implement:** Read the generation contract and added schema, policy/contracts helpers, state mutations and queries, action worker, append lock guard, focused tests, report, and gate. Added exact dev dependency `convex-test@0.0.41` using the specified script-disabled install command; no Convex version change.
2. **Review:** Checked authentication through the existing user resolver and AI admission helper, idempotency before current policy checks, counter and budget rollback behavior, account/thread ownership, safe projections, bounded context, and one-attempt completion. Removed generated API edits and kept internal references on Convex's dynamic API utility because generated files are preserved.
3. **Defect hunt:** Tests exposed and fixed a missing scheduled-worker import. Added policy-independent duplicate recovery, conflicting-key rejection, busy-thread rollback, foreign-thread denial, exact budget boundary, duplicate claim/late completion, expiry retention, account mismatch, deletion without conversation resurrection, and document scrubbing coverage. Expiry is checked before both claim and completion so a delayed scheduler cannot start or finish past the request deadline.
4. **Polish:** Replaced explicit `any` annotations with Convex context/document types, tightened configured model readiness, checked malformed persisted context records, and reran the full suite, strict backend typecheck, and changed-file lint.

## Verification evidence

- `npm test -- --reporter=dot` — **447 passed, 1 failed out of 448 across 43 files**. The failure is in separately owned `tests/home-screen-lifecycle.test.tsx`: “preserves an edited draft when its initial URL draft is removed during save adoption.” That UI source and test were left untouched per ownership.
- `npx vitest run tests/generation-backend.test.ts tests/generation-policy.test.ts` — **11 tests passed**.
- Strict isolated backend TypeScript command over the owned Convex modules — **exit 0**.
- ESLint over the owned backend modules and tests — **exit 0, no warnings**.
- `npx tsc --noEmit --pretty false` — **fails on two diagnostics in the separately owned `tests/ai-admission.test.ts` at lines 160–161** (`role` is not accepted by `AdmissionUser`). No diagnostics point to generation files. That file was left untouched per ownership.

The tests use the real registered Convex functions and schema with `convex-test`, including auth identities and scheduled actions; only the provider `fetch` is mocked. The setup follows the [official Convex testing guide](https://docs.convex.dev/testing/convex-test). Fake time advances the zero-delay worker separately from expiry so the test does not let the 60-second expiry race the provider action. This emulator evidence does not prove deployed concurrency, scheduling, authorization, provider access, or billing behavior.

## Remaining boundaries

- The request reservation ledger is not yet an application-wide spend cutoff. Legacy `sendMessage` and other legacy AI/provider entry points remain outside this ledger until their migration/retirement leaf lands.
- The reservation is a conservative configured unit ledger; units are not verified invoices and are retained on every outcome. Pricing, maximum cost, provider billing behavior, language quality, and live model access remain release checks.
- UI migration, worker deployment, production flags/credentials, telemetry, export/deletion lifecycle integration, and end-to-end provider readiness remain out of scope. No live settings or provider calls were used.
- A delayed scheduler can extend transient document retention beyond 60 seconds; expiry is a target, not a hard retention guarantee.
- Implementation and local gates are complete; final Sol integration approval remains pending.

## Sol integration verification

The prior leaf test/type failures above are historical; both sibling issues were corrected. Sol independently reran 16 generation cases and the full 453-test suite plus frontend/backend types and scoped lint. Review reproduced two gaps: character truncation selected older context and completion trusted stale conversation counts. Context now prioritizes newest whole messages, then restores chronological order; completion recounts bounded persisted rows and enforces capacity before committing the pair. Additional failure/policy-revocation checks retain reservations, scrub documents and make no error answer. The misplaced root gate was preserved as GENERATION_BACKEND_LEAF_EVIDENCE.md; the assigned three-outcome gate is now populated. No live deployment/provider/billing evidence is claimed.
