# Changa correction backend (C02C)

Historical candidate report. Sol's subsequent corrections and current acceptance
are in [CHANGA_CORRECTION_BACKEND_ROOT_REVIEW.md](CHANGA_CORRECTION_BACKEND_ROOT_REVIEW.md).
That review supersedes this candidate's legacy-feedback, source-policy,
multi-version cleanup, callback, test-count and pending-G3 statements below.
The implementation does not activate UI routes, perform account erasure or
define a retention policy.

## APIs and owner DTO

All four registered functions require `expectedClerkId` as a subject assertion. Writes use the authenticated Changa pilot account and intake capability; read and lineage withdrawal resolve the authenticated, non-guest owner directly so recovery and safety withdrawal remain available when intake/cohort controls are closed. No caller-selected owner ID is accepted.

- `getMyCorrection({ submissionId, expectedClerkId })` returns an allowlisted object:

  ```ts
  {
    sourceSubmissionId: Id<'changaSubmissions'>;
    currentSubmissionId: Id<'changaSubmissions'>;
    rootSubmissionId: Id<'changaSubmissions'>;
    task: { taskId: Id<'changaTasks'>; taskType: string; languageCode: string; sourceText?: string };
    source: { revision: number; reviewRound: number; status: string; targetText?: string;
      contextNote?: string; gloss?: string; partOfSpeech?: string };
    draft: null | { draftVersion: number; targetText: string; contextNote?: string;
      gloss?: string; partOfSpeech?: string; updatedAt: number; submittedSuccessorId?: Id<'changaSubmissions'> };
    needsFixExplanation: { decisionReasons: string[]; voteComments: string[];
      automatedPeerNeedsFixMayHaveNoDecisionReason: boolean };
  }
  ```

  It follows an owned predecessor to the verified current leaf. Review evidence is limited to the current revision/round; omitted legacy revision/round fields are treated as zero. Vote and decision queries use 201-row sentinels and fail closed above 200 rather than silently truncating. Reviewer identities, raw records, consent grants, processing bodies and fabricated feedback are omitted.
- `saveCorrectionDraft({ parentSubmissionId, expectedClerkId, expectedRevision, expectedReviewRound, expectedDraftVersion, requestKey, targetText, contextNote?, gloss?, partOfSpeech? })` returns `{ draftVersion, updatedAt }`. The parent must still be the owned canonical `needs_fix` leaf, source revision/round must match, the submitted claim link must be unique and reciprocal, and exactly one current unrevoked collection grant must exist. Draft CAS starts at zero. Save creates no source, grant, run, claim, or slot.
- `submitCorrection({ parentSubmissionId, expectedClerkId, expectedRevision, expectedReviewRound, expectedDraftVersion, requestKey, consent, consentPolicyVersion })` returns `{ submissionId }`. It consumes the exact saved snapshot and requires explicit current-policy consent. `collection_storage` is always required; training/research are included only when consent is explicitly selected or current policy/template scopes require them.
- `withdrawMyContribution({ submissionId, expectedClerkId })` returns the verified current lineage submission ID and withdraws each version through the existing rights cleanup helper. It is owner safety work and remains available with intake, pilot, and cohort controls off.

## Bounds and behavior

- Correction lineage: at most 50 submitted corrections (51 source rows including the root). Every link checks owner, task, root, depth, reciprocal predecessor/successor and the root current pointer. Predecessor and operation-key queries use two-row ambiguity sentinels. Oversize, malformed, looped, branched or stale lineages reject.
- Draft text lengths reuse the accepted validator: target 5,000 characters, context 1,000, gloss 500, part of speech 50. CAS versions are nonnegative safe integers. Request keys are 1–100 printable ASCII characters.
- Existing task-claim lookup reads at most 101 rows and rejects above 100; it requires the one existing submitted claim and transfers its pointer. Task status/capacity and intake-window checks are intentionally skipped for repair, while current pilot admission, text-task/language scope, active compatible template, consent requirements, and allocation history remain enforced.
- Corrections share the existing 50 submissions/hour and 300/day indexed budgets, counting withdrawn historical versions. Each read uses limit + 1 sentinels and rejects at the limit.
- Review evidence permits at most 200 current-round votes and 200 decisions. Consent policy selection rejects more than 50 active policy rows using the existing bounded policy helper.
- Consent grants and derived-copy memberships clean up in batches of 50, with scheduled continuation. Source status and `withdrawnAt` close eligibility synchronously. The cleanup regression covers 52 copies and 103 memberships; `withdrawnAt: 0` remains a valid preserved timestamp.
- Each correction creates a new submission ID, starts round zero, increments its predecessor revision, and transfers the same submitted claim. The predecessor is withdrawn and its text, votes, decisions, grants and processing records remain bound to the old ID. The successor receives a fresh grant and its own deterministic processing evidence. Duplicate detection excludes drafts and withdrawn sources. Late processing callbacks cannot change withdrawn sources.
- Correction drafts and operation receipts are separate from reviewable submissions. Operation receipts bind actor, parent, scope, key and exact payload; two-row indexed lookups fail closed on ambiguity. Receipt rows intentionally remain because no account retention policy or erasure authorization exists.

## Four implementation passes

1. **Implementation:** added the registered owner APIs, private draft and operation tables, immutable successor lineage, shared withdrawal helper, and withdrawn-source processing guards.
2. **Domain review:** checked ownership against the authenticated user, fresh consent against current supported policy/template scopes, claim reciprocity, preserved predecessor evidence and unchanged allocation. The root acceptance test proves repair works on a closed, full task with one unchanged claim.
3. **Defect hunt:** found and fixed older operation-key reuse, missing save-time claim validation, omitted legacy review evidence, stale processing completion, and zero-valued withdrawal timestamps. Added concurrent submit/withdraw, oversized lineage, guest, policy-scope, stale revision/round, operation binding and >50 cleanup regressions.
4. **Verification and polish:** ran the focused Changa and correction suites, full Vitest suite, repository TypeScript, strict assigned-backend TypeScript, scoped ESLint, Prettier checks and `git diff --check`.

## Verification evidence

- `npx vitest run tests/changa` — 21 files, 280 tests passed.
- `npx vitest run` — 85 files, 1,157 tests passed.
- `npx tsc --noEmit --pretty false` — passed (repository TypeScript configuration is strict; Convex is excluded by its config).
- `npx tsc --strict --noEmit --skipLibCheck --target ES2022 --module ESNext --moduleResolution bundler convex/changa/corrections.ts convex/changa/consent.ts convex/changa/submissions.ts convex/changa/processing.ts` — passed.
- `npx eslint convex/changa/corrections.ts convex/changa/consent.ts convex/changa/submissions.ts convex/changa/processing.ts convex/schema.ts tests/changa-correction-root.test.ts` — passed.
- Prettier checks passed for `corrections.ts`, `submissions.ts` and both correction tests with the repository default; `consent.ts`, `processing.ts` and `schema.ts` passed with `--tab-width 4 --single-quote false`, matching their existing four-space/double-quote style.
- `git diff --check` on the owned backend, test, inventory, report and gate files — passed.
- `convex/schema.ts` now defines 59 tables, including `changaCorrectionDrafts` and `changaCorrectionOperations`. New predecessor and owner/parent/key indexes are documented by schema; generated files were not edited.

## Limits

This backend does not erase account data or private operation receipts, choose a retention duration, recall copies already delivered outside the database, or claim model unlearning. No frontend correction flow or route is included. G3 is pending independent Sol acceptance.
