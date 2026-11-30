# Samiati production runbook: accelerated release from the existing codebase

**Changa implementation update, 18 November:** The pilot foundation,
task/private-draft backend, durable text/correction UI and private review/moderation
backend and UI are locally accepted after independent corrections. Latest
source checks pass **1,319 tests across 94 files**, repository types, global lint
(zero errors / 192 warnings) and source/scoped formatting. Private authoritative
metrics and bounded private campaign admission are accepted. Campaign review
added 35 root cases and corrected 11 validation/filtering failures. The last demo
build remains the C02E UI checkpoint in **38.582 seconds**: 77 generation units
and 73 HTML files, at 1,244 tests. No metrics-only rebuild was run. Local C02
contribution/correction and C03 review are complete. C01 authoritative campaign
accounting and allocation/activation integration are implemented and verified
(448 Changa tests pass; 13 new allocation cases), committed at ec48bfa and
d7103c3. C04 campaign/admin/fixtures/consumer integration and C06 final journey
remain open. Next is task/campaign administration, attributable idempotent
fixtures, honest consumer UI and the final text-pilot journey.
New campaigns and approvals remain drafts until that work passes. See
[campaign acceptance](implementation/CHANGA_CAMPAIGN_BOUNDARY_ROOT_REVIEW.md),
[metrics acceptance](implementation/CHANGA_METRICS_ROOT_REVIEW.md),
[correction UI acceptance](implementation/CHANGA_CORRECTION_UI_ROOT_REVIEW.md),
[Changa UI acceptance](implementation/CHANGA_DURABLE_UI_ROOT_REVIEW.md) and the
[Changa implementation plan](implementation/CHANGA_IMPLEMENTATION_PLAN.md).
Deletion/deployment remain aside; full account deletion stays disabled without
an approved policy.

**Revision:** 18 November 2026; baseline audit performed 9 November  
**Repository audited:** `C:\Users\pc\Documents\samiati-1.0`  
**Audit commit:** `ba4179660539b2b9d515c6dc52054e060e09ac6d`  
**Replaces for planning:** supplied `Samiati_20_Day_Production_Runbook.md`  
**Recommended release:** free, invite-limited, text-only beta in **5–7 working days of implementation**, conditional on the gates below.  
**Original illustrative dates (9 November planning):** implementation starts 10 November; earliest beta candidate 16 November, contingency through 18 November. These are conditional planning dates, not a current launch commitment; evidence gates determine the date.  
**Owner:** founder as product/release owner; one integrating engineering agent with up to three parallel implementation/review lanes; native-language reviewers.

## 1. Executive decision

Samiati already has much of the product described as future work in the original plan. Keep Next.js, React, Tailwind/shadcn, Clerk, Convex, the existing visual system, chat interface, settings, legal pages, feedback and contribution infrastructure. The shortest credible path is to repair security and integration gaps, connect durable account-private conversations, prove one available inference backend, validate a small language offering, and rehearse operations.

The source has progressed through locally verified security, durable-history and managed-generation implementation. The arbitrary translation URL, active shared browser-history readers, named unauthorized profile/billing reads and baseline type/build failures have been repaired. The extended 17 November source checkpoint passed **1,145 tests across 83 files**, repository/strict backend TypeScript, formatting, lint with **zero errors / 192 warnings**, and an explicit demo production build (**77 generation units, 73 HTML files**). Bounded waitlist admission, staging-evidence preparation, conversation export, Sentry11.11.0 and the stable TypeScript ESLint8.73.0/minimatch11.0.9 repair are integrated and reviewed. **Last verified production and full dependency audits have zero findings**, with the lock unchanged by this Changa work; the separate supported ESLint-major migration remains open on three plugin peer ranges. It is **not approved for public production traffic**: live provider/language evidence, deployed policy, real identity/history/recovery behavior, complete data-lifecycle handling and operational rehearsal remain unresolved.

AI agents can compress implementation by working on independent files and sharing explicit contracts. They cannot remove provider access requirements, human language evaluation, rights review, real-device testing, deployment propagation or an observation period. Treat the estimate as a conditional work plan, not a delivery guarantee.

**Release scope:** authenticated multilingual text chat, correct selected-language behavior, real conversational context, private durable history, truthful usage limits, basic profile/settings, feedback, privacy/terms/contact, and a functioning waitlist if advertised. Launch only languages that pass evaluation. Keep paid checkout, voice/calls, broad social/Discover features and dataset publication off until separately verified.

This is the maintained audit and implementation runbook. The current status below and dated checkpoints distinguish delivered source from remaining work. Sections 2–4 preserve the 9 November baseline; later backlog/contracts describe acceptance targets, and older checkpoint next-step notes are historical. No part of this document authorizes production deployment, paid resources, DNS changes, training, dataset uploads or credential rotation.

### Current implementation status, 17 November

| ID | Delivered locally | Remaining acceptance / owner |
| --- | --- | --- |
| R01 | Baseline tooling repaired; Sentry11.11.0 and TypeScript ESLint8.73.0/minimatch11.0.9; declared/CI Node24; complete lock, final install and demo build pass; both fresh dependency audits have zero findings | Integrator/operator: supported ESLint-major migration with compatible import/jsx-a11y/react peers and retained rules; hosted CI with complete-lock guard; actual hosted Node24/runtime compatibility |
| R02 | Server-selected translation destinations, HTTPS/config validation and redirect refusal | Operator: review any historical deployment exposure and verify approved provider configuration; rotate exposed credentials only through the authorized secret workflow |
| R03 | Owner-bound billing reads, early private-profile rejection and public allowlists, including retained users.getProfile | QA: real deployed anonymous/foreign/owner checks; no whole-schema authorization claim |
| R04 | Account-owned Convex history, pagination, durable generated pairs, account/view lifecycle isolation; active UI no longer reads or migrates shared legacy chat storage | QA: real sign-out/A-B-A, refresh/reconnect and second-device proof; old bytes on inactive devices are not remotely erased |
| R05 | Invite admission, explicit deployment mode, managed/legacy AI separation, default-off paid/voice/jobs/intake/release controls, named deferred social API and route boundaries | Operator: inspect final hosted flags, invite cohort and direct RPC behavior; fixed beta deferrals cannot be reopened with an environment flag |
| R06 | Shared Hugging Face chat-completion transport, contract/error/deadline tests and managed inference worker | Operator/inference owner: actual model/provider access, revision, terms, availability and a budgeted staging response |
| R07 | Bounded recent conversation context, selected-language instruction and server language capabilities | Native-language reviewers: actual quality, variety/direction and follow-up recall; only passed languages may be advertised |
| R08 | Durable request IDs, atomic quota/reservation units and conversation lock, single worker claim, duplicate/unknown-completion behavior | Founder/operator: approve measured per-request exposure, reconcile real billing and establish actual provider controls; reserve units are not verified invoices or a hard provider billing cap |
| R09 | Private tab handoff without prompt-bearing auth URLs, truthful password recovery, exact legacy recovery exceptions, missing-provider editor fallback, deferred pages and default-off account-owned waitlist with a configured atomic daily volume ceiling | QA/operator: real Clerk, account-ready and waitlist behavior, traffic fairness/abuse monitoring and final enabled policy; interest registration does not deliver notifications |
| R10 | Exact configured Convex HTTPS/WSS and Clerk CSP origins, injection rejection and local configuration tests | QA/operator: real sign-in, refresh, reconnect, captcha and production-domain CSP evidence |
| R11 | Consent/derived-membership withdrawal eligibility, bounded continuations, basic partial JSON export plus a separate bounded conversation-text NDJSON archive, disabled incomplete deletion, inventory of 59 tables and 15 storage/external categories | Founder/operator: retention/public-content decisions, remaining account export coverage, complete erasure or staffed/exercised support, external withdrawal, account re-creation and historical count reconciliation; dataset release stays disabled |
| R12 | CI tests, reviewed Sentry 11 error-only opt-ins with log/metric/transaction/attachment drops and explicit tracing vetoes, disabled build telemetry/publication, bounded HTTP checker and prepared operator evidence pack | Operator: hosted CI/runtime, actual HTTP/browser evidence, alert delivery/environment naming, Convex monitoring, isolated restore and known-safe rollback rehearsal |
| R13 | Extensive mocked/DOM/Convex regressions and reproducible local demo compilation | Human/QA/operator: full real browser/mobile/accessibility journey, native-speaker decisions, deployed policy, cost/failure evidence and an observed launch window |
| R14 | Selected disablement: wiki API/public limiter and question-based optional media are closed before database/network work | Any re-enable requires a separately reviewed trusted limiter and product/privacy design; a flag cannot reopen this implementation |
| R15 | Billing/checkout/renewal surfaces disabled; billing-record privacy repaired | Deferred: sandbox settlement, entitlement, cancellation, replay and reconciliation before collecting money |
| R16 | Existing training assets inventoried; release paths stay closed | Optional research: rights/split/builder/trainer/evaluation repair and reproducible model comparison; no model was trained or released |

The current source evidence is recorded in [BETA_SCOPE_INTEGRATION_REPORT.md](implementation/BETA_SCOPE_INTEGRATION_REPORT.md), with earlier managed-generation/account evidence in [TEXT_BETA_INTEGRATION_REPORT.md](implementation/TEXT_BETA_INTEGRATION_REPORT.md). The 5–7 working-day range remains a conditional planning estimate, not measured elapsed engineering time or a launch commitment. Agent parallelism has shortened the implementation path; external gates still determine release timing.

The requested build recheck passed on 15 November at 14:30 UTC in 66.82 seconds: 77 generated pages and 900 passing tests across 64 files. [BUILD_CHECKPOINT.md](implementation/BUILD_CHECKPOINT.md) records the build log/result, the completed code/build milestones and the remaining real-service, lifecycle/operations and rollout checkpoints. The record was finalized on 16 November; no newer build-input changes were found and no new deployment or live-service verification is implied.

## 2. What changed from the 20-day plan

