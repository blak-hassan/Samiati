# Staging evidence pack — operator worksheet

**Status: prepared, not executed.** This pack is for an isolated nonproduction environment. It contains no deployment identifiers or successful staging observations. Do not copy production credentials, data, URLs, or account records into the evidence. Record evidence locations and redacted outcomes only.

Root accepted the extended local candidate on 17 November: 945 tests across 67 files, frontend types, source/lock formatting, lint with zero errors / 193 warnings, and 77 demo pages. It includes stable TypeScript ESLint 8.73.0 / minimatch 11.0.9 with unchanged lint rules. Both current dependency audits have zero findings; supported ESLint-major migration remains open on import, JSX accessibility and React peers. These are local source results, not staging evidence. Record the exact deployed candidate and repeat appropriate checks after changes.

## 1. Freeze the candidate and isolate the environment

Before browser/provider work, the release operator identifies a dedicated staging frontend project/environment and a separate nonproduction Convex deployment. Verify from the host consoles that neither target aliases production, shares production data, nor receives production writes. Use synthetic accounts and records. Do not derive a deployment ID from local files or infer isolation from a URL name.

| Candidate identity                                                 | Record actual value / evidence link |
| ------------------------------------------------------------------ | ----------------------------------- |
| Frontend host/project and environment (nonproduction confirmed by) |                                     |
| Staging frontend URL and confirmation it is not production         |                                     |
| Frontend commit SHA/build identifier                               |                                     |
| Backend provider/project and nonproduction deployment identity     |                                     |
| Backend commit/version and schema/API revision                     |                                     |
| Runtime/dependency lock revision                                   |                                     |
| Provider name, model identifier, immutable revision, endpoint type |                                     |
| Prompt/system policy revision                                      |                                     |
| Exact enabled languages, varieties, tasks and directions           |                                     |
| Approver for any bounded live provider use                         |                                     |
| Evidence folder/access policy                                      |                                     |

**Stop** if frontend/backend identity, data isolation, model revision or permitted language set cannot be established. Do not paste environment values, keys, cookies, full prompts or user content into this worksheet.

## 2. Build mode, hosted CI and public HTTP check

1. Run the candidate's hosted CI on the exact recorded commit. Keep the provider-free demo build separate from the credentialed staging deployment. For a production build, the web preflight requires explicit `NEXT_PUBLIC_APP_MODE=demo|live`; live mode also validates the configured HTTPS Convex URL, Clerk key classes, Clerk issuer origin and app origin. Inspect names/presence and preflight outcome only, never values. The deployment preflight is not proof of backend authorization, invite policy, worker state or provider readiness.
2. Record hosted CI workflow/run URL, commit, every required job result, artifact retention and any skipped/conditional job. Confirm both build and deployed server use Node `>=24.11.1 <25`; `.nvmrc` and CI selection alone do not prove hosted versions. A local pass cannot substitute for hosted CI.
3. From an operator shell, invoke the read-only check only against the explicitly reviewed staging origin: `node scripts/ui-smoke.mjs https://<approved-staging-origin>`. Do not omit the origin. It requests only `GET /`, `/onboarding`, `/languages`, and `/waitlist`, with manual redirects. The first two may return 200 or 307/308 to same-origin `/dashboard`; unexpected/foreign redirects, non-200 public pages, runtime error markers, timeouts and network failures fail. It does not follow redirects or prove authenticated routes, JavaScript interaction or backend health.

| Check                                             | Result / artifact / issue |
| ------------------------------------------------- | ------------------------- |
| Hosted CI URL and commit match candidate          |                           |
| Required workflow jobs and artifacts              |                           |
| Explicit mode and preflight result (names only)   |                           |
| Public HTTP runner command target and safe output |                           |
| Open failure and owner                            |                           |

## 3. Clerk, recovery handoffs and CSP

Credentialed staging access and a human operator are required. Use dedicated synthetic test identities, never real user accounts. For each check record timestamp, browser/device, identity label such as `Account A` (no email), expected result, observed result, and a redacted screenshot/video or provider event reference.

