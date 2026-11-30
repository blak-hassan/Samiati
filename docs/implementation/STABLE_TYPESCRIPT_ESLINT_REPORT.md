# Stable TypeScript ESLint advisory remediation

**Date:** 17 November 2026  
**Status:** Sol independently accepted all three leaf gates. Both current audits are clean; the separate supported-ESLint-major gate remains open.

## Scope and starting evidence

This change updates only the compatible TypeScript ESLint subtree in `package-lock.json`, adds this report and `stable-typescript-eslint-*` evidence, and records G1/G2 in the [leaf gate](gates/stable-typescript-eslint.md). `package.json` is byte-identical to the task snapshot (SHA-256 `24cecc8ea2d93bf0e1ce51f993a04fca5d034a191948e51fd795ac29d0fc0b63`). `eslint.config.mjs` is unchanged (SHA-256 `398413ac2ad6c9cafe5aa441c7c11194992a54657aa277df4f28bb0d472ee51c`). Next remains `16.4.5`, React and React DOM `19.2.3`, Sentry `11.11.0`, ESLint `^9.39.5`, Vitest `^4.1.12`, and Node `>=24.11.1 <25`.

Before editing, manifest and lock copies were saved as `package-before.json` and `package-lock-before.json` in `C:\Users\pc\AppData\Local\Temp\samiati-stable-typescript-eslint-SLbgoQ`. The ESLint config hash was saved separately as `eslint-config-sha256.txt`; root's independent seven-file baseline also records that hash. The hashes and audit exit codes are in [pre-snapshot evidence](stable-typescript-eslint-pre-snapshot.json) and [pre-audit status](stable-typescript-eslint-pre-audit-status.txt). Fresh pre-change full audit reported 7 moderate package entries, all from `GHSA-g3hv-75wg-m249`; production audit reported zero. Raw results: [full](stable-typescript-eslint-pre-full-audit.json), [production](stable-typescript-eslint-pre-production-audit.json).

## Four verification passes

1. **Manifest, lock, runtime, and advisory.** Read the repository instructions, installed Next.js 16.4.5 ESLint guide, previous remediation report and root verification, WASM/peer provenance, and the saved seven-file config baseline before editing. Current runtime was Node `v24.11.1` / npm `11.6.2`. The baseline audit matched the outstanding single minimatch advisory group.

2. **Targeted resolution and coherent install.** Ran ordinary resolution with `npm update typescript-eslint --package-lock-only --ignore-scripts --no-audit --no-fund`. It selected `typescript-eslint@8.73.0` and all ten `@typescript-eslint/*` packages at `8.73.0`. `@typescript-eslint/typescript-estree@8.73.0` declares `minimatch: ^11.0.1`; npm selected `minimatch@11.0.9`. This is 12 package-record changes, all below `node_modules/typescript-eslint` or `node_modules/@typescript-eslint/`; no other lock package records or top-level lock metadata changed. The [attributable lock delta](stable-typescript-eslint-lock-delta.json) includes every changed path, prior/current version, changed fields, and hashes.

   npm normalization removed three previously corrected optional/peer metadata records. They were restored exactly from the captured pre-change lock, with unchanged parent requirements and no changed versions or hashes: optional `@emnapi/core@2.0.0-beta.2`, optional `@emnapi/runtime@2.0.0-beta.2`, and Vitest's isolated peer `esbuild@0.28.2`. The delta evidence confirms all three records match the snapshot. The complete `npm ls --package-lock-only --all --json` exited 0 with no problems. `npm ci --no-fund` exited 0 (665 packages added; npm reported zero vulnerabilities). The installed `npm ls --all --json` exited 0; it reports the three existing Windows optional-platform residue entries `@emnapi/runtime@1.11.3`, `@img/sharp-wasm32@0.35.5`, and `@tybys/wasm-util@0.10.4`, recorded in the complete [installed tree](stable-typescript-eslint-installed-tree.json). Complete [virtual tree](stable-typescript-eslint-virtual-tree.json) and [install log](stable-typescript-eslint-npm-ci.log) are retained.

