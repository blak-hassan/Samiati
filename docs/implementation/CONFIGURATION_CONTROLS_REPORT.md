# Configuration and deferred-cost controls checkpoint

Verified locally by Sol on 10 November 2026. No deployment, hosted CI, live inference or credential changes were made.

## Implemented and checked

- Production web configuration requires explicit `NEXT_PUBLIC_APP_MODE=demo|live`. Live configuration checks auth/backend/app variables; diagnostics identify names and rules without values. Explicit demo bypasses Clerk middleware even when ambient credentials exist. CI builds explicit demo with no inference/auth secrets supplied to the build step.
- Five server-owned switches default off and accept only exact `true`: voice, SMS, new billing checkout, Changa worker and Discover workers. Relevant action entry points reject disabled work before quota/provider effects. Worker wrappers no-op, and cron definitions omit deferred registrations. Safe housekeeping remains registered.
- Existing payment verification/cancellation, consent withdrawal and stored/queued records remain available. No legacy conversation data was imported or erased.

## Evidence

Preflight tests: 20 passed. Deferred-control tests: 21 passed. Combined focused command: 41 passed. Sol reran scoped lint and strict config/backend TypeScript checks successfully; deferred backend lint retains two existing unused-variable warnings. Offline CLI accepted explicit demo and rejected missing mode and incomplete live configuration. See [preflight gates](gates/deployment-preflight.md), [deferred gates](gates/deferred-cost-gates.md), [web configuration](DEPLOYMENT_CONFIGURATION.md) and [feature controls](DEFERRED_FEATURE_CONTROLS.md).

## Remaining boundaries

The web preflight validates syntax/configuration, not working credentials or an authenticated hosted session. Full app integration build and the dashboard correction are still pending. Application flags do not recall in-flight requests, cancel Paystack-managed subscriptions, or prove hosted schedules changed. Invite admission, social/Changa intake/export gates, verified inference, atomic request accounting and spend controls, CSP/session checks, language review and operational release gates remain open.
