# Production dependency disposition: Sentry glob/minimatch chain

**Evidence date:** 16 November 2026 (local checkout; registry results can change).  
**Disposition:** two distinct moderate advisories appear through five affected-package audit entries. No package was changed, no risk was accepted, and this is not a remediation or release approval.

## Fresh measurement

`npm audit --omit=dev --json` returned exit status 1 because it found 5 moderate affected-package entries, 0 high, 0 critical, and 0 low. The production dependency count was 332 (899 total including non-production categories). The raw compact audit and run metadata are in [dependency-disposition-audit.json](./dependency-disposition-audit.json). Five rows do not mean five distinct advisories: npm lists `@sentry/bundler-plugins`, `@sentry/nextjs`, and `@sentry/webpack-plugin` as affected/effected packages in the same chain as `glob` and `minimatch`. The underlying advisory IDs are GHSA-3g3m-2fjr-6pw4 and GHSA-g3hv-75wg-m249.

Installed production path:

```text
@sentry/nextjs@10.78.0
├─ @sentry/bundler-plugins@10.78.0
│  └─ glob@13.0.7
│     └─ minimatch@10.2.6
└─ @sentry/webpack-plugin@5.4.1
   └─ @sentry/bundler-plugins@10.78.0 (deduped)
```

The expanded paths and declared constraints are in [dependency-disposition-tree.json](./dependency-disposition-tree.json). `npm explain minimatch` also showed a separate dev-only `minimatch@10.2.6` below `eslint-config-next` / `typescript-eslint`; `--omit=dev` excludes it from the fresh production count. This assessment is about the audited production path, not all copies or all environments.

## Advisory assessments

### GHSA-3g3m-2fjr-6pw4 — glob cancellation bypass

The primary [glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) lists `glob >=9.0.0 <=14.0.1` as affected and `14.0.2` as patched. Its aborted walk can continue filesystem work; cancellation can occur during the walk as well as before it starts. It affects async `glob()` and `globStream()` paths. This is not a generic claim that every glob call is exploitable.

The installed Sentry helper is `node_modules/@sentry/bundler-plugins/build/esm/core/glob.js`: it calls `glob(patterns, { absolute: true, nodir: true, ...options })`. Its build-plugin call sites are in `.../core/build-plugin-manager.js` (source-map asset discovery and optional `filesToDeleteAfterUpload`) and `.../rollup/index.js` (fixed JavaScript/source-map suffix patterns). In the checked call sites, the options passed are `ignore` or `root`; no `signal` is supplied. This means the advisory's abort-triggered path is **not reached by the observed repository configuration/call sites**.

`next.config.ts` installs `withSentryConfig` regardless of telemetry initialization. It disables source-map upload by default and permits Sentry build publication only for a production build with `NEXT_PUBLIC_APP_MODE=live` and `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=true`. `src/instrumentation.ts` and `src/instrumentation-client.ts` separately gate runtime SDK initialization on the observability settings. That reduces when upload discovery runs; runtime observability being off does not remove the installed build plugin or establish that all build paths are unreachable. The no-signal call-site observation, rather than the runtime monitoring flag, supports the narrow non-reachability finding.

**Invalidating assumptions / unknowns:** a future wrapper or Sentry configuration could pass a signal; another installed build integration could call the same vulnerable glob API with a signal; or a deployment-specific configuration/build path not represented in this checkout could differ. No deployed build or external CI pipeline was inspected. This is not a universal exploitability finding.

**Disposition and remaining action:** reviewed narrow non-reachability for the current inspected call paths; still recommend the compatible-with-current-Next **major migration candidate** `@sentry/nextjs@11.11.0` (see remediation section) so the vulnerable build-tool dependency is removed. No finding is marked fixed.

### GHSA-g3hv-75wg-m249 — minimatch globparts amplification

The primary [minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) describes attacker-controlled glob-pattern amplification in `firstPhasePreProcess()` and quadratic follow-on preprocessing. Its published affected range is `>=7.0.0 <11.0.1`, with `11.0.1` patched. The relevant trigger is a hostile pattern reaching `minimatch` with `optimizationLevel >= 2`; package presence or an ordinary filename match alone does not establish that trigger.

The installed `glob@13.0.7` passes `optimizationLevel: 2` into its minimatch patterns (`node_modules/glob/dist/esm/glob.js`). Thus the optimizer precondition can be true through the Sentry glob path. The remaining boundary is the pattern value. The Sentry call sites accept build-artifact patterns and configured options: `buildArtifactPaths`, `sourcemaps.assets`, `sourcemaps.ignore`, and `sourcemaps.filesToDeleteAfterUpload`. In this repository's `next.config.ts`, no `assets`, `ignore`, or delete-after-upload patterns are configured; the default path uses build-generated artifact paths. The Rollup call uses fixed `/**/*.js`, `/**/*.mjs`, `/**/*.cjs` and source-map patterns. These are build/configuration inputs, not values taken from a public request or uploaded runtime filename in the inspected application source.

