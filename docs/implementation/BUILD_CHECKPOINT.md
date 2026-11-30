# Build and delivery checkpoint

Scope: the free, invite-only Samiati text beta. This is local code/build evidence, not approval for public deployment.

Latest build: **30 November 2026**. An explicit demo-mode `npm run build`
passed with exit 0 on Next.js 16.4.5; TypeScript and static generation completed
with **80 static pages** in the route table. It includes the accepted text pilot:
account-owned drafts/corrections, private review, authoritative metrics/campaign
accounting, admin/fixtures and the connected contributor screens.

Latest full suite: **1,421 passed / zero failed across 107 files**, plus the
production-route regressions added after the release. Repository TypeScript
exits 0, global ESLint exits 0 with **zero errors**, and `npm run format:check`
passes on the released tree. See
[text pilot gates](gates/changa-text-pilot.md),
[changa completion gates](changa-completion/GATES.md),
[campaign acceptance](CHANGA_CAMPAIGN_BOUNDARY_ROOT_REVIEW.md),
[metrics acceptance](CHANGA_METRICS_ROOT_REVIEW.md)
and [correction acceptance](CHANGA_CORRECTION_UI_ROOT_REVIEW.md).

Local **C01–C04, text-only C06, private review, authoritative metrics/campaign
accounting, admin/fixtures and connected contributor screens are complete** with
recorded source evidence. The integrated manager → contributor → reviewer →
activity journey is proven by `tests/changa-pilot-journey.test.ts`. Connected
Changa routes can now be enabled in production with the exact build-time value
`NEXT_PUBLIC_CHANGA_PILOT_UI=true`; Convex policy remains the authoritative gate
([CHANGA_PILOT_ACCESS.md](CHANGA_PILOT_ACCESS.md)). **C05 media and
cultural/dialect inputs remain deliberately fail-closed and separately gated** under
`CHANGA_IMPLEMENTATION_PLAN.md`; attachments, asset review and advanced task types
still return explicit "text-only"/"outside the text pilot" errors rather than simulated
completion. Dataset release/training, hosted auth/provider/language evidence, real-device
and accessibility checks, account-lifecycle/erasure policy and deployment remain separate.
Deletion/deployment stay aside.

## Open live-release actions (external to this checkout)

These cannot be completed from local source and remain operator actions:

- [ ] Rotate/revoke the provider credential that appeared in an earlier remote
      branch history. No secret value remains in the released tree.
- [ ] Confirm Vercel production deployment is paused or approval-gated before
      the first invitation wave. The Vercel CLI is not available locally.
- [ ] Confirm hosted CI is green on the exact release commit. GitHub CLI is not
      authenticated locally.
- [ ] Execute staging evidence with real Clerk/Convex/provider accounts: account
      isolation, export/deletion behavior, provider failure and spend caps,
      language review, phone accessibility, alerts, backup restore and rollback.
- [ ] Decide retention/public-content policy before enabling destructive account
      deletion; it stays disabled until then.
- [ ] Configure hosted Convex pilot flags (see `CHANGA_PILOT_ACCESS.md`) before
      setting `NEXT_PUBLIC_CHANGA_PILOT_UI=true` in the web build.

Earlier build and failing/corrected checkpoints remain in their uniquely
prefixed reports and evidence; root current artifacts are promoted only after
independent acceptance.

## Fresh result

- `npm run build`: **passed, exit 0**, using Next.js 16.4.5 and explicit demo mode on 30 November 2026.
- Compilation, TypeScript and generation completed with **80 static pages** in the route table, including `/waitlist`. Older metadata files use different denominators (generation units, app-path entries, prerender routes) and are not page counts.
- Latest source Vitest run: **1,421 passed, zero failed, 107 test files**. Focused Changa completion set: 271 passed / 6 files.
- Repository TypeScript exits 0; global ESLint exits 0 with **zero errors**. Repository-wide Prettier still reports pre-existing style debt in 395 files; that is a tooling-gate item, not a Changa regression.
- Build telemetry and source-map/release publication were disabled for this run. No hosted settings, registrations, provider calls or production data were changed.
- Sentry is pinned to **11.11.0**; the declared, local and CI-selected runtime is Node 24. Actual hosted runtime and monitoring/alert delivery remain separate release checks.
- Last verified production/full audits: **zero findings**, with the dependency lock unchanged by this Changa work. They were not rerun for this Changa checkpoint. ESLint's supported-major migration remains open.