3. **Fresh audits, configuration, tests, types, lint, and format.** Post-install full and production audits both exited 0 and reported zero vulnerabilities: [full audit](stable-typescript-eslint-post-full-audit.json), [production audit](stable-typescript-eslint-post-production-audit.json). All 7 representative effective configs were compared against the read-only [baseline](stable-typescript-eslint-config-before.json). Rules including option arrays, parser options, linter options, parser names, and all 11 ignore outcomes match; the parser version metadata changed from `8.72.2` to `8.73.0`. The `eslint.config.mjs` hash also matches. See [after snapshot](stable-typescript-eslint-config-after.json) and [comparison](stable-typescript-eslint-config-comparison.json). Project-service and native IPC options remain unconfigured.

   - `npm test`: exit 0; 67 test files and 945 tests passed ([log](stable-typescript-eslint-tests.log)).
   - `npx tsc --noEmit`: exit 0 ([log](stable-typescript-eslint-types.log)).
   - `npm run format:check`: exit 0; all matched source files formatted ([log](stable-typescript-eslint-format.log)).
   - `npm run lint`: exit 0; 0 errors and 193 warnings ([log](stable-typescript-eslint-lint.log)).

4. **Publication-disabled demo build.** `npm run build` exited 0 in 30.44 seconds and generated 77 static pages. The command process received `NEXT_PUBLIC_APP_MODE=demo`, `SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false`, an empty `SENTRY_AUTH_TOKEN`, and `NEXT_TELEMETRY_DISABLED=1`. Values were set only for the build child process. The measured details are in [build evidence](stable-typescript-eslint-demo-build.json) and [build log](stable-typescript-eslint-demo-build.log).

## Result and limits

The compatible stable update removes all findings from the starting full audit while preserving the existing dependency ranges and complete lock coherence. No manifest, ESLint config, source, tests, CI, or direct production/runtime specification was changed. No override, force audit fix, direct transitive dependency, prerelease TypeScript ESLint tooling, or blanket upgrade was used.

The separate supported-ESLint-major question remains open. This lock update does not establish ESLint 10 support, resolve plugin peer blockers or make a hosted CI/runtime or release-readiness claim. Root's [compatibility review](ESLINT10_COMPATIBILITY_REVIEW.md) identifies import, JSX accessibility and React peer ranges as the three blockers. Hosted CI and non-Windows/WASM execution were not run.

## Independent Sol verification

Root and a separate read-only reviewer checked the attributable delta: exactly 12 records, no added/removed package paths, no production record changes, unchanged manifest/config hashes and all three corrected optional/peer records preserved. Root corrected the report's snapshot filenames and distinguished the saved config hash from a file copy; there were no implementation findings.

Root repeated the locked install and complete virtual/installed tree checks. The virtual tree has no problems; the installed command exits 0 with the same three optional-platform residue entries documented above. Both independently refreshed audits exit 0 with zero findings. Root recalculated all seven effective configurations and all eleven ignore outcomes against the original baseline; rule options, parser options and linter options match.

Final root tests: **945 passed / 67 files / zero failed**. Frontend TypeScript, source/lock formatting and global lint pass; lint remains **zero errors / 193 warnings**. The final explicit demo build generates **77 pages in 28.48 seconds**, with telemetry/publication disabled. Completion was **17 November at 02:04:23 Nairobi (16 November at 23:04:23 UTC)**. See [root verification](stable-typescript-eslint-root-verification.json), canonical build metadata/log and the current test/lint artifacts. No staging, provider, identity, user-data, deletion, hosted configuration or deployment action occurred.

## Primary references

- [typescript-eslint v8.73.0 release](https://github.com/typescript-eslint/typescript-eslint/releases/tag/v8.73.0)
- [GitHub advisory GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)
- Installed Next.js ESLint guide: `node_modules/next/dist/docs/01-app/03-api-reference/05-config/03-eslint.md`
- Prior corrected optional/peer record source and validation: [WASM lock provenance](dev-tooling-wasm-lock-provenance.json)
