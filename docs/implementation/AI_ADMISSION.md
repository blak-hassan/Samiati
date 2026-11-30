# AI account admission

AI quota admission now requires all of the following on the server:

1. Convex resolves the authenticated identity to an existing database user.
2. The account is not a guest, and the mutation's legacy `subject` argument exactly equals that user's `clerkId`.
3. That opaque Clerk subject appears as an exact entry in `SAMIATI_AI_ALLOWED_CLERK_IDS`.
4. Chat, search, and translation additionally require `SAMIATI_ENABLE_TEXT_AI=true`.

The allowlist accepts comma or newline separated values, trims surrounding whitespace, and is limited to 200 entries with ASCII alphanumeric, underscore, and hyphen characters (maximum 128 characters each). Empty, oversized, or malformed policy denies admission. Errors are generic and do not expose subjects or policy text. Roles, including administrator roles, do not grant admission. Existing quota arguments and the hourly/daily limiter behavior remain unchanged. Admission denials happen before rate limit reads or writes.

Voice quota services (`tts` and `asr`) use the same authenticated, nonguest, invited-account admission. Their public actions continue to use the separate voice capability switch. This leaf does not gate or claim coverage for SMS's separate internal path.

## Enabling access

Keep the allowlist unset or empty to deny all AI accounts. An authorized operator may set a Convex server environment variable with explicitly approved Clerk subject IDs, for example `SAMIATI_AI_ALLOWED_CLERK_IDS=<approved-subject-id>`; never put real IDs in source control, logs, or support messages. Use the platform's protected environment-variable controls. Text features also remain unavailable until `SAMIATI_ENABLE_TEXT_AI=true`; voice remains subject to its existing independent switch. Do not enable either switch until the authorized operator has recorded R06/R07/R08 model, language, and budget evidence and approved the rollout.

Automated tests use synthetic identities and mocked database operations. They establish the source behavior only; they do not establish deployed environment configuration, provider readiness, model quality, language capability, request deduplication, or a spend ledger. An unset policy is closed by default.

The action-to-mutation identity check relies on Convex's documented behavior that authentication is propagated automatically when an action calls a query or mutation through `ActionCtx.runMutation` ([Convex Actions](https://docs.convex.dev/functions/actions)).
