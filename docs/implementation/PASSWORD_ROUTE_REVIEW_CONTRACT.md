# Truthful password route integration

Owner: Luna implementation; Sol independent integration review. Local changes only.

## Problem and outcome

The reviewed beta matrix retains account security routes, but ChangePasswordScreen collects three unused passwords and its save button does nothing. ResetPasswordFlow navigates through fabricated sent/changed states. The direct dashboard password-changed page asserts success without verification. The canonical /forgot-password page already provides an honest provider-free recovery handoff.

Replace these exposed placeholders with truthful account-security/recovery guidance that routes through the existing Clerk account controls or canonical sign-in recovery flow. A bare success URL is never proof of a changed password or delivered message. Do not create a custom password implementation, collect credentials in app-owned fields, or call external services.

## Owned paths

- src/components/screens/ChangePasswordScreen.tsx
- src/components/screens/ResetPasswordFlow.tsx
- src/app/dashboard/password-changed/page.tsx
- src/app/auth/[slug]/page.tsx (only if needed; preserve known legacy slugs and unknown-slug not-found behavior)
- src/app/forgot-password/page.tsx (only if extracting its existing truthful shared content)
- NEW shared provider-free account-security/recovery component under src/components/auth/ if needed
- tests/password-recovery-boundary.test.tsx; NEW tests/password-route-review.test.tsx
- docs/implementation/PASSWORD_ROUTE_REVIEW_REPORT.md; docs/implementation/gates/password-route-review.md

Do not edit DashboardAvailability, betaRoutes, route-matrix tests, backend, package files, other source or root-owned runbook/PLAN/integration report. Existing screen prop signatures must remain compatible with current callers. Read installed Next docs before page/Link changes. Use UTF-8 file writes. Shared checkout contains accepted work; preserve it.

## Verification

Write meaningful regressions for every known public auth slug and direct dashboard success route, plus change-password screen behavior and demo/live handoffs. Prefer actual React DOM/static markup with SDK hooks configured to throw if mounted: no network, browser/server, deployment settings, registration, provider calls, commit or push. Any unavailable real Clerk sign-in/recovery verification stays explicitly open. Follow the canonical gate and record four implementation passes. Do not close G3 on behalf of root.
