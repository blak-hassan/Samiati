# Account-erasure policy decision record

Status recorded on 16 November 2026: the founder confirmed **no policy is approved yet** in response to the retention and published-contribution question.

| Decision required | Approved policy |
| --- | --- |
| Data retained after an account-deletion request | None approved |
| Retention periods and start/end events | None approved |
| Published contributions: delete, anonymize or other treatment | None approved |
| Billing/audit records, exceptions and legal holds | None approved |
| Provider/external-copy and backup treatment | None approved |

This records the absence of approval, not a decision to delete everything, retain everything, anonymize contributions, or apply a default time period. No legal or retention rule is inferred.

The existing `deleteAccount` endpoint continues to authenticate and then reject without writes. No flag reopens destructive deletion. Identity-provider account removal remains separate and does not erase Samiati data. Full erasure, complete account-export coverage and a staffed/exercised support process remain release requirements.

The basic JSON export and separate bounded conversation-text archive remain available within their authenticated ownership and coverage limits. They do not depend on a new retention decision and do not constitute erasure. Downloaded files are outside remote deletion.

Before an erasure implementation is enabled, the product/legal owner must provide explicit decisions for the affected data classes and shared/public records, and engineering must implement and test their complete relationship/storage/account-recreation handling. That implementation and its operational exercise remain future work; no destructive operation has occurred.
