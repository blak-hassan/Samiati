# Residual production dependency review

Luna research/implementation preparation; Sol review. Local shared checkout. Do the work yourself without agents.

## Purpose

The last 15 November production npm audit reported five moderate affected-package entries in the Sentry bundler/glob/minimatch chain and zero high/critical. The source is now at a 941-test / 66-file, 77-page demo-build checkpoint. Investigate the actual remaining advisories and provide a concrete reviewable remediation/disposition. Do not merely repeat the earlier audit count or assume all entries are distinct exploitable flaws.

## Ownership and operations

Read package.json/package-lock.json, installed relevant package sources, next.config.ts, instrumentation/monitoring policy and the previous dependency reports. You may run fresh npm audit --omit=dev --json and npm ls/npm explain/npm view for registry/dependency metadata, and consult primary vendor advisories/docs. No app/provider/auth/staging/production calls, server/browser, secrets, deployment, installation, npm ci, npm audit fix, package edits, version changes, commit or push. Source/dependencies must remain unchanged during this evidence leaf.

Own only NEW docs/implementation/DEPENDENCY_DISPOSITION_REPORT.md, NEW docs/implementation/dependency-disposition-audit.json and dependency-disposition-tree.json as needed, and canonical gates/dependency-disposition.md. Root owns runbook/PLAN/checkpoint and the retention-policy record. Preserve all existing uncommitted changes.

## Required evidence

1. Re-measure production registry findings and installed dependency paths/versions. Retain compact JSON artifacts and record the audit date, exit status and actual counts. Distinguish advisory IDs from affected package entries. Never print environment/registry auth values.
2. Read each primary advisory and relevant installed call sites. Determine whether the vulnerable condition concerns a library call, CLI flag, pattern/filename input or another boundary. Trace the relevant repository/Sentry usage rather than claiming default-off monitoring alone removes build tooling risk. Record what is proven, inferred or unknown.
3. Identify the smallest compatible fixed version/range, when primary evidence supports it. Check consuming package constraints, Node/Next peers and vendor major-version migration requirements. Distinguish safe within-range fixes from overrides that violate dependency constraints. Do not recommend npm audit fix --force or silently replace Sentry's major version. Include a concrete follow-up validation plan if an upgrade is necessary.
4. If an advisory condition is not reached in this source, give exact installed/repository paths and reasons plus the assumption that would invalidate that assessment. Do not claim a universal or deployed exploitability audit. If reachability cannot be established, say unresolved.
5. Report a per-advisory recommended disposition (candidate patch, reviewed non-reachability argument, or unresolved action). The founder has not accepted any residual risk; a document alone must not claim an advisory is remediated or a release is approved.

Use only primary sources for technical/security assertions. Link supporting advisories/docs near claims, with paraphrases and normal citation limits. Record four passes, commands/results and limits. G1/G2 may close on actual evidence; leave G3 for Sol. No tests/build need repeat when no source/dependencies change; root will validate a later concrete patch separately.
