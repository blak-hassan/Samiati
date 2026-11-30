# Staging evidence preparation report

Owner: Luna implementation; Sol local review accepted on 11 November. Work was limited to the runner, its mocked test, this operator pack/report, and the canonical staging evidence gate. The separate waitlist leaf and final integrated rerun remain pending.

## Four implementation passes

1. **Read the source contracts:** reviewed `STAGING_EVIDENCE_CONTRACT.md`, `gates/staging-evidence-pack.md`, runbook sections 12–16 and current password, deployment, CSP, monitoring, waitlist, deferred-feature and account-lifecycle reports. Kept the runner public-route-only and reflected current defaults/limits in the worksheet.
2. **Repair the HTTP runner:** added explicit HTTP(S) origin validation, route-specific 200 or known same-origin 307/308 expectations, manual redirects, bounded response-body inspection, per-route abort timeouts, Next runtime marker detection, safe reason-only output, failure exit status, and a main-entry guard. The direct CLI remains `node scripts/ui-smoke.mjs <origin>`.
3. **Add mocked regressions and operator evidence:** created 14 focused cases using mocked fetch only; added an operator worksheet for isolated candidate identity, CI/preflight, four exact legacy recovery routes, Clerk/CSP, private handoff, A-B-A/two-device history, costs/failures, language/human review, accessibility, waitlist/deferred controls, monitoring, lifecycle, restore and rollback. All operational result fields are blank/unverified.
4. **Run focused proof and record boundaries:** reran the requested test and owned-file lint, format and syntax checks. The evidence pack clearly separates locally observed implementation results from staging work that requires a human, credentials or separate operational approval. G3 is left open for Sol/root review.

## Local proof

| Check                                                                                                                                                                                                                          | Exact result                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `npx --no-install vitest run tests/ui-smoke.test.ts`                                                                                                                                                                           | Exit 0; 1 file, 14 tests passed. All request behavior uses mocked fetch; no server, browser or app request. |
| `npx --no-install eslint scripts/ui-smoke.mjs tests/ui-smoke.test.ts`                                                                                                                                                          | Exit 0; no output.                                                                                          |
| `npx --no-install prettier --check scripts/ui-smoke.mjs tests/ui-smoke.test.ts docs/implementation/STAGING_EVIDENCE_PACK.md docs/implementation/STAGING_EVIDENCE_REPORT.md docs/implementation/gates/staging-evidence-pack.md` | Exit 0 after formatting the report; all five owned files pass.                                              |
| `node --check scripts/ui-smoke.mjs`                                                                                                                                                                                            | Exit 0.                                                                                                     |

The first formatting attempt was before this report existed and returned exit 1 because the three new files needed formatting and the report path did not yet exist. A later check found report formatting, which was corrected before the final all-owned-files pass. No global suite, lint, format, typecheck or build was run; root owns the integrated rerun. The source checkpoint available before ongoing waitlist/settings corrections remains 869 tests / 61 files and a 77-page demo build, not current integration evidence.

## Remaining limits

- The HTTP check proves only bounded public-route HTTP responses/redirects and absence of known Next runtime error markers in a bounded HTML prefix. It does not execute client JavaScript, follow redirects, authenticate, inspect protected routes or establish backend/provider readiness.
- No Clerk session/recovery email, CAPTCHA, CSP browser reconnect, guest handoff, account-history journey, language quality decision, mobile/accessibility observation, waitlist registration, hosted CI run, cost/invoice outcome, monitoring delivery/alert, backup/export/restore, rollback or deployment was performed.
- Current account export is partial and capped (seven datasets, up to 1,000 rows each, always `complete: false`); account deletion rejects without writes. The inventory is 57 schema tables and 15 storage/external categories. Retention rules and a staffed/exercised complete-erasure process remain undecided/unverified.
- App reservation units do not cap provider invoices. Source defaults do not prove deployed configuration. Billing, social, calls, Changa and dataset release remain disabled in this scope.
- No deployment IDs, staging observations, budget, retention decision, on-call owner or successful external evidence were invented. No provider/auth activity, app HTTP request, server/browser start, registration, settings change, production data, telemetry, training, secret access, export/restore command, commit or push occurred.

The operator procedure and blank evidence tables are in [STAGING_EVIDENCE_PACK.md](./STAGING_EVIDENCE_PACK.md). The three local implementation gates are now accepted as described below. Actual operations remain unverified.

## Sol independent review and corrections

Root added six meaningful cases. Four reproduced defects: a redirect carrying credentials was accepted, and the transport signal was not closed after 200, 307 or 503. The runner now rejects credential-bearing redirects and aborts the completed transport lifecycle in its finally block, including unread redirect/error responses. Two additional cases run the actual CLI entry in a subprocess with an injected mock fetch and confirm zero/failure exit codes and redacted output. No app requests occur in those processes.

The expanded suite passes **20 tests**. Scoped ESLint, strict TypeScript for the runner/test consumer, Prettier and node syntax checks pass. Explicit JSDoc interfaces fix JavaScript option/literal inference for strict TypeScript consumers; no dependency was added. The full repository rerun awaits the independent waitlist task, so this is scoped source evidence.

An independent operator-pack review found a scope error: retained Changa review, withdrawal and retirement APIs are authorized operations, while their frontend review pages are deferred and intake/workers/releases stay gated. The worksheet now states that distinction, explains that an opaque handoff UUID intentionally appears in the validated return URL, and labels the waitlist contract as pending until root acceptance. Existing authorization is reusable for its recorded scope; the pack adds no blanket repeat-confirmation requirement or mandatory second operator.

The canonical staging-evidence gate is **3/3 locally accepted**. This accepts a bounded HTTP tool and an unexecuted worksheet, not staging, recovery, provider, language, monitoring, restore or rollback evidence.