Therefore an ordinary application user has no demonstrated path here to supply the hostile pattern during runtime. Build-time use of minimatch is real, and a trusted build can invoke it with level 2, but the inspected repository does not supply attacker-controlled pattern strings. This is a **scoped repository/runtime non-reachability argument**, not proof that untrusted pull requests, generated build metadata, alternate build integrations, or a different deployment configuration cannot supply a hostile pattern. Whether a CI environment builds untrusted changes is unknown.

**Invalidating assumptions / unknowns:** untrusted code/configuration or build metadata could influence a pattern; future `sourcemaps.assets`/`ignore`/deletion options could introduce attacker-controlled strings; or a deployment could use additional Sentry adapters. No CI trust policy or deployed build inputs were inspected. This does not establish that arbitrary `minimatch` use elsewhere is safe.

**Disposition and remaining action:** scoped current-source non-reachability for untrusted runtime users; retain as unresolved for the build-input trust boundary and pursue the same Sentry 11.11.0 migration candidate. Do not suppress the advisory based on this argument.

## Smallest compatible fix candidate and constraints

Registry metadata for the installed `@sentry/nextjs` line ended at `10.78.0`; its package metadata pins `@sentry/bundler-plugins@10.78.0`, which declares `glob ^13.0.6`. That range cannot accept fixed `glob@14.0.2`; a direct override to glob 14 would violate the declared Sentry bundler-plugin constraint. The package has no declared 10.x release after 10.78.0 in the registry query on the evidence date. Do not force an override.

The concrete minimum candidate is `@sentry/nextjs@11.11.0`: fresh registry metadata shows the advisory's affected Sentry range ends at 11.10.0, and 11.11.0 moves to `@sentry/bundler-plugins@11.11.0` with `glob ^14.0.3`; that glob version declares `minimatch ^11.0.2`, above the advisory's fixed 11.0.1 threshold. npm's fresh `fixAvailable` field names 11.12.0, which is a later candidate; metadata checks confirmed 11.11.0 already has the fixed chain. This removes both affected ranges by changing the consumer chain, rather than forcing a transitive version outside its constraint. Sentry's release notes identify v11.8 as the point the standalone bundler plugins began releasing with the SDK; do not independently override or mix Sentry major versions.

Compatibility evidence: installed Next is `16.4.5`; Sentry 11.11.0's declared Next peer range includes Next 16 (`^16.0.0-0`). Local Node is `v24.11.1`, satisfying the candidate's engine range (`>=20.19.0 <22.0.0 || >=22.12.0 <23.0.0 || >=23.2.0`). The root manifest does not declare a Node engine. CI selects the Node20 line, while its executed patch and the deployed runtime are unverified. The migration must declare the tested runtime and align CI; the actual hosted runtime must be checked before release.