1. Signed out: open the staging sign-in entry, complete Clerk sign-in, verify return to the intended public/core route, refresh, and verify the session is retained. Repeat sign-out, expired/invalid session, token refresh and session renewal. Confirm protected routes remain protected when signed out and one account cannot open another account's private route/data.
2. Exercise the four exact legacy recovery handoffs while signed out and signed in: `/auth/forgot-password`, `/auth/reset-link-sent`, `/auth/set-new-password`, and `/auth/password-changed`. Verify they remain reachable through the exact public exceptions, show truthful handoff/guidance, and never claim a message was sent or password changed without provider confirmation. `/forgot-password` is the canonical sign-in recovery destination. Complete a real recovery only with a dedicated test account, a credentialed Clerk staging session, and an explicitly approved test mailbox; verify delivered link, expiry/replay behavior and resulting sign-in. No app password mutation is implemented by these legacy pages.
3. In the browser, sign in and refresh while the Convex WebSocket reconnects. Verify actual staging Clerk script/API/token-refresh and CAPTCHA/bot-protection requests satisfy the configured exact-origin CSP, with no CSP console violation or credential leakage. Confirm failed reconnect has a recoverable truthful state. The configured CSP intentionally does not grant broad `*.protect.clerk.com` wildcards; if actual staging CAPTCHA requires additional hosts, document the exact vendor-required origin and route it for a separately reviewed code/config change.
4. Test the private guest draft handoff with synthetic non-sensitive text: explicit sign-in handoff, return, one-time bounded restoration, no private prompt in URL/history/referrer, no automatic inference, and send only after a separate explicit action. Exercise expired, duplicate, tampered and account-changed tokens. A validated opaque UUID intentionally appears in the authentication/return URL and is removed from the active URL after handling; this does not promise erasure of all historical browser entries. Private prompt text must never appear in a URL, and neither prompt nor token belongs in telemetry.

| Journey                                                     | Browser/device and evidence reference | Pass/fail, defects and follow-up |
| ----------------------------------------------------------- | ------------------------------------- | -------------------------------- |
| Signed-out sign-in and protected-route denial               |                                       |                                  |
| Signed-in session, refresh and token renewal                |                                       |                                  |
| `/auth/forgot-password`                                     |                                       |                                  |
| `/auth/reset-link-sent`                                     |                                       |                                  |
| `/auth/set-new-password`                                    |                                       |                                  |
| `/auth/password-changed`                                    |                                       |                                  |
| Approved test-account recovery email and completed recovery |                                       |                                  |
| CSP, Convex reconnect and CAPTCHA/bot challenge             |                                       |                                  |
| Private guest handoff, replay/expiry and URL/privacy checks |                                       |                                  |

## 4. Account ownership, durable history and language quality

Use two dedicated staging accounts (`A`, `B`) and two independent browser profiles/devices. Seed only synthetic prompts. Have a second human reviewer compare the account boundary and language evidence.

1. In A, submit a harmless test prompt in each explicitly enabled task/language/direction. Refresh, close/reopen, then sign in to the same account on device 2. Confirm the expected durable history and message order appear on both devices. Verify A's history is not visible to B or signed out.
2. In browser profile 1, run the sequence A → sign out → B → sign out → A without clearing site storage between steps. At every transition, inspect history, drafts, cached profile/settings and pending asynchronous results. No A data may appear during B, and no stale B result may contaminate the final A session.
3. Check duplicate submit/double click, request timeout, offline/reconnect, quota exhaustion, backend/provider failure, retry behavior, concurrent tabs and page reload during pending work. Confirm no duplicate committed turn, accurate user-facing failure, correct allowance behavior, and no success before durable completion. Distinguish application reservation units from provider usage and invoices.
4. Native speakers for each proposed enabled language/variety review frozen examples covering the actual supported tasks, direction, code-switching, names/numbers, context and safety. Record set/version/hash, evaluator identity/qualification (with consent), blind rubric, independent decisions, disagreement resolution, defects and explicit release decision. A model label, generated sample or non-native review is not a language-quality pass. Keep any language/task without an affirmative human decision disabled.

| Case / language / direction                                     | Account/device | Evidence reference | Human decision / defect / owner |
| --------------------------------------------------------------- | -------------- | ------------------ | ------------------------------- |
| A refresh and reopen                                            |                |                    |                                 |
| A on second device                                              |                |                    |                                 |
| A → B → A same browser                                          |                |                    |                                 |
| B and signed-out foreign-history denial                         |                |                    |                                 |
| Duplicate, timeout, quota, retry and provider failure           |                |                    |                                 |
| Native-speaker evaluation set and decision per enabled language |                |                    |                                 |

## 5. Responsive, mobile and accessibility review

