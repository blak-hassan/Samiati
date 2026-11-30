# Text inference transport report

## Implemented contract

`convex/lib/textInference.ts` is a server-only adapter for Hugging Face chat completions. It posts to the fixed endpoint `https://router.huggingface.co/v1/chat/completions` with a full model ID in the request body. The default remains `BlakHasan/Sunflower-Gemma4-E2B`; operators may set `SAMIATI_CHAT_MODEL` to a validated `owner/model[:provider]`. Callers cannot supply a model, endpoint, provider, or credential. The bearer token is read only from server-side `HUGGINGFACE_API_KEY`.

The adapter accepts bounded system/user/assistant string messages and bounded generation options, refuses redirects, caps response bodies at 512 KiB, and applies one 20-second deadline to fetch and response-body reading. It returns a typed success with nonempty content, model, provider, optional request ID, and valid token usage (or `null`), or a typed failure with a generic safe message, stable code, retryability, and optional request ID. It does not retry or estimate billed cost. Error response bodies, credentials, endpoint details, and provider error strings are never logged or returned.

The existing `convex/sunflower.ts` `sendMessage`, public `search`, and internal `searchInternal` share this adapter through `callSunflower`/`runSearchCore`. Legacy callers still receive a string for chat and `{ answer, sources, followUps }` for search. Transport failures are `ERROR:`-prefixed; malformed or empty completions cannot become successful answers. Existing auth and quota gates remain ahead of provider calls. The legacy `convex/chat.ts` `sendMessage` likewise retains its string return contract, auth/quota order, and handler-side input limits. Conversation CRUD and stats were not changed.

This change does not update frontend/provider contracts, create conversation context, add atomic quota accounting, or establish hosting/readiness for the configured model. Account, provider, and model availability remain unverified; no live inference request was made. Existing quota behavior is preserved but is not represented as complete accounting.

## Protocol source

The official [Hugging Face Inference Providers chat-completion documentation](https://huggingface.co/docs/inference-providers/tasks/chat-completion) documents the OpenAI-compatible chat-completion request at the router `/v1` base URL, a full `owner/model[:provider]` request model, and nonstreaming `choices[0].message.content` responses. That protocol is used here. Repository hosting metadata for the existing default model could not be verified; the default is preserved without asserting that a provider currently serves it.

## Verification

- Focused mocked transport and registered-handler tests: 39 passed.
- Scoped ESLint on the three owned Convex files and two new tests: passed.
- Strict isolated backend TypeScript check on the three owned Convex files: passed after narrowing the chat message role type.
- No live provider request, secret read, frontend edit, dependency edit, or conversation CRUD/stats edit.

## Remaining review

Independent Sol source review is pending. A live credentialed smoke test and provider/model availability check require authorized access and a configured provider account; neither is evidenced by these offline tests. Invite/capability admission, atomic request accounting, end-user typed frontend integration, context ownership, and language/model evaluation remain separate work.

Sol integration correction: adapter messages may contain up to 20000 characters, with 50000 across the request; existing user-facing question/history/document limits stay narrower. This allows the existing maximum question and document to coexist in their composed prompt. A new registered-handler regression reproduced the rejected valid case before this correction. Returned model identifies the requested configuration, and requestId is an optional sanitized upstream header; neither proves model revision nor logical-request idempotency.
