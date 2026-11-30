# C03A G1 evidence — private read and role boundaries

- Unchanged `tests/changa-review-root.test.ts`: all three formerly failing
  regressions now pass. It covers rejection of a real admitted unqualified
  reader, blind allowlisting and a configured quorum of three.
- `tests/changa-private-review.test.ts` and `tests/changa-moderation.test.ts`
  cover guest, outsider, self, `withdrawnAt: 0`, expiry zero, absent collection
  permission, training-opt-out review, peer privacy projection, explicit
  language queue selection, neutral peer counters, held/assigned work, foreign
  raw readers, role-provisioning cohort checks, and the 50-row reviewer/vote/
  assignment/decision caps.
- The complete Changa/UI/consent focused group passed **199/199 tests in 16
  files**; full-suite evidence is in `changa-private-review-verification.json`.
- The changed owner queries deny foreign accounts before task/asset/processing
  reads. The retired status, gold-seed and asset URL handlers keep their API
  validators and perform no sensitive output/storage work.

G1 is met for this leaf. No frontend routes or review UI were opened.