This is a major upgrade, not a safe within-range patch. The [Sentry 10-to-11 migration guide](https://github.com/getsentry/sentry-javascript/blob/11.11.0/MIGRATION.md) calls out Node 20.19+, dropping Next 13, data-collection default changes and SDK/API behavior changes; it directs users to read the full guide. This project already imports `withSentryConfig` from `@sentry/nextjs/config`, the v11 entry point, but that does not complete the migration. In particular, review the guide's data collection and server instrumentation changes against `src/lib/observabilityPrivacy.ts` and the existing sentry config files. Later 11.12 release notes include a source-map handling change; if selecting 11.12 or later instead, verify that behavior against the existing opt-in upload policy and emitted artifacts. No upgrade has been applied or validated here.

## Follow-up validation plan for Sol

1. Use the selected Sentry 11.11.0 candidate's engine range as the compatibility requirement. CI currently selects the Node 20 line, not an exact patch; the local runtime is Node24.11.1. Align the next migration's declared/CI runtime explicitly and verify the eventual hosted runtime separately. Confirm Next still satisfies the peer range.
2. Review the version-pinned official [10-to-11 migration guide](https://github.com/getsentry/sentry-javascript/blob/11.11.0/MIGRATION.md) and 11.11.0 release against all initialization/configuration, especially privacy defaults and build publication. Preserve explicit opt-ins; disable the new collection categories rather than relying on removed sendDefaultPii.
3. In a separate package-change checkpoint, update coherently through exact `@sentry/nextjs@11.11.0` (no force or arbitrary transitive override); regenerate the lock, perform a locked install and record the exact tree. This is the minimum patched-chain candidate established above; 11.12.0 is a separate later candidate, not an interchangeable instruction.
4. Run `npm ls @sentry/nextjs @sentry/bundler-plugins @sentry/webpack-plugin glob minimatch --all`, `npm explain glob`, `npm explain minimatch`, and a fresh `npm audit --omit=dev --json`; confirm no vulnerable production path remains and retain output/counts.
5. Run the required install, type, lint, tests, demo/production build and source-map policy checks for that later package change. Verify actual production source-map artifacts and uploads without making a live provider request. Sol/root owns the decision whether this migration is acceptable; no residual risk acceptance or release claim is made by this report.

## Four evidence passes and limits

1. **Manifest and audit pass:** read `package.json`, `package-lock.json`, `docs/implementation/audit-production-2026-11-15.json`, `docs/implementation/dependency-audit-current.json`, `docs/implementation/dependency-audit-updated.json`, and `DEPENDENCY_INTEGRATION_REPORT.md`; ran exactly `npm audit --omit=dev --json`. Audit exit status 1; 5 moderate affected-package entries, 2 distinct GHSA IDs, no high/critical/low. The audit is registry/advisory metadata plus the installed lock tree; it is not a deployed exploitability test.
2. **Installed tree pass:** ran `npm ls @sentry/nextjs @sentry/bundler-plugins @sentry/webpack-plugin glob minimatch --all --json` and `npm explain @sentry/bundler-plugins`, `npm explain @sentry/webpack-plugin`, `npm explain glob`, `npm explain minimatch`. This established the versions and duplicate/deduplicated paths retained in the tree artifact. `npm explain minimatch` also showed dev-only copies; they are outside the production audit scope.
3. **Source/call-site pass:** inspected `next.config.ts`, `src/instrumentation.ts`, `src/instrumentation-client.ts`, Sentry server/edge config, `src/lib/observabilityPrivacy.ts`, installed Sentry `core/glob.js`, `core/build-plugin-manager.js`, `rollup/index.js`, glob's walker and minimatch initialization. `rg` searches were limited to `node_modules/@sentry`, `node_modules/glob`, `node_modules/minimatch`, and relevant repository configuration/source. This establishes repository call paths, not external build wrappers or deployment state.
4. **Primary advisory and compatibility pass:** read both linked primary GitHub advisories; queried registry metadata with `npm view @sentry/nextjs@10 version --json`, `npm view @sentry/nextjs@10.78.0 engines peerDependencies dependencies.@sentry/bundler-plugins dependencies.@sentry/webpack-plugin`, `npm view @sentry/nextjs@11 version --json`, `npm view @sentry/nextjs@11.11.0 engines peerDependencies dependencies.@sentry/bundler-plugins dependencies.@sentry/webpack-plugin`, `npm view @sentry/bundler-plugins@10.78.0 engines dependencies.glob`, `npm view @sentry/bundler-plugins@11.8.0 dependencies.glob`, `npm view @sentry/bundler-plugins@11.9.0 dependencies.glob`, `npm view @sentry/bundler-plugins@11.10.0 dependencies.glob`, `npm view @sentry/bundler-plugins@11.11.0 engines dependencies.glob`, `npm view @sentry/bundler-plugins@11.12.0 engines dependencies.glob`, `npm view glob@14.0.2 engines dependencies.minimatch`, `npm view glob@14.0.3 engines dependencies.minimatch`, and `npm view minimatch@11.0.1 engines`; read Sentry's official migration guide and release notes. `node --version` was `v24.11.1`; no deployment Node configuration or CI trust boundary was verified.

No tests or build were rerun because no application source or dependency files changed. No install, audit-fix, package edit, source edit, external service request, deployment, or provider operation was performed. No deletion was invoked; `filesToDeleteAfterUpload` remains unset in the inspected configuration. Retention/public-content policy approval remains outside this evidence leaf. The only intended changes are this report, the two compact JSON evidence artifacts, and the canonical dependency-disposition gate. The report is not a universal or deployed security audit, and neither advisory is claimed fixed.

## Sol review

Sol checked the two primary advisories, installed glob wrapper and minimatch optimizer setting, fresh registry engine/peer metadata, the checked-in CI selection and the pinned migration guide. Corrections above widen the abort trigger correctly, restore the minimatch lower bound, and make the follow-up consistently target the established minimum 11.11.0 candidate. CI's declared Node20 line is known; the exact hosted/deployed runtime is still unverified. Version11's broader data defaults require explicit disabled collection categories, including queues, and an in-memory real-SDK transport regression before local acceptance.

The evidence-preparation gate is accepted. It is not remediation or residual-risk acceptance. The next isolated scope is SENTRY11_MIGRATION_CONTRACT.md; package/source changes have not yet occurred in this report's checkpoint.
