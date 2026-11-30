# Changa correction UI implementation report

Implemented the contributor correction route, actual-account editor hook and paginated private activity integration. Backend/schema/generated files and the ordinary task editor/hook were left untouched. The checkout already contained extensive shared changes; this work stayed within the UI-owned paths plus this report, prefixed evidence and the correction UI gate.

## Changes

- `/dashboard/add-contribution?correctionSubmissionId=...` is handled before normal task hooks. Duplicate/empty correction values and simultaneous task/language selection are rejected into the controlled unavailable state. The requested correction ID is included in the account/view key.
- Added `CorrectionContributionScreen` and `useChangaCorrection`. Owner reads and write readiness are separate queries; both receive the actual Clerk subject. Reads resolve canonical lineage and hydrate the saved full text/context/gloss/part-of-speech once. Matching source/task/revision/round snapshots are required for writes. Scope changes preserve text and block writes; account/view changes reset private state. Save/submit/withdraw use synchronous locks, and operation arguments are captured for retry. Submit retries retain key, version, consent and original `grantedAt`; acknowledged RPC receipts display “Correction received; awaiting review.”
- Consent starts unchecked, shows projected policy text/scopes, requires configured scopes and resets when the displayed policy definition changes. Inputs show full character counts and do not truncate pasted content. Withdrawal calls the lineage endpoint after explicit confirmation and remains available when readiness is blocked.
- Added typed public function references for correction and activity modules omitted from generated API declarations.
- Replaced legacy activity/stats readers with Clerk-authenticated `usePaginatedQuery` owner history, page size 100, account-keyed mounting, loaded-row counts, previews and opaque-ID links. Successors are labeled “Replaced”; no legacy cache or synthetic totals are read.
- Added real React DOM tests that render the actual screen and hook while mocking Clerk/Convex transport primitives.

## Observed verification

- Focused correction DOM suite: **7/7** tests, two files.
- Full suite: **1,195/1,195** tests across **88 files**, exit 0. This is the accepted 1,188-test baseline plus seven UI cases.
- `npx tsc --noEmit`: passed.
- Owned ESLint with `--max-warnings 0`: passed.
- Owned Prettier check and scoped `git diff --check`: passed.
- Fresh publication-disabled Next 16.4.5 demo build: exit 0. Next reported **77 static-generation units**; the built app tree contains **73 `.html` files**. These are separate measures.

Evidence: [full test proof](changa-correction-ui-full-proof.txt), [demo build proof](changa-correction-ui-build-proof.txt). The build child received demo mode, disabled source-map upload, disabled Next telemetry and an empty Sentry auth token; configured values were not printed or changed.

## Acceptance limits and remaining proof

G1 and G2 remain open for Sol's independent acceptance. The focused UI tests do not yet exercise every contract case, particularly readiness-query failure isolation from the owner editor, stale source/readiness mismatch and reactive source/round transitions, same-version policy-definition round trips, strict-mode/unmount async suppression, the own-successor-before-ack race, route parsing, activity account switching, and paging across more than 100 real rows. Convex hook query failures still use the route's controlled React error boundary, so readiness outages can take the editor out of view instead of preserving owner reading and withdrawal. These are concrete UI follow-ups, not backend interface blockers.

The accepted backend APIs expose the required read, context, save, submit, withdrawal and paginated history functions; no backend/schema change was needed. This local build and mocked DOM proof do not establish live auth, hosted Convex behavior, deployment, C04 metrics, policy approval or account erasure. No browser journey, service, real user data, secret, route opening, commit or deployment was used.
