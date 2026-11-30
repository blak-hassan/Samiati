# Beta scope integration review - accepted local checkpoint, 17 November 2026

This is local source evidence for the free text beta. No deployment, registration, real provider request, production data, browser session or hosted CI result is claimed.

**Current extended local result, 17 November:** 945 passing tests across 67 files, frontend TypeScript, source/lock formatting, lint with zero errors / 193 warnings, and a 77-page explicit demo build in 28.48 seconds. The stable TypeScript ESLint 8.73.0 / minimatch 11.0.9 repair is independently accepted with unchanged rules, configuration and direct specifications. Both fresh root dependency audits have zero findings. Supported ESLint-major migration remains open on three plugin peer ranges. Node 24 is declared and selected locally/in CI; hosted runtime remains unverified. Earlier sections preserve review history; this checkpoint supersedes their pending-work notes. Full erasure and public launch still depend on policy, implementation and external evidence.

## Accepted backend boundary

The runtime-checked manifest classifies 68 registered exports across 21 assigned modules: 46 deferred operations reject before context access, and 22 account/owner-cleanup handlers remain. The fixed policy in config/betaScope.ts cannot be reopened with an environment flag or account role. Both Sol and an independent backend reviewer checked ordering and retained authorization. The named backend gate is accepted; it is not a whole-schema authorization audit.

Root additionally reproduced a retained public-profile preference leak and changed users.getProfile to return explicitly allowlisted public fields. Full owner data, private-profile rejection and public moderator badges remain. Three real Convex tests cover anonymous/foreign reads, owner access and the existing moderator/admin-only backfill. No backfill authorization change was needed. The canonical retained-profile review and deferred-social gates are each 3/3 locally accepted.

## Frontend candidate and review corrections

The policy includes every one of 61 actual dashboard page files and 13 catch-all aliases. Deferred social, Discover, calls, Changa, billing and checkout routes suppress page-owned SDK hooks, and account settings synchronization is inside the dashboard boundary. Public /waitlist is linked from pricing and unavailable notices; mocked registration success/failure and demo/no-provider no-submit behavior pass.

Root found and reproduced two missing-provider editor crashes. The dashboard wrapper now shows the existing disconnected-account notice before edit-profile or settings/languages hooks mount. Four regressions cover both editors with normal and trailing-slash paths using a real Convex hook. The old styled notice alone is mocked in that harness; TypeScript and the pending production build cover its actual imports. The route inventory test now also reads the filesystem rather than relying solely on a manually copied list.

At first intake, ChangePasswordScreen collected unused passwords, ResetPasswordFlow fabricated link-sent/change success, and the direct dashboard success route claimed an unverified change. That password correction is now accepted, as recorded below. Final route-wave acceptance remains open for the subsequent waitlist admission correction and final combined checks. No custom password backend or credential collection was introduced.

## Observed checks before the password correction

- Full npm test: **849 passed / 59 files**, zero failures; machine-readable evidence in tests-current.json.
- Frontend TypeScript and strict scoped backend types: passed.
- Global lint: **zero errors / 193 warnings**, recorded in lint-current.json. Source formatting passed.
- Root account/privacy/backend batch: eight suites / 87 tests. Independent backend reviewer: six suites / 34 tests. Root route/waitlist/profile batch: three suites / 244 tests.
- Last accepted production demo build predates this route wave: 76 pages. A new build is required after password-route correction; /waitlist has not yet been included in an accepted build checkpoint.

The semantic comparison artifact for 17 backend files is an intake snapshot before the deliberate retained-profile projection change. It supports preservation review and does not describe every final diff as guard-only.

## Release requirements still open

Real Clerk authentication/recovery and CSP behavior, account switching/reconnect/two-device history, target provider/model readiness, language-speaker quality review, deployed invite/capability/budget settings and invoice reconciliation, hosted CI, monitoring delivery/alerts, backup restore/rollback and an observed launch window remain external evidence. Full erasure, explicit retention decisions, staffed/exercised support, source/external withdrawal limits and dataset rights semantics remain unresolved. Dataset release and deferred product surfaces stay disabled. Agent parallelism reduces implementation effort; it does not replace these gates or guarantee a launch date.


## Subsequent password acceptance and remaining local follow-ups

Sol accepted the password correction after reproducing three inherited-key route failures and four Proxy recovery denials. The real route now rejects inherited keys, exposes no unsupported named page export, and its four exact public recovery handoffs remain reachable while signed out. Other protected paths still require sign-in. Four relevant suites passed 42 tests; the latest full source checkpoint passed 869 tests in 61 files, frontend types, source formatting and lint with zero errors / 193 warnings. A repeated explicit demo build compiled/typechecked/generated 77 pages with telemetry/publication disabled. The fresh 11 November production audit remains 0 high/critical and 5 moderate Sentry-chain findings (audit-production-2026-11-11.json).

Root then removed SettingsPage's unused fabricated moderator assignment. Direct backend review of the waitlist found anonymous visitorId values can mint unlimited records. WAITLIST_ADMISSION_CONTRACT.md scopes default-off, authenticated, account-owned registration with an atomic server-owned daily volume ceiling and truthful interest copy. STAGING_EVIDENCE_CONTRACT.md separately repairs the redirect-blind HTTP smoke runner and prepares operator evidence templates. Both are local follow-ups before final route-wave acceptance and a new integrated rerun; no registration was sent and no staging/operations proof is implied.

