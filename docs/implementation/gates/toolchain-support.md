# Gates: supported stable lint toolchain follow-up

This tracks unresolved work after the bounded compatible tooling repair. It is
not a risk acceptance or a waiver for a public release. Do not reopen the
accepted production dependency pins, use out-of-range overrides, adopt
prerelease lint tooling, or remove rules merely to clear the audit.

- [x] G1: A supported stable TypeScript ESLint parent resolves a vendor-patched minimatch version within its declared compatible range, and the full audit has no unresolved findings or an explicit owner-approved disposition.
      EVIDENCE: 17 November: TypeScript ESLint8.73.0 resolves minimatch11.0.9 through existing ^11.0.1 / Next ^8.56.0 ranges. Root and independent review accepted the12-record delta, unchanged config/direct/production invariants and complete lock. Both fresh root audits exit0 with zero findings. The stable-typescript-eslint gate is3/3; root verification/report record the proof without accepting hypothetical risk.
- [ ] G2: The repository uses a supported ESLint major with compatible plugin peers and retains existing lint rules, source coverage and ignore boundaries.
      EVIDENCE: 17 November: root and independent review confirm three active-rule plugin blockers: import2.32.0 ends at9, jsx-a11y6.10.2 ends at9, react7.37.5 ends at9.7. No stable compatible versions exist within pinned config ranges; its latest patch retains the same ranges. ESLint9 remains EOL. ESLINT10_COMPATIBILITY_REVIEW.md records primary references, active rule counts and required upstream/equivalent-toolchain work. No peer override, rule removal or major switch was made.
- [ ] G3: The eventual toolchain change passes complete virtual/installed dependency checks, a fresh locked install, full tests/types/lint/source format and the explicit demo build, then receives independent review.
      EVIDENCE: The stable TypeScript ESLint repair independently passes all local checks, but no supported-major ESLint migration exists yet. Import/jsx-a11y/react peers remain blockers. The current clean audit does not close G2 or validate an unimplemented ESLint10 config. Hosted CI/runtime and operational evidence remain separate requirements.
