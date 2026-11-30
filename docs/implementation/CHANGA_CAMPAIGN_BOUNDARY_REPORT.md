# C04B campaign admission boundary

Implemented the C04B private campaign and proposal boundary in `convex/changa/campaigns.ts`; the six registered exports remain unchanged. Existing validators, argument fields, return types, and response shapes remain compatible. `expectedClerkId` is optional on the five retained campaign/proposal handlers that perform account admission; leaderboard arguments remain unchanged.

## Behavior

- Reads require an actual admitted, nonguest pilot account and check an optional expected Clerk subject. Configured language scope remains required. Input `sh` normalizes to stored canonical `sheng`; persisted aliases, missing languages, unconfigured languages, unsupported task types, duplicates and mixed media are not admitted.
- All three mutations check exact-true `changaIntake` before database access, then apply pilot identity and manager/member policy. Managers create campaigns and review proposals; admitted members can propose. Server identity supplies every actor field.
- Titles, descriptions, notes, goals, timestamps, task scope and retained reward values are validated before the first write. Accepted text is trimmed and stored canonically; blank optional notes become absent. New campaigns default to draft, and every explicit nondraft create status rejects. Proposal approval atomically creates one draft campaign; adapted and rejected decisions create none. Exact same-manager terminal retries with the same decision and canonical note return the proposal ID without writes; changed retries reject. Stored proposal scope is checked again before terminal retry or review.
- Active campaigns use `by_status` or `by_language_status`; managers use `by_status` proposals; members use `by_proposedBy` before filtering. Each read requests at most 201 rows, fails if the 201st exists, and returns a filtered window with limit 1–100 (defaults: 20 active, 20 member proposals, 50 manager proposals). No table collection, broad scan, join, or user hydration is used in these handlers.
- `currentCount` is a legacy field and is not authoritative progress, accepted count, availability, quota or goal enforcement. The active campaign list validates it but does not derive or manufacture counts. Authoritative goal accounting and the consumer/admin/fixture work remain separate.
- `getCampaignLeaderboard` retains its registered name, validator and reference, but throws before reading context. Public contributor attribution and raw-user-ID rankings remain unavailable.

## Reproduced defects and regression evidence

Inspection of the previous handler confirmed generic-user proposal writes, global moderator creation, implicit title/description slicing, active campaigns on approval, public complete-table reads, owner filtering only after a status scan, and raw user-ID leaderboard output. The registered-handler regressions exercise these boundaries: unauthorized/intake-denied writes preserve stored rows; canonical/malformed scope, fields and values; draft-only creation and approval; exact and changed retries; adapted/rejected outcomes and concurrent review; private owner and manager reads; disabled-intake read availability; safe limits; and the 200/+1 sentinel on all four existing indexes. Leaderboard invocation needs no identity and returns only the unavailable error.

## Candidate verification (before independent root corrections)

- Focused boundary test: `npx vitest run tests/changa-campaign-boundary.test.ts` — 6 passed.
- Related campaign/pilot regression matrix: `npx vitest run tests/changa-campaign-boundary.test.ts tests/changa-metrics.test.ts tests/changa-task-lifecycle.test.ts tests/changa-private-review.test.ts` — 56 passed across 4 files.
- Full suite: `npx vitest run --reporter=dot` — 1,284 passed across 93 files, exit 0. Existing tests intentionally print synthetic error-boundary and provider-failure diagnostics; the run passed.
- Repository TypeScript: `npx tsc --noEmit` — exit 0.
- Strict owned backend/test TypeScript: `npx tsc --noEmit --strict --skipLibCheck --target ES2017 --module esnext --moduleResolution bundler --lib dom,esnext --types node convex/changa/campaigns.ts tests/changa-campaign-boundary.test.ts` — exit 0.
- Scoped ESLint: `npx eslint convex/changa/campaigns.ts tests/changa-campaign-boundary.test.ts --max-warnings 0` — exit 0, no diagnostics.
- Scoped Prettier: `npx prettier --check convex/changa/campaigns.ts tests/changa-campaign-boundary.test.ts` — passed. Scoped `git diff --check` — exit 0.

Exact command outcomes and counts are recorded in `changa-campaign-boundary-verification.json`. No build, service, browser, live environment, data migration, deployment, commit or push was used. C04B does not open Changa routes or enable intake. Goal enforcement, broader admin and fixture flows, consumer UI, final journey, live readiness, and independent Sol acceptance remain outside this implementation; G3 remains for Sol.

## Independent acceptance update

Sol subsequently reproduced and fixed 11 root failures: negative dates,
oversized raw padded text/notes and malformed active-record inclusion. Raw
length is checked before canonicalization, dates are nonnegative, and active
record filtering checks canonical text, rewards and integer legacy counts.
Final proof is 41 campaign cases (35 added by root) and 1,319 full tests across
94 files, with types/lint/format passing. See
[CHANGA_CAMPAIGN_BOUNDARY_ROOT_REVIEW.md](CHANGA_CAMPAIGN_BOUNDARY_ROOT_REVIEW.md)
for 3/3 local acceptance and limits. Candidate numbers above remain historical.
