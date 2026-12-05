# Changa intake and dataset release controls

`SAMIATI_ENABLE_CHANGA_INTAKE` and `SAMIATI_ENABLE_DATASET_RELEASE` are server-only Convex capabilities. Each operation is enabled only when its value is exactly `true`; missing values and every other spelling keep it disabled. These source controls do not prove deployed environment configuration.

## Operations controlled

With Changa intake disabled, creating a draft submission, starting a claimed task, submitting a draft, and attaching a submission asset fail before database, storage-metadata, or scheduling work. Existing submission reads remain available. Draft withdrawal and consent revocation remain available so contributors can stop participation while intake is closed.

With dataset release disabled, extracting dataset-release candidates, promoting a validated submission into a curated example, approving or exporting an example, and creating a dataset release fail before their data reads or writes. Moderator-only internal review through `listCuratedCandidates` remains available; it returns validated submissions for review and does not extract curated examples into a dataset release candidate listing. Existing curated-example retirement remains available, including the equivalent `approveCuratedExample` status transition to `retired`.

Enabling either capability does not bypass the existing authenticated-user, ownership, claim/task, consent-policy, task-answer, or moderator checks in its handler. Intake and dataset release are independently controlled.

## Remaining release requirements

- **R05 remains open:** this covers the Changa intake/release slice only. Other public social/feed surfaces, invite/admission policy, legacy contribution intake, export paths, and deployed configuration verification require their own controls and evidence.
- **R11 remains open:** withdrawal and consent revocation do not yet prove that every derived curated copy is made unexportable, that deletion/export lifecycle requirements are met, or that external copies are recalled. Keep dataset release disabled until the R11 rights and withdrawal path is repaired and verified.
- **R16 remains open:** rights-aware builders, split integrity, trainer/evaluator behavior, language evaluation, and a documented release decision are still required. Keep dataset release disabled until those release requirements are verified.

This change does not repair all release-count or consent-revocation defects and does not claim recall of external datasets or models. Keep `SAMIATI_ENABLE_DATASET_RELEASE` unset/false until R11 and R16 have evidence and the release decision is approved.

## Closed private-review text pilot

Set `SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY=true` on the Convex deployment before
opening intake for this pilot. This is a deployment-wide restriction: open
access and wildcard cohorts are rejected; only a named cohort should be
admitted. Use one Kiswahili campaign with five text tasks, one slot and one
accept vote each. Avoid templates with larger review targets. The contributor
and reviewer must be different accounts; grant the reviewer a Kiswahili-only
review role.

Before opening intake, publish the pilot policy with only `collection_storage`
required and private attribution. Leave audio, the worker and dataset release
off. This mode disables the older start-with-training and feedback-promotion
paths; the current task and correction flows project private review and reject
consent for training, research or public attribution. Verify a saved record has
only `collection_storage` and private attribution. Keep intake closed unless the
signed-in cohort, policy and settings are verified. To pause, turn off intake
first; keep the mode enabled and retain withdrawal access.

## First public text round

The exception to the closed-cohort rule is the explicit Kiswahili text round.
Keep private-review mode on. A deployment operator commissions the five
original prompts, dedicated collection-only policy and one named
language-scoped reviewer while intake is closed. Turn off the one-time
commissioning flag immediately. After verifying all rows and with audio,
dataset release and the processing worker off, enable the public-text-round
flag and the named open-access switch, then turn on intake last. New
contributors must sign in and are not automatically given review privileges.
Disable intake first to pause new submissions without disabling withdrawal.