| Original assumption or activity | Repository evidence | Updated decision |
| --- | --- | --- |
| Spend several days creating design tokens, landing and chat shell | Semantic brown/cream theme, shadcn components, responsive chat, error/retry states, settings and language selector already exist | Retain them; spend focused time on regression checks, accurate copy and broken interactions |
| Treat landing/onboarding as separate built journeys | `/` and `/onboarding` currently redirect to `/dashboard` | Keep chat-first entry deliberately; repair waitlist links rather than rebuild a marketing site |
| Build auth, feedback and quotas from scratch | Clerk/Convex integration, feedback and hourly/daily counters are present | Verify real sessions, ownership and actual enforcement; repair integration gaps |
| Assume saved chats are private backend data | Active UI saves to shared browser-local keys; schema tables alone do not provide private history | Connect account-owned Convex conversations and clear account-specific UI/cache state |
| Implement an English-pivot reasoning system as the default | Active screen calls Sunflower directly; standalone translation is separate | First prove and harden direct multilingual chat; add pivot routing only if measured quality requires it |
| Default reasoning model is Gemini | Active source calls `BlakHasan/Sunflower-Gemma4-E2B`; Gemini CI variable is stale | Keep an available, evaluated baseline. A provider change requires contract and quality evidence |
| TranslateGemma training starts near the end | Existing trainer/notebooks default to `google/gemma-3-4b-it`, with substantial data/template gaps | Repair the existing training workflow in parallel; tuning is optional for beta |
| Discover/Changa are entirely future work | Significant backend/UI and recurring jobs already exist | Preserve assets; gate routes, direct API calls, background jobs and exports independently |
| Build monitoring and CI from nothing | CI and Sentry files exist, but CI omits tests and Sentry delivery is unproven | Finish and prove these integrations |
| One serial task per calendar day | Security, UI, provider work and language evaluation have independent parts | Run three controlled workstreams with a single integrator and shared acceptance gates |

Preserve the original plan's good constraints: no unnecessary rewrite, no production use of coding-subscription credentials, no secrets in source, supported-language claims backed by evaluation, staging before production, and a baseline rollback path.

## 3. Audit scope and measured baseline

Reviewed the supplied attachment plus the app routes, providers, active chat/history path, language metadata, Convex schema and relevant functions, auth/proxy, quotas, billing, SMS/wiki endpoints, consent/curation/evaluation code, scheduled jobs, Python data/training/evaluation tools, notebooks, test configuration and CI. This was a targeted architectural and production-readiness review, not a claim that every source line or every backend endpoint was exhaustively verified.

The initial Git worktree was clean. Installed dependencies were used without reinstalling or updating packages. Local runtime was Node `v24.11.1`, npm `11.6.2`; CI currently selects Node `20`. No live Clerk session, deployed Convex project, paid model response, mobile browser, load test, GPU run or production host was exercised. Local `.env.local` values were not printed. The build loaded that file, which proves neither its correctness nor remote service availability.

| Check performed on 9 November | Actual result | Meaning |
| --- | --- | --- |
| `npm test` | **15 files, 171 tests passed** | Useful unit/handler coverage; not proof of signed-in end-to-end operation |
| `npx --no-install tsc --noEmit --incremental false` | **Failed:** TS1117 at `tests/ui-workflow-handlers.test.ts:170` | Duplicate `@/components/SamiatiLogo` key in a mock-import object |
| `npm run build` | JS compilation succeeded; **build failed** at the same TypeScript error | Not a production-build pass; later build/prerender steps remain unverified |
| `npm run lint -- --format json --output-file ...` | **Stopped** after scanning nested agent checkouts and generated output | Root ESLint scope is not an efficient/reliable CI gate yet; no pass claimed |
| `npx --no-install eslint src convex tests next.config.ts vitest.config.mts --format json --output-file ...` | **0 errors, 193 warnings**, exit 0 | Explicit source-scope baseline; warning categories include unused vars, raw images, hook/compiler warnings and fonts |
| `npm run format:check` | **Failed:** formatting issues in **220 source files** | Existing CI fails this gate; isolate mechanical formatting from functional changes |
| `npm audit --omit=dev --json` | **13 affected package entries:** 2 critical, 6 high, 5 moderate | Registry report, not 13 demonstrated exploitable vulnerabilities. Triage affected paths and update safely |
| `node scripts/ui-smoke.mjs <origin>` | **Not run** | Existing HTTP script assumes all routes return 200, despite intentional redirects |

Supporting record: [audit baseline](runbook-review/BASELINE.md) and [registry dependency report](runbook-review/dependency-audit.json). Re-run all checks after fixes; these counts describe the audited commit only.

Dependency triage is an early launch task. The registry flags direct `next`, `@sentry/nextjs` and `zod`, plus transitive packages. Verify each advisory against the deployed path. For example, the vendor's [Next.js image advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw) identifies a glibc Linux/image-library condition; Windows testing does not establish Linux deployment safety. The [Sentry advisory](https://github.com/getsentry/sentry-javascript/security/advisories/GHSA-mchm-gjx6-7h55) has tunnel/webpack conditions absent from the observed Turbopack configuration, and vendor severity differs from the registry report. Record that distinction. Select compatible patched releases covering **all** applicable advisories; do not treat a single minimum patch or `npm audit fix --force` as the release plan.

## 4. Architecture at the audited baseline and assets to preserve

| Area | Current implementation | Production interpretation |
| --- | --- | --- |
| Framework | `package.json`: Next `16.3.1`, React `19.2.3`, Tailwind 4, TypeScript, Clerk 6, Convex 1, Sentry 10 | Lockfile is `package-lock.json`; use npm. Patch security issues without a stack rewrite |
| Routing | `src/app`, `src/proxy.ts`, explicit dashboard pages plus `[slug]` screen mapping | Proxy allows guest dashboard routes; every private backend function still needs authorization |
| Auth | `ClerkClientProvider`, `ConvexClientProvider`, `UserSync`, `convex/auth.config.ts`, user helpers | Configured in source; production login, JWT issuer/template and account synchronization need staging proof |
| Product language catalogue | `src/lib/productLanguages.ts`; selector derives configured entries | Good starting catalogue; configured does not mean tested or enabled server-side |
| Active inference | `HomeSearchScreen.tsx` → `api.sunflower.search` → HF-shaped chat request | Direct multilingual Q&A; provider contract and multi-turn context are incomplete |
| Other AI paths | `convex/chat.ts`, `sunflower.sendMessage`, `translate.ts`, `asr.ts`, `tts.ts` | Multiple public surfaces must be secured/gated even if the UI does not call them |
| Chat persistence | Dashboard and saved-conversation screen → `localConversationService` | Fixed keys are not account-private or cross-device; backend tables exist but are not the active UI store |
| Quotas | `convex/lib/aiSecurity.ts`, `aiQuota.ts`, `rateLimit.ts` | Identity checks and counters exist; tier, monthly usage and application spend are not integrated |
| Payments | Paystack actions, billing tables, checkout/subscription UI, callback route | Partial purchase and lifecycle system; do not collect money during the accelerated free beta |
| Contributions | Changa tasks, consent, reviews, curation, frozen evaluation sets and release membership | Substantial existing asset; fresh-consent checks and withdrawal propagation need repair before export |
| Social and discovery | Posts, DMs, communities, feed, moderation, RSS/enrichment jobs | Larger attack/operational surface than the beta needs; keep gated until independently verified |
| Operations | CI, security headers, Sentry files, error boundaries | Partial foundations, not proven alerting, restore or deployment automation |
| Training | Three builders, social scraper, trainer, FLORES evaluator, two notebooks and raw assets | Recipes/assets, not evidence of a completed or improved model |

Before editing Next.js code, follow `AGENTS.md` and read the **installed version's** relevant guides in `node_modules/next/dist/docs/`. This audit read the deployment, self-hosting and Proxy guides. Keep `src/proxy.ts`; do not introduce older middleware conventions from memory. Re-read relevant guides after a framework upgrade.

## 5. Release boundaries and feature gates

The table defines the release boundary. Most controls are now implemented in config/betaScope.ts, convex/lib/capabilities.ts and the managed generation/admission policy, with client-safe projections. Consult the implementation reports and deployment/deferred-feature contracts for actual variable names; the table is not an environment-variable inventory. Hosted settings have not been changed or verified.

| Surface | Free beta state | Required behavior |
| --- | --- | --- |
| Text AI | Invite allowlist only, validated languages | Enforce allowlist, auth, language/task capability, quota and budget in Convex before inference |
| History | Enabled after repair | Account-owned durable data; no legacy shared records silently assigned to a new signer |
| Feedback | Enabled | Private feedback ownership; no automatic permission to train on chats |
| Profile/settings/legal | Enabled after privacy fixes | Actual account role, accurate privacy controls and policies matching final storage |
| Public waitlist | Enabled only with working destination | Fix `/#waitlist` links; protect submission endpoint from abuse |
| Paid checkout | Disabled | Disable payment initialization and renewal/dunning work server-side, plus UI/route entry |
| ASR/TTS/SMS | Disabled | Block public action/route invocation too; removing a microphone button is insufficient |
| Simulated voice/video calls | Disabled | Remove access to screens that simulate a connection and claim end-to-end encryption |
| Discover/social/DMs/community | Outside beta scope | Deny unapproved mutations/actions and gate routes; stop deferred inference/enrichment jobs |
| Changa | Internal reviewer pilot at most | Retain records; restrict intake/review/export to authorized roles and current consent |
| Training/export/publication | Disabled by default | Separate rights/consent/model-evaluation release decision |

A Next.js page gate cannot secure Convex functions callable directly. Apply controls at each backend entry point and scheduled worker. A public Convex URL is expected client configuration; secrets are protected by authentication/authorization, not by hiding that URL.

## 6. Prioritized implementation backlog

The rows preserve the original implementation targets; the current status table above identifies which source work is delivered. Estimates are active engineering effort with agent assistance, including relevant tests, not observed completion times. Related tasks overlap; do not add every row and call the result elapsed days. One integrator owns shared schema/API decisions.

