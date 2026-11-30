# C03B — account-bound text review and moderation UI

Sol owns this contract and independent acceptance; Luna implements. Read the
C01/private-review contracts and CHANGA_PRIVATE_REVIEW_ROOT_REVIEW.md first.
Backend C03A is accepted 3/3 after root corrections:1,103 tests/80 files,
including226 Changa cases, types and scoped checks pass. The latest build is
the preceding durable-editor demo build, not a new C03A build.

## Ownership

- `src/components/changa/ValidationRunner.tsx`: preserve existing public props
  and style, add an optional review/moderation mode, replace unsafe connected UI.
- `src/app/dashboard/validate/page.tsx`: thin shared-workspace adapter; preserve
  its installed Next useSearchParams/Suspense contract.
- `src/app/dashboard/moderation-dashboard/page.tsx`: thin moderator-only adapter
  to the shared workspace. Do not mount its old mock-identity/stats screen.
- NEW `src/hooks/useChangaReview.ts`; optional NEW small pure
  `src/lib/changaReviewSession.ts` and/or focused components under
  `src/components/changa/review/` if useful. No second competing workflow.
- `convex/changa/validation.ts`: ONLY additive safe fields/queries needed by
  getValidationBundle below. Preserve all accepted write, queue, consent, quorum,
  key/revision/round logic and retired interfaces. No other backend edits.
- NEW `tests/changa-review-ui.test.tsx`, `tests/changa-review-client.test.tsx`,
  `tests/changa-review-ui-contract.test.ts`. `tests/ui-workflow-handlers.test.ts`
  only narrow fixtures for the changed ReviewRunner/route interfaces.
- NEW `docs/implementation/CHANGA_REVIEW_UI_REPORT.md`, prefixed proof and
  `gates/changa-review-ui.md` G1/G2 only.

Exclude ChangaHome, ModerationDashboardScreen, contribution editor/hooks,
activity/admin/stats, schema, reputation, processing, role helpers, beta routes/
scope/layout/preview, dependencies, generated files and root tests/reports/PLAN/
branch gates. No installs or agents. Preserve the extensive shared checkout.
Read AGENTS.md and relevant installed Next16.4.5 docs before frontend edits.

## Account, language and authority

Demo/disconnected mode stays outside all protected Clerk/Convex hooks, including
explicit demo with a configured URL. Use actual Clerk user.id and Convex auth
readiness; no mock identity, cached admin flag, proficiency or gamified level.
An account-keyed workspace first calls getPilotAccess(expectedClerkId), offers
only returned canonical languages and gets getMyChangaRole for an explicit
selected language. No omitted-language authority. Only community_reviewer,
verified_expert and language_moderator qualify; moderator-only mode admits the
last role. Do not mount queue/bundle hooks for unqualified/unavailable actors.

Key context by account/language/mode/authority; key each form/action by
submission ID + revision + reviewRound. Reviewed markers must use that composite
key so resumed rounds of the same ID can appear again. Server-derived authority
and canWrite control the UI; every action still passes captured expectedClerkId
and the current server revision/round assertions. Role revocation/account switch
must clear privileged context, including old moderator evidence.

## Minimal bundle projection

Add only these derived fields to getValidationBundle as needed:

```ts
viewerRole: 'peer' | 'expert' | 'moderator';
canResolve: boolean;
moderationContext?: {
  qualityFlags: string[];
  processingRuns: { processor: string; status: string }[];
  // Optional bounded vote issue/comment and escalation-reason projections.
};
```

Derive canResolve from actual current moderator permission, assignment ownership
and record state. Context is moderator-only, read with indexed sentinels and
explicit value/array bounds. No raw processing results/errors/provider bodies,
storage IDs/URLs, contributor/reviewer identities, consent records or arbitrary
document spreads. Reuse existing current-revision/round vote and decision
indexes. Context from old unversioned processing is stored status evidence, not
proof of current quality; label it accordingly. A completed processor is not a
passed check. Fail safely for excessive/unavailable evidence rather than hide
hard flags or fabricate a clear status. Reviewer asset/retired status APIs stay
closed and unused.

## Peer review and moderator resolution

Preserve the existing visual language, accessible form labels, touch targets,
visible status/errors and keyboard behavior. Text-only peer/expert review shows
prompt/answer/allowed context; no audio, audio rejection option, identities,
aggregate earlier verdicts, fake XP or invented global totals.

