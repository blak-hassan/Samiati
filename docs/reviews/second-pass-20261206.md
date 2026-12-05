# Samiati second-pass review

This is a protected review, not a production rollout. The preview deliberately does not call a real payment provider, issue a production entitlement, or submit real contributor data.

## What I fixed

| Flow | Defect and change | Evidence |
| --- | --- | --- |
| Billing / M-PESA | Separated test orders from subscriptions. Checkout no longer grants access on a browser return; paid tier requires an active, unexpired subscription. The sandbox accepts only a test key, a synthetic identity and phone, and an explicitly scoped backend. A verified test order creates exactly one test receipt, never a real entitlement. | One KES 3 Kenya M-PESA transaction was created with Paystack's official fixture and independently verified by Paystack as success in test mode (currency, amount, channel and reference matched). Separately, the app's registered Convex handlers passed the start, pending, abandoned, verified, and duplicate-retry sequence with an isolated provider response. |
| Google and account entry | Sign-in, sign-up and recovery now retain the validated in-app destination. The signup screen uses Samiati branding. | Component tests exercise each handoff and the existing safe return URL tests. Provider verification is recorded separately below. |
| Chat voice | Switching language cancels the old recognition instead of letting it continue. The capture recovery path restores chat if the browser never signals completion; the UI distinguishes failure states and prevents sending while capture is active. | React-level browser speech lifecycle and provider-handler tests exercise cancellation, finalization and fallback. |
| Changa | My Activity takes its recent accepted counts from an owner-only date-window query instead of the first page of mixed history. Pending items and drafts never count; errors and clipped results are shown honestly. | A disposable Convex test with contributor, reviewer and unrelated identities covers submit, review, owner calendar, and an accepted contribution buried behind 101 newer drafts. A separate React test confirms the connected calendar renders the count. 627 focused Changa tests passed. |

## Release gates

- **Billing:** Keep live checkout off. The Paystack sandbox provider test and app order test were separate, not one hosted checkout. Before a limited rollout, connect them using an isolated test account and backend, approve exact KES plan prices, and test the future live webhook/refund path separately.
- **Google:** A fresh Google account selection, callback and resulting session must be verified before declaring Google end-to-end. Clerk's production new-device email still needs a separate branding check; a frontend copy change does not change email.
- **Voice/model:** Verify an actual microphone on Android and confirm the intended model result in connected Chat. Normal Chat currently asks the reasoning provider to reply in the selected language. The separate Kikuyu translator is not wired into the intended translate, reason, translate-back pipeline.
- **Changa:** The test uses synthetic identities, not a production account. Before rollout, stage the backend functions for the connected calendar and do a two-account browser pass in a disposable environment. Keep friend sharing and other gated options unchanged.
- **Production:** No production domain, environment setting, Clerk configuration, or customer payment changed. Keep this candidate separate until approved.

[Paystack Kenya test details](https://paystack.com/docs/v2/ke/developer-tools/integration/test-payments)


## Connected-provider checks

- **Clerk:** The isolated Clerk test backend loaded its browser SDK and a real OAuth attempt returned Google's account sign-in endpoint. The frontend redirect and recovery regression tests pass. A completed Google callback still requires an authorized Google test account.
- **Inference:** The Hugging Face fallback now uses the documented router contract and an explicit model ID. The configured development OpenRouter request and Hugging Face model lookup both returned HTTP 401. Independent account/key checks rejected both development credentials too. No provider completion or translation output passed. Correct the provider credentials and verify access to the chosen model before enabling the connected pilot. A correct request format does not prove that a model is hosted.
- **Browser scope:** A local mobile-sized Edge attempt hit a client chunk timeout during cold dev compilation. Do not count that run as a browser pass. The four flows are tested at the precisely named provider, handler, and component layers above.

[Hugging Face routing reference](https://huggingface.co/docs/inference-providers/routing)