| ID | Priority / owner | Concrete task and repository anchors | Depends on | Exit evidence / estimate |
| --- | --- | --- | --- | --- |
| R01 | P0, integrator | Fix duplicate mock key in `tests/ui-workflow-handlers.test.ts`; establish explicit lint scope; triage and patch applicable dependency advisories; align supported runtime and compatible Next ESLint config | Audit | Clean typecheck/build/test on fresh install; audit disposition. 4–8 h; expand estimate if patches break compatibility |
| R02 | P0, backend | Remove public `modelUrl` from `convex/translate.ts`; server resolves provider/task/model/credential; reject unapproved redirects and destinations | Shared provider contract | A crafted URL cannot trigger outbound fetch or receive a token. 2–4 h |
| R03 | P0, backend | Authorize or internalize `payments/paystack.getTransaction`; enforce `profileVisible`/`showChanga` and private submission status in `profile.getDashboard` | None | Anonymous/foreign/admin nonowner billing reads rejected; no private draft snippets in public DTO. 3–6 h |
| R04 | P0, full stack | Connect UI/history to owned Convex conversations/messages; namespace any cache; clear state on account changes; safe legacy migration | Schema/auth contract | A→logout→B and foreign-ID tests pass; reopen/second-device history works. 10–18 h |
| R05 | P0, backend + integrator | Add production preflight and explicit demo mode; enforce invite/capability gates on public AI/social/billing actions; disable deferred crons | Scope decision | Missing config fails deployment; direct calls and background jobs obey gates. 4–8 h |
| R06 | P0, inference | Verify exact HF/provider protocol and availability; separate endpoint URL/full model ID/task; remove unsafe response assumptions | R02 | Mock contract tests plus budgeted live staging request; record model/provider revision. 4–8 h plus access delays |
| R07 | P1, inference + full stack | Connect bounded owned conversation context, honor selected output language, implement typed results and server capability checks | R04/R06 | Follow-up recall, cross-language selection, malformed response and unsupported-language tests. 6–12 h |
| R08 | P0/P1, backend | Integrate request IDs, atomic quota reservation, completion accounting, deadlines, bounded retries and app/provider spend cutoff | R06/shared ledger contract | Duplicate/concurrent/timeout/failure tests; cost ledger reconciles to provider. 6–10 h |
| R09 | P1, UI | Repair waitlist destination, settings role, private draft URL handoff, help/capability copy, preview-provider boundaries and deferred routes | R05; coordinate R04 | No private question in auth URL; all exposed controls work. 4–8 h |
| R10 | P0 for enabled surface, ops | Verify CSP for Convex WSS and actual Clerk production domain; prove auth token refresh/reconnect | Staging identity setup | Signed-in browser network and CSP evidence. 2–4 h |
| R11 | P0 for public data handling, backend + founder | Complete export/deletion map and account lifecycle; repair curated-consent withdrawal or keep export/Changa off | R04/R05 | Idempotent erasure tests or documented, tested support-assisted request workflow; no revoked records exportable. 8–14 h |
| R12 | P1, ops/integrator | Finish CI, Sentry initialization/redaction, Convex monitoring, health checks, backup/restore and rollback rehearsal | R01/R05 | Synthetic alert received; restore and known-safe redeploy demonstrated. 5–10 h |
| R13 | P0 release gate, QA + language reviewers | Browser auth/history/quota/mobile checks, language evaluation, mock-first load/cost/failure suite | Stable R04/R07/R08 + native reviewers | Completed evidence pack, no open launch-blocking defects. 6–12 engineering h plus reviewer time |
| R14 | Conditional, backend | Fix public wiki limiter accepting caller-controlled bucket/window/max and route fail-open behavior; or disable wiki API/related media | R05 | Direct misuse and limiter-outage tests. 2–4 h |
| R15 | Deferred, billing | Verified Paystack settlement, entitlement, currency, cancellation and reconciliation | R03/R08 + provider account | Sandbox purchase→entitlement→cancellation, replay tests. 12–20 h plus provider wait |
| R16 | Parallel research, language/data | Repair rights-aware builders, splits, trainer and evaluator; one-language pilot | Rights/model access + repaired consent | Reproducible smoke/reload, saved comparison and release decision. Several focused days; nonblocking |

P0 means release must wait or the affected surface must be provably disabled. P1 means resolve before exposing the corresponding promised behavior; label a genuine limited beta capability accurately. Deferring a feature never waives an existing public data leak.

### Baseline security details and required regression coverage

The findings below describe the audited baseline. Their repaired source behavior and unresolved deployment checks are recorded in the current status table and implementation reports.

- `translateText` accepts `modelUrl` (`convex/translate.ts:192`), `callSunflower` selects that override (`:105`) and fetches it with `Authorization: Bearer HUGGINGFACE_API_KEY` (`:123`–`:126`); the public handler forwards the value at `:205`. Authentication does not make arbitrary egress safe. Test with a local/mock transport, never by sending a real token to an external test server. If this version was publicly deployed, review exposure and rotate the affected credential through the owner-approved secret workflow.
- `profile.getDashboard` computes whether the caller is the owner but does not apply private-profile/Changa visibility consistently; timeline includes submission snippets. Return an explicit public-data projection rather than a complete record with flags attached.
- `payments.paystack.getTransaction` returns a billing event by supplied ID without auth. Treat opaque IDs as identifiers, not authorization.
- Fixed local keys `samiati_conversations` / `samiati_active_chat` are shared across accounts using that browser. Clearing only the active ID, or hiding history until sign-in, does not isolate the records.
- `src/proxy.ts` bypasses Clerk setup when keys are absent; `appMode.ts` infers demo mode from missing public configuration. Authenticated Convex actions still protect themselves, so this is not evidence of universal backend access. It is a production misconfiguration trap that must fail closed.
- Frontend moderation navigation is not role enforcement. Settings currently assigns a moderator role in presentation; load the actual trusted role and test every protected backend operation independently.

## 7. Target contracts: agree once, then parallelize

### Conversation ownership

Use existing `conversations`/`messages` tables where compatible; extend them additively rather than creating a second competing history system. The existing conversation owner field is a string: choose and document whether it stores Clerk subject or Convex user ID and enforce the same resolver everywhere. Never trust a caller's `userId`.

Backend operations need create/list/get/append/rename/pin/delete with ownership checks and bounded pagination. Model work is external I/O, so use an action coordinating internal queries/mutations; do not attempt network inference inside a database mutation. Keep conversation messages, generation request state and accounting consistent through transactional internal mutations.

Store selected language/variety, message roles/timestamps, generation state, request ID and safe provider/model metadata. Never let caller-supplied conversation history introduce privileged system roles. Load bounded context from the owned conversation on the server, enforce input/context/output budgets and define truncation/summarization behavior. If pivot routing is later used, normalized English context is private user data too.

**Legacy storage rule:** shared local records have no trustworthy account attribution. Do not bulk-import them into whichever account next signs in. Stop automatic reads of legacy keys; offer explicit local export/delete, or a separately reviewed manual import with clear ownership confirmation. Clear mounted conversation state and subscriptions on sign-out/account switch. Scope draft/cache keys to the account and expire them.

### Inference and capability contract

Keep a server-owned mapping from provider ID to endpoint URL, **full model ID**, supported task/protocol, auth source, deadline and permitted origins. Never derive model identity from the final URL segment. Neither a Hugging Face model repository nor a token guarantees a hosted provider for that model. Use the model/provider's generated task snippet and verify it with mocks then a capped live call. The official [HF chat documentation](https://huggingface.co/docs/inference-providers/tasks/chat-completion) documents its router/API contract; the current handwritten `router.huggingface.co/<owner>/<model>` shape is unverified.

Return structured results: success content, request ID, model/provider revision and usage; or safe error code/message, retryability and accounting status. Errors such as model loading, missing configuration and rate limits must not be saved as assistant answers. Do not rely on string-prefix detection long term.

Validate capability **before** consuming inference allowance: canonical language, requested task/direction and variety must be enabled. The server enforces the same registry shown by the selector. Keep product support separate from profile proficiency, NLLB metadata and marketing language names.

### Request lifecycle and cost

Use a unique logical request ID owned by the caller/conversation. A transaction validates identity/invite/capability, reserves allowance and a conservative upper bound on spend for the permitted input/output and retries, and records pending status. An action performs bounded external work. A final internal transaction records success/failure, actual/estimated usage and one durable completion. Concurrent duplicates return the existing state and do not create another generation. Reservations must count toward the application cap across concurrent users. If a provider cannot support bounded charges, label the cutoff approximate and explicitly budget the possible overrun rather than promising a hard cap.

Define reserved→succeeded/failed/unknown transitions and reconciliation of stale reservations. A provider timeout may still have incurred cost. Do not release all reservations or automatically retry an unknown completed generation. Browser timeout is not server cancellation. Bind a deadline to backend fetch and make UI progress/retry reflect that state.

For transient errors, begin conservatively with at most one automatic retry within the same total deadline, honor retry-after, and record every attempt's cost. Do not retry authorization, unsupported task, invalid payload or exhausted-budget errors. Persist successful output before reporting completion so reconnect can recover it.

## 8. Language launch matrix and evaluation

At audit time **no language was live-validated in this review**. The following is a configuration inventory, not a launch-support claim.

| Product code | Display language | Current text state | Beta decision |
| --- | --- | --- | --- |
| `en` | English | Configured | Use as provider/control test; evaluate before enabling |
| `sw` | Kiswahili | Configured | Candidate first language if reviewers/provider are available |
| `ki` | Kikuyu | Configured | Candidate second language; evaluate each needed direction separately |
| `luo` | Dholuo | Configured | Enable only after its own quality gate |
| `luy` | Luhya | Configured | Record actual variety; no blanket group-wide promise |
| `kam` | Kamba | Configured | Enable only after its own quality gate |
| `kln` | Kalenjin | Configured | Record actual variety; do not equate every variety |
| `mer` | Meru | Configured | Record reviewer variety and limits |
| `mas` | Maasai | Configured | Enable only after its own quality gate |
| `guz` | Gusii | Planned | Remain unavailable until connected and evaluated |
| `so` | Somali | Planned | Remain unavailable; translation code currently recognizes `som`, requiring explicit alias mapping |
| `sh` | Sheng | Planned | Research/contribution track; no chat claim |

All configured-language voice states are `unverified`; planned-language voice states are `unavailable`. The active chat intentionally disables microphone/playback for every language. Preserve that honest restriction and correct FAQ copy that suggests otherwise. Old quality percentages in historical gate documents are not evaluation results.

Create `docs/LANGUAGE_SUPPORT_MATRIX.md` during implementation with: canonical code, aliases, variety, task, input/output direction, provider/model/prompt revision, status (`disabled`/`experimental`/`validated`), dataset/evaluation revision, sample count, reviewers, date, failure rate, latency and limitations. Initial beta may contain only English and one validated Kenyan language; that is a scope choice, not automatic evidence that those two work.

### Review protocol

1. Recruit language speakers on Day 1, before coding finishes. Agree the actual variety and availability; agents may prepare examples but cannot certify their own translations.
2. Freeze at least **100 representative cases for each enabled output language/task** before evaluation. For a translation route, review at least 100 in **each enabled direction**; do not count 100 total as 100 per direction. Include English input asking for the selected target language and target-language input.
3. Cover greetings, ordinary questions, multi-turn references, code-switching, slang, names, numbers/dates/amounts, negation, culturally specific expressions, dialect variation and potentially harmful mistranslations. Include refusal/uncertainty and provider failure cases separately.
4. Proposed minimum beta threshold: at least 90/100 usable outputs, no critical meaning reversal or dangerous mistranslation in the reviewed set, and transparent uncertainty for unsupported cases. The founder and reviewers may tighten it; passing 100 cases is not proof of universal safety. Use two independent reviewers where possible and resolve disagreements; if only one is available, document that limitation and keep invite-only scope.
5. Store per-case model output, adequacy/fluency assessment, errors and reviewer decision in access-controlled artifacts. Do not put private user chats into public evaluation logs.
6. Promotion/demotion is per task/direction/variety and model version. A model swap invalidates prior evidence until compared. If reviews cannot finish, delay that language or offer a clearly limited internal experiment; do not invent capability badges.

