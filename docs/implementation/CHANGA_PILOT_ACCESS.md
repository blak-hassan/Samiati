# Changa text pilot operator contract

This document describes the server-side eligibility boundary implemented for
the feedback correction producer. It contains configuration names and rules,
not configured account values.

## Independent controls

`promoteToChanga` requires both the existing `SAMIATI_ENABLE_CHANGA_INTAKE`
capability and the new Changa pilot policy. The intake capability must be the
exact string `true`. The pilot flag is independently controlled by
`SAMIATI_ENABLE_CHANGA_PILOT` and also requires the exact string `true`. Neither
setting enables review, other contribution producers, workers, media,
publication, dataset release, or frontend routes.

The pilot policy also requires:

- `SAMIATI_CHANGA_PILOT_SUBJECTS`: a nonempty comma or newline separated Clerk
  subject allowlist, with no more than 200 entries or 30,000 raw characters.
  Each trimmed subject must contain 1–128 ASCII letters, digits, underscores,
  or hyphens. Duplicate subjects collapse to one entry.
- `SAMIATI_CHANGA_PILOT_LANGUAGES`: a nonempty comma or newline separated list
  of at most three configured languages and 512 raw characters. Supported
  canonical values are `sheng`, `sw`, and `en`; the only accepted alias is
  `sh`, which normalizes to `sheng`. Unknown values and duplicate languages
  after normalization invalidate the policy.

Malformed, empty, oversized, or disabled policy denies access. Error messages
do not disclose environment values, allowlist members, document identifiers,
or feedback content. Keep this policy separate from AI admission and do not use
client-visible capability state as an access signal.

## Account and task checks

The server resolves the authenticated identity and its stored account. The
identity subject must match the stored Clerk subject, must be in the configured
cohort, and must not belong to a guest account. An optional expected subject,
when used by a server caller, must also exactly match. Persisted admin and
moderator roles do not bypass the cohort or language policy.

Feedback promotion derives the language from the owned feedback record and the
task type from the existing correction classifier. Missing or unknown stored
languages deny promotion; the former implicit English fallback is not used.
Only `lexicon_entry`, `phrase_translation`, and `sentence_translation` are
eligible. The normalized language is stored on new task and submission rows.

Reviewer grants are checked only after account and language admission. The
server queries the exact user and canonical language index, reads at most 51
records, and denies histories over 50. Only active grants with no expiry or a
finite expiry later than the current time qualify. `community_reviewer`,
`verified_expert`, and `language_moderator` map to peer, expert, and moderator.
Low contributor ranks, client proficiency, client `moderatorStatus`, and
language-omitted grants provide no reviewer permission. Persisted global admin
or moderator status maps to moderator only after the same admission boundary.

## Scope and limitations

This leaf secures only `feedback.promoteToChanga` and provides internal helper
functions for later server integration. It does not integrate browse, claim,
task, template, submission, review, consent-recording, campaign, statistics,
profile, administrative, media, worker, or dataset surfaces. The presence of
these helpers does not mean those paths are admitted or globally secured. Other
Changa routes and UI availability remain unchanged for later reviewed leaves.

## Connected UI availability in the first release

The connected contributor, campaign, review, activity and admin screens are an
explicit frontend opt-in: set the exact build-time value
`NEXT_PUBLIC_CHANGA_PILOT_UI=true` together with a configured
`NEXT_PUBLIC_CONVEX_URL`. This works in production as well as local
development; without either value those routes stay deferred, so an
unconfigured build never mounts connected Convex hooks. The sample-only
`NEXT_PUBLIC_CHANGA_PREVIEW` flag remains development-only and must not be used
in production.

This flag only makes routes available. Convex still enforces the pilot cohort,
canonical language, reviewer/manager role and `SAMIATI_ENABLE_CHANGA_INTAKE`
boundary on every read and write, so an unconfigured deployment cannot admit a
contributor. Configure the server policy before enabling the frontend:

- `SAMIATI_ENABLE_CHANGA_PILOT=true`
- `SAMIATI_ENABLE_CHANGA_INTAKE=true`
- `SAMIATI_CHANGA_PILOT_SUBJECTS` (explicit Clerk subject allowlist)
- `SAMIATI_CHANGA_PILOT_LANGUAGES` (`sheng`, `sw`, `en`; aliases normalized)

`SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES` is only for an isolated disposable
development deployment. `tests/changa-production-access.test.ts` covers the
production opt-in, the closed default and the development-only preview.

The policy validates configuration shape and access eligibility; it does not
approve language quality, consent scope, processing evidence, source rights, or
dataset publication. Existing consent/version checks, rate limits, deterministic
processing checks, and withdrawal controls remain independent requirements.