Peer votes call submitValidationVote with captured expectedClerkId,
expectedRevision, expectedReviewRound and a stable requestKey for the semantic
snapshot. Bound comments/reason codes visibly without truncation. Current
requiresModerator items are resolved only by qualified moderators through
resolveModeration, never ordinary voting. Show held-item issue context before
resolution. Offer accepted/rejected/needs_fix/resume_peer_review with a required
bounded reason, current assertions and a separate stable operation key.

Escalation sends the captured revision/round and bounded reason. The accepted
backend writes context once when opening current-round work; repeated calls are
state-idempotent and must not claim to edit an existing escalation reason.
Assignment management/provisioning is outside this leaf. The moderator route
filters ordinary peer items; the regular review route can show eligible peer
work to a moderator when no moderation assignment exists.

The label “No eligible work in this queue window” is accurate. Do not say the
whole queue is cleared or imply acceptance/training/export from local state.
Resolution means a recorded review decision, not proof of quality checks,
curation or training rights. No owner correction or unsupported retry control.

## Lifecycle, uncertainty and recovery

- Synchronous action locks prevent duplicate calls. Capture the exact actor,
  language, item/revision/round, action and payload before starting. Preserve
  comments through harmless reorder. Reset them for another actor/item/version/
  round; freeze or invalidate pending intent on target/permission changes.
- Suppress stale calls, advances, receipts and navigation after account, language,
  mode, item or round changes, including A→B→A. Sent RPCs cannot be recalled;
  disclose that limit. A same-ID resumed round always starts a fresh form.
- Failed/uncertain actions retain notes and retry the same key/payload. Never
  change an uncertain snapshot under its existing key or create duplicate final
  decisions. Explicit reload/discard is allowed with a truthful label.
- Mutation commits can remove the item or close getValidationBundle before the
  transport acknowledgement arrives. Do not let that reactive change discard
  the pending snapshot or turn a successful write into a broken page. Freeze
  the action frame and suspend its bundle subscription while pending/uncertain,
  or use an equally well-tested bounded receipt design. Keep authority queries
  active and suppress privileged content on revocation. Do not add a raw-read
  fallback or silently count a disappearing item as successful.
- Query failures get controlled account/target-keyed errors and retry paths.
  Do not expose raw Convex/runtime errors. Stale/closed-role/intake-denied writes
  cannot fabricate a successful review; notes remain until explicit recovery or
  context change. Never store comments/private review content in browser storage
  or URLs. Use server-returned canonical languages, never a global Sheng default.

## Proof and handback

Four passes: executable baseline reproduction, implementation, domain/security
review, verify/polish. Add registered tests for every new bundle projection,
including moderator-only context/privacy sentinels and bounded evidence.

Real React DOM tests must render the actual screen and review hook together,
with mocked transport/provider hooks only. Do NOT mock the whole hook or claim
coverage from string scans. Include positive peer voting, escalation and all
four moderator resolutions, plus demo with URL/disconnected/guest/unqualified,
explicit canonical language selection and moderator-only context/controls.
Exercise A→B→A late vote/escalation/resolution, language changes, harmless
reorder, queue removal before acknowledgement, ID/version/round changes and
same-ID resume, duplicate clicks, exact retry after uncertain response, role
revocation, intake closure, comment/reason bounds, errors and fresh forms.

Run all unchanged backend/root/contribution/consent tests, new tests, full suite,
repository and explicit assigned-backend types, scoped lint/format, source
format check and a fresh demo production build. Build-child-only env:
NEXT_PUBLIC_APP_MODE=demo, SAMIATI_ENABLE_SOURCE_MAP_UPLOAD=false,
NEXT_TELEMETRY_DISABLED=1, SENTRY_AUTH_TOKEN empty. Capture prefixed exit,
duration/page count/logs; don't overwrite root *-current artifacts. No browser/
server/live auth/provider/network verification; don't read/print secrets.

Record exact APIs, cases, counts, context limits, partial queue semantics and
remaining owner correction/C04/media/live work. G1/G2 only with passing evidence;
G3 is Sol's. Do not open routes, change flags/hosted settings, add assignments
admin, train/release, deploy, delete, commit or push.