The direct model baseline should pass these checks first. If it fails reasoning or language control, compare an English-pivot candidate on the **same** held-out cases. A pivot adds two translation legs, failure modes and cost; it earns its place through a quality/cost result rather than the original diagram.

## 9. Accelerated delivery schedule

Assume one founder is available for daily decisions, three nonconflicting agent workstreams, an integrating reviewer, provider accounts usable by Day 2 and language reviewers available within two working days. Agents may run continuously; founder approvals and language review need scheduled availability. With one agent lane, unresolved rights/access, or significant dependency regressions, re-estimate toward **8–12 working days** rather than hiding the delay.

Day 0 is this audit on Monday 9 November. The dates below are illustrative **working days**, excluding 14–15 November. Do not open traffic because a date arrives; open it when the gates pass.

| Day | Workstream A: backend/security | Workstream B: product/history | Workstream C: inference/QA/ops | Founder/human input | Integration gate |
| --- | --- | --- | --- | --- | --- |
| 0 — Nov 9 | Record blockers and exposed surfaces | Confirm current route journey | Run local baseline; write this runbook | Read scope/risk decisions | Audit complete; application remains unapproved |
| 1 — Nov 10 | R02/R03; gate deferred APIs/jobs; define ownership/request contracts | Design durable history integration; remove unsafe draft URL handoff | R01 build/tooling/dependency fixes; establish provider contract | Choose free beta, shortlist languages, budget, recruit reviewers | P0 access/token paths repaired or disabled; typecheck/build recovery underway |
| 2 — Nov 11 | R04 owned endpoints; R05 preflight; R08 quota ledger | Wire chat/history/account transitions; safe legacy behavior; R09 controls | R06 mocked then capped live staging provider test; prepare evaluation pack | Provide authorized provider/env access; confirm language reviewers | One account-owned staged conversation succeeds; backend is gated |
| 3 — Nov 12 | Complete R08 deadlines/idempotency/spend; R11 lifecycle/consent controls | Multi-turn integration, account preference, selected-language/errors; waitlist route | R07 context/capability; R10 CSP; begin actual language evaluation and CI evidence | Resolve retention policy and reviewer findings | Full private end-to-end flow; feature freeze for beta scope |
| 4 — Nov 13 | Two-account/foreign-ID tests; export/erasure; kill-switch checks | Browser/mobile/keyboard fixes, accurate policies and capability copy | R12 monitoring/restore/rollback; mock load plus bounded real samples | Review quality results and release exclusions | Release candidate; no open P0, no unverified promised path |
| 5 — Nov 16 | Verify production preflight and caps; incident readiness | Founder tests from nonadmin account and mobile network | Repeat candidate smoke; release/observe if authorized | Approve concrete deployment and beta invitation wave | Earliest invite-only beta after all gates pass |
| 6 — Nov 17 | Fix observed defects; reconcile provider/usage ledger | Repair actual user friction | Observe real traffic/cost, language feedback and latency | Decide whether limits need tightening | At least 24 hours of controlled observation; no automatic expansion |
| 7 — Nov 18 | Remaining release-critical fixes or hold | Final verified UX pass | Recheck affected paths and language statuses | Expand cautiously or retain small cohort | Conditional beta sign-off; document known limitations |

An internal candidate can appear earlier than Day 5; it is not a public launch. Weekends may be used if reviewers and incident coverage are available, but do not assume that availability in the estimate. Start the optional data/training lane after contract/security work stabilizes, using spare agent capacity; do not steal the integrator from launch blockers.

### Dependencies that determine elapsed time

The critical chain is: **fix build/security → establish private durable request flow → prove live model and selected-language/context behavior → complete human quality and staging operations gates → release → observe**. UI copy, test preparation, rights inventory and reviewer recruitment can run alongside it. Provider access and human evaluation can start early; production release cannot bypass them.

## 10. AI-agent execution procedure

The founder should approve product scope and genuinely external/billable/destructive actions, not every file read, documentation edit or routine local fix. Remove the original prompt's approval loop for audit outlines. Agents should produce a concrete diff, test evidence and rollback instructions for review.

1. One integrator owns schema, shared API contracts, dependencies, lockfile, CI and final merge order. Assign backend, UI and inference work to disjoint files or explicitly sequence shared edits.
2. Use branches or isolated worktrees when supported. Keep changes small and reviewable; do not have agents format or edit the entire repository concurrently.
3. Every task brief states input commit, scope, files/interfaces owned, dependencies, prohibited external actions, acceptance checks and handoff format. Never paste secrets into a prompt.
4. Each implementation agent runs meaningful unit/handler tests for its change. A separate reviewer checks authorization boundaries, accounting and rollback. The integrator reruns combined build/type/test checks after integration.
5. One agent prepares language test cases and evaluation tooling; native speakers judge language quality. One agent owns each export/training publication step; no automatic uploads from generic scripts.
6. After shared contracts settle, spend effort on observed failures. Do not ask multiple agents to redesign the whole application independently.
7. Record results as observed passed/failed/not run, with commit and environment. A written completion claim or old screenshot is not a test result.

Suggested implementation brief:

```text
Read AGENTS.md, the installed Next guides relevant to your files, and docs/PRODUCTION_RUNBOOK.md. Inspect git status. Implement task Rxx against the current repository, preserving existing working contracts. Report any contract conflict to the integrator before editing shared files. Complete the narrow fix and meaningful regression checks; report exact commands/results, changed files, remaining risks and rollback. Do not deploy, spend on inference/GPU, export data, rotate secrets or publish artifacts without existing authorization. Use mocks for adversarial provider tests. Never print credentials or private content. Do not describe configured features as live-verified.
```

## 11. Local setup, checks and CI repair

Use the existing checkout. Do not install a new coding harness or migrate hosting merely to follow the original plan. Match local/CI/deployment runtime to a supported version verified against the locked dependencies; add runtime metadata so the environments agree. The audited local Node 24 and CI Node 20 differ; compatibility and support status need resolving during R01.

Baseline commands, run independently from the repo root:

```powershell
git status --short
node --version
npm --version
npm ci
npm test
npx --no-install tsc --noEmit --incremental false
npx --no-install eslint src convex tests next.config.ts vitest.config.mts
npm run format:check
npm run build
npm audit --omit=dev --json
```

`npm ci` was not rerun during this audit; use it in a clean checkout/CI for reproducibility. Do not run formatting writes as part of diagnosis. First remove the duplicate mock key; do not evade the build failure by disabling TypeScript checks or excluding all tests. Root `tsconfig.json` excludes `convex`; frontend typecheck alone is not backend validation. Add a deliberate Convex typecheck/codegen validation step in an isolated nonproduction environment using the installed CLI's supported command and correct deployment selection. Treat commands that push functions/schema as deployment actions, not read-only checks.

Repair `.github/workflows/ci.yml`: it currently runs lint/format/type/build but omits `npm test`; targets pushes to `main`/`develop`, not the original plan's assumed `staging` branch. Decide and document one branch model; include all intended PRs. Add explicit ESLint ignores for nested tool worktrees, generated output and bundled third-party agent scripts, or use a maintained explicit source scope. Preserve the useful warnings baseline; prioritize correctness and accessibility warnings on enabled routes.

Formatting has 220 existing failures. Make an isolated mechanical formatting commit after feature changes are coordinated, or document a temporary changed-file gate with a tracked baseline and owner. Do not silently delete a failing CI step or mix mass formatting with security fixes.

CI still passes `NEXT_PUBLIC_GEMINI_API_KEY`, despite no active Gemini adapter. Remove unused public inference secret plumbing. If that value was ever a real secret included in a published client build, investigate and rotate through the approved workflow. Production inference credentials belong to Convex server settings, not the browser or a frontend-only build job.

The HTTP smoke script must support expected status/Location by route. At this commit `/` and `/onboarding` are intentional redirects. A 200 status and absence of a Next error marker are only route-compilation evidence, not UI, authentication or accessibility proof. Add real browser E2E for the critical journey; no Playwright-based authenticated E2E suite is established by the current Vitest scripts.

## 12. Environment and deployment map

`.env.local.example` is incomplete and contains M-Pesa entries without a matching active implementation. Replace it with documented **names and placeholders only**, and explicitly track the safe template despite `.gitignore` ignoring `.env*`. Never copy `.env.local` into docs or logs.

