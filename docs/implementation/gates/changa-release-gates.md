# Gates: default-off Changa intake and release operations

- [x] G1: New draft/task submissions and asset attachment/submit entry points require server changaIntake capability; disabling intake leaves reads, consent revocation and withdrawal available.
      CHECK: npx vitest run tests/changa-release-gates.test.ts
      EXPECT: Exit 0; default-off handlers produce no writes/storage/scheduling side effects, enabled paths retain existing account/task/consent checks.
      EVIDENCE: `npx vitest run tests/changa-release-gates.test.ts tests/changa.test.ts tests/profile-billing-privacy.test.ts tests/ui-workflow-handlers.test.ts` passed 61 tests across 4 files. New tests invoke the registered mutations/queries and verify no database, storage-metadata, or scheduler work while disabled; intake/release flags are independent; enabled paths preserve anonymous, ownership, consent, task, and moderator rejection; withdrawal stays available. Sol independently reran scoped lint and strict backend TypeScript successfully.
- [x] G2: Curation promotion, non-retirement approval, dataset candidate extraction and new release operations require server datasetRelease capability. Retiring/removing existing records remains possible while disabled.
      CHECK: npx vitest run tests/changa-release-gates.test.ts
      EXPECT: Exit 0; disabled release paths produce no extraction or mutations; existing moderator/consent checks are retained.
      EVIDENCE: Same 61-test command passed. Tests confirm extraction stops before database reads, internal `listCuratedCandidates` review remains available, and both retirement entry points work while disabled. `changaReleaseStatusValidator` includes the exact `"retired"` value.
- [x] G3: Relevant tests/lint/types pass; doc explicitly keeps releases disabled until R11 withdrawal/rights and R16 release evaluation are repaired and verified. No claim that external datasets were recalled.
      EVIDENCE: Relevant tests passed (61 tests across 4 files); scoped ESLint passed for both handlers and the new test; strict isolated backend TypeScript passed for submissions, curation and the shared capability helper. Prettier passes on all new files. Existing submissions.ts and curation.ts are not Prettier-clean at baseline; they were left unformatted to avoid unrelated whole-file churn. Sol independently reviewed guards, retirement exemptions and role/ownership preservation; scoped lint, backend types and the combined 107-test rerun pass.

Sol verification: source review and controlled-handler evidence only. Hosted policy, all legacy intake/social paths, R11 withdrawal correctness and R16 release quality remain outside this scoped gate.
