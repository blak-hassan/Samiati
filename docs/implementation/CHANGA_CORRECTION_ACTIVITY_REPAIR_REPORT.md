# Changa private activity repair report

Activity leaf implementation and verification for C02E. The shared correction
UI contract, hook, editor, route/API helper, root test/config, sibling tests and
central UI report/gate were left unchanged.

## Changes

- Demo mode now returns the disconnected Changa state before calling Clerk,
  Convex auth or pagination hooks, even when a Convex URL is configured. The
  existing disconnected behavior remains in place.
- The connected view waits for Clerk and Convex auth, then mounts account-keyed
  private activity with the actual Clerk `user.id` as `expectedClerkId`.
- Paginated history uses 100-item pages. The actual Load more control advances
  the query; visible counts only describe rows currently loaded. Loading,
  empty, loading-more and exhausted states are shown without legacy totals,
  streaks, XP, trust scores or cached Changa stats.
- First-page and later-page query exceptions are caught at an activity-local
  account boundary. The user gets a generic retry action; the activity UI does
  not render provider error text or explicitly log it. Retrying remounts the
  account query.
- Server status is retained when a predecessor has a successor, so a withdrawn
  row can say “withdrawn · Replaced.” Any present successor gets an opaque-ID
  replacement route, including rows whose status is not `superseded`.
- Added real DOM tests for provider/auth boundaries, Clerk subject arguments,
  100→101 paging, account A→B→A isolation, first/later-page recovery,
  loading/empty/exhausted states, status and correction/replacement URLs.

## Observed proof

- `npx vitest run tests/changa-correction-activity.test.tsx tests/changa-correction-ui-root.test.tsx --testNamePattern "private Changa activity DOM|root private activity acceptance regressions"`: **11 passed**, 10 editor tests skipped by the required name filter, both files passed.
- `npx tsc --noEmit`: **passed** repository-wide with no diagnostics.
- Owned ESLint with `--max-warnings 0`: **passed**.
- Owned Prettier check: **passed**.
- Owned `git diff --check`: **passed** (Git emitted its standard LF-to-CRLF notice for the activity component).
- Detailed command record: `docs/implementation/changa-correction-activity-repair-proof.txt`.

The full suite and demo build were not run by this leaf; Sol owns integration
after both leaves settle. No services, browser, server, preview, real data,
secrets, install, commit, push or deployment were used.

## Limits

The DOM suite mocks Clerk and Convex hook primitives, so it proves UI boundaries
and account arguments but not live auth or hosted Convex behavior. The focused
filter intentionally skips the sibling editor cases. Full-suite/build proof and
combined UI acceptance remain with Sol; G3 is not assessed here.
