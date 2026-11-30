# Deferred feature controls

These server-side controls default to disabled. A feature is enabled only when its Convex environment value is exactly the string `true`.

| Capability | Server environment variable | Disabled behavior |
| --- | --- | --- |
| Voice ASR and TTS | `SAMIATI_ENABLE_VOICE` | Public and internal ASR, and public TTS, stop before quota or provider work. |
| SMS search | `SAMIATI_ENABLE_SMS` | SMS search stops before secret validation, rate-limit writes, and downstream search. |
| New billing checkout | `SAMIATI_ENABLE_BILLING` | Payment initialization stops before ownership/provider work; recurring renewal returns zero counts before reads. |
| Changa processing worker | `SAMIATI_ENABLE_CHANGA_WORKER` | The recurring job is not registered; direct queued-worker calls return `0` before querying the queue. |
| Discover workers | `SAMIATI_ENABLE_DISCOVER_WORKERS` | Recurring jobs are not registered; direct wrappers return their zero result shapes before downstream calls. |

Set these values in the server runtime that hosts Convex functions. This change does not set deployment values or establish that a production deployment has received them. Existing payment verification, cancellation, webhook settlement, consent withdrawal, offline-presence cleanup, and expired-challenge archiving remain available. Queued records are retained while workers are disabled.

This is a partial R05 control slice. Remaining R05 work includes gates for Changa intake and export, public social/feed operations, invite allowlist enforcement, other quota/helper paths that can incur costs, and any associated client/UI access. The controls here do not claim provider readiness, runtime configuration, or production deployment verification.

Controls are checked when the guarded function begins. They do not recall an external request or worker already in flight. Disabling the app billing flag does not cancel recurring subscriptions already managed by Paystack; existing verification and cancellation paths remain necessary. When enabling a worker whose cron was omitted, reapply the deployment and verify the actual hosted schedule list; changing a flag alone is not proof of a registered job. See the [Convex cron documentation](https://docs.convex.dev/scheduling/cron-jobs).
