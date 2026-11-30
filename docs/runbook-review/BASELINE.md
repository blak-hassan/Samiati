# Samiati runbook audit: verification record

Date: 9 November 2026. Commit: `ba4179660539b2b9d515c6dc52054e060e09ac6d`.

This record supports [the production runbook](../PRODUCTION_RUNBOOK.md). The audit changed documentation only. It did not fix application code, reinstall packages, train models, invoke paid inference, exercise browser sessions, change external configuration or deploy.

## Local environment

- PowerShell on Windows; repository at `C:\Users\pc\Documents\samiati-1.0`.
- Node `v24.11.1`, npm `11.6.2`; installed Next `16.3.1`.
- Initial `git status --short`: no output (clean).
- Source secrets were not printed. The production build loaded `.env.local`; remote credentials and services were not verified.

## Commands and observed results

| Command | Status | Deciding evidence |
| --- | --- | --- |
| `npm test` | PASS, exit 0 | `Test Files 15 passed (15)`; `Tests 171 passed (171)` |
| `npx --no-install tsc --noEmit --incremental false` | FAIL, exit 1 | `tests/ui-workflow-handlers.test.ts(170,5): error TS1117: An object literal cannot have multiple properties with the same name.` |
| `npm run build` | FAIL, exit 1 | `Compiled successfully`; TypeScript then reported the same duplicate property and `Failed to type check.` |
| `npm run lint -- --format json --output-file docs/runbook-review/eslint-baseline.json` | STOPPED; no pass/fail classification | ESLint entered `.github/skills/impeccable/scripts/live-browser.js`, nested `.kilo/worktrees/...` and generated `.next/dev/server/chunks/...`; the audit stopped its matching Node process rather than scanning tool checkouts indefinitely |
| `npx --no-install eslint src convex tests next.config.ts vitest.config.mts --format json --output-file docs/runbook-review/eslint-app-baseline.json` | PASS with warnings, exit 0 | Parsed JSON totals: 0 errors, 193 warnings. Compact retained summary: [lint-summary.json](lint-summary.json) |
| `npm run format:check` | FAIL, exit 1 | `Code style issues found in 220 files.` No formatting writes were performed |
| `npm audit --omit=dev --json` | FINDINGS, exit 1 | 13 affected package entries: critical 2, high 6, moderate 5, low/info 0. Original registry output: [dependency-audit.json](dependency-audit.json) |

The large temporary ESLint JSON included source content by default; it was replaced with a compact path/rule/count summary. No production source file was edited to achieve these results. No browser server or production route smoke was launched for this documentation task.

## Scoped lint warnings

| Rule/category | Count |
| --- | ---: |
| `@typescript-eslint/no-unused-vars` | 148 |
| `@next/next/no-img-element` | 30 |
| `react-hooks/incompatible-library` | 5 |
| ESLint directive/configuration messages without a rule ID | 4 |
| `@next/next/no-page-custom-font` | 3 |
| `react-hooks/exhaustive-deps` | 2 |
| `import/no-anonymous-default-export` | 1 |
| **Total** | **193** |

## Limits of the evidence

Vitest uses unit tests and mocked handlers/contexts; it does not demonstrate deployment of Clerk/Convex authorization, working provider endpoints, account-private browser state, responsive layout or native-language output quality. Root TypeScript excludes `convex`; a frontend typecheck would not prove all backend code valid. The production build failed before completion, so no route-generation/prerender pass is claimed.

Dependency severities come from the registry and can differ from vendor advisories. Counts are package entries, not demonstrated exploitable issues. `@sentry/nextjs` is reported critical by the registry; the linked vendor tunnel-route advisory describes narrower conditions and moderate severity. The audit found no configured tunnelRoute and used Turbopack. Next/sharp image issues require Linux/deployment-path review even though the audit ran on Windows. All applicable advisories still require triage; no automatic upgrade or force-fix was performed.

The HF Sunflower model page could not be accessed through the browsing tool; no conclusion about existence or availability follows. TranslateGemma model card was readable, but its gated chat-template source could not be retrieved. No base model, GPU memory compatibility, training run, dataset count or language-quality score was verified.

Read-only parallel source audits covered backend/security, UI/routes and language/training. The root agent integrated their findings, inspected the critical contracts and ran the local commands above. High-impact findings were checked against the active source path; this is a targeted review rather than exhaustive formal security testing.
