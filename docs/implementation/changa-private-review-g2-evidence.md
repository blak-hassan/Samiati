# C03A G2 evidence — quorum and explicit moderation

- Three distinct current-round acceptors are required when the task configures
  quorum three; the first two leave the submission in review and the third
  performs one transition/decision. Reviewers with training disabled can vote.
- A same-reviewer edit changes the current vote row without increasing the
  reviewer count. Exact request retries return receipts; payload conflicts are
  denied. Mixed accept/minor-fix evidence routes to moderation even when one
  reviewer is an expert. Review does not write `changaUserStats`.
- Held submitted work resolves only with an explicit current assignment. The
  resolution preserves a hard quality flag and failed processing evidence.
  Resume records the reason/resolution, completes the old assignment, advances
  round 0 to round 1, accepts exact resolution retries, and rejects omitted or
  stale round assertions on new votes.
- Current revision/round vote, assignment and decision histories and role scope
  history use indexed 51-row sentinels (maximum 50); tests prove overflow fails
  closed. Decision/assignment retries are idempotent and final decisions are
  immutable through ordinary vote paths.
- The unchanged root suite, 199 focused Changa tests, 1,076 full tests,
  repository and strict assigned-backend types, scoped ESLint/Prettier and
  whitespace check passed. Exact commands and outcomes are in
  `changa-private-review-verification.json`.

G2 is met for this leaf. Cached stats, owner correction/resubmission and broader
C04 integrations remain deferred.
