# Consent withdrawal and derived release eligibility

Sol owns integration; Luna implements this bounded R11 repair locally. Existing intake and dataset release flags remain off by default. This is not the whole account lifecycle, deletion, export, rights or training release track.

## Ownership

Own `convex/changa/consent.ts`, `convex/changa/curation.ts`, one new rights helper under `convex/changa/`, new `tests/changa-consent-derivation.test.ts`, `docs/implementation/CONSENT_DERIVATION_REPORT.md` and `gates/consent-derivation.md`. Read schema, validators, submission pipeline and existing tests before changing behavior. Preserve prior feature guards, role checks, public names and arguments. No schema, provider, package, generated, UI, existing test or deployment changes. Draft-only withdrawal cannot have a valid curated copy; the accepted-submission withdrawal entry is revokeConsent.

## Required behavior

- Owner-only revocation marks the source withdrawn and revokes all relevant grants, retires all derived curated copies, and removes active release membership/count exactly once in the same mutation. Repeats are safe; revocation/retirement remain available when intake/release are disabled. Audit/provenance records remain. Never silently regrant revoked consent.
- Bound reads and writes explicitly. Normal valid data has one grant/copy per source; handle duplicate historical records fail-closed. If synchronous limits are exceeded, record withdrawal safely and use an authenticated internal bounded cleanup continuation only if necessary; release eligibility must immediately reject the withdrawn source. Report exact bounds and exceptional behavior. No unbounded collect of submissions, examples or grants.
- A shared current-source/current-grant check is authoritative for promotion, release candidate extraction and approval. Missing source, withdrawn source, ungranted collection/training, revoked/missing/ambiguous versioned grant, or mismatched owner/version fail closed. Source status must remain eligible. Do not infer training rights from reviewer status, attribution, a text license or an old curated snapshot. Valid historical consent need not equal a newly published policy version unless existing policy explicitly invalidates it.
- Promotion/candidate eligibility requires explicit collection_storage and training scope and matching source consent snapshot. Exported status additionally requires explicit public_release scope; attribution alone never grants release. If public/commercial scope semantics need an operator decision, keep release closed and document it. Preserve denied private content from candidate responses.
- Retired copies cannot be resurrected by re-promotion or non-retirement approval. Approval and retirement repair release counts for every membership transition (export A->B, export->approved/candidate/retired, repeat retirement) using active exported membership, not mere presence of an old datasetReleaseId. Clear inactive membership. Missing historical release rows do not prevent safety withdrawal.
- Candidate queries use validated finite integer bounds (1..100) and indexed take/paginate, including language filtering before the bound where possible. Fewer results due to consent filtering are acceptable and documented. No broad data extraction or pretend complete counts.
- Examine recordConsent so it cannot revive a withdrawn source, bypass a revoked grant, or manufacture a mismatched policy snapshot. Preserve immutable audit history. Do not expand into policy UI or new intake paths.

## Verification

Use actual registered handlers with convex-test and schema if practical, not just string assertions. Cover owner/foreign/anonymous; default-off withdrawal; accepted, revoked, missing/mismatched/duplicate grants; private/public scopes; historical retired copies; repeat revocation; all count transitions; query bounds; no content leaks in candidates. Run the new suite plus existing Changa/release/privacy/UI workflow suites, scoped ESLint and strict backend types. No external calls, secrets, browser, commit, push or deployment. Record four implementation passes and leave G3 pending independent Sol review.
