# Changa pilot foundation G1 evidence

## Result

G1 implementation evidence is complete for the internal policy helper contract.
This is implementation proof for the foundation leaf, not an independent Sol
review.

## Covered behavior

- Exact `true` pilot enablement, bounded subject/language inputs, empty and
  malformed policies, subject validation, duplicate cohort entries, supported
  canonical language keys, `sh` normalization, alias collisions, unknown and
  case-mismatched languages, and independence from AI admission.
- Fixed text task eligibility, including rejection of audio, transcription,
  cultural, dialect, validation, and missing task types.
- Identity/account admission, expected-subject mismatch, guest/noncohort
  denial, stored identity matching, and global admin denial outside cohort.
- Exact indexed user plus canonical language role lookup; a 51-row cap and
  overflow denial; active status and expiry checks for omitted expiry, past,
  zero, exact-now, `NaN`, and infinite expiry; omitted-language and low-rank
  grants; strongest eligible grant mapping; and no grant read after earlier
  language denial or for admitted global moderators.

## Verification

- `npx vitest run tests/changa-pilot-policy.test.ts` — 10 tests passed.
- Focused Changa/privacy regression run including policy tests — 120 tests
  across 10 files passed.
- Strict isolated backend command:
  `npx tsc --noEmit --strict --skipLibCheck --target ES2022 --lib ESNext,DOM --moduleResolution bundler --module ESNext --types node convex/lib/changaPilot.ts convex/feedback.ts` — passed.
- Strict root/frontend command: `npx tsc --noEmit --strict --pretty false` —
  passed. Scoped ESLint on the four owned source/test files passed.
- Full `npm test -- --reporter=dot` — 968 tests across 69 files passed.

The role-history test asserts the exact `by_user_language` index and a limit of
51. Policy input tests use synthetic values only. No live flags, identities,
providers, application data, or user content were accessed.
