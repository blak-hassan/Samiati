# Changa release gates

This branch is review-only. Do not promote it, deploy its Convex schema, or open collection flags without the owner’s release decision. The independent Workshop Site is practice-only and sends nothing to Samiati. Do not treat its simulated positives or example progress values as measurement.

## One-minute Kikuyu pilot

1. Walk through 10–20 opt-in speakers on their phones, with at least two fluent reviewers. Use consent that accurately describes the actual purpose. The existing Kiswahili private-review round stays independent and cannot be used for training.
2. Start with greetings, market talk, and daily questions. Create short original source prompts, distinguish language and dialect, and have a fluent speaker validate prompt clarity before launch.
3. Test discovery-to-first-submit on a small Android screen and a slow connection. Record time-to-first-submit, completion, accepted/needs-fix rates, and reviewer turnaround. The existing Pilot results screen is deployment-wide; record the specific campaign’s totals separately.
4. Review meaning and naturalness independently; accept legitimate variants. Reward accepted work, not volume. Move the progress counter only after acceptance. Write the reason and one actionable revision when asking for a fix.
5. Suggested initial usability gates (targets, not verified ratings): at least 90% of observed users finish without help; median active task time under 60 seconds after sign-in; no lost drafts, accidental submissions, or misleading outcomes in the observed scenarios. Repeat the test after any fixes.

## Language launch

A request contributes private demand and optional volunteer interest. It does not enable intake, enroll the person into a team, or turn on Chat. The feature has its own flag `SAMIATI_ENABLE_CHANGA_LANGUAGE_REQUESTS` and defaults off. Review grouped requests with managers; score reviewer capacity, unfilled language gaps, and available licensed material.

Text: collect both ways, with domain and dialect coverage. Test held-out meaning, voice/register and usability before enabling.
Voice input: train/evaluate with consented audio and exact transcripts. Hold speakers and prompts out; test noise, device variety, dialect and actual provider.
Spoken replies: use separate explicitly authorised voice work, level/format consistency, listener review and rights. Test unsupported codes and require text-only behavior if there is no verified speaker. Do not treat permission for ASR as TTS permission or allow an English voice fallback to count as language readiness.

Keep license and consent provenance. Deduplicate and split by speaker/prompt before fine-tuning. Keep publication and training off unless the exact contributor opt-in, retained rights, withdrawal and source licensing have been reviewed. Never migrate the private-review collection into model training.