Human QA must use real browser/device accessibility behavior. Cover a narrow phone viewport and at least one actual mobile browser/device, tablet and desktop; portrait and landscape; touch targets; zoom/reflow; virtual keyboard obstruction; slow/offline reconnect; loading/empty/error states; and any intended assistive-technology combination. Keyboard-only checks include visible focus, logical order, dialogs/escape, labels, validation and no keyboard trap. Screen-reader checks include page titles/headings, landmarks, form names/errors, status announcements, language attributes and chat history updates. Capture defects and exact browser/OS/assistive-technology versions. Automated DOM checks are supporting evidence, not a substitute.

| Browser/device/viewport | OS and assistive technology | Journeys and WCAG criteria reviewed | Result / artifact / defect |
| ----------------------- | --------------------------- | ----------------------------------- | -------------------------- |
|                         |                             |                                     |                            |

## 6. Waitlist, disabled surfaces and operational controls

With an authorized staging operator, inspect deployed policy by variable name and safe enabled/disabled outcome without copying values. The locally accepted waitlist implementation requires exact server-side `SAMIATI_ENABLE_WAITLIST=true` plus valid positive `SAMIATI_WAITLIST_DAILY_JOIN_LIMIT` (maximum 1000); registration is closed when configuration is absent or malformed. Verify that the deployed code matches the accepted candidate before using this procedure. This is a global UTC-day volume ceiling, not bot prevention, per-person fairness or a provider billing limit. Verify disabled behavior before any enabled registration test. An actual registration is a write and must fall within the authorized synthetic staging test scope; do not perform it as evidence preparation.

Verify hosted backend policy and direct API behavior for deferred social/DM/community, calls, Changa intake/worker/release, dataset release, discover workers, voice, SMS, billing and recurring jobs. Navigation hiding is insufficient: the named closed operations and scheduled jobs must remain denied/absent under the reviewed staging configuration. Changa review pages are deferred, while retained review, withdrawal and retirement APIs keep their existing authentication/role/ownership rules; do not expect every Changa handler to reject. Record deployed policy evidence rather than infer it from source defaults.

| Control                                       | Expected staging state                 | Safe evidence reference / actual state |
| --------------------------------------------- | -------------------------------------- | -------------------------------------- |
| Waitlist admission                            | Default-off unless separately approved |                                        |
| Social, DM/community and deferred direct APIs | Disabled/restricted                    |                                        |
| Calls, voice, SMS and discover workers        | Disabled                               |                                        |
| Billing, renewal and checkout                 | Disabled                               |                                        |
| Changa intake/worker/export/release           | Disabled                               |                                        |
| Retained Changa review/withdrawal/retirement  | Existing auth/role/owner rules         |                                        |
| Dataset release/training/publication          | Disabled                               |                                        |

## 7. Cost, provider failures and monitoring delivery

The current error-only SDK is Sentry 11.11.0. Verify the selected host's browser
compatibility floor (the SDK drops Safari 14) and any alerts/dashboard filters
that depend on Vercel environment naming (the default loses the `vercel-`
prefix). Logs, metrics, legacy transactions and attachments are dropped;
explicit sampling vetoes block parent and environment overrides, and Sentry
OpenTelemetry setup is disabled. Local in-memory tests do not prove delivery.

First run deterministic mock/fault scenarios in CI or an isolated harness: concurrent duplicate request, timeout before/after provider acceptance, provider 429/retry-after, 5xx, malformed response, worker unavailable, quota exhaustion, configured reserve-unit exhaustion and safe retry. Record whether a request was reserved, claimed, committed, refunded or left uncertain. Do not retry automatically unless the contract specifies it. Then, only after separate budget/provider approval, run the smallest agreed live sample in isolated staging and reconcile request IDs and provider invoice/usage records. Do not invent a budget or treat application reserve units as the provider's hard billing cap. Per-request pricing, dedicated GPU warm/minimum charges and invoices must be considered separately.

Monitoring requires a separate approved staging action: verify opt-in and privacy configuration by name/presence, send one synthetic non-user event, inspect the received event for allowlisted fields only, and confirm the configured alert reaches the designated operator. Do not include a real prompt, account email, URL query, cookie, header, attachment or raw exception. Record actual alert recipient/role in the restricted incident system, not this public worksheet. Independently prove Convex function failures, usage/quota, deployment health and provider errors have suitable monitoring; Sentry browser/Next events do not cover those systems. No on-call person is assigned by this pack.