Evidence: [text pilot gates](gates/changa-text-pilot.md), [completion gates](changa-completion/GATES.md), [implementation plan](PLAN.md). The archived [build result metadata](build-current-result.json), [build log](build-current.log) and [test report](tests-current.json) describe the earlier accepted checkpoint and were not overwritten by this source-only verification.

Stable TypeScript ESLint 8.73.0 now resolves patched minimatch 11.0.9 through the existing ranges, clearing the remaining seven audit entries. The delta is exactly 12 records; direct specifications, production records, lint rules and configuration are unchanged. Root repeated seven effective-config comparisons and eleven ignore checks, and preserved the corrected optional/peer lock records. Current [production audit](stable-typescript-eslint-root-production-audit.json), [full audit](stable-typescript-eslint-root-full-audit.json), [verification](stable-typescript-eslint-root-verification.json) and [report](STABLE_TYPESCRIPT_ESLINT_REPORT.md) record the result. CI includes complete lock validation; no hosted run is claimed.

## Delivery checkpoints

| Checkpoint | Status | Evidence needed to close it |
| --- | --- | --- |
| 1. Core text-beta implementation | Completed locally in the reviewed scope | Private durable history, managed AI/context/quota controls, security/privacy repairs, truthful recovery, bounded waitlist and bounded conversation-text export are implemented; named local gates are accepted |
| 2. Fresh build and regression checks | Passed at the named milestones | C02E demo build exits 0 (77 generation units and 73 HTML files); latest C04B source types/format/lint and 1,319 tests pass, without a backend-only rebuild; unchanged-lock dependency audits were last verified clean |
| 3. Real-service and human product verification | Pending | Real Clerk login/recovery/CSP/reconnect; account A-B-A and two-device history; actual provider/model access; native-speaker approval for each enabled language; real phone/accessibility checks |
| 4. Data, cost and operational readiness | Pending; includes unfinished engineering/policy | Complete erasure or staffed/tested support with retention decisions; measured provider budget/invoice controls; supported ESLint/plugin migration; hosted Node 24 / CI; received alerts; isolated restore and rollback rehearsal |
| 5. Public rollout and observation | Not performed | Confirm exact deployed candidate/configuration after the preceding gates, open the approved cohort, and observe the agreed release window |

These checkpoints have different sizes and dependencies. A percentage or guaranteed launch date would be misleading. The requested build milestone is complete; public launch still depends on checkpoints 3–5.

## Material work still unfinished

The basic account export returns a safe profile and seven capped datasets. A separate bounded NDJSON archive now covers allowlisted conversation metadata and user/AI text, with paging/omission/limit status and no snapshot guarantee. Both remain `complete:false`; generation records, Changa, billing and other account/device/provider coverage is incomplete. `deleteAccount` authenticates and rejects without writes. Full erasure is not implemented. This must be resolved through complete implementation or a staffed and exercised support process, backed by explicit retention/public-content decisions; the founder has confirmed that no policy is approved yet.

Application reservation units are not reconciled provider invoices or a hard provider billing cap. Invite/budget/capability defaults do not prove hosted settings. Both dependency audits are clean, but ESLint 9 is EOL; import, JSX accessibility and React plugin peer ranges still block a supported ESLint 10 move with unchanged rules. The [supported-toolchain follow-up](gates/toolchain-support.md) records that separate requirement. Hosted Node 24, browser compatibility and Sentry environment/alert naming still need verification.

Real staging/provider/browser checks, hosted CI, alert receipt, restore/rollback and production observation have not been performed. The prepared [staging evidence pack](STAGING_EVIDENCE_PACK.md) contains the exact procedures and blank result fields.

Paid plans, voice/calls, broad social/Discover and model training remain deferred beyond this text-beta checkpoint.
