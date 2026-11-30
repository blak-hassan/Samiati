# Legacy AI cutoff

## Behavior

`SAMIATI_ENABLE_LEGACY_AI` enables old inference handlers only when its value is exactly `true`. The capability defaults off. `SAMIATI_ENABLE_TEXT_AI=true` always disables the legacy capability, even if both variables are set to `true`. Managed generation continues to call the shared text inference transport through its generation worker and is not wrapped by this legacy gate.

Legacy authenticated chat, search, translation, voice/TTS and ASR actions check authentication and their independent voice switch first, then reject before quota work when legacy mode is unavailable. SMS checks its independent SMS switch and shared-secret authentication before rejecting legacy dispatch; it rejects before its per-number counters and internal search call. Internal search and ASR paths and the legacy provider helper also check the capability at their dispatch core. The AI quota mutation continues to apply exact account admission and existing counters, and accepts text-service quota requests when either managed text or explicit legacy-only diagnostics is enabled. It adds no administrator bypass.

## Provider inventory

| Location                      | Provider request                                                                        | Cutoff status                                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `convex/lib/textInference.ts` | Hugging Face chat completion transport shared by legacy handlers and managed generation | Deliberately ungated shared transport; legacy call sites are guarded, managed generation remains available under its existing policy/reservation path.    |
| `convex/translate.ts`         | Hugging Face translation request                                                        | Guarded at public handler and translation core before fetch/quota dispatch.                                                                               |
| `convex/asr.ts`               | Hugging Face ASR request                                                                | Guarded at public and internal handlers and transcription core; voice remains an independent capability.                                                  |
| `convex/tts.ts`               | Hugging Face TTS request                                                                | Guarded after authentication and voice capability, before quota/fetch.                                                                                    |
| `convex/discover/enrich.ts`   | Old direct Hugging Face chat request in `callSunflower`                                 | Helper now checks legacy capability. Repository search finds no call site for this helper, so no active registered action reaches this request currently. |
| `convex/discover/sources.ts`  | RSS/HTTP source retrieval                                                               | Not an AI provider request; it is outside this cutoff.                                                                                                    |
| `convex/changa/worker.ts`     | Fetches configured storage/audio resources                                              | Not an AI provider request; internal ASR dispatch is separately guarded.                                                                                  |
| `convex/payments/paystack.ts` | Paystack billing requests                                                               | Not an AI provider request and outside this cutoff.                                                                                                       |

No other AI provider `fetch` site was found by scanning `convex/**/*.ts`. No unresolved active legacy provider dispatch was identified. The managed generation action and worker are intentionally outside legacy gating and retain their existing ownership, admission, reservation, and commit checks.

## Compatibility and operational limits

Legacy-only diagnostics require `SAMIATI_ENABLE_TEXT_AI` not to equal `true`, `SAMIATI_ENABLE_LEGACY_AI=true`, the separate feature switch where applicable, authenticated/non-guest exact allowlist admission, and existing quotas. They are for offline or staging diagnostics; they are not a beta mode. Keep legacy disabled for beta. Direct public API arguments cannot change server capability values.

Before a managed-mode cutover, operators must drain old in-flight legacy work. A flag change cannot recall a provider request that was already dispatched. Quota reservation units and provider-reported usage are not verified invoices, and Paystack charges/subscriptions remain outside the AI capability and budget controls. This change updates source defaults only; it does not alter deployment settings or establish hosted provider readiness.

## Local verification

- `npx vitest run tests/legacy-ai-cutoff.test.ts tests/inference-handlers.test.ts tests/translation-security.test.ts tests/ai-admission.test.ts tests/deferred-cost-gates.test.ts tests/generation-backend.test.ts`: 57 tests passed across 6 files.
- Scoped ESLint on changed implementation and compatibility-test files: exit 0, one warning for the pre-existing unused `callSunflower` helper in `convex/discover/enrich.ts`.
- Full strict TypeScript check (`npx tsc --noEmit`): passed.