| Scenario / system                                         | Reserved app units | Provider request/invoice reference | Outcome, alert and evidence |
| --------------------------------------------------------- | ------------------ | ---------------------------------- | --------------------------- |
| Mock duplicate / timeout / quota / provider failure suite |                    | N/A or mock                        |                             |
| Separately approved bounded real sample                   |                    |                                    |                             |
| Synthetic privacy-safe Sentry event and alert             |                    | N/A                                |                             |
| Convex health, error, quota and provider monitoring       |                    |                                    |                             |

## 8. Lifecycle, backup, isolated restore and rollback

The basic JSON account export remains intentionally partial: a safe profile plus up to 1,000 rows from each of seven indexed datasets. A separate explicit conversation-text NDJSON archive pages owner-checked history APIs, with a 20 MiB total-byte cap, 20,000 data records and 1,000 requests. It omits unsupported sender types and other fields/systems, reports limit stops, and does not provide a point-in-time snapshot. Both downloads declare `complete: false`; generation records, Changa, billing and other account/device/provider data remain outside their coverage. Verify cancel, A-B-A, authentication-readiness changes, partial warnings and zero stale downloads with synthetic data. `deleteAccount` rejects without writes; full erasure remains unimplemented. Identity-provider deletion is separate. A support address exists, but staffing, identity verification, response timing and an exercised table-complete process are unverified. The source inventory covers 57 schema tables and 15 storage/external categories; this is an inventory, not an approved retention schedule. Do not promise complete export, erasure, or retention periods. Obtain an explicit legal/product owner decision for retention, legal holds and provider/external copies before publishing a policy.

An authorized operator must choose the host's current documented export method, exact isolated restore target and recovery plan. Record the host, tool and version, reviewed command/procedure and safeguards in the restricted operations record. **No export, restore, rollback or deployment command is run by this pack.** Never target production for a rehearsal. Verify and record the target identity immediately before restore; use an additional reviewer when available. Use synthetic or approved scrubbed data; preserve access controls. Compare pre/post record counts, table coverage, checksums, storage-object references, schema compatibility and access controls. Do not import an old snapshot over live writes. Record measured recovery duration; do not pre-fill recovery-time objectives.

Rollback rehearsal uses only an isolated staging deployment and a known-safe, reviewed frontend/backend/provider configuration pair. Confirm compatibility, kill switches and worker/cron behavior, then roll back under an approved change window and repeat sign-in, private-history, capability and quota smoke checks. Database restore is a separate potentially destructive action requiring separate approval and post-backup-write reconciliation; prefer compatible forward fixes where safe. This worksheet does not authorize deployment, settings changes, database export/restore, rollback or credential actions.

| Operation                                               | Authorization/change record | Target identity verification/reviewer | Counts/checksums and access evidence | Duration/result/defects |
| ------------------------------------------------------- | --------------------------- | ------------------------------------- | ------------------------------------ | ----------------------- |
| Backup/export preparation (do not attach data here)     |                             |                                       |                                      |                         |
| Restore to isolated nonproduction target                |                             |                                       |                                      |                         |
| Known-safe frontend/backend/provider rollback rehearsal |                             |                                       |                                      |                         |
| Post-rollback auth/history/capability/quota checks      |                             |                                       |                                      |                         |

## 9. Evidence closure record

Every observation needs date/time with timezone, candidate commit, actor role, environment identity, method, artifact reference, result, defects and follow-up owner. Human language/accessibility judgments, credentialed Clerk recovery, provider/invoice outcomes, hosted controls and alert receipt require the relevant human/operator access. Writes, live inference, external notifications, settings changes, export/restore and deployments must stay within recorded authorization and have appropriate evidence/change records. Reuse authorization already given for the same scope; obtain additional authorization only for actions outside it. Keep secrets and user content out of this pack.

| Gate / decision                                                | State: unverified / pass / fail / blocked | Evidence reference | Remaining blocker / decision owner |
| -------------------------------------------------------------- | ----------------------------------------- | ------------------ | ---------------------------------- |
| R12 hosted CI, monitoring, restore and rollback                | Unverified                                |                    |                                    |
| R13 browser/mobile, identity/history and human language review | Unverified                                |                    |                                    |
| Release decision and accepted exclusions                       | Unverified                                |                    |                                    |
