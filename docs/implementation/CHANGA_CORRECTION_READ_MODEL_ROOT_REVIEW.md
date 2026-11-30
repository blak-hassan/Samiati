# C02D independent acceptance: readiness and owner activity

Sol accepted this backend read-model leaf locally on 18 November 2026. It
provides the stable owner API for the forthcoming correction editor/activity
UI; it does not complete that UI or the wider C04 metrics/admin scope.

## Review and correction

Root reproduced a false-ready response for persisted language `sh`: the context
normalized it to Sheng, while accepted save/submit required stored canonical
`sheng`. The pre-fix read-model run had six passing cases and one failing root
regression (`changa-correction-read-model-root-before.json`). Readiness now
requires the same canonical stored language as the writes. Positive canonical
Sheng and negative alias tests compare context with an actual save attempt.

The candidate's deepest-lineage fixture used `submitted` status, so its depth
assertion stopped before testing the depth limit. The fixture now makes the
leaf `needs_fix`, and depth exhaustion is classified before unrelated grant or
claim work. It exercises the intended bound.

Root also added three dependency-failure tests. They invoke the actual
registered query handler with an emulator database proxy that throws on grant,
claim or policy reads. Each unexpected failure propagates; none becomes a
ready result or ordinary blocked enum. This supplements real registered-query
authority tests; the proxy tests do not establish deployed storage behavior.

The independent read-only source review found no other concrete readiness
defect. Root separately reviewed the owner-prefixed paginated query, safe links,
allowlist, loaded-page semantics and account/cursor assertions.

## Observed verification

- Correction/read-model focused run: **43/43**, three files. The read-model
  suite contains 11 cases, including the added language and outage proof.
- Full suite: **1,188/1,188**, 86 files, process exit 0.
- Repository TypeScript and explicit strict correction/activity backend types
  pass. Scoped ESLint (`--max-warnings 0`), Prettier and whitespace pass.
- No new backend-only build. The last accepted demo build remains the C03B UI
  snapshot with 77 generation units / 73 HTML files; a new UI build follows the
  correction screen implementation.

Evidence: `changa-correction-read-model-root-focused.json`,
`changa-correction-read-model-root-full.json`,
`changa-correction-read-model-root-full-result.json`,
`changa-correction-read-model-root-checks.json` and
`changa-correction-read-model-root-verification.json`, with prefixed logs.
Candidate-only report/evidence is historical and superseded for acceptance.

## Accepted interface and practical limits

`getCorrectionWriteContext` authenticates the actual nonguest owner and exact
Clerk assertion before controlled denials. It resolves validated canonical
lineage and checks source, intake, pilot, text scope/template, historical source
grant and submitted claim. The ready DTO identifies current source/task/revision/
round plus current policy. Closed/full task allocation alone does not block
repair; fresh successor consent remains mandatory. Expected errors use the
contract's blocked enum without raw configured values. Owner reading and
withdrawal remain independent of this query's availability.

Policy selection uses at most 50 active records with a 51-row sentinel. Text
bounds are version 100, summary 4,000 and full text 20,000 characters. Supported
required scopes are deduplicated in collection/storage, training, research order;
collection/storage is always included. A missing active policy uses the existing
fallback version rather than fabricated terms. Readiness is a snapshot, not a
quota reservation or guarantee of later success.

`listMyContributionHistory` authenticates nonguest ownership with duplicate-user
sentinel and uses descending `by_user_updatedAt` owner-prefixed pagination. Each
request has 1–100 items; history has no 100-item total cap. The registered test
pages 140 owned records once, amidst foreign records, in order with bounded
pages and allowlisted fields. Previews are at most 160 characters. Successor IDs
require same owner/task and reciprocal links. Zero withdrawal timestamps are
authoritative. Counts and search in the UI will refer to loaded rows; this API
contains no cached trust/streak/acceptance totals or full export.

Hosted Convex transactions/cursors and real auth delivery remain unverified.
No services, real data, deletion, deployment, dependencies, commit or push were
used. Next: `CHANGA_CORRECTION_UI_CONTRACT.md` defines the actual-account editor,
exact retry/consent lifecycle and private paginated activity integration.
