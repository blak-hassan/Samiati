# Gates: Changa completion

Scope: Complete and verify the text-pilot milestones in CHANGA_IMPLEMENTATION_PLAN.md using the existing codebase. C05 media and cultural/dialect inputs are deliberately separate gates; dataset release and model training remain separate milestones. No feature opening, live-service, erasure or deployment claim is made.

- [x] G1: C04 staff can create, inspect, edit and pause pilot tasks and campaigns.
  EVIDENCE: `docs/implementation/changa-completion/admin.md`. Registered-handler manager/member, identity, bounded pagination, eligibility and status-transition cases pass; existing claims/accounting semantics preserved.
- [x] G2: C04 reproducible text fixtures require deliberate attribution and do not duplicate on retry.
  EVIDENCE: `docs/implementation/changa-completion/fixtures.md`. Fixture, pilot-policy and campaign-allocation registered-handler suites pass 36/36, covering alias/concurrent retries, staff-edit preservation, incomplete batches and retirement of the actor-free producer.
- [x] G3: C04 connected contributor screens reflect authoritative progress and account/language eligibility.
  EVIDENCE: `docs/implementation/changa-completion/consumer.md`. Connected DOM, UI-projection and route-policy regressions pass; cached counts are not advertised as progress and preview stays separate from the pilot.
- [x] G4: C06 a connected pilot exercises contributor, reviewer and manager across the lifecycle with reproducible evidence.
  CHECK: `npx vitest run tests/changa-pilot-journey.test.ts tests/beta-routes-dom.test.tsx`
  EXPECT: Exit 0; an attributed repeatable fixture produces open text work, manager inspection, contributor claim/draft/submit, private owner activity states, reviewer queue/vote and authoritative campaign progress.
  EVIDENCE: Focused completion set (journey, consumer, UI contract, admin, fixtures, route policy) passes **271 tests / 6 files**. `tests/changa-pilot-journey.test.ts` drives one admitted fixture campaign end to end: manager `listTasks` sees the fixture task, writer `listAvailableTasks`/`claimTask`/`saveTaskDraft`/`submitSubmission` move authored activity from `draft` to `in_validation`, reviewer `listValidationQueue`/`submitValidationVote` produce `validated`, and campaign progress reconciles to `acceptedCount: 1, occupiedSlots: 1`. Route-policy DOM proof confirms connected pilot screens open only when explicitly selected. This closes the local text journey; hosted identities/providers and manual device/accessibility checks remain recorded limits.
- [ ] G5: C05 usable audio recording and transcription include ownership, playback, lifecycle and verification.
  EVIDENCE: Deliberately open under `CHANGA_IMPLEMENTATION_PLAN.md` C05. The active text path keeps `attachSubmissionAsset`, `getSubmissionAssetUrl` and advanced task types fail-closed with explicit "text-only"/"outside the text pilot" errors; no simulated recording or faux completion is presented as accepted work. Implementing it requires a separate upload-ownership/ticket contract, prompt playback assets, worker lease/cancel rules and independent review.
- [ ] G6: C05 usable cultural and dialect inputs include provenance, consent and verification.
  EVIDENCE: Deliberately open. `CHANGA_IMPLEMENTATION_PLAN.md` requires these forms to stay unavailable until a complete submit/review path exists; legacy `AccentRecorder`/`DialectMapper`/`TotemUploader` widgets remain retained but are not active Changa producers.
- [x] G7: Integrated source passes relevant tests, types and lint.
  CHECK: `npx vitest run --reporter=dot`; `npx tsc --noEmit -p tsconfig.json`; `npx eslint . --quiet`
  EXPECT: Exit 0; no failing tests, no TypeScript errors, no ESLint errors.
  EVIDENCE: Full suite **1,421 passed / 107 files**, repository TypeScript exit 0, global ESLint exit 0 with zero errors. Formatting is enforced only on owned/new files; a repository-wide Prettier check still reports pre-existing style debt in 395 files and is tracked separately by the tooling gate, not by this Changa gate. Fresh demo-mode build evidence is recorded in `BUILD_CHECKPOINT.md`. C05 remains explicitly gated, so this gate certifies the text pilot only.