| Setting | Where it belongs | Required for beta / notes |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Next build/runtime as used | Actual environment origin; align links and callbacks |
| `NEXT_PUBLIC_CONVEX_URL` | Next build | Correct staging or production deployment, never mixed |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next build | Public key for matching Clerk instance |
| `CLERK_SECRET_KEY` | Next server | Matching instance; absent production config must fail preflight |
| `CLERK_ISSUER_URL` | Convex auth configuration | Verify issuer/JWT template against actual Clerk integration |
| `HUGGINGFACE_API_KEY` | Convex server only | Restricted intended permissions; provider contract/access must be proven |
| `SUNFLOWER_MT_KIK_URL`, `SUNFLOWER_MT_KIK_EN_URL` | Convex server | Optional translation overrides; current direct chat does not use them |
| `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, source-map upload credential if used | Proper Next/Sentry build/runtime configuration | Finish supported SDK wiring; provide a client-visible DSN only through intended public config. DSN is not an inference secret |
| Convex deployment credential such as `CONVEX_DEPLOY_KEY` | Protected CI/deployment secret | Required only for deployment automation; restrict environment and operator access |
| Paystack keys and webhook signing secret | Next/Convex server as required by final webhook design | Optional; leave purchase endpoints off for beta |
| `TWILIO_*`, `SMS_WEBHOOK_SECRET` | Server | Optional SMS; disabled for beta |
| `R2_*` | Convex server | Optional Changa/media processing; not required for text-only chat |

Public Next variables are inlined at build time; rebuilding with staging keys then changing a runtime value does not safely promote the bundle to production. The installed [Next self-hosting guide](../node_modules/next/dist/docs/01-app/02-guides/self-hosting.md) documents this behavior. Maintain separate Clerk instances/settings, Convex deployments, inference budgets and web envs. Verify actual host configuration without printing values.

### Default hosting choice

Retain a currently working eligible host if the founder already has one. No active production host was verified in this review. If choosing afresh, a normal Node server on Railway is a reasonable minimal-change candidate after the security patch/build checks. Existing `build` and `start` scripts already fit the installed Next deployment guide. Static export is not a suitable default for this app's proxy/API/auth server features. Cloudflare compatibility should be a separate adapter test, not a deadline-driven rewrite.

For approved setup: use npm/lockfile build, the selected Node runtime, `npm run start -- --hostname 0.0.0.0 --port <platform-assigned-port>`, HTTPS ingress and a health check. In host UI, configure the equivalent start command with that host's supported port interpolation; do not paste shell syntax from another platform. Include readiness checks for required config and backend/protocol availability without triggering paid inference on every health probe.

Deploy Convex functions/schema and the matching frontend as a coordinated release. Official [Convex custom-hosting guidance](https://docs.convex.dev/production/hosting/custom) supports a deployment/build command such as:

```powershell
# Deployment action: only in the reviewed target environment with authorization.
npx convex deploy --cmd-url-env-var-name NEXT_PUBLIC_CONVEX_URL --cmd "npm run build"
```

This is **not a staging-creation command**: `convex deploy` targets production or the deployment selected by its supported credential/configuration. Confirm deployment type/name from the installed CLI/account configuration first; never run it against developer defaults just to typecheck. Use isolated preview/nonproduction credentials/workflow for staging, record the backend and frontend versions, and ensure frontend build failure cannot leave an incompatible backend release. Prefer additive schema/API transitions.

Before production, verify the actual Clerk domain/OAuth origins and Convex live WebSocket origin against CSP. The implementation now adds the exact configured HTTPS/WSS origin and configured Clerk issuer rather than relying on the baseline development-only domains. Staging sign-in/refresh/reconnect/captcha remains unverified. Test rather than broadly weakening CSP, and reassess inline/eval allowances against actual SDK/framework behavior.

## 13. Staging verification and release checklist

Everything below begins unchecked. Audit completion is not release approval. Store timestamp, commit, environment, command or test artifact, observed result and reviewer for each gate.

Use the prepared [STAGING_EVIDENCE_PACK.md](implementation/STAGING_EVIDENCE_PACK.md) to execute and record these observations. Its HTTP runner and waitlist source are locally accepted; neither the mocked transport/CLI tests nor the blank worksheet establishes actual staging, provider, language, monitoring or recovery evidence. Verify the final deployed candidate and authorized settings before running those procedures.

### G-A: reproducible code and isolation

- [ ] Fresh locked install and chosen runtime pass test, frontend typecheck, backend validation, lint policy, format policy and production build.
- [ ] Applicable high/critical dependency risks are patched or have explicit vendor-backed mitigation/reachability evidence; no unexplained registry failures.
- [ ] Missing production auth/backend config fails preflight; demo mode requires an explicit nonproduction choice.
- [ ] Arbitrary provider URLs, redirects and caller model overrides cannot exfiltrate credentials or trigger unapproved egress.
- [ ] Direct backend calls enforce auth, invite, ownership, role and task capability independent of UI routes.
- [ ] Anonymous/other-user requests cannot read billing events, private profile data, draft/withdrawn submissions, chats or messages.

### G-B: complete user journey

- [ ] Guest can inspect public entry, then sign in/up without losing a draft or putting question text into a URL.
- [ ] Real Clerk identity synchronizes to Convex; refresh/token expiry/reconnect behave correctly.
- [ ] Selected language is honored for English and target-language questions; unsupported tasks fail before inference.
- [ ] “My name is X” → “What is my name?” uses bounded history; refresh/reopen retains context.
- [ ] Chat/history is account-private, durable across refresh and available on a second browser/device.
- [ ] Account A → sign-out → B in the same browser never displays A's history, draft or cached profile data.
- [ ] Two simultaneous sends/duplicate retries do not create duplicate logical answers or quota charges.
- [ ] Provider 401/429/503/malformed/slow/unknown-completion states produce recoverable UI errors, not saved answers.
- [ ] Optional Wikipedia/Commons requests cannot delay or break the primary answer; sources shown as related reading unless genuinely supplied to the model.
- [ ] Enabled settings/profile/feedback/waitlist controls perform their advertised actions; no fake role or call claims.

### G-C: language and accessibility

- [ ] Each enabled task/language/direction has a frozen evaluation set, recorded reviewers and a passed quality decision.
- [ ] Catalogue, selector, server registry, FAQ, pricing and legal text agree on available features.
- [ ] 320/360/390/768/1024/1440 layouts have no horizontal overflow or lost drafts; phone keyboard/composer and scroll are usable.
- [ ] Keyboard navigation, visible focus, form labels, error announcements, reduced motion and contrast pass the critical journey.
- [ ] Founder tests at least one real phone and a slower/mobile connection; browser automation alone is insufficient for keyboard/network behavior.

### G-D: cost, data lifecycle and operations

- [ ] Per-user and app/provider budget caps are enforced server-side for every enabled inference path; background jobs cannot bypass them.
- [ ] Usage display matches actual entitlement/enforcement; monthly meter is wired or removed rather than displayed as meaningful zero usage.
- [ ] Account export/deletion and contribution withdrawal are implemented or have an accurate, tested support-assisted path with clear completion expectations.
- [ ] Deleting Clerk first, duplicate/out-of-order lifecycle events and subsequent account re-creation cannot resurrect old private data through email, handle or local-cache rebinding.
- [ ] Privacy policy reflects actual backend history, providers, retention and feedback use; final obligations are reviewed for the real deployment.
- [ ] Staging and production are isolated; server inference/payment/storage credentials are absent from source, client bundles, browser-visible requests and logs. Authentication tokens/cookies use only their intended secured channels; secret scanning includes tracked history with redacted output.
- [ ] Synthetic Next client/server and Convex failures reach the chosen monitoring/alert recipient without prompt/audio/token content.
- [ ] Database export/restore and application/provider rollback are rehearsed in staging; recovery owner and target times are recorded.
- [ ] Deferred routes, callable actions, ingestion/export paths and scheduled jobs are verified disabled or properly restricted.
- [ ] Founder approves the specific release candidate, host/configuration and controlled invitation wave.

## 14. Reliability, load and spending plan

The current UI's 60-second timeout does not abort backend inference. Choose a measured total deadline within platform limits, then use an actual backend abort signal and shorter stage deadlines. Deliver the answer independently of optional media lookups. Test cold and warm responses separately; do not use a spinner as evidence of progress.

Run most fault/load tests against deterministic mocks. Start staging with 5 concurrent conversations, then 20 and 50 **mocked** sessions if relevant to the intended cohort. Use a separately capped small live sample to measure model/provider behavior; do not send 50 concurrent paid requests simply because the original plan mentions 50 users. Test timeout, partial failure, duplicate clicks, 429/retry-after, worker unavailable, loss of browser connection, quota exhaustion and recovery after a circuit opens.

Record request count, success/failure by stage, p50/p95 latency, queue/cold-start time, tokens, attempts, billed units/seconds, estimated/actual spend and duplicate completions. Proposed small-beta targets: at least 95% successful eligible requests in the staged sample, no cross-user exposure or duplicate logical completions, warm p95 within the selected UI deadline and a documented cold-start fallback. These are proposed targets, not measured performance or contractual SLAs. If the provider cannot meet them, reduce cohort/feature scope or choose a verified alternative.

### Cost model and guardrails

Count the actual route. Direct multilingual chat normally makes one primary generation per turn; an English pivot makes two translation calls plus reasoning. Add retries, background enrichment, storage, network, monitoring and training separately. Do not reuse a two-GPU-translation estimate for the current single-call app.

```text
Direct API cost = input_tokens/1e6 × input_rate + output_tokens/1e6 × output_rate
Pivot cost = input translation + reasoning + output translation + billable retries
Self-hosted cost = billed GPU seconds × GPU rate + CPU/RAM + warm-up/idle + storage/network
Total = web + database/auth + inference + observability/storage/network + approved experiments
```

Record provider invoice usage where available; token estimates alone do not reconcile dedicated-GPU bills. Define a conservative maximum per request before setting free allowances. At the baseline, separate service caps allowed chat 5/hour, 10/day; search 5/hour, 10/day; translation 5/hour, 5/day; TTS 2/hour, 2/day; ASR 1/hour, 2/day. The migrated active UI now reserves the existing **chat** allowance through managed generation and a configured global reservation-unit ledger. Legacy AI is forced off in managed mode and other cost surfaces remain disabled. Verify the final server policy rather than treating “10 chats/day” as an actual provider spend guarantee.

The direct API equation applies only to token-priced service. Per-request pricing, dedicated endpoints and minimum/warm resource charges must use the actual provider's billing units and limits instead.

Current AI tier resolution hardcodes `free`; monthly `recordUsage` has no callers. Do not market paid entitlements or present usage progress as accurate until connected. For free beta, one real server policy plus a truthful remaining allowance is sufficient. Provider failures may still cost the operator: specify separately whether user allowance is refunded and how provider spend remains accounted for.

Proposed initial operating controls, subject to founder budget approval: invite cohort of 10–25 people, text-only, free allowance no greater than current verified service limits, narrow maximum input/output/context, one request in flight per conversation, alert at 50% and 80% of the chosen budget and stop new inference at the cap. Keep development tests, production inference and training on separate budgets. These are starting policy proposals, not configured behavior today.

### Price checkpoints verified 9 November 2026

- [Railway plans](https://docs.railway.com/pricing/plans): Hobby has a $5 monthly subscription covering $5 resource usage; total can exceed $5. Account plan suitability/collaboration needs remain a founder choice.
- [Modal pricing](https://modal.com/pricing): T4 $0.000164/GPU-second; L4 $0.000222/GPU-second, with CPU/RAM and other resource charges. Credits are conditional account benefits, not a guaranteed production budget.
- [HF Jobs pricing](https://huggingface.co/docs/hub/en/jobs-pricing): T4-small $0.40/hour; one L4 $0.80/hour, billed by minute while starting/running. Check available balance and stop/timeout controls before a job.

Illustration only: 1,000 users × 5 turns × 2 translations × 10 billed GPU seconds = 100,000 GPU seconds. At Modal's listed T4 rate that is **$16.40 GPU-only**, before reasoning, cold starts and other resources. Holding that GPU active for 30 days at the same rate would be **$425.09 GPU-only**. These are arithmetic scenarios, not measured Samiati spend or a recommended always-on deployment. Start with no minimum active GPU worker unless explicitly budgeted and justified by measured latency.

## 15. Monitoring, privacy and account lifecycle

Sentry config files do not prove initialization or delivery. No active instrumentation entrypoint was found in the reviewed source; the client config reads non-public `SENTRY_DSN`, and existing error boundaries do not establish exception delivery. During R12 use the installed SDK's supported Next initialization, add safe redaction and prove a synthetic staging event and alert. Convex actions run outside the Next server, so instrument their failures and usage separately.

Log request ID, account pseudonymous identifier where appropriate, route/task, model/prompt revision, stage, status, latency and usage. Remove full transcription logging in `convex/asr.ts` and raw upstream response bodies. Never log authorization headers, full prompts, attachments, audio or full payment webhook bodies. Review analytics/error URL collection because the current auth handoff includes a private question in query parameters.

Define a table/storage inventory for account lifecycle: Clerk identity, Convex user/settings, chat/message records, DMs if ever enabled, posts/comments, feedback, submissions/assets, consent/curated releases, usage, billing and logs. Current deletion/export functions cover only a subset, and the UI's Clerk panel handoff does not demonstrate Convex deletion. A comment claiming both systems are removed together is not evidence.

Implement idempotent, resumable deletion handling and verify ordering/retries when either Clerk or Convex deletion happens first. Decide retention exceptions and legal requirements with the appropriate owner. Until automation is complete, a beta may use an accurately disclosed support-assisted export/deletion process **only if it is staffed, table-complete and tested**, with timing and completion evidence. Do not imply instantaneous account erasure from a button that only opens Clerk.

Existing legal pages are substantial and dated 8 November. Update them to the final storage/provider/feature behavior; backend chat migration changes the current browser-storage disclosure. Feedback does not automatically confer model-training rights. Keep Changa consent separate. Record actual third-party inference retention/processing terms before enabling a provider; none were verified for the current inaccessible model in this audit.

## 16. Deployment, release and rollback procedure

### Before deploying a candidate

1. Integrator selects a green commit and records its application/backend/model/prompt revisions, dependency audit disposition and enabled capability matrix. Save actual test artifacts, not only a checklist.
2. Compare staging and production settings by names/presence and target deployment identity. Confirm production allowlist, budgets and disabled feature jobs. Never print values in a diff.
3. Export existing data to an access-controlled backup if there is data to preserve. Test restore into an isolated deployment; record record-count/checksum validation and access controls. An export without a successful restore rehearsal is incomplete evidence.
4. Validate backward-compatible schema/API changes. Existing browser bundles may call the previous contract during rollout; support them safely or force an explicit client refresh without data loss.
5. Prepare a known-safe app/backend artifact and provider configuration plus tested kill switches. The audited HEAD is not a safe rollback target while its P0 defects remain.
6. Founder reviews the concrete deploy target, change summary, costs, accepted limitations and rollback evidence. External deployment happens only after authorization.

### Controlled release

1. Deploy the reviewed backend/frontend pair using the selected host workflow; verify build-time public keys target the intended production services.
2. Confirm HTTPS, effective CSP, Clerk login/token refresh, Convex authorization and WebSocket reconnect.
3. Use a nonadmin approved account to send one budgeted prompt in each enabled language; confirm context, durable history, quota usage and feedback.
4. Check anonymously and as a second account that private routes/data remain inaccessible. Confirm direct deferred actions fail closed.
5. Invite the first small cohort. Watch error/latency/spend dashboards and support feedback for at least 24 hours before considering expansion. Expansion is a separate decision.

### Rollback / stop conditions

Stop new inference immediately for any cross-user exposure, token-routing issue, uncontrolled spend or broadly broken authentication. Remove affected capability/invites or activate the server kill switch; do not rely on hiding navigation. Suspend the relevant cron/worker too. Preserve non-sensitive incident metadata, close the exploit path, and rotate affected credentials when authorized/required by the incident procedure.

For functional regressions, switch to the last **known-safe** provider/app/backend pair. Re-deploy compatible code/config; never blindly import an old database export over new user data. Database restoration is a separate, potentially destructive recovery action requiring the planned authorization and reconciliation of post-backup writes. Prefer additive schema rollback/forward fixes.

After rollback, repeat nonadmin login, private-history, capability and quota smoke checks; verify the old defect is not reintroduced. Record incident start/end, versions, user impact, spend, remediation and next release gate. Keep a waitlist or maintenance entry available if chat cannot be safely restored. Define actual recovery targets after the staging rehearsal rather than promising unmeasured recovery times.

## 17. Deferred payment track: complete it before accepting money

The existing server derives plan price, and several billing ownership checks are good foundations. The end-to-end purchase contract is incomplete:

- The callback GET redirects with `verified=<reference>` without verifying payment. POST parses/logs unsigned JSON and returns OK. The proxy does not currently exempt a dedicated signed Paystack webhook path from Clerk.
- Internal verification exists but is not connected to that callback; settlement lacks expected amount/currency checks and atomic reference deduplication. Checkout supplies a placeholder email, and payment initialization accepts caller currency.
- `getUserPlanTier` can accept pending/past-due subscriptions during a current period. Do not wire it directly as paid authorization; only verified entitlement states qualify.
- Cancellation updates local state without proving provider recurring cancellation. Renewal/dunning jobs write events without demonstrating collection or period advancement.

Finish server-owned payment intents with verified account email, approved plan/currency/amount, provider reference, atomic idempotent settlement, entitlement dates and reconciliation. Separate browser return from authenticated provider events. Verify the raw bytes before parsing; implement the actual signing scheme enabled in the account, not a remembered example. As checked on 9 November, [Paystack's official webhook guide](https://paystack.com/docs/payments/webhooks/) documents a timestamped `Paystack-Signature` using a webhook signing secret and a 300-second window, plus a legacy `x-paystack-signature` path. Match the configured scheme, use constant-time comparison and event deduplication. Keep secret names/configuration documented without values.

Test wrong signature, replay, duplicate success, wrong currency/amount, unknown/foreign reference, browser return before webhook, pending/failed payment, delayed callback, cancellation at the provider, renewal failure and retry reconciliation. No “payment verified” label before backend confirmation. Review commercial claims, refunds and recurring terms for the actual offer. This work is intentionally outside the accelerated free-beta critical path.

## 18. Optional language-data and fine-tuning track

Do not replace the current baseline merely because a training script exists or loss decreases. First obtain an available, quality-approved inference route. Fine-tuning can improve a specific pair later, without holding up a valid beta.

### Existing assets and defects to fix

| Asset | Reusable value | Required correction before relying on it |
| --- | --- | --- |
| `scripts/finetune_sunflower_mt.py` | CLI, parallel-pair conversion, LoRA/SFT outline, direction option | Default base is `google/gemma-3-4b-it`, not deployed Sunflower or TranslateGemma. Column guessing can treat premise/hypothesis or arbitrary first columns as translations; origin/rights/language metadata are discarded |
| Trainer direction/splits | Can format forward and Kikuyu reverse prompts | Forward assumes English source even when a builder includes Swahili; reverse hardcodes Kikuyu despite generic `--lang`; random row split can leak source/near-duplicate content; missing similarity is treated as high quality |
| Trainer runtime | Quantization/PEFT outline | Pin exact packages; verify architecture/tokenizer/template, accepted TRL args, assistant-only loss and seed. Forced `bf16=True` conflicts with claimed fp16 fallback on some GPUs; smoke-test actual hardware |
| `build_kikuyu_augmented.py` | Source-specific collection and metadata work | Source comments identify noncommercial/unspecified/gated data; quarantine unless rights meet intended use. Keep source direction explicit |
| `build_kenyan_languages.py` | Multilingual normalization/collection | Select requested target explicitly; do not take first available translation or generic language labels. Resolve conflicting push/no-push flags safely |
| `build_sheng_augmented.py`, raw Sheng files | Corpus assembly and local inputs | Preserve per-row provenance/rights; do not merge every local text file without a source manifest |
| `scrape_sheng_social.py` | Some provenance collection | Current text append/provenance overwrite can orphan older rows. Avoid private-channel harvesting; access is not consent. Do not log a session credential or run login unattended |
| `eval_mt_flores.py` | Direction-specific evaluation outline, chrF/BLEU | Actual CLI only supports hosted inference despite local-backend docstring; validate task URL/model. Align sentence IDs/counts rather than zip-truncating; trusted version/checksum/safe extraction for fallback archive; save predictions, errors and spend |
| Two Kikuyu notebooks | Training recipes | All execution counts are null and outputs empty; no embedded proof of completion. Disable automatic push/publication |
| `convex/changa/evaluation.ts` | Frozen sets, moderator access, train/eval membership guards | Keep and extend with source/content deduplication; different IDs can hold duplicate content |

The current evaluator calls ordinary `corpus_chrf` defaults; do not label its output **chrF++** without configuring and recording the relevant word-order setting. Keep FLORES evaluation-only. Translation metrics do not replace native-speaker judgment or measure conversational reasoning.

### Data contract and release controls

Every eligible pair must retain: stable example/source ID, source and target text, canonical source/target language, variety, source URI/revision, rights/license and intended-use permission, consent scope/version/current validity where relevant, attribution, quality/reviewer status, split and content hash. Unknown rights, unknown direction, ambiguous columns and missing consent fail closed. Do not use synthetic outputs as human-verified references.

Split by original source/document/speaker where relevant, then remove exact/near duplicates across splits before freezing evaluation. Keep train/validation/test and source versions reproducible. Reuse Changa's current consent/evaluation/release structures rather than rebuilding them. Repair the gap where revocation withdraws a source submission but curated copies can still be approved/exported: recheck current source status and consent at curation, release membership and export; propagate withdrawal to derived artifacts and document what can/cannot be withdrawn from already released models.

Default data/model artifacts to private. Scripts/builders/notebooks that push publicly or continue despite conflicting `--no-push` flags must be fixed before unattended agent runs. Training/publication requires a separate approved rights manifest, bounded compute and destination. This audit did not verify dataset row counts, licenses for every source, external repository existence or benchmark quality; large numbers in old comments are not planning evidence.

### Pilot sequence running alongside or after beta

1. **Data feasibility, 0.5–1 focused day:** choose one rights-approved pair/direction, normalize explicit schemas, freeze a conversational test set and source-isolated splits. Do not assume all existing corpora qualify.
2. **Recipe feasibility, 0.5–1 day:** select exact base revision and license, inspect architecture/template and pinned tooling; 10–50 training steps, checkpoint save/reload and a few deterministic translations on the intended GPU. Record VRAM/time/actual cost; stop on incompatibility.
3. **Pilot, 0.5–1 day plus GPU availability/runtime:** small approved subset, one direction, limited epoch/sequence/batch settings derived from the smoke run, checkpoints and hard timeout. Save model/data/code revision, seed, hyperparameters, template and environment lock. Avoid unsupported precision/architecture claims.
4. **Evaluation, 1–2 elapsed days with speakers:** compare baseline and candidate blindly on the same frozen set, both directions independently if both are offered. Save predictions, quality errors, failure rates, metrics, latency and total inference cost. Include names/numbers/negation/code-switching and catastrophic-error review.
5. **Decision/canary:** promote only if the pair improves without unacceptable regressions, privacy/license issues or cost increase. Version the adapter/provider config, test a private canary and retain rollback. A translation adapter in `translate.ts` does not automatically improve the direct `sunflower.search` chat route; wire and evaluate the actual served path.

Translation benchmark improvements qualify only the evaluated translation route. Promoting a candidate for direct chat also requires the frozen conversational, reasoning, context and language-control evaluation.

TranslateGemma is an alternative research candidate, not a drop-in replacement. Its [official model card](https://huggingface.co/google/translategemma-4b-it) requires Gemma license acceptance and model-specific structured content/roles/language-code handling. Verify exact code support and the tokenizer/chat template for the requested pair before training. This review could read the model card but could not fetch the gated template file; no claim of locally verified template compatibility is made. The current generic system/user Sunflower trainer is insufficient evidence for TranslateGemma compatibility.

The Sunflower model page was inaccessible through the browsing tool. That does not prove it is missing, private, unlicensed or unavailable. Obtain authorized model-card/revision/license and provider evidence before selecting it as the production/training baseline.

## 19. Deferred endpoint and worker repairs

If re-enabling SMS, separate hourly/daily rate-limit keys in `convex/sms.ts`; current shared key double-counts and lets hourly cleanup discard records needed for daily accounting. Verify progression across hours with deterministic clocks. Preserve real Twilio signature/shared-secret verification and provider-spend caps.

If keeping related-reading/wiki enabled, fix `convex/wiki.ts` so callers cannot set arbitrary rate-limit bucket/window/max. The Next route currently fails open on limiter errors and trusts forwarded identity without a documented ingress contract. Enforce server-owned policy and host-level limits; otherwise disable the route and optional lookup.

Inspect `convex/crons.ts`: presence every 2 minutes, Changa worker every 5, Discover fetch every 15, clustering/enrichment every 30, plus hourly/daily tasks and billing renewal. Stop unnecessary inference/publication/renewal work explicitly. Preserve required cleanup jobs only after reviewing dependencies. Verify that a hidden feature produces no inference or export activity.

Do not ship simulated voice/video connections or unverified end-to-end-encryption claims. Complete actual transport, participant authorization, media permissions, signaling and security review in a later scoped project before enabling those screens. TTS/ASR have their own task contracts and must reject unsupported languages rather than silently falling back to English.

## 20. Decision log, contingency and founder review

Record the following on Day 1 in `docs/DECISIONS.md`: free vs paid beta; shortlist and varieties; direct vs pivot baseline; first host; invite/cohort policy; per-user/application budget; retention/deletion process; deferred surface/job gates; reviewer availability; release and incident owner. Agents may draft these decisions; the founder owns product/budget/legal choices.

| Trigger | Response |
| --- | --- |
| Build/security patches still fail after Day 1 | Concentrate integration effort there, reduce polish; do not disable build checks |
| HF route/model not actually served by Day 2 | Select a genuinely available permitted baseline and rerun contracts/quality; no assumption that a repository is an endpoint |
| Language review not complete | Keep that language disabled; release a smaller evaluated set or retain internal access |
| Quality inadequate for all candidate Kenyan languages | Do not market the intended experience as working; offer waitlist/limited internal research until a baseline qualifies |
| History/ownership/privacy fails | No public chat beta; landing/waitlist can be a separate safe release |
| GPU/provider cost or latency above cap | Tighten invitation/usage and disable costly optional routes; do not leave an always-on worker to hide cold starts without budget |
| Billing unfinished | Retain free beta; leave payment actions and recurring jobs off |
| Tuning has poor quality, bad rights or no completed run | Keep evaluated baseline; tuning remains post-beta |
| New P0 discovered in candidate/observation | Stop affected surface, fix and rerun its gates before expanding |
| External approvals/access delay work | Record the blocking dependency and resume independent work; shift forecast openly |

Founder daily review, 15–30 minutes: inspect current commit/diff, successful user journey evidence, actual test results, open launch blockers, language decisions, provider/experiment spend and the next critical dependency. Freeze beta feature additions at Day 3; permit fixes and evidence work after that. Preserve at least a full controlled observation day before expansion.

**Immediate implementation order:** R01/R02/R03 and server-side feature gates first; owned history and a verified inference request next; context/capability/accounting and real staging checks next. Visual redesign and fine-tuning must not displace these release requirements.

## 21. Evidence and document maintenance

Treat this runbook as the canonical replacement plan for the audited commit. Older `SAMIATI_UI_TESTING.md`, `GATES.md`, `PLAN.md`, orchestration reports and design plans are historical context; they may describe previous screens, quality scores or test counts. In particular, claims of an editorial landing, self-hosted fonts or every smoke route returning 200 conflict with current source. Reuse useful decisions only after rechecking them.

During implementation, create only the supporting documents that carry real evidence: `LANGUAGE_SUPPORT_MATRIX.md`, `DECISIONS.md`, `DEPLOYMENT.md`, `MODEL_EVALUATION.md` when applicable, plus the check results and lifecycle/backup inventory. Link them here; do not produce empty placeholders to satisfy a document list. Each release records commit, dependency/runtime versions, backend deployment, model/prompt/evaluation revision, gates, approver and rollback artifact.

Primary external references were checked on 9 November 2026 and are linked at their claims. Recheck mutable prices, security advisories, provider availability, SDK commands and model terms before spending or deployment. Local evidence is separated from planned acceptance checks throughout this document.

## 22. Implementation checkpoint — 10 November 2026

Sections 1–21 record the 9 November audit and target plan; their baseline findings are historical, not a statement that no implementation has occurred. Sol has now reviewed and locally integrated the first security, durable-history, configuration and transport waves. The detailed evidence and limits are in [HISTORY_TRANSPORT_INTEGRATION_REPORT.md](implementation/HISTORY_TRANSPORT_INTEGRATION_REPORT.md).

- R01: duplicate mock/type/build recovery and dependency patching implemented. The reviewed source checkpoint has 448 passing tests and TypeScript, zero lint errors (194 warnings), and a passing source format check. The last verified demo build generated 76 pages; repeat it after generation/CSP/UI integration. Five moderate production dependency findings and hosted CI verification remain open.
- R02/R03: translation destination protection and profile/billing read authorization are implemented and tested with controlled mocks. Deployed authorization is still unverified.
- R04: account-owned backend/client/dashboard/saved-list/profile/achievement paths are implemented; browser-wide legacy history readers are retired. Local queue/hydration/account-boundary tests pass. Real two-account/two-device recovery and server-durable generation remain separate requirements.
- R05: explicit web mode/preflight and default-off deferred provider/worker controls are implemented. AI invite admission, Changa intake/release controls, other deferred social surfaces and deployed configuration proof remain open.
- R06: documented HF chat protocol, bounded transport, safe errors and legacy handler compatibility are implemented with mocks. The existing model identifier was preserved; hosted availability and an authorized bounded live call remain unverified.
- R07/R08: context/language capability integration, durable logical request/accounting and spend controls are next. The user confirmed the parallel chat/search session is finished; its files are available for integration while preserving its completed changes.
- R09–R16: password-recovery demo boundary was repaired during integration. The remaining product, CSP, lifecycle/consent, operations, quality, conditional wiki, payment and optional training tracks retain their original release gates; they have not been silently declared complete.

Continue from these verified gates instead of restarting a 20-day sequence. Parallel agents have advanced multiple early-day lanes together; provider access, human language review, staging evidence and the observation window still determine the release date. No production deployment, paid service, training or credential rotation has been performed.

### Subsequent local integration checkpoint, 10 November

The managed generation backend now atomically reserves quota/configured budget units, claims one provider attempt, applies bounded recent context and commits one durable message pair before success. Sol's reviewed checkpoint passed 453 tests and TypeScript; see `implementation/GENERATION_BACKEND_REPORT.md`. Managed UI integration is a separate in-progress lane, so this checkpoint does not claim a final green app build or live provider readiness. Budget units are conservative reservations, not reconciled provider invoices or a provider billing cutoff.

AI invite admission and default-off Changa intake/release controls are implemented and locally reviewed. Legacy AI entry points are default-off and forced off in managed text mode, with 57 scoped tests passing. No hosted configuration was changed. Current-source consent and derived-copy withdrawal are undergoing a separate R11 repair; releases remain disabled.

Configured-origin CSP and opt-in error monitoring are locally reviewed. Root's combined monitoring/header/preflight/build-publication check passed 75 tests across five files, plus scoped lint/types/format. Browser uncaught errors and rejections, Next request errors and global error recovery use the privacy allowlist. Runtime monitoring requires explicit live production opt-in; build telemetry is disabled and source-map/release publication separately requires explicit opt-in. Staging sign-in/refresh/reconnect/captcha, telemetry delivery/alerts and restore/rollback are still open.

Account settings currently overstate complete export/deletion. A bounded safety lane is preparing accurate partial export, disabling the incomplete destructive endpoint, fixing account-bound download behavior and mapping all schema/storage/external data. It will not mark R11 complete without a tested, table-complete erasure or staffed support workflow and explicit retention decisions.

Root's next checkpoint integrated and reviewed managed chat UI: 37 focused UI/client/dashboard/search tests pass after correcting delayed-history turn retention. The demo production build now compiles/typechecks and generates 76 pages with telemetry/publication disabled. Fresh production dependency audit remains at zero high/critical and five moderate findings. See `implementation/TEXT_BETA_INTEGRATION_REPORT.md`. The global test gate remains open: four new root consent regressions fail, and account-data work is still in progress. Neither the build nor prior leaf test counts establish release readiness.


### Accepted local text/safety checkpoint, 10 November

Sol independently reviewed the consent correction and account-data boundary. Full integrated tests now pass **570/570 across 53 files**; frontend and changed-backend strict types, source formatting and lint pass (zero errors, 194 warnings). A fresh demo production build again generated **76 pages** with telemetry/publication disabled. Production dependency findings remain five moderate, zero high/critical. Evidence and scope: [TEXT_BETA_INTEGRATION_REPORT.md](implementation/TEXT_BETA_INTEGRATION_REPORT.md).

R11 has a locally accepted consent/derived-membership repair, a truthful bounded partial export and disabled incomplete account deletion. Its inventory covers all 57 schema tables plus 14 storage/external categories. This does not complete R11: full erasure, retention decisions, staffed/exercised support and external withdrawal remain unresolved. Dataset release stays disabled; public/commercial scope semantics and historical release counts need operator decisions/reconciliation.

Next local leaves implement R09 private tab-scoped guest draft handoff without private authentication URLs or automatic URL-triggered generation, and R14's explicit disablement alternative for optional wiki/Commons plus its unsafe public limiter. These are separate from the accepted checkpoint and must pass independent integration checks. Staging, actual provider/model readiness, language quality, deployed policy, hosted CI, restore/rollback and observation still determine release timing.

### Private handoff and optional media checkpoint, 11 November

Sol accepted R09's private draft handoff and R14's wiki-disablement alternative. Generated authentication links carry only a validated opaque token; one bounded tab draft is consumed into a ready account and sending requires a separate explicit action. Duplicate/tampered token paths recover safely. Wiki proxy/limiter and question-based related-media helpers are closed before database/network work. No enabled-limiter or live Clerk behavior is claimed.

The integrated checkpoint passes **601 tests across 55 files**, frontend TypeScript, scoped lint and source formatting. A fresh explicit demo build again generated **76 pages** with telemetry/publication off. Lifecycle inventory remains 57 tables and now identifies 15 storage/external categories, including ephemeral guest tab storage. The ten-minute handoff TTL limits restoration eligibility; it is not a physical-erasure timer for an inactive browser.

R05 still needs the remaining deferred social/DM/community/direct API boundaries closed, and R09 needs matching route restrictions and a working waitlist destination. These are the next disjoint backend/frontend implementation leaves. Full erasure/support operation, staging identity/network/recovery evidence, provider/model readiness, language quality, deployed settings, hosted CI and restore/rollback remain release gates.


### Deferred beta scope checkpoint, 11 November

The named social backend boundary is now independently accepted: 46 of 68 classified handlers across 21 modules reject before context access; retained owner cleanup and core account controls remain. Root also corrected a public-profile preference leak with an explicit public field list and verified that the existing housekeeping backfill remains moderator/admin-only. The frontend matrix covers 61 actual dashboard pages and 13 aliases, with deferred pages and billing/checkout blocked before page hooks mount, plus a public /waitlist destination. Root reproduced and fixed missing-provider crashes in both connected profile editors.

Current local integration passes **849 tests across 59 files**, frontend and scoped backend types, source formatting, and lint with **zero errors and 193 warnings**. Final route acceptance is still open: legacy password routes contain placeholder forms or unverified success copy and are being replaced with truthful identity-provider handoffs. The last accepted demo build remains the prior 76-page checkpoint; repeat the build after this correction. Detailed evidence: [BETA_SCOPE_INTEGRATION_REPORT.md](implementation/BETA_SCOPE_INTEGRATION_REPORT.md).

The accelerated 5–7-day implementation range remains conditional on the earlier assumptions; these observed source results do not establish actual elapsed engineering days or a public launch date. Real provider/language and staging evidence, deployed controls, hosted CI, monitoring/restore/rollback, lifecycle retention/erasure and staffed support remain release gates.


### Accepted route, waitlist and operations-preparation checkpoint, 15 November

Sol accepted the reviewed password/Proxy routes, bounded account-owned waitlist admission, deferred beta routes and prepared staging-evidence tools. Root corrected auth-readiness/stale-success defects and removed update-delivery/billing promises unsupported by the current implementation. Waitlist intake is default-off and requires a valid server-configured global daily limit plus a full authenticated database account; the public destination remains available without sending a registration in demo. Legacy anonymous records are not rebound to new accounts. This is a write-volume ceiling, not a guarantee of per-person fairness or provider billing limits.

The integrated source passes **900 tests across 64 files**, frontend and scoped backend types, source formatting and lint with **zero errors / 193 warnings**. A fresh explicit demo build generated **77 pages** with telemetry/publication disabled. The 15 November production dependency audit has **zero high/critical and five moderate Sentry-chain findings**. Source evidence and limits are in [BETA_SCOPE_INTEGRATION_REPORT.md](implementation/BETA_SCOPE_INTEGRATION_REPORT.md); executable steps and blank external-evidence fields are in [STAGING_EVIDENCE_PACK.md](implementation/STAGING_EVIDENCE_PACK.md).

The next release phase is isolated staging and operator/human evidence: real identity/recovery/CSP and two-device history, actual provider/model and language quality, measured invoice/budget controls, complete account erasure or a staffed/exercised support process with retention decisions, hosted CI, monitoring delivery, restore/rollback and an observed rollout. Resolve or document the remaining dependency risk disposition. No public deployment, live service test, model training, real registration or production data change has been performed.


### Conversation-text export checkpoint, 16 November

Sol accepted a separate account-bound NDJSON archive in Settings/Data & Storage. It pages existing owner-checked APIs, includes only allowlisted conversation metadata and user/AI text, and declares complete:false and snapshot:false. It is bounded to 20 MiB including metadata/newlines, 20,000 emitted records and 1,000 requests, requests 50 rows per call, and rejects unexpectedly large returned pages above 100. Cancellation acknowledges immediately; account, auth-readiness and unmount transitions permanently invalidate old work. The existing basic account export remains separate and compatible.

Root reproduced 13 limit/projection/lifecycle failures before correcting them. The final focused run passes 92 tests; the integrated source passes **941 tests across 66 files**, frontend TypeScript, source formatting and lint with **zero errors / 193 warnings**. A final explicit demo build generated **77 pages** in 29.79 seconds with telemetry/publication disabled. Schema/inventory still match all 57 tables. See [CONVERSATION_EXPORT_REPORT.md](implementation/CONVERSATION_EXPORT_REPORT.md) and [BUILD_CHECKPOINT.md](implementation/BUILD_CHECKPOINT.md).

This closes the local text-archive feature, not R11 in full. Unsupported message types, generation ledger, Changa, billing and other account/device/provider coverage remain outside the archive. Downloaded copies are user-controlled. Full erasure stays disabled pending retention/public-content decisions, a complete implementation or staffed/exercised support workflow, and actual staging verification. The founder confirmed no policy is approved yet; destructive account deletion remains disabled.

## 16 November checkpoint: Sentry migration accepted

Exact Sentry11.11.0 now resolves patched glob14.0.6/minimatch11.0.8; the repeated production audit has zero findings. The full audit retains13 development-tooling affected-package entries (10moderate/3high), which require separate remediation or disposition. Node24 is declared in manifest/lock and selected in .nvmrc/CI; inspect the actual host before release. Root reproduced and repaired explicit log/metric emission, sampled-parent tracing and attachment bypasses in the actual SDK before accepting the error-only policy.

Final local verification:945 tests across67files, frontend types, source format, lint0errors/193warnings and77 generated demo pages. The build finished16November03:37:38UTC in36.47seconds, with telemetry and publication disabled. The migration gate is3/3 and local beta integration4/4; these counts do not close staging or public-release requirements. The founder confirmed no retention/public-content policy is approved, so destructive deletion remains disabled. Details: [migration report](implementation/SENTRY11_MIGRATION_REPORT.md), [delivery checkpoint](implementation/BUILD_CHECKPOINT.md).

## 16 November checkpoint: compatible tooling repair reviewed

Sol accepted the bounded compatible repair after two independent reviews. ESLint is now ^9.39.5 and Vitest ^4.1.12; exact Next 16.4.5, React 19.2.3, Sentry 11.11.0 and Node policy are preserved. Root reproduced and fixed three missing optional/peer parent records, removed orphan lock metadata and added complete lock-tree validation after installation in CI. The final attributable lock delta is 42 existing version changes and eight additions.

Fresh root verification passes 945 tests across 67 files, frontend types, source/owned formatting, lint with zero errors / 193 warnings, locked install and complete virtual lock validation. The demo build generated 77 pages in 46.9 seconds, finishing at 04:24:31 UTC. Production audit remains clean; full audit is down from 13 entries / 14 advisory IDs to seven moderate entries on one advisory, with zero high/critical findings.

The compatible repair gate is 3/3; the supported lint toolchain follow-up remains open. Stable TypeScript ESLint still declares minimatch 10.x while the vendor patch is 11.0.1, and current import-plugin peers prevent a straightforward supported ESLint major upgrade. No override, prerelease lint tooling, risk acceptance or rule removal was used. These unresolved requirements are tracked explicitly in [the follow-up gate](implementation/gates/toolchain-support.md). Retention/public-content policy remains unapproved, deletion disabled, and real staging/provider/language/operations evidence unverified. See [the repair report](implementation/DEV_TOOLING_REMEDIATION_REPORT.md) and [current checkpoint](implementation/BUILD_CHECKPOINT.md).

## 17 November checkpoint: both dependency audits clean

Sol independently accepted the stable TypeScript ESLint8.73.0/minimatch11.0.9 repair (3/3 leaf gates). Exactly12 lock records changed through existing ranges; manifest, production records, lint configuration and corrected optional/peer metadata are preserved. Root repeated all seven effective-config comparisons and eleven ignore checks without rule or coverage changes. Both full and production audits now exit0 with zero findings.

Final proof:945 tests across67 files, frontend types, source/lock format, lint with zero errors/193 warnings, fresh locked install and complete virtual tree checks. The demo build generated77 pages in28.48seconds and finished17November02:04:23Nairobi (16November23:04:23UTC), with telemetry/publication disabled. See [root verification](implementation/stable-typescript-eslint-root-verification.json) and [current checkpoint](implementation/BUILD_CHECKPOINT.md).

Supported ESLint-major migration remains unresolved because import, JSX accessibility and React plugin peer ranges do not support10 under the pinned config. The clean audit does not close that support requirement. Retention/public-content policy is still unapproved and destructive deletion disabled. Hosted CI/runtime, real staging identity/history/provider/language evidence, operational rehearsals and rollout remain unperformed.

## 30 November checkpoint: Changa text pilot complete locally

The reviewed text contribution cycle is complete in the existing codebase: choose an eligible language/campaign, claim a task, save an account-owned draft, submit under current consent, pass private review, see truthful My Activity and reconcile authoritative campaign progress. An attributed fixture drives manager → contributor → reviewer → activity end to end. Admin task/campaign inspection and editing, deterministic attributed fixtures, bounded private metrics, campaign accounting/allocation and connected contributor screens are accepted with registered-handler and DOM proof. See [implementation gates](implementation/gates/changa-text-pilot.md), [completion gates](implementation/changa-completion/GATES.md) and [CHANGA_IMPLEMENTATION_PLAN.md](implementation/CHANGA_IMPLEMENTATION_PLAN.md).

Final local verification: **1,421 tests across 107 files**, repository TypeScript exit 0, global ESLint zero errors, and a fresh explicit demo build with 80 static pages. Two regressions left by the interrupted run were repaired: legacy `chat.sendMessage` keeps its `legacyAi` guard ahead of quota/provider work while managed generation stays in `generation.start`, and the pilot access projection now explicitly includes the derived `canManage` UI permission. Repository-wide formatting debt (395 pre-existing files) is tracked in the tooling gate and was not mass-reformatted.

This closes the local C01–C04 and text-only C06 work only. C05 media/cultural/dialect inputs remain fail-closed and separately gated — attachments, asset review and advanced task types still return explicit text-only errors instead of simulated completion. Dataset release/training, hosted identity/provider/language evidence, real-device/accessibility checks, account-lifecycle/erasure policy and deployment remain release gates. No feature flag, hosted setting, live service, registration, training or deployment was changed.
