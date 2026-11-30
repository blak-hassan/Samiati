# Bounded account-owned waitlist registration

Luna implementation; Sol review. Local only. Do not start agents.

## Defect and result

The newly reachable public waitlist uses convex/waitlist/utils.ts, whose anonymous caller-supplied visitorId permits unlimited new records by minting IDs. It has no trusted admission or volume control. The page promises updates but stores only a browser/account identifier and position, with no notification delivery. Resolve this before advertising open registration.

Keep /waitlist public, but registration must be default-off and account-owned. Implement exact SAMIATI_ENABLE_WAITLIST=true plus a valid positive integer SAMIATI_WAITLIST_DAILY_JOIN_LIMIT (at most 1000). Missing/malformed policy closes registration. Do not change hosted configuration. This is a configured write-volume ceiling, not an assertion of per-person bot prevention or a provider billing cap.

Enabled join resolves the authenticated database user with getCurrentUser, rejects anonymous/guest rows, and ignores caller visitorId for identity. Keep the old optional visitorId validator for compatibility, but never use it to create or recover a new owner's record. Add optional expectedClerkId assertions to join/status and send them from every new UI call. A mismatch denies access; it is never an owner selector. Existing matching account rows return idempotently without consuming volume. Old anonymous rows remain untouched and are not assigned to an account.

Enforce the global server-configured UTC-day counter atomically inside the registered mutation. Reuse the existing rateLimits schema (key/windowStart/count/updatedAt/by_key), with a fixed server namespace and Date.now; callers never choose limits, keys, clocks or windows. A bounded per-account indexed lookup and unique fixed counter read are enough; no full scans, new tables or generated-file edits. Count/status preserve compatible fields; count adds registrationEnabled and requiresSignIn as a safe public policy projection without leaking config values. Status is owner-only and returns neutral signed-out/disabled results before private lookups.

Live UI handles policy loading/closed, sign-in requirement, account-ready state, mutation failure and account switches truthfully. Key account state by Clerk subject and suppress stale completions, including A-B-A. Demo/no-provider paths must keep all live hooks unmounted. Keep server success as the sole source of successful-registration UI. Public copy and metadata describe account interest/registration, not email updates; anonymous tally records cannot justify a unique-people claim. A sign-in link may use the existing canonical sign-in flow; do not weaken private handoff URL validation or add raw text/unsafe redirects. Explain that visitors can sign in and return if the existing redirect validator does not support /waitlist.

## Owned paths

- convex/waitlist/{mutations,queries,utils}.ts; optional NEW small policy helper in that directory
- src/components/waitlist/WaitlistHero.tsx; src/app/waitlist/page.tsx
- src/components/shared/BetaFeatureUnavailable.tsx (CTA wording only if needed)
- NEW tests/waitlist-admission.test.ts and tests/waitlist-admission-ui.test.tsx; existing tests/waitlist-route-dom.test.tsx fixtures/expectations as needed
- NEW docs/implementation/WAITLIST_ADMISSION_REPORT.md; canonical gates/waitlist-admission.md

No schema, packages, generated files, other routes, proxy, settings, root runbook/PLAN/integration-report, operations scripts or unrelated files. Root separately removed SettingsPage's fabricated moderator assignment; preserve it.

## Proof and limits

Use real registered-handler convex-test cases for disabled pre-context denial, malformed policy, anonymous/guest/mismatched subject, forged visitor IDs, idempotence, owner-only status and atomic bounded volume. Use actual React DOM for demo/closed/guest/account-loaded/error/switching states. All IDs/tokens are synthetic. Read installed Next docs for page changes. Record four passes, strict backend/frontend types, scoped lint/format and exact test results; leave G3 for root. No actual registration, live provider/auth/session/network, environment change, browser/server, deployment, commit or push. Real abuse monitoring, traffic fairness, Clerk and operator policy remain open.
