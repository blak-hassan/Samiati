# C04C integration: allocation and goal enforcement

Implement the separate integration that uses the accepted
`computeCampaignAccounting` read model to enforce goals and activate campaigns,
committed at `d7103c3`.

## What changed

- `convex/changa/campaignAccounting.ts`: `computeCampaignAccounting` now reports
  a truthful `allocationOpen` / `allocationReason` (`open`,
  `campaign_not_active`, `goal_reached`) instead of the fixed
  `false` / `accounting_not_integrated` sentinel. Added
  `requireCampaignClaimCapacity` for the mutation path.
- `convex/changa/campaigns.ts`: added `activateCampaign` — a manager-only,
  intake-gated mutation that moves a valid `draft` campaign (whose `startAt` has
  passed and `endAt`, if any, has not) to `active`. Re-activating an active
  campaign returns its id without a write.
- `convex/changa/tasks.ts`: `claimTask` calls `requireCampaignClaimCapacity`
  before creating a fresh claim, so a campaign that is at or over its collection
  goal rejects new claims with "This campaign has reached its collection goal".
- `convex/changa/taskLifecycle.ts`: removed the stale `currentCount >= goalCount`
  capacity gate from `requireEligibleTask`; the legacy cache no longer blocks
  allocation or submission.

## Verification

- New `tests/changa-campaign-allocation.test.ts`: **13/13** registered-handler
  cases cover manager/member/guest activation, idempotent re-activation,
  non-draft/future-start/past-end/intake-off rejection, over-goal claim
  rejection with zero writes, owner-draft reacquisition, and truthful
  allocation state in `getCampaignProgress`.
- Updated `tests/changa-campaign-accounting.test.ts` (`allocationReason` now
  `goal_reached`) and `tests/changa-task-lifecycle.test.ts` (authoritative goal
  saturation replaces the stale-cache assertion).
- `npx vitest run tests/changa-`: **448/448 across the Changa files**, exit 0.
- Scoped ESLint passes with zero diagnostics; scoped Prettier passes.

## Remaining work

Task/campaign administration, attributable idempotent fixtures, honest consumer
UI and the final text-pilot journey remain open, as does all live/Hosted
readiness. No deployment, hosted readiness, or live availability is established
by this local work.