# History, configuration and transport integration checkpoint

Verified locally by Sol on 10 November 2026, following bounded Luna implementation and two dashboard correction rounds. No commit, push, deployment, live inference, hosted CI or real-account browser test was performed. Parallel-session chat/search, feed, layout and font changes were preserved.

## User-visible changes

- Signed-in dashboard and saved-session routes use account-owned Convex history. Profile and achievement counts use bounded account metadata, displaying unknown values as `—` and truncated counts as lower bounds. No product screen imports the legacy browser conversation service; existing browser keys were not assigned, migrated or erased.
- Selected history hydrates before an editor mounts. The mounted workspace preserves local answers and drafts through reactive refreshes and its own save URL update. Queue completion, retry ordering, identity changes and Strict Mode replay have explicit regressions. The view selection and account/lifecycle cancellation mechanisms are separate.
- Production web builds require explicit demo/live mode. Demo avoids account-only hooks; live validates required configuration without exposing values. The password recovery page now offers a truthful demo state or a link to the existing sign-in recovery flow, replacing the previous hook outside its provider and unverified email-sent confirmation.
- New checkout, voice/SMS and deferred workers default off through server controls. Existing verification/cancellation, consent withdrawal and records remain available.
- Text handlers use a bounded, redirect-refusing HF chat-completion transport with safe typed server results. Existing UI response shapes remain compatible. Sol corrected the composed question-plus-document limit after a regression proved valid input was rejected.

## Observed checks

| Check | Result |
| --- | --- |
| Full Vitest suite | 38 files, 411 tests passed |
| Dashboard coordinator/SSR/ReactDOM lifecycle coverage | 26 tests passed |
| Dashboard plus transport/handler integration rerun | 6 files, 66 tests passed |
| Frontend TypeScript | Passed, incremental disabled; production build also completed typechecking |
| Scoped strict backend/config types and lint | Passed; existing scoped unused-variable warnings documented in individual gates |
| Next 16.4.5 build, explicit demo | Passed, 76 pages generated |
| Production dependency audit after jsdom dev dependency | 0 high/critical, 5 moderate; see dependency-audit-current.json |
| Whole-repository lint | Fails: 2 errors in the parallel-owned HomeSearchScreen at lines 262/312; 194 warnings |
| Whole-repository format check | Fails: 210 source files; log retained, no mass formatting of unrelated code |
| Diff whitespace | Passed; Windows line-ending notices retained |

The six scoped gate files for dashboard, transport, consumers, statistics, preflight and deferred controls contain 18 accepted outcomes plus 10 resolved dashboard findings. The gate checker reports 28/28 met with explicit evidence. This ledger covers local implementation only. See [dashboard gates](gates/dashboard-persistence.md), [transport gates](gates/inference-transport.md), [configuration checkpoint](CONFIGURATION_CONTROLS_REPORT.md) and [implementation plan](PLAN.md).

## Limits and next work

This is not a launch approval or a green CI claim. HomeSearchScreen remains reserved to the other session; a status question is pending before owned-context and generation-accounting integration can touch it. Whole-repo lint and formatting still need reconciliation.

Same-account thread changes within the mounted workspace finish accepted queued writes. Route/account disposal cancels pending lifecycle work, and an already-started operation cannot be recalled. R08 still needs server-durable request completion, deduplication, quota reservation and spend accounting so recovery does not depend on the browser workspace remaining alive.

The configured model's hosted availability, actual usage/cost, supported languages, logical request IDs and model revisions have not been verified. The transport reports a requested model identifier and an optional upstream request header, not a durable request ledger. Language selection/context correctness, invite admission, social/Changa intake/release gates, account lifecycle, CSP/token refresh, observability, restore/rollback and staging QA remain release requirements.

The next bounded work is server-side AI invite admission before quota writes and default-off Changa intake/release operations. No live configuration is enabled by these source changes. Keep production access closed until the runbook release gates pass.
