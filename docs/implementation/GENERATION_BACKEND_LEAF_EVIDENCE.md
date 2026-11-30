# Managed generation backend gate

- [x] Add generation request and daily reservation tables/indexes without removing existing schema.
- [x] Validate request IDs, payload bounds, canonical configured language policy, and required budget settings.
- [x] Public action authenticates, hashes the canonical payload, reserves atomically, and schedules owned worker plus expiry.
- [x] Reservation atomically enforces admission, free chat rate limits, active thread lock, message capacity, and global budget.
- [x] Worker claims at most one provider attempt, captures bounded owned context, and calls inference once.
- [x] Completion atomically persists one pair and clears lock; failure/timeout/expiry scrub document and never write an assistant error.
- [x] Owner-only projections and capabilities expose no transient/private policy fields.
- [x] `appendMessages` rejects writes during managed generation.
- [x] Focused convex-test coverage exercises transactions, identities, scheduling and terminal races; emulator results are not deployment proof.
- [x] Backend report records exact commands/results and remaining boundaries; all four implementation/review/defect/polish passes are complete.

Evidence: `docs/implementation/GENERATION_BACKEND_REPORT.md`.
Final integration run: generation suites 11/11 passed; repository suite 447/448 with one failure in the separate HomeSearchScreen lifecycle leaf. Repository TypeScript also has two diagnostics in the separate AI admission test; isolated strict backend types and owned-file lint pass.
Final Sol integration approval: pending.
