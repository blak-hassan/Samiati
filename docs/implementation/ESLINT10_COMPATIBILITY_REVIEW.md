# Supported ESLint migration review

**Reviewed:** 17 November 2026. Sol and an independent read-only reviewer.
No configuration, dependency, rule or product behavior changed in this review.

## Stable TypeScript ESLint fix is available

Stable [TypeScript ESLint 8.73.0](https://github.com/typescript-eslint/typescript-eslint/releases/tag/v8.73.0)
was released on 16 November after the preceding local checkpoint. Root checked
registry metadata: typescript-estree8.73.0 declares minimatch `^11.0.1`, matching
the [advisory's patched floor](https://github.com/advisories/GHSA-g3hv-75wg-m249).
The pinned Next config already permits this stable release through `^8.56.0`.
The implementation is now independently accepted in
[the stable repair report](STABLE_TYPESCRIPT_ESLINT_REPORT.md): both root audits
are clean, all seven representative configurations and eleven ignore outcomes
match, and full local checks pass. This closes the advisory repair, not the
supported ESLint-major requirement below.

## Supported ESLint major is a separate requirement

The [ESLint support policy](https://eslint.org/version-support/) marks the9.x
line EOL from6August2026. The candidate currently uses9.39.5. Registry and
versioned vendor manifests show three plugins whose declared peers reject
ESLint10.15.0:

| Installed and latest stable plugin | Declared ESLint support | Primary manifest                                                                                          |
| ---------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------- |
| eslint-plugin-import2.32.0         | Ends at `^9`            | [import](https://raw.githubusercontent.com/import-js/eslint-plugin-import/v2.32.0/package.json)           |
| eslint-plugin-jsx-a11y6.10.2       | Ends at `^9`            | [accessibility](https://raw.githubusercontent.com/jsx-eslint/eslint-plugin-jsx-a11y/v6.10.2/package.json) |
| eslint-plugin-react7.37.5          | Ends at `^9.7`          | [React](https://raw.githubusercontent.com/jsx-eslint/eslint-plugin-react/v7.37.5/package.json)            |

The independent reviewer checked the full lock's ESLint peers and stable
versions within the pinned config's ranges. These are the only three
incompatible peers. React Hooks7.1.1, TypeScript ESLint8.73.0, the installed
resolvers and Prettier config permit ESLint10; Node24 meets its runtime floor.
The installed Next ESLint guide and [online guide](https://nextjs.org/docs/app/api-reference/config/eslint)
explicitly acknowledge that included plugins may reject strict peer resolution.
The Next runtime compatibility shim does not change vendor peer declarations.

The recorded representative TSX config enables17 React rules, six accessibility
rules and `import/no-anonymous-default-export`. Import-x4.18.1 declares support
for10, but replacing only import leaves the other two blockers. Removing or
substituting checks without proving equivalent behavior would change the
accepted lint policy. The next config patch16.4.6 retains these plugin ranges
and would not solve this issue; the pinned config is preserved.

## Decision and verification boundary

Proceed with the compatible stable TypeScript ESLint update and full audit/
regression/configuration checks. Keep the supported-major gate open. There is
no supported configuration-only migration preserving all constraints today.
Require compatible stable releases of all three plugins accepted by the pinned
config, or a separately designed and reviewed equivalent toolchain. No forced
peer resolution, override, prerelease lint package, rule removal or paid
support arrangement is adopted. A clean audit will not imply a supported
ESLint major or deployment approval.

The before-update baseline is
stable-typescript-eslint-config-before.json: seven representative files,
471 configured rules per TS/TSX case and448 per JS/MJS case, plus ignore
outcomes and the config hash. These are representative config comparisons,
not a claim that seven files constitute all application behavior.
