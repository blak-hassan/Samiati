# C02C independent acceptance: immutable owner corrections

Sol accepted the backend locally on 18 November 2026 after source review,
registered-handler regressions and corrections. Correction UI and complete
activity/metrics integration remain separate. No account erasure, retention
policy, route activation or deployment is authorized by this acceptance.

## Reproduction and corrections

The first handoff made no edits. The replacement candidate passed 1,157 tests,
but independent review exposed defects beyond its original proof. After fixing
test fixture construction, the root baseline had **20 cases: 9 passed and 11
failed** (`changa-correction-root-review-baseline.json`). Sol corrected:

- A visited-set error rejected every valid lineage with two corrections. Real
  save/submit cycles now remain readable, exactly retryable and withdrawable.
  Positive 50-correction / 51-source and negative 51-correction tests enforce
  the actual boundary rather than only rejecting excess.
- Save/submit required the predecessor grant to use today's policy, stranding
  older work after a policy update. The historical grant now must match the
  predecessor's granted collection consent and policy snapshot; the successor
  independently requires fresh consent under the current policy. False source
  collection consent or mismatched snapshots cannot authorize a correction.
- Correction writes admitted tasks with legacy audio prompts or the private
  AI-feedback domain. Both save and submit now recheck contributor text scope,
  including changes made after a draft save.
- A malformed submit receipt could name any chain member, including its own
  withdrawn predecessor. Retry now checks the immediate reciprocal successor,
  the saved draft's immutable successor/key/binding/version and source scope.
- Correction revision defaulted to zero and feedback promoted missing legacy
  tags into current evidence. It now uses accepted revision-one/round-zero
  validators and only exact tagged current evidence. Indexed current-round
  queries preserve the 200-row bound without rejecting more than 200 historical
  rows. Returned comments/reasons are also bounded to 1,000 characters.
- Lineage withdrawal multiplied the per-source cleanup budget by 51. It now
  closes every version's status/timestamp atomically, then spends the existing
  cleanup budget on one source inline and one ancestor per internal continuation.
  Derived rights are closed before any asynchronous cleanup executes.

The owner draft DTO also includes its captured source revision and round, needed
to distinguish a stale draft in the forthcoming UI. New internal scheduling uses
a typed function reference; generated files were not hand-edited.

## Observed proof

- Focused correction suites: **32/32**, including 29 root cases and three
  implementation cases. Root proof includes actual submit-versus-withdraw calls
  in both orders, exact retries, claim reuse on a closed/full task, private CAS,
  policy changes before/after save, scope changes, receipt corruption, current
  evidence after 201 historical votes, and bounded lineage cleanup.
- Four real legacy worker completion callbacks were invoked on predecessor runs.
  They leave the successor document unchanged, predecessor text/status withdrawn,
  collection grant revoked and run provenance attached to the predecessor. The
  separate processing completion endpoint rejects updates to withdrawn sources.
  Legacy worker callbacks may still finish provenance on old run IDs; acceptance
  does not claim every old processing record is frozen.
- Expanded full suite: **1,177/1,177 across 85 files**, process exit 0 and no
  unhandled test errors. An intermediate JSON-only focused report masked emulator
  timer errors despite passing assertions; those were resolved by controlling
  synthetic schedules, then rerunning with both normal and JSON reporters.
- Repository and explicit strict backend TypeScript, scoped ESLint/Prettier and
  whitespace checks pass. No fresh backend-only build was required. The last
  accepted demo build remains the earlier C03B snapshot (1,145-case source).
- Final independent read-only review found no remaining concrete blocker in
  correction lineage, receipt, consent, cleanup or worker/rights isolation.

Evidence: `changa-correction-root-focused.json`,
`changa-correction-root-full.json`, `changa-correction-root-full-result.json`,
`changa-correction-root-checks.json` and
`changa-correction-root-verification.json`, with prefixed logs. The earlier
candidate report/evidence is historical and superseded by this acceptance.

## API, bounds and limits

Owner APIs are `getMyCorrection`, `saveCorrectionDraft`, `submitCorrection` and
`withdrawMyContribution`, with actual authenticated nonguest ownership and a
required Clerk subject assertion. Writes require current intake/cohort/text
admission; owner read and withdrawal remain independent of those controls.
Submitted corrections use new source IDs, increment revision, start round zero,
reuse the submitted claim and create fresh grants/checks. Old source evidence
does not become successor evidence. Version-specific `revokeConsent` keeps its
old meaning; the new withdrawal endpoint explicitly covers the lineage.

Lineage is at most 50 corrections / 51 sources, with two-row ambiguity sentinels,
reciprocal links and root/current/depth/revision checks. Claim history is capped
at 100 with a 101 sentinel. Text limits remain target 5,000, context 1,000, gloss
500 and part of speech 50; keys are 1–100 printable ASCII characters. Corrections
share 50/hour and 300/day submission budgets, counting withdrawn versions.
Read explanation limits are 200 current votes/decisions and 1,000 characters per
comment/reason. Source cleanup retains existing 50-grant/copy/membership batches;
lineage continuation handles at most one source per call.

The schema has **59 tables**, including private correction drafts and operation
receipts. Indexed receipt lookup is bounded; retained operation history itself
is not a finite retention schedule or account erasure implementation. Policy
decisions remain unapproved. Local mocks/emulation do not establish hosted
transactions, scheduling delivery or live product readiness. No services, real
user data, paid work, dependency changes, deletion, commit, push or deployment
were used.

Next is `CHANGA_CORRECTION_READ_MODEL_CONTRACT.md`: authoritative write-context
and paginated owner activity projections. They enable a correction screen that
keeps private reading and withdrawal available when new intake is closed.
