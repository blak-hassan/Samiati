# Local managed text integration checkpoint

Sol independent acceptance, 10 November 2026. The managed text, consent and account-data safety checkpoint is locally verified. This is not launch or deployment approval.

## Measured integration evidence

- Full `npm test`: **55 files, 601 tests passed** after all root corrections.
- Frontend TypeScript passed; strict isolated types for changed consent, curation, rights, evaluation, account export and associated tests passed.
- Global `npm run lint`: **0 errors, 194 warnings**. Scoped changed-file lint passed.
- `npm run format:check`: passed after normalizing the edited legal source.
- Explicit demo `npm run build`: passed on the integrated checkpoint. Next 16.4.5 compiled, typechecked and generated **76 pages**. Process-local source-map publication was off, Sentry auth token was empty and Next/build telemetry was disabled. No deployment, inference or live telemetry operation was performed. The navigation instrumentation advisory is expected for the chosen error-only monitoring scope.
- Current production dependency audit: **0 high, 0 critical, 5 moderate**. Audit exits 1 for those residual findings. Machine evidence is `dependency-audit-current.json`; no unreviewed major SDK upgrade was applied.

## Accepted behavior

Managed generation uses an owner-bound durable request, atomic quota/configured budget reservation, a single execution claim, bounded recent context and canonical output language. Success appears only after the authoritative message pair commits. Legacy provider entry points are default-off and forced off in managed mode. The UI does not save the generated pair again. Root reproduced and fixed disappearance of a completed turn when the next request arrived before history caught up; actual DOM coverage preserves the prior server-owned pair without duplicate persistence.

CSP derives exact configured origins, including Convex WSS, and rejects unsafe origins. Error monitoring is explicitly opt-in in live production, uses the strict payload allowlist and only the necessary browser error/rejection and Next error entry points. Build telemetry is disabled; source-map/release publication is separately opt-in. The scoped monitoring/header/preflight/build-policy run passed 75 tests. Actual delivery, authentication and network behavior remain staging checks.

Consent withdrawal closes source eligibility immediately and idempotently revokes grants, retires copies and removes actual release membership/counts with bounded continuations. Direct release/evaluation operations obey the capability and current-rights checks; evaluation/training membership guards apply to both directions. Root's four initially failing regressions now pass. Additional root checks cover excessive membership histories and a persistent withdrawal marker after a stale status change. Historical count drift and external copies are not claimed repaired. Dataset release remains disabled pending rights semantics, historical reconciliation and evaluation evidence.

Account export is explicitly partial: a safe profile and seven existing indexed list projections, at most 1,000 rows each with a 1,001-row sentinel and coverage/truncation metadata. Ownership always comes from auth. The current client supplies an identity assertion; the server accepts it optionally for older authenticated callers. Guests are rejected. Incomplete account deletion fails after authentication without writes. Settings distinguish sign-in identity management from Samiati data deletion. Root reproduced and fixed an A-to-B-to-A stale-download race. The inventory matches all **57 schema tables** and explicitly covers **15 storage/external categories**. Full erasure, retention decisions and staffed/exercised support are unresolved.

## Private handoff and optional wiki acceptance, 11 November

Root accepted the private handoff and wiki disablement after independent review. The handoff stores one bounded tab draft, sends only a validated opaque token through sign-in/sign-up, consumes it for the ready account and requires explicit Send. Root reproduced and fixed duplicate-token URLs leaving the dashboard blank/restoring in connected and missing-provider modes. Seven handoff/lifecycle suites pass 69 tests; full combined suite passes 601 tests across 55 files. Types, formatting and global lint (0 errors/194 warnings) pass, and a fresh demo build again generated 76 pages with telemetry/publication disabled.

The wiki route and old public limiter reject before DB/network work; current related-content helpers never transmit the question to Wikipedia/Commons. Six relevant suites pass 55 tests. Static third-party image URLs and historical provider copies are separate. Handoff TTL limits restoration eligibility, not timed physical erasure in inactive tabs. Actual Clerk navigation remains staging evidence.

## Next local work

Remaining R05 social/DM/community/read API boundaries and R09 matching route/paid-surface restrictions plus a working waitlist destination are split into DEFERRED_SOCIAL_CONTRACT.md and BETA_ROUTE_CONTRACT.md. A root-owned pure betaScope module supplies the shared interface; both leaves require independent review. Their implementation is outside the accepted source checkpoint above. Full erasure/retention/support and external release evidence remain open.

## External release gates

Provider/model access and contractual evidence; actual language quality; configured invites, budgets and kill switches; staging auth/refresh/reconnect/captcha; two-account/two-device recovery; telemetry event/alert; backup restore/rollback; complete account lifecycle and rights; remaining deferred public surfaces; hosted CI; and the cohort observation window remain required in `docs/PRODUCTION_RUNBOOK.md`. No commit, push, deployment, paid inference, training or actual data erasure was performed.
