# Gates: retained profile privacy review

- [x] G1: The retained users.getProfile returns allowlisted public fields while preserving full owner data, private-profile rejection and public role presentation.
      CHECK: npx --no-install vitest run tests/retained-profile-review.test.ts
      EXPECT: Exit 0; anonymous/foreign reads contain no settings, consent, presence, account flags or identity-provider fields.
      EVIDENCE: Root reproduced a notificationPreferences leak in a real convex-test public read, replaced the blocklist with an explicit public allowlist, then passed all three registered-handler regressions. Anonymous and foreign reads omit all seeded private fields; owner data and public moderator role remain intact.
- [x] G2: Existing bounded backfill is verified as moderator/admin-only; ordinary/anonymous callers cannot change other user records.
      CHECK: npx --no-install vitest run tests/retained-profile-review.test.ts
      EXPECT: Exit 0; real registered handler tests confirm role checks and unchanged records on denial.
      EVIDENCE: The existing backfill role check was preserved. Real registered-handler tests reject anonymous/ordinary callers and verify unchanged records, then confirm a moderator backfills two synthetic rows. The manifest reason now names the existing role restriction.
- [x] G3: Scoped types/lint and account/privacy regressions pass; review keeps the named deferred backend scope and whole-project privacy claims distinct.
      EVIDENCE: Root eight-suite account/privacy/backend batch passed 87 tests; full integration passed 849 tests in 59 files. Frontend and strict scoped backend types passed; changed-file ESLint passed. Independent backend review found no blocking issue and separately passed six suites / 34 tests. Global lint has zero errors and 193 warnings; source formatting passes. These are local named-scope results, not proof of every deployed data path.
