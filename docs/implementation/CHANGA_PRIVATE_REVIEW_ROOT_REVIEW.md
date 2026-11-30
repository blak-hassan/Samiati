# C03A private text review — independent acceptance

Accepted locally **3/3** on 17 November 2026. This accepts the guarded backend,
not reviewer UI, owner correction, all C01/C04 surfaces or live readiness.

The implementation candidate passed1,076 tests. Expanded root coverage first
passed3 and failed20; separate regressions then reproduced queue priority,
role downgrade/precedence, optional-language compatibility and stale escalation
defects. Root fixed these directly. Before-failure results remain in the
`changa-private-review-*before.json` artifacts.

## Accepted corrections

- Assignment and resolution now check collection permission, including revokedAt0.
  Withdrawn-at-zero records cannot return a prior vote receipt.
- Configured quorum1 is honored; positive task/template minima use their maximum,
  and both0 default to2. Current vote history supports200 rows, independently of
  the50-item page bound, so quorums51–100 are reachable.
- Vote, assignment and decision keys use server-actor indexes and compare target,
  payload, revision and round. Assignments add optional requestedBy provenance.
  Ambiguous keys/duplicate current votes fail closed. Old scope receipts cannot
  acknowledge a newer revision or round.
- Peer/expert action responses neutralize counts too. Assigned moderators remain
  visible after prior voting; assigned work sorts first. Queue counters are
  neutral for all actors; selected moderator bundles expose bounded evidence.
- Unsupported/grantless candidates are excluded within the bounded window;
  unexpected failures propagate. Audio-requiring templates are not text work.
  Own-vote queue lookups read at most2 rows rather than scanning all votes per
  candidate. Requested result limits do not shrink the safe candidate window.
- Role histories cannot grow from50 to51 rows. Reusing a desired role revokes
  conflicting active grants without inserting another row, so downgrades work.
  Role display matches moderator-over-expert authority. Optional role-query
  language remains compatible: omitted reads return null, omitted writes deny.
- Escalation validates captured revision/round and requires both outside initial
  revision1/round0. New escalation work records a bounded reason in one immutable
  round-bound decision. Repeated calls do not duplicate work or decisions.

## Verification

**1,103/1,103 tests across80 files** pass, including **226 Changa tests across16
files**, **42 review/moderation tests across3 files** and **30 root cases**.
Repository TypeScript, explicit strict assigned-backend TypeScript, scoped
ESLint with zero warnings, owned complete-file Prettier and diff whitespace pass.
Partial schema/reputation/processing styles were preserved without whole-file
formatting. Commands and measured counts:
`changa-private-review-root-verification.json`; complete tests:
`changa-private-review-root-full.json`.

No new build was run for this backend-only pass. The last accepted demo build
remains the earlier UI build:77 pages in34.896 seconds, `changa-ui-root-build.json`.

## Bounds and remaining scope

Queue reads at most51 peer candidates and, for moderators,51 held candidates;
more than50 in either raw status fails closed. At most100 raw candidates continue
through filtering. Per candidate: task/template reads at most2, consent reads2,
assignment history51 and own-vote lookup2. Selected bundle/action vote reads stop
at201, rejecting above200 or duplicate actors. Assignment/decision/role history
limits remain50; key lookups stop at2 and reject ambiguity.

These are pilot bounds. Untagged evidence is not silently counted; legacy
histories/provenance may need operator audit. Latest vote-key receipts remain a
bounded latest-snapshot window, not an unbounded historical ledger. Cached stats
are neither inflated nor recomputed here. Review requires collection permission,
not training permission; acceptance does not authorize curation/training/release.
Processing evidence and hard flags remain unchanged.

Reviewer/moderator UI, revision-safe owner correction, broader admin/metric/
fixture integration, media and live checks remain open. No route opening,
deployment, deletion, external accounts/providers, credentials, hosted flags,
commit or push occurred.
