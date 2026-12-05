# Payment release readiness

## Current release: no live billing

- Production-mode `/pricing` describes proposed plans and offers email enquiries, not purchases.
- Production-mode `/checkout` and `/settings/billing` show a read-only notice, useful links, and no payment form or subscription controls. They never indicate that a return URL is proof of payment.
- The legacy browser return goes to the public checkout notice without forwarding any payment query parameters. The legacy Convex mutation now rejects pending paid subscriptions while billing is off, before account lookup or database writes; free-tier behavior is unchanged. The provider-facing POST handler was not changed and is **not** a verified webhook integration.
- The demo checkout is a local simulation. A provider test-mode transaction is a separate, as-yet-unverified milestone; no real transaction was initiated in this audit.

## Before opening an isolated Paystack test-mode preview

1. Decide the approved KES prices and entitlement catalog. The current proposed page shows Ksh 500 and Ksh 2,000; the older provider action configures 500 and 1500 minor units and accepts a currency argument. Use one server-side KES minor-unit catalog and a pending order bound to the signed-in account. Confirm that gated checkout cannot create paid orders or activate entitlements while disabled.
2. Use an isolated preview with test-mode credentials and an isolated Convex database, not the public site or production data. Register separate test infrastructure only when approved; make sure no live credentials can be selected from the preview. [Paystack test payments](https://paystack.com/docs/v2/ke/developer-tools/integration/test-payments)
3. Wire server-side verification to the pending order. Validate the authenticated provider event, success state, reference, channel as appropriate, amount, currency and expected account/order before granting any value. Record the final transition once and handle retries and out-of-order responses. Test pending, cancellation, declined, success, replay, and a visitor returning to the app without a completed payment. The placeholder POST must not be treated as a ready webhook. [Paystack webhooks](https://paystack.com/docs/v2/ke/developer-tools/integration/webhooks)
4. Test one-time M-PESA separately from any recurring offer. In Kenya Paystack's M-PESA flow is in KES and may await handset approval; Paystack does not currently support recurring M-PESA payments. Confirm a recurring card path separately before promising automatic renewal. [M-PESA developer guide](https://paystack.com/docs/v2/ke/payments/channels/mpesa) · [Paystack M-PESA recurring limitation](https://support.paystack.com/en/articles/2128322)

Keep billing disabled on production until the preview passes and the owner approves final prices, customer-facing terms, and a separate live release. No environment flag, credential, payment or webhook configuration was changed for this review.

## Isolated M-PESA smoke test (second review)

The Convex test runner uses the Paystack-documented M-PESA fixture at KES 3 (300 minor units); it does **not** use either proposed production price. It creates an isolated test order, reads the amount, currency, channel, transaction, account and environment back from Paystack, and records a single **test** receipt. It never writes production entitlements or subscriptions. A browser return, charge acknowledgement or pending transaction is not payment confirmation. The old webhook placeholder now returns unavailable instead of saying it processed events.

For a connected application test, deploy only to an approved isolated Convex development backend. Set `SAMIATI_ENABLE_PAYSTACK_SANDBOX=true`, `SAMIATI_PAYSTACK_SANDBOX_CONVEX_URL` to that backend's exact Convex URL, `SAMIATI_PAYSTACK_SANDBOX_SUBJECT` to a dedicated authenticated test identity, `SAMIATI_PAYSTACK_SANDBOX_EMAIL=samiati-sandbox@example.com`, and store the existing Paystack **test** secret as `SAMIATI_PAYSTACK_SANDBOX_KEY`. Keep `SAMIATI_ENABLE_BILLING` off. Do not set these at project-default or production scope. A test operator can call `payments/paystack:startSandboxMpesa`, then call `payments/paystack:reconcileSandboxMpesa` with the returned `reference` twice and confirm a stable test receipt. Use synthetic data only.

The isolated verification path uses Paystack's Verify Transaction endpoint, not a registered webhook. Production billing still requires approved KES pricing, separate refund/renewal rules, a signed and deployed webhook, and end-to-end subscription entitlement tests. Do not deploy the preview to the live domain or enable payments based on the sandbox result.


Verified on 2026-12-05: a direct Paystack sandbox STK charge and an independent verification both returned HTTP 200. The verifier matched test mode, mobile money, KES, the 300-minor-unit amount, the reference and synthetic customer email. This exercised the production provider API in **test mode**, not the deployed Convex sandbox action, an actual phone, live billing or a signed webhook.
