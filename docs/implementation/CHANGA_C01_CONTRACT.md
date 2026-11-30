# Changa C01 shared policy contract

**Decision date:** 17 November 2026. Sol owns this interface and integration.
Implementation follows CHANGA_IMPLEMENTATION_PLAN.md. Account deletion and
deployment stay aside; no hosted flags, accounts or data are changed.

## Server policy

The internal text pilot requires ALL of:

- `SAMIATI_ENABLE_CHANGA_PILOT` exactly `true`.
- Valid bounded `SAMIATI_CHANGA_PILOT_SUBJECTS`: Clerk subject allowlist, maximum
  200 entries/30,000 raw characters, each1..128 ASCII letters/digits/underscore/
  hyphen. Commas/newlines separate trimmed entries. Deduplication is permitted;
  empty or invalid policy denies everyone. This is independent of AI admission.
- Valid bounded `SAMIATI_CHANGA_PILOT_LANGUAGES`: comma/newline list, maximum
  512 raw characters and three canonical unique languages. Current canonical
  Changa keys are `sheng`, `sw`, `en`; the only explicit alias is `sh`→`sheng`.
  Reject unknown values and duplicates after normalization. No case guessing,
  fuzzy matching or inference-readiness requirement. Configuration validation
  is not language-quality approval. The first fixture cohort uses one language.
- Authenticated identity matched to the stored account, non-guest status, subject
  in the pilot allowlist and optional exact `expectedClerkId` assertion.

New contribution writes ALSO require existing `changaIntake`; enabling the pilot
does not enable intake, workers, media, dataset releases or public frontend
routes. Global administrators/moderators do not bypass cohort/configuration.
Unconfigured/disabled policy denies before database/storage/scheduling work.
Errors never contain environment values, subject lists, document IDs or content.

Fixed pilot task types are `lexicon_entry`, `phrase_translation`,
`sentence_translation`. No environment value can admit audio/transcription/
cultural/dialect/validation tasks into this text contribution pilot.

Preserve `sheng` in existing Changa/UI/storage records. Normalize supported
boundary aliases explicitly before new writes. Existing language-role grants
must match the canonical language exactly; do not silently migrate data or
convert omitted/empty language grants into global authority.

## Shared helper interface

New internal-only module: `convex/lib/changaPilot.ts`. It creates no registered
public query/action and returns no policy/subject list to clients.

```ts
type ChangaPilotLanguage = 'sheng' | 'sw' | 'en';
type ChangaPilotTextTaskType = 'lexicon_entry' | 'phrase_translation' | 'sentence_translation';
type ChangaPilotPolicy = {
  subjects: ReadonlySet<string>;
  languages: ReadonlySet<ChangaPilotLanguage>;
};
type ChangaPilotAccount = Pick<Doc<'users'>, '_id' | 'clerkId' | 'isGuest' | 'role'>;
type ChangaPilotAccess = {
  account: ChangaPilotAccount;
  policy: ChangaPilotPolicy;
};
type ChangaPilotCtx = QueryCtx | MutationCtx;
```

Exports:

- `normalizeChangaPilotLanguage(unknown): ChangaPilotLanguage | null`.
- `isChangaPilotTextTaskType(unknown): value is ChangaPilotTextTaskType`.
- `parseChangaPilotPolicy(env = process.env): ChangaPilotPolicy | null`.
- `requireChangaPilotAccount(ctx, expectedClerkId?): Promise<ChangaPilotAccess>`:
  resolves current authenticated identity/account itself. Verify stored
  `clerkId === identity.subject`; never accept caller-supplied users or roles.
- `requireChangaPilotLanguage(access, languageCode): ChangaPilotLanguage`:
  normalize known alias and require configured language.
- `requireChangaPilotTask(access, languageCode, taskType): ChangaPilotLanguage`:
  language plus fixed text-type eligibility; return canonical language for writes.
- `requireChangaPilotReviewer(ctx, access, languageCode):
Promise<'peer' | 'expert' | 'moderator'>`.
- `requireChangaPilotManager(access): void`: persisted global admin/moderator only;
  callers still validate every affected language/type separately.

Every async helper has an explicit Promise return type. Access objects must
only come from server admission, never public arguments. Keep errors generic.
No blanket `any`, suppressed type errors or unbounded collection reads.

Reviewer permission: after cohort/language admission, persisted users.role
admin/moderator returns moderator. Otherwise query exact user/canonical-language
`changaRoleGrants.by_user_language`, take at most51, deny above50. Only active,
unexpired grants count: omitted expiry is allowed; finite expiry must be>now
(0, now, NaN and infinity are not valid unexpired grants). `language_moderator`
maps to moderator, `verified_expert` to expert, `community_reviewer` to peer;
choose strongest qualifying permission. Contributor/rank/proficiency fields,
client-editable moderatorStatus and omitted-language grants grant no review
authority. No broad global grant scan or client role inference.

## Operation matrix for later integration leaves

| Operation                                                      | Requirements / exception                                                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Browse/claim/start/save/submit/promote feedback                | Pilot admission + canonical configured language/text type; owner/task binding; intake on writes                |
| Review queue/bundle/vote/escalation/reviewer asset read        | Pilot admission + record language/type + reviewer permission + existing status/assignment/no-self checks       |
| Template/task/campaign/role producers and administrative reads | Pilot admission + explicit management authority + every affected language/type                                 |
| New consent recording                                          | Contribution admission and applicable current consent rules                                                    |
| Owner withdrawal/revocation                                    | Existing authenticated ownership; independent of pilot/intake/cohort/language/type                             |
| Owner claim release/skip                                       | Existing ownership; only genuine release transitions, never caller-chosen submitted status                     |
| Curated retirement, including approve-as-retired               | Existing trusted moderation; independent of pilot/intake/release/history language                              |
| Internal withdrawal cleanup                                    | Existing withdrawn-source checks; no user admission/config dependency                                          |
| Dataset/evaluation expansion                                   | Preserve independent datasetRelease and rights controls; pilot never enables it                                |
| Internal processing/seed/worker                                | Separate persisted-record/operator eligibility, not a user-context helper; remains deferred until its own leaf |

The shared helper does not by itself secure all these endpoints. Each integration
leaf must inventory every assigned registered export and preserve exceptions.
Do not claim C01 complete after only the foundation leaf.

## Confirmed producer/read surfaces to include

`feedback.promoteToChanga` directly creates a template/task/submission and runs
checks; it needs the intake/pilot/scope boundary. Subsequent leaves include
tasks/templates, submissions and consent recording, validation/role/admin,
campaigns/proposals/leaderboards, statistics, internal seed/processing and media
entry points. Review profile queries that return Changa snippets/timeline data;
previous public profile preferences/allowlists remain required. Keep owner
cleanup and both retirement entry points available while switches are off.

Frontend availability stays unchanged until a reviewed access projection and
connected account lifecycle exist. Do not reopen all deferred routes or confuse
the local preview with an admitted pilot.