The staging-evidence leaf is now locally accepted (3/3): root reproduced/fixed credential-bearing redirect acceptance and transport lifecycle gaps, added actual CLI subprocess checks with injected mocked fetch, and passed 20 scoped tests plus strict runner/test types, lint, format and syntax. Independent worksheet review corrected retained Changa API expectations and clarified intentional opaque handoff tokens and pending waitlist policy. The worksheet remains unexecuted. Waitlist review and the final repository checks/build are still pending; the 869-test snapshot above is historical until that rerun.


## Final local acceptance, 15 November

Sol reviewed the completed waitlist and resolved the independent review findings. Default-off intake now uses authenticated nonguest ownership, optional expected-subject assertions, idempotent owner records and one atomic server-owned UTC-day volume counter. Legacy anonymous rows remain untouched and cannot be claimed through visitorId. Root reproduced/fixed premature private status queries before Convex authentication and stale success during unresolved auth. Pricing and FAQ now describe interest registration and unavailable paid/social/voice surfaces accurately. Six backend cases and nine DOM cases pass; combined with the 20-case smoke suite, the focused batch is 35 tests. Real backend concurrency, Clerk sessions and abuse fairness remain staging evidence.

Final source verification: **900/900 tests in 64 files**, frontend TypeScript, strict waitlist backend/test types, source formatting and global lint **0 errors / 193 warnings**. A fresh Next16.4.5 demo build compiled/typechecked/generated **77 pages**, including /waitlist. Build process selected explicit demo mode, source-map publication off, empty Sentry upload token and Next telemetry off; no hosted environment was changed. Fresh production npm audit on 15 November reports **0 high/critical and 5 moderate** Sentry-chain entries. Those residual advisories are not claimed fixed. Evidence: tests-current.json, lint-current.json and audit-production-2026-11-15.json.

The local branch gate is 4/4; waitlist and beta-route leaf gates are each 3/3. The prepared staging tool/worksheet is accepted separately, while every external observation remains blank/unverified. No full erasure, staffed support operation, live auth/provider/language quality, actual invoice cap, hosted CI, alert receipt, restore, rollback, deployed policy or production observation is established by these tests. Paid checkout, voice/calls, broad social/Discover and dataset publication remain deferred. Optional training is outside this beta checkpoint. No commits, pushes, deployments or real registrations were performed.


## Conversation export extension, 16 November

The conversation-export gate is 3/3 locally accepted. Root corrected 13 reproduced validation/pagination/lifecycle failures and passed 92 focused tests, full **941-test / 66-file** integration, frontend types, source formatting and lint **0 errors / 193 warnings**. The final demo build generated **77 pages** in **29.79 seconds**, with telemetry/publication disabled. No backend/schema/dependency interfaces changed; owner checks are reused on every read. The inventory still matches 57 schema tables. Two pre-existing local-preview files received formatting cleanup without intentional behavior changes.

The separate archive has explicit partial/non-snapshot coverage and operation/request/byte bounds. Authentication-readiness changes and cancel invalidate stale work, including A-B-A. No real user export, erasure, provider call or staging session was used. The founder confirmed no retention/public-content policy is approved yet; full erasure remains disabled. The existing dependency audit is dated 15 November, not rerun by this feature.

## 16 November: patched monitoring dependency and SDK boundary

Sol accepted exact Sentry11.11.0 and the patched glob14.0.6/minimatch11.0.8 production path. Node24 is declared in the manifest/lock and selected by .nvmrc/CI; hosted versions are still unknown. Root independently reproduced explicit log/metric emission, inherited sampled-parent spans and raw scope/capture attachments, then closed them with explicit drop hooks, explicit tracing vetoes, disabled client reports and attachment removal. The final installed-SDK tests block network and inspect in-memory envelopes.

Current root evidence: 945 tests/67files, TypeScript, source format, lint0errors/193warnings, demo77pages in36.47seconds, and zero production audit findings. The full audit retains13 development-tooling package entries (10moderate/3high). See SENTRY11_MIGRATION_REPORT.md, the3/3 canonical gate and BUILD_CHECKPOINT.md. No real telemetry, deployment or account lifecycle operation occurred. The founder has confirmed no retention/public-content policy is approved; deletion stays disabled.

## 16 November: compatible tooling and complete lock review

Sol accepted the compatible ESLint/Vitest repair after reproducing incomplete optional WASM dependencies and an incompatible Vite esbuild peer. Three missing parent metadata records were filled from an ordinary npm resolver fixture; orphan metadata was removed. Full virtual lock validation now exits 0, and CI runs it after installation. Direct production/runtime specifications and product/source behavior are preserved.

Final root proof: 945 tests / 67 files, frontend types, source/owned formatting, lint with zero errors / 193 warnings, a fresh locked install and a 77-page demo build in 46.9 seconds. Production audit is zero; full audit is seven moderate package entries / one advisory / zero high-critical findings. Three installed optional-platform residue entries are documented separately. The bounded gate is 3/3; [supported toolchain requirements](gates/toolchain-support.md) remain open, with no residual risk accepted. Current artifacts are linked by [dev-tooling-root-verification.json](dev-tooling-root-verification.json). Hosted CI/runtime, non-Windows/WASM behavior, live services and policy approval are not established.

## 17 November: stable TypeScript ESLint advisory closed

Root and independent review accepted the12-record stable update with unchanged manifest/config/production records and preserved optional/peer corrections. Both current root audits report zero findings. Seven recalculated effective configurations and eleven ignore outcomes match the baseline. Final proof is945 tests/67files, types, source/lock format, lint0errors/193warnings and a77-page demo build in28.48seconds. Stable repair gate3/3; supported ESLint-major gate remains open. No policy, hosted CI, staging, live-service or deployment approval is implied. Details: [stable repair report](STABLE_TYPESCRIPT_ESLINT_REPORT.md).
