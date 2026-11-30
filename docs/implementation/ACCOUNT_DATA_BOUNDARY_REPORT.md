# Account data boundary implementation report

Leaf: `ACCOUNT_DATA_BOUNDARY_CONTRACT.md` / `gates/account-data-boundary.md`  
Implementation date: 2026-11-10  
Status: locally accepted after independent Sol review; full lifecycle remains unresolved.

## Implemented behavior

- `convex/users/mutations.ts`: kept the public `exportUserData` and `deleteAccount` names. The current export UI supplies `expectedClerkId` (the server accepts it optionally for older authenticated clients), resolves the owner from authenticated Clerk identity, rejects guests and mismatches, and reads each of its seven existing indexed datasets with a 1,001-row cap. Returned arrays are capped at 1,000 rows and coverage reports `complete: false`, each list's returned count/truncation, omitted conversations/messages/generation/Changa/billing, and redacted fields. The profile is allowlisted; Clerk ID/internal moderation data is not exported. Post speaker IDs and arbitrary notification metadata/owner IDs are removed. `deleteAccount` authenticates and then returns a support-required error with no writes; there is no re-enable flag.
- `SettingsDataScreen.tsx` no longer calls `useConvex`. Authenticated export is injected by the live page only when the signed-in Clerk user and Convex URL exist. Demo and guest mounts do not query Convex. Async state/downloads are bound to the initiating identity, unmount/account change suppresses completion, duplicate calls are blocked per identity, and errors are generic. Device preferences remain available. The UI calls the export a basic account-data export and identifies its limits.
- `SettingsDataScreen.tsx` and `SettingsAccountScreen.tsx`: identity panel is labeled as sign-in management. Copy explains provider identity removal does not delete Samiati data and links to the existing `hasb8882@gmail.com` contact for a full copy/deletion request.
- `legal-content.tsx`: updated only affected AI history, browser storage, export/deletion, and account-security disclosures. Authenticated history is account-owned backend data; legacy device history is not read/migrated; demo/guest paths do not send real AI inference. Device preferences remain device storage.
- `ACCOUNT_LIFECYCLE_INVENTORY.md`: source audit covers **57 of 57 schema tables** and **14 storage/external-system categories**, including shared reference tables, R2 and Convex files, browser stores, provider IDs, generation claims/budgets, Changa releases/assets, billing, and support preparation.
- Added synthetic backend and React DOM tests in `tests/account-data-boundary.test.ts` and `tests/account-data-boundary-ui.test.tsx`.

## Four implementation passes

1. **Complete implementation:** disabled incomplete deletion, bounded/owner-bound export, injected authenticated UI callback, identity-management copy, legal updates, and lifecycle inventory.
2. **Domain re-read:** traced schema IDs and joins, auth/provider mounting, device stores, Changa assets/releases, and discovered Cloudflare R2 in `src/lib/storage.ts`; added it as a separate cleanup surface.
3. **Defect hunt:** denied authenticated guest exports, tested all seven included indexed datasets above 1,000 rows, removed third-party speaker IDs and arbitrary notification metadata from the archive, and verified stale success/failure paths, unmount, and duplicate-click behavior.
4. **Polish and proof:** formatted all new/owned files and the changed ranges in larger existing files; corrected UI wording and verified scoped tests, lint, types, and formatting.

## Checks

- `npx --no-install vitest run tests/account-data-boundary.test.ts`: 1 file, 4 tests passed.
- Scoped related suites (8 files): 148 tests passed, including account boundary DOM/backend, settings, account/privacy, conversation security and legacy chat-history tests.
- `npx --no-install tsc --noEmit --pretty false`: exit 0.
- Scoped ESLint on the owned implementation and test files: exit 0, no warnings.
- Scoped Prettier checks on new files and complete edited UI files, plus changed ranges in `mutations.ts` and `legal-content.tsx`: exit 0.
- Schema/inventory consistency script: `schema_tables=57 inventory_rows=57 missing=`; storage/external system row count: 14.
- Backend evidence uses only synthetic in-memory Convex test data. No production data, secrets, provider calls, server/browser session, or actual erasure was used.

## Remaining requirements and limits

Full erasure is not implemented. Before it can be claimed, the project needs a reviewed resumable/idempotent deletion job, complete relationship and file/key traversal, treatment of shared/public/third-party content, consent/release lineage and legal-hold rules, backup/device lifecycle decisions, provider-side deletion/retention terms and verification, and staging exercises. Samiati retention periods and legal exceptions remain undecided by this leaf. The existing support address is exposed for requests, but staffing, operator assignment, identity-verification procedure, response timing, and an exercised request workflow are unverified; the prepared workflow is not a production substitute. No staging or production verification was run. Root independent review is recorded below; external requirements remain open.

## Sol independent review

Accepted the bounded safety leaf after reproducing and fixing a stale-export lifecycle case: switching A-to-B-to-A before the original result returned could download an earlier-session export. A real React DOM regression failed before correction. The export component now keys its state by account identity, leaving old completions permanently invalidated on unmount. Restored the contracted optional assertion on the backend for older authenticated callers; the current connected UI always supplies it. Added actual owner-only/foreign-content proof for that older contract. Reversed encoding-only changes outside the export/delete scope after verifying no other semantic changes existed there.

Root ran eight account/settings/privacy/history/workflow suites: 111 tests passed. Scoped ESLint, frontend TypeScript and isolated strict backend TypeScript passed. The schema/inventory comparison found exactly 57 tables and 57 unique table rows, with no missing or extra entries; all 14 external/storage categories remain explicitly classified. Sentry and font entries now reflect the reviewed error-only opt-in setup and self-hosted fonts. The fixture hook harness was extended for useMemo after the root Home correction; the real DOM regressions remain separate evidence.

This acceptance is not full erasure, a staffed support process, retention approval, legal certification or staging proof. Those remain release gates.
