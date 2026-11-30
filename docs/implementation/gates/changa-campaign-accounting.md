# Gates: authoritative bounded campaign accounting read model

- [x] G1: Admitted private aggregates derive current logical contributions and claim occupancy from complete bounded campaign histories, with exact lineage/link/status definitions and no cached-counter authority, raw owner data, writes or activation.
      EVIDENCE: `convex/changa/campaignAccounting.ts`, `convex/changa/campaigns.ts`, and `CHANGA_CAMPAIGN_ACCOUNTING_REPORT.md`; registered output/zero-write/cache-independence and real correction tests are recorded in `changa-campaign-accounting-focused.json` (50/50 campaign cases).
- [x] G2: Registered privacy/status/real-correction/link/poisoned-cache/global-budget regressions, accepted campaign/Changa/full checks, types, scoped lint/format and exact API/budget documentation pass.
      EVIDENCE: focused 50/50 across 3 files; Changa 451/451 across 31 files; full suite 1,328/1,328 across 95 files (`changa-campaign-accounting-full.json`); repository and strict owned TypeScript, scoped ESLint (0 diagnostics), Prettier, and whitespace checks exit 0 (`changa-campaign-accounting-checks.json`).
- [ ] G3: Sol independently accepts the accounting model and the allocation/activation integration; admin/fixtures/consumers, final journey and all live readiness remain separate.
      EVIDENCE: task/claim goal enforcement and activation are implemented and locally verified (commit `d7103c3`, `CHANGA_CAMPAIGN_ALLOCATION_REPORT.md`); Sol's independent acceptance is pending.
