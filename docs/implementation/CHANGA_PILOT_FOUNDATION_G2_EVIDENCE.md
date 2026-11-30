# Changa pilot foundation G2 evidence

## Result

The `feedback.promoteToChanga` producer now checks the existing intake
capability at handler entry, then requires the server-owned pilot account before
loading feedback. For an owned promotable correction it derives canonical
language and fixed text task type from stored feedback before consent policy,
velocity/history, template, or write operations.

## Reproduced and covered behavior

- Before the handler guard was added, the registered mutation test showed an
  authenticated owner creating a Changa submission with intake disabled.
- Disabled intake now rejects before authentication or database work. Disabled
  or malformed pilot policy rejects before a missing feedback record can be
  read.
- Registered-handler tests use valid mutation arguments and indexed stored
  account lookup. They cover guest, noncohort member and admin, stored identity
  mismatch, foreign feedback ownership, missing/unknown/unconfigured language,
  non-text feedback context, and no-write failure cases.
- A valid `sh` correction is promoted with canonical `sheng` task/submission
  language and retains the existing consent snapshot and deterministic
  processing path.
- Explicit training consent, stale policy version, and submission velocity
  failures remain enforced.

## Verification

- `npx vitest run tests/changa-feedback-admission.test.ts` — 13 tests passed.
- Focused Changa/privacy regression run — 120 tests across 10 files passed.
- Strict isolated backend command:
  `npx tsc --noEmit --strict --skipLibCheck --target ES2022 --lib ESNext,DOM --moduleResolution bundler --module ESNext --types node convex/lib/changaPilot.ts convex/feedback.ts` — passed.
- Strict root/frontend command: `npx tsc --noEmit --strict --pretty false` —
  passed. Scoped ESLint on the four owned source/test files passed.
- Full `npm test -- --reporter=dot` — 968 tests across 69 files passed.

This evidence covers feedback promotion only. Other Changa producers, readers,
review endpoints, lifecycle paths, UI availability, workers, media, and dataset
release remain outside this leaf and are not claimed as secured or enabled.
