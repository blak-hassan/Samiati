# Changa pilot foundation and feedback intake closure

Luna implements; Sol reviews. Shared checkout; preserve all accepted/unrelated
uncommitted work. Do the work yourself without subagents.

Read CHANGA_C01_CONTRACT.md, CHANGA_IMPLEMENTATION_PLAN.md, AGENTS.md and this
leaf's canonical gate before editing. Follow the exact shared helper interface.

## Owned files

- NEW convex/lib/changaPilot.ts: complete pure policy/admission/scope/role helpers.
- convex/feedback.ts: only promoteToChanga intake/pilot/derived-scope guards and
  the explicit supported language normalization. Keep normal feedback APIs intact.
- NEW tests/changa-pilot-policy.test.ts and
  tests/changa-feedback-admission.test.ts.
- NEW docs/implementation/CHANGA_PILOT_ACCESS.md (operator contract, no values),
  CHANGA_PILOT_FOUNDATION_REPORT.md and this leaf's named evidence files.
- docs/implementation/gates/changa-pilot-foundation.md G1/G2 only; Sol owns G3.

No schema/generated files, dependencies, capability map, betaScope/route/client
code, other Changa handlers, shared fixtures, root PLAN/runbook/checkpoint or
other gates. Report required scope conflicts; do not silently expand ownership.

## Feedback producer integration

1. requireCapability('changaIntake') at handler entry, before context access.
2. requireChangaPilotAccount(ctx) before feedback or other application reads.
3. Preserve actual feedback ownership/type/correction/context checks.
4. Derive language and task type from stored feedback and existing classifier;
   apply requireChangaPilotTask before consent-policy/rate/history/template reads
   or any writes. Missing/unknown feedback language must deny; do not silently
   authorize the old English fallback or a truncated unknown value. Supported
   alias sh becomes stored canonical sheng; no other language mapping is assumed.
5. Preserve consent, current policy, velocity, processing and original response
   behavior for the admitted valid case. No new automatic publication, training,
   external inference or bypass of existing processing controls.

Policy-helper readiness is not complete Changa admission. Other producers,
readers and lifecycle paths remain for explicit later leaves. Document limits.

## Required tests and checks

Reproduce disabled feedback intake before the fix. Cover exact flags; valid,
empty/malformed/oversized policies; bad subjects/languages; known sh alias;
anonymous/guest/noncohort accounts and noncohort admins; stored identity mismatch;
expected subject mismatch; text types only; no AI-capability coupling.

Reviewer/manager tests must cover exact-language active grants, revoked/expired
grants, expiry0/now/nonfinite, omitted language, low ranks, expert vs moderator,
global moderators only after cohort admission, and bounded role-history overflow.
Assert no unnecessary grant reads on earlier denials.

Feedback registered-handler/emulator tests must cover disabled-policy/intake
before downstream work; wrong owner/language/type rejection without writes;
admitted valid promotion; alias normalization; consent/version/velocity errors;
and preserved normal feedback behavior. Use fake identities and mocked processing
only where necessary; do not mock away the new admission boundary. Registered
API tests should pass valid schema arguments and realistic indexed auth lookup.

Run focused old/new feedback/Changa/privacy regressions, changed-file lint and
strict isolated backend types, frontend types and full npm test. Use prefixed
evidence, never overwrite root *-current artifacts. No dependency install is
needed. Keep source edits narrow and avoid unrelated backend formatting churn.

Work four passes, record exact test/check counts and limitations. G1/G2 close
only with proof; G3 stays for Sol. No live auth/provider/app requests, browser,
server, account/data operation, deployment, flag setting, deletion, commit or
push. No secret reads/prints. Dataset/voice/workers and existing UI guards stay
unchanged; these tests must not use a real policy/cohort or user content.
