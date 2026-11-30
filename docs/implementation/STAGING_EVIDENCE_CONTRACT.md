# Read-only staging evidence preparation

Luna implementation; Sol review. Do the work yourself, no agents. Shared local checkout.

## Deliverable

Repair the existing scripts/ui-smoke.mjs, which incorrectly requires HTTP 200 for / and /onboarding even though the app deliberately redirects them. Turn it into a useful bounded, read-only HTTP check and prepare a practical operator evidence pack for runbook R12/R13. This prepares external verification; it does not perform it.

## Owned paths

- scripts/ui-smoke.mjs (existing CLI; keep a straightforward node scripts/ui-smoke.mjs <origin> invocation)
- NEW tests/ui-smoke.test.ts
- NEW docs/implementation/STAGING_EVIDENCE_PACK.md (operator instructions and blank evidence templates)
- NEW docs/implementation/STAGING_EVIDENCE_REPORT.md; canonical gates/staging-evidence-pack.md

Do not edit source/backend, proxy, package/schema/config/generated files, waitlist files/tests, root runbook/PLAN/integration reports, other scripts or user work. A separate disjoint Luna leaf is correcting waitlist admission. Root removed a fabricated settings moderator assignment; preserve it.

## Runner requirements

Require an explicit HTTP(S) origin with no credentials, query, fragment or non-root path. Never default to a deployed/public service. Fetch only a small reviewed set of public/core GET routes; no registrations, inference, writes, auth tokens/cookies or browser execution. Use redirect manual and route-specific accepted statuses/known same-origin redirect paths; / and /onboarding may be 307/308 to /dashboard or an actual 200. Unexpected and external redirects fail. Do not treat any 200 as proof of signed-in flows or model readiness; detect the existing Next runtime error markers. Network errors/timeouts and HTTP failures fail with controlled output and a nonzero CLI exit. Never print raw response HTML, redirect query values, headers, cookies, configured secrets or raw thrown error text. Print safe route/status/reason evidence. Keep CLI work behind a main-entry guard and export a testable runner/helper so mocked tests never make real requests. Use standard Node APIs, no dependencies. Preserve line endings/UTF-8 and existing nearby work.

Use mock fetch tests for intentional redirects, wrong/foreign redirects, non-200, Next error HTML, failures/timeouts, origin injection/credential rejection, no accidental CLI execution on import, and sanitized output. Do not add tests that only mirror a literal route array. Only rerun relevant checks; root owns final global checks/build.

## Operator pack

Give concrete steps and blank result fields for identifying an isolated nonproduction frontend/backend commit/version, provider/model revision and permitted languages, explicit demo/live preflight, signed-out/in Clerk recovery (including four exact legacy auth handoffs), CSP reconnect/captcha, private guest handoff, account A-B-A and two-device durable history, duplicate/timeout/quota/budget/provider outcomes, actual native-speaker quality decisions, responsive/mobile/accessibility, configured waitlist/default-off controls, safe error-monitoring delivery, hosted CI, backup export/isolated restore verification and known-safe rollback. Separate app reserve units from actual invoices/provider controls, and partial account export/disabled deletion from complete erasure/staffed support. Do not invent retention rules, founder budgets, on-call owners, deployed IDs or successful evidence. Preserve disabled billing/social/calls/Changa/dataset release. Identify which observations need a human, credentialed staging access or a separately approved operation. Do not present a deployment/restore command as something already run or silently target production.

Read existing runbook section 13 and current docs/implementation reports/contracts for accurate behavior. Existing source evidence is 869 tests / 61 files and a 77-page demo build before ongoing waitlist/settings corrections. Use installed tools/docs or primary vendor documentation when exact mutable CLI syntax is needed; no live app/provider/account calls. No server/browser start, actual HTTP request to any app, deployment/settings, registration, production data, telemetry, training, commit/push or secret access. Record four implementation passes, exact test/lint/format/syntax results and remaining limits. G1/G2 may close on proof; leave G3 for root review.
