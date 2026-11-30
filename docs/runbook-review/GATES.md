# Gates: production runbook review

Scope: Review the supplied 20-day runbook against the existing repository and deliver a detailed, evidence-based accelerated replacement. Existing project gates are preserved.

- [x] G1: Architecture, implemented features, missing controls, and language/training assets are traced to repository files.
  EVIDENCE: docs/PRODUCTION_RUNBOOK.md sections 2, 4, 6-8 and 18-19; parallel backend, UI and language/data source audits completed; critical translate.ts references rechecked with rg.

- [x] G2: Local baseline checks are executed and their actual results and limitations are recorded.
  EVIDENCE: BASELINE.md records 171 passing tests, failed typecheck/build, stopped root lint, scoped lint 0 errors/193 warnings, 220 format failures, 13 affected dependency package entries; no live service or browser pass claimed.

- [x] G3: The replacement includes prioritized tasks, a realistic accelerated schedule, dependencies, owners, acceptance gates, costs, deployment, rollback, and contingency procedures.
  EVIDENCE: docs/PRODUCTION_RUNBOOK.md sections 5-20; tasks R01-R16, conditional 5-7 working-day beta, Day 0-7 schedule, release gates G-A through G-D, nonblocking tuning/payment tracks, operating procedures and contingencies.

- [x] G4: Current external claims are checked against primary sources, and local verification is distinguished from unverified production behavior.
  EVIDENCE: Linked official HF, Convex, Railway, Modal, Paystack and vendor advisory pages at their claims. Model-page/template access failures and registry/vendor severity differences explicitly documented; prices checked 2026-11-09.

- [x] G5: The final document is reviewed against the attachment and audit evidence; documentation-only changes and a usable handoff are verified.
  EVIDENCE: Independent backend and language reviewers checked the replacement; corrections applied to file references, cap reservations, lifecycle regression cases, secret transmission wording and model-promotion criteria. Node validation passed: 21 sequential sections, balanced fences, local links resolve, baseline totals match, required content present. Git checks confirm application/configuration unchanged.

Audit completion is separate from the unchecked future production-release gates in the runbook.
