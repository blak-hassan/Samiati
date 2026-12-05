import {
  assertPrivateReviewConsent,
  isPilotConsentScope,
  isPrivateReviewOnly,
} from './privateReviewMode';
import { action, internalMutation, mutation, query } from '../_generated/server';
import { internal } from '../_generated/api';
import { makeFunctionReference } from 'convex/server';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { v, type Infer } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import { insertConsentRecord, withdrawOwnedSubmission } from './consent';
import {
  DAY_WINDOW_MS,
  MAX_SUBMISSIONS_PER_DAY,
  MAX_SUBMISSIONS_PER_HOUR,
  VELOCITY_WINDOW_MS,
} from './constants';
import { enqueueSubmissionProcessing, runSubmissionChecks } from './processing';
import {
  assertFiniteVersion,
  assertRecordingTaskContract,
  assertRequestKey,
  assertTextLengths,
  isWithdrawn,
  isTextOnlyTaskTemplate,
} from './taskLifecycle';
import { isCapabilityEnabled, requireCapability } from '../lib/capabilities';
import {
  normalizeChangaPilotLanguage,
  isChangaPilotSubjectAdmitted,
  isChangaPilotTextTaskType,
  parseChangaPilotPolicy,
  requireChangaPilotAccount,
  requireChangaPilotTask,
} from '../lib/changaPilot';
import { FALLBACK_CONSENT_POLICY_VERSION } from './constants';
import { getCurrentConsentPolicy } from './submissions';
import { currentRevision, currentRound } from './reviewPolicy';
import { AI_CORRECTION_DOMAIN } from '../feedbackConstants';
import {
  attachPrivateRecording,
  privateRecordingValidator,
  requirePrivateRecordingConsent,
  withPrivateRecording,
  type PrivateRecording,
} from './privateRecordings';

const correctionTextArgs = {
  targetText: v.string(),
  contextNote: v.optional(v.string()),
  gloss: v.optional(v.string()),
  partOfSpeech: v.optional(v.string()),
};
const consentValidator = v.object({
  isGranted: v.boolean(),
  allowTraining: v.boolean(),
  allowResearch: v.boolean(),
  allowPublicAttribution: v.boolean(),
  grantedAt: v.number(),
});
const supportedScopes = new Set(['collection_storage', 'training', 'research']);
const cleanupLineageRef = makeFunctionReference<
  'mutation',
  {
    ownerId: Id<'users'>;
    submissionIds: Id<'changaSubmissions'>[];
    index: number;
  }
>('changa/corrections:cleanupLineageWithdrawal');
type Chain = {
  rows: Doc<'changaSubmissions'>[];
  root: Doc<'changaSubmissions'>;
  current: Doc<'changaSubmissions'>;
};
type CorrectionCtx = QueryCtx | MutationCtx;

class SourceGrantUnavailable extends Error {}
class SubmittedClaimUnavailable extends Error {}

const revisionOf = currentRevision;
const roundOf = currentRound;

function requireCorrectionTask(task: Doc<'changaTasks'>): void {
  assertRecordingTaskContract(task);
  if (
    task.domain === AI_CORRECTION_DOMAIN ||
    task.promptAudioAssetId ||
    task.promptFields?.some((field) => field.inputType === 'audio')
  )
    throw new Error('Task is outside the contributor text correction scope');
}

async function requireSourceGrant(ctx: CorrectionCtx, parent: Doc<'changaSubmissions'>) {
  const grants = await ctx.db
    .query('changaConsentRecords')
    .withIndex('by_user_submission', (q) =>
      q.eq('userId', parent.userId!).eq('submissionId', parent._id)
    )
    .take(2);
  if (
    !parent.userId ||
    !parent.consent.isGranted ||
    !parent.consentPolicyVersion ||
    grants.length !== 1 ||
    grants[0].revokedAt !== undefined ||
    !grants[0].scopes.includes('collection_storage') ||
    grants[0].policyVersion !== parent.consentPolicyVersion
  )
    throw new SourceGrantUnavailable('A valid unrevoked source collection grant is required');
}

async function requireSubmittedClaim(
  ctx: CorrectionCtx,
  parent: Doc<'changaSubmissions'>,
  userId: Id<'users'>,
  task: Doc<'changaTasks'>
) {
  const claims = await ctx.db
    .query('changaTaskClaims')
    .withIndex('by_user_task', (q) => q.eq('userId', userId).eq('taskId', task._id))
    .take(101);
  const linked = claims.filter((claim) => claim.submissionId === parent._id);
  if (claims.length > 100 || linked.length !== 1)
    throw new SubmittedClaimUnavailable('Submitted claim link is missing or ambiguous');
  const claim = linked[0];
  if (
    claim.status !== 'submitted' ||
    claim._id !== parent.taskClaimId ||
    claim.taskId !== parent.taskId
  )
    throw new SubmittedClaimUnavailable('Submitted claim link is stale');
  return claim;
}

type CorrectionBlockReason =
  | 'intake_closed'
  | 'pilot_unavailable'
  | 'source_unavailable'
  | 'scope_unavailable'
  | 'grant_unavailable'
  | 'claim_unavailable'
  | 'policy_unavailable';

const projectedScopes = ['collection_storage', 'training', 'research'] as const;

function isSupportedScope(value: unknown): value is (typeof projectedScopes)[number] {
  return typeof value === 'string' && supportedScopes.has(value);
}

function validPolicyText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength;
}

async function currentCorrectionPolicy(ctx: QueryCtx) {
  const active = await ctx.db
    .query('changaConsentPolicies')
    .withIndex('by_isActive', (q) => q.eq('isActive', true))
    .take(51);
  if (active.length > 50 || active.some((policy) => !Number.isFinite(policy.effectiveAt)))
    return { unavailable: true as const };
  const policy = active.reduce<(typeof active)[number] | null>(
    (latest, candidate) =>
      !latest || candidate.effectiveAt > latest.effectiveAt ? candidate : latest,
    null
  );
  if (!policy) return null;
  if (
    !policy.policyVersion ||
    policy.policyVersion.length > 100 ||
    !validPolicyText(policy.summaryText, 4000) ||
    !validPolicyText(policy.fullText, 20000) ||
    !Array.isArray(policy.requiredScopes) ||
    policy.requiredScopes.some((scope) => !isSupportedScope(scope))
  )
    return { unavailable: true as const };
  return { policy };
}

function correctionPolicyProjection(
  policyState: Awaited<ReturnType<typeof currentCorrectionPolicy>>,
  templateScopes: readonly string[]
) {
  if (templateScopes.some((scope) => !isSupportedScope(scope))) return null;
  const policy = policyState && 'policy' in policyState ? policyState.policy : null;
  const required = new Set<string>([
    ...(policy?.requiredScopes ?? ['collection_storage']),
    ...templateScopes,
    'collection_storage',
  ]);
  if ([...required].some((scope) => !isPilotConsentScope(scope))) return null;
  const requiredScopes = projectedScopes.filter((scope) => required.has(scope));
  return {
    policyVersion: policy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION,
    requiredScopes,
    ...(isPrivateReviewOnly() ? { privateReviewOnly: true as const } : {}),
    ...(policy ? { summaryText: policy.summaryText, fullText: policy.fullText } : {}),
  };
}

function blocked(currentSubmissionId: Id<'changaSubmissions'>, reason: CorrectionBlockReason) {
  return { status: 'blocked' as const, currentSubmissionId, reason };
}

async function boundedChain(
  ctx: CorrectionCtx,
  start: Doc<'changaSubmissions'>,
  ownerId: Id<'users'>
): Promise<Chain> {
  if (start.userId !== ownerId) throw new Error('Unauthorized');
  let root = start;
  const seen = new Set<string>();
  while (root.correctionPredecessorId) {
    if (seen.has(String(root._id)) || seen.size >= 50)
      throw new Error('Correction lineage is malformed or exceeds 50 corrections');
    seen.add(String(root._id));
    const parent = await ctx.db.get(root.correctionPredecessorId);
    if (
      !parent ||
      parent.userId !== ownerId ||
      parent.taskId !== root.taskId ||
      parent.correctionSuccessorId !== root._id
    )
      throw new Error('Correction lineage is malformed');
    root = parent;
  }
  if (root.correctionDepth !== undefined && root.correctionDepth !== 0)
    throw new Error('Correction lineage root is invalid');
  const rootId = root.correctionRootId ?? root._id;
  if (rootId !== root._id) throw new Error('Correction lineage root pointer is stale');
  seen.clear();
  seen.add(String(root._id));
  revisionOf(root);
  roundOf(root);
  const rows = [root];
  let current = root;
  for (let depth = 1; current.correctionSuccessorId; depth++) {
    if (depth > 50) throw new Error('Correction lineage exceeds 50 corrections or contains a loop');
    const children = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_correction_predecessor', (q) => q.eq('correctionPredecessorId', current._id))
      .take(2);
    if (
      children.length > 1 ||
      (children.length === 1 && children[0]._id !== current.correctionSuccessorId)
    )
      throw new Error('Correction lineage branches or has a stale successor');
    const next = await ctx.db.get(current.correctionSuccessorId);
    if (
      !next ||
      children.length !== 1 ||
      next.userId !== ownerId ||
      next.taskId !== root.taskId ||
      next.correctionPredecessorId !== current._id ||
      next.correctionRootId !== root._id ||
      next.correctionDepth !== depth ||
      revisionOf(next) !== revisionOf(current) + 1
    )
      throw new Error('Correction lineage is malformed');
    if (seen.has(String(next._id))) throw new Error('Correction lineage contains a loop');
    seen.add(String(next._id));
    roundOf(next);
    rows.push(next);
    current = next;
  }
  const tailChildren = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_correction_predecessor', (q) => q.eq('correctionPredecessorId', current._id))
    .take(2);
  if (
    tailChildren.length > 1 ||
    (tailChildren.length === 1 && tailChildren[0]._id !== current.correctionSuccessorId)
  )
    throw new Error('Correction lineage branches or has a stale successor');
  if (
    (rows.length > 1 && root.correctionCurrentId !== current._id) ||
    (root.correctionCurrentId !== undefined && root.correctionCurrentId !== current._id)
  )
    throw new Error('Correction lineage current pointer is stale');
  return { rows, root, current };
}

async function owner(ctx: CorrectionCtx, expectedClerkId: string) {
  if (!expectedClerkId) throw new Error('Expected account subject is required');
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || identity.subject !== expectedClerkId) throw new Error('Unauthorized');
  const rows = await ctx.db
    .query('users')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
    .take(2);
  if (rows.length !== 1 || rows[0].isGuest) throw new Error('Unauthorized');
  return rows[0];
}

async function taskConsent(
  ctx: MutationCtx,
  task: Doc<'changaTasks'>,
  consent: Doc<'changaSubmissions'>['consent'] | null,
  policyVersion: string
) {
  const activePolicy = await getCurrentConsentPolicy(ctx.db);
  const activeVersion = activePolicy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION;
  if (policyVersion !== activeVersion)
    throw new Error('This task needs the latest consent policy. Please refresh and try again.');
  if (!consent?.isGranted) throw new Error('Fresh explicit collection consent is required');
  assertPrivateReviewConsent(consent);
  const template = task.templateId ? await ctx.db.get(task.templateId) : null;
  if (
    task.templateId &&
    (!template ||
      !template.isActive ||
      template.taskType !== task.taskType ||
      !isTextOnlyTaskTemplate(template) ||
      (task.templateVersion !== undefined && template.templateVersion !== task.templateVersion))
  )
    throw new Error('Task template is no longer supported');
  const required = new Set<string>([
    ...(activePolicy?.requiredScopes ?? ['collection_storage']),
    ...(template?.requiredConsentScopes ?? []),
  ]);
  if ([...required].some((scope) => !isPilotConsentScope(scope)))
    throw new Error('This task requires unsupported consent scopes');
  const scopes = [
    'collection_storage',
    ...(consent.allowTraining ? ['training'] : []),
    ...(consent.allowResearch ? ['research'] : []),
  ];
  if ([...required].some((scope) => !scopes.includes(scope)))
    throw new Error('Consent is missing a required scope for this task');
  return { activeVersion, scopes: scopes as Array<'collection_storage' | 'training' | 'research'> };
}

export const getMyCorrection = query({
  args: { submissionId: v.id('changaSubmissions'), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await owner(ctx, args.expectedClerkId);
    const source = await ctx.db.get(args.submissionId);
    if (!source || source.userId !== user._id) throw new Error('Submission not found');
    const chain = await boundedChain(ctx, source, user._id);
    const current = chain.current;
    const task = await ctx.db.get(current.taskId);
    if (!task) throw new Error('Task not found');
    const draftRows = await ctx.db
      .query('changaCorrectionDrafts')
      .withIndex('by_owner_parent', (q) =>
        q.eq('ownerId', user._id).eq('parentSubmissionId', current._id)
      )
      .take(2);
    if (draftRows.length > 1) throw new Error('Correction draft is ambiguous');
    const revision = revisionOf(current);
    const round = roundOf(current);
    const [votes, decisions] = await Promise.all([
      ctx.db
        .query('changaValidationVotes')
        .withIndex('by_submission_revision_round', (q) =>
          q.eq('submissionId', current._id).eq('sourceRevision', revision).eq('reviewRound', round)
        )
        .take(201),
      ctx.db
        .query('changaDecisions')
        .withIndex('by_submission_revision_round', (q) =>
          q.eq('submissionId', current._id).eq('sourceRevision', revision).eq('reviewRound', round)
        )
        .take(201),
    ]);
    if (votes.length > 200 || decisions.length > 200)
      throw new Error('Current review evidence exceeds the supported limit');
    if (
      votes.some(
        (row) => (row.comment?.length ?? 0) > 1000 || (row.suggestedFix?.length ?? 0) > 1000
      ) ||
      decisions.some((row) => (row.reason?.length ?? 0) > 1000)
    )
      throw new Error('Current review explanation exceeds the supported text limit');
    return {
      sourceSubmissionId: source._id,
      currentSubmissionId: current._id,
      rootSubmissionId: chain.root._id,
      task: {
        taskId: task._id,
        taskType: task.taskType,
        languageCode: task.languageCode,
        ...(current.recordingMode ? { recordingMode: current.recordingMode } : {}),
        sourceText: current.sourceText,
      },
      source: {
        revision,
        reviewRound: round,
        status: current.status,
        targetText: current.targetText,
        contextNote: current.contextNote,
        gloss: current.gloss,
        partOfSpeech: current.partOfSpeech,
      },
      draft: draftRows[0]
        ? {
            draftVersion: draftRows[0].draftVersion,
            sourceRevision: draftRows[0].sourceRevision,
            sourceReviewRound: draftRows[0].sourceReviewRound,
            targetText: draftRows[0].targetText,
            contextNote: draftRows[0].contextNote,
            gloss: draftRows[0].gloss,
            partOfSpeech: draftRows[0].partOfSpeech,
            updatedAt: draftRows[0].updatedAt,
            submittedSuccessorId: draftRows[0].submittedSuccessorId,
          }
        : null,
      needsFixExplanation: {
        decisionReasons: decisions
          .filter(
            (row) =>
              row.sourceRevision === revision &&
              row.reviewRound === round &&
              (row.decision === 'needs_fix' || row.resolution === 'needs_fix')
          )
          .flatMap((row) => (row.reason ? [row.reason] : [])),
        voteComments: votes
          .filter(
            (row) =>
              row.sourceRevision === revision &&
              row.reviewRound === round &&
              row.vote === 'minor_fix'
          )
          .flatMap((row) => (row.comment ? [row.comment] : [])),
        issueCodes: Array.from(
          new Set(
            votes
              .filter(
                (row) =>
                  row.sourceRevision === revision &&
                  row.reviewRound === round &&
                  row.vote === 'minor_fix'
              )
              .flatMap((row) => row.issueCodes ?? [])
          )
        ),
        suggestedFixes: votes
          .filter(
            (row) =>
              row.sourceRevision === revision &&
              row.reviewRound === round &&
              row.vote === 'minor_fix'
          )
          .flatMap((row) => (row.suggestedFix ? [row.suggestedFix] : [])),
        automatedPeerNeedsFixMayHaveNoDecisionReason:
          !decisions.some(
            (row) =>
              row.sourceRevision === revision &&
              row.reviewRound === round &&
              (row.decision === 'needs_fix' || row.resolution === 'needs_fix')
          ) &&
          votes.some(
            (row) =>
              row.sourceRevision === revision &&
              row.reviewRound === round &&
              row.vote === 'minor_fix'
          ),
      },
    };
  },
});

export const getCorrectionWriteContext = query({
  args: { submissionId: v.id('changaSubmissions'), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    // Owner resolution and lineage validation precede every controlled denial.
    const user = await owner(ctx, args.expectedClerkId);
    const source = await ctx.db.get(args.submissionId);
    if (!source || source.userId !== user._id) throw new Error('Submission not found');
    const chain = await boundedChain(ctx, source, user._id);
    const current = chain.current;
    if (isWithdrawn(current) || current.status !== 'needs_fix')
      return blocked(current._id, 'source_unavailable');
    if (chain.rows.length - 1 >= 50) return blocked(current._id, 'source_unavailable');

    if (process.env.SAMIATI_ENABLE_CHANGA_INTAKE !== 'true')
      return blocked(current._id, 'intake_closed');

    const pilot = parseChangaPilotPolicy();
    const language = normalizeChangaPilotLanguage(current.languageCode);
    if (
      !pilot ||
      !user.clerkId ||
      !isChangaPilotSubjectAdmitted(pilot, user.clerkId) ||
      !language ||
      !pilot.languages.has(language)
    )
      return blocked(current._id, 'pilot_unavailable');

    const task = await ctx.db.get(current.taskId);
    if (
      !task ||
      task.taskType !== current.submissionType ||
      task.recordingMode !== current.recordingMode ||
      task.languageCode !== current.languageCode ||
      task.languageCode !== language ||
      task.domain === AI_CORRECTION_DOMAIN ||
      task.promptAudioAssetId ||
      task.promptFields?.some((field) => field.inputType === 'audio') ||
      !(
        isChangaPilotTextTaskType(current.submissionType) ||
        (current.recordingMode && isCapabilityEnabled('changaAudio'))
      )
    )
      return blocked(current._id, 'scope_unavailable');
    try {
      requireCorrectionTask(task);
    } catch {
      return blocked(current._id, 'scope_unavailable');
    }

    let templateScopes: readonly string[] = [];
    if (task.templateId) {
      const template = await ctx.db.get(task.templateId);
      if (
        !template ||
        !template.isActive ||
        template.taskType !== task.taskType ||
        !isTextOnlyTaskTemplate(template) ||
        (task.templateVersion !== undefined && template.templateVersion !== task.templateVersion)
      )
        return blocked(current._id, 'scope_unavailable');
      templateScopes = template.requiredConsentScopes ?? [];
    }

    const policyState = await currentCorrectionPolicy(ctx);
    if (policyState && 'unavailable' in policyState)
      return blocked(current._id, 'policy_unavailable');
    const policy = correctionPolicyProjection(policyState, templateScopes);
    if (
      !policy ||
      (current.recordingMode &&
        policy.requiredScopes.some((scope) => scope !== 'collection_storage'))
    )
      return blocked(current._id, 'policy_unavailable');

    // Revision/round validation mirrors the accepted source validators, including
    // legacy defaults, without accepting malformed stored values.
    let revision: number;
    let reviewRound: number;
    try {
      revision = revisionOf(current);
      reviewRound = roundOf(current);
    } catch {
      return blocked(current._id, 'source_unavailable');
    }
    if (
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      !Number.isSafeInteger(reviewRound) ||
      reviewRound < 0
    )
      return blocked(current._id, 'source_unavailable');

    try {
      await requireSourceGrant(ctx, current);
    } catch (error) {
      if (error instanceof SourceGrantUnavailable) return blocked(current._id, 'grant_unavailable');
      throw error;
    }
    try {
      await requireSubmittedClaim(ctx, current, user._id, task);
    } catch (error) {
      if (error instanceof SubmittedClaimUnavailable)
        return blocked(current._id, 'claim_unavailable');
      throw error;
    }
    return {
      status: 'ready' as const,
      currentSubmissionId: current._id,
      taskId: task._id,
      revision,
      reviewRound,
      policy,
    };
  },
});

export const saveCorrectionDraft = mutation({
  args: {
    parentSubmissionId: v.id('changaSubmissions'),
    expectedClerkId: v.string(),
    expectedRevision: v.number(),
    expectedReviewRound: v.number(),
    expectedDraftVersion: v.number(),
    requestKey: v.string(),
    ...correctionTextArgs,
  },
  handler: async (ctx, args) => {
    requireCapability('changaIntake');
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    const user = access.account;
    assertFiniteVersion(args.expectedRevision);
    assertFiniteVersion(args.expectedReviewRound);
    assertFiniteVersion(args.expectedDraftVersion);
    assertRequestKey(args.requestKey);
    assertTextLengths(args);
    const operationBinding = JSON.stringify([
      'save',
      user._id,
      args.parentSubmissionId,
      args.expectedRevision,
      args.expectedReviewRound,
      args.expectedDraftVersion,
      args.targetText,
      args.contextNote,
      args.gloss,
      args.partOfSpeech,
    ]);
    const priorOperations = await ctx.db
      .query('changaCorrectionOperations')
      .withIndex('by_owner_key', (q) => q.eq('ownerId', user._id).eq('requestKey', args.requestKey))
      .take(2);
    if (priorOperations.length > 1) throw new Error('Correction operation key is ambiguous');
    if (priorOperations[0]) {
      const prior = priorOperations[0];
      if (
        prior.operation !== 'save' ||
        prior.parentSubmissionId !== args.parentSubmissionId ||
        prior.binding !== operationBinding ||
        prior.draftVersion === undefined
      )
        throw new Error('Save request key was reused with different scope or content');
      return { draftVersion: prior.draftVersion, updatedAt: prior.updatedAt };
    }
    const parent = await ctx.db.get(args.parentSubmissionId);
    if (!parent || parent.userId !== user._id) throw new Error('Unauthorized');
    const chain = await boundedChain(ctx, parent, user._id);
    if (chain.current._id !== parent._id || isWithdrawn(parent) || parent.status !== 'needs_fix')
      throw new Error('Only the current needs-fix submission can be corrected');
    if (
      revisionOf(parent) !== args.expectedRevision ||
      roundOf(parent) !== args.expectedReviewRound
    )
      throw new Error('Correction source revision or review round is stale');
    const task = await ctx.db.get(parent.taskId);
    if (
      !task ||
      requireChangaPilotTask(access, task.languageCode, task.taskType) !== task.languageCode ||
      parent.submissionType !== task.taskType ||
      parent.languageCode !== task.languageCode
    )
      throw new Error('Task scope is unavailable');
    requireCorrectionTask(task);
    await requireSubmittedClaim(ctx, parent, user._id, task);
    if (task.templateId) {
      const template = await ctx.db.get(task.templateId);
      if (
        !template ||
        !template.isActive ||
        template.taskType !== task.taskType ||
        !isTextOnlyTaskTemplate(template) ||
        (task.templateVersion !== undefined && template.templateVersion !== task.templateVersion)
      )
        throw new Error('Task template is no longer supported');
      if ((template.requiredConsentScopes ?? []).some((scope) => !supportedScopes.has(scope)))
        throw new Error('Task requires unsupported consent scopes');
    }
    const currentPolicy = await getCurrentConsentPolicy(ctx.db);
    if (
      (currentPolicy?.requiredScopes ?? ['collection_storage']).some(
        (scope) => !supportedScopes.has(scope)
      )
    )
      throw new Error('Current consent policy requires unsupported scopes');
    await requireSourceGrant(ctx, parent);
    const matches = await ctx.db
      .query('changaCorrectionDrafts')
      .withIndex('by_owner_parent', (q) =>
        q.eq('ownerId', user._id).eq('parentSubmissionId', parent._id)
      )
      .take(2);
    if (matches.length > 1) throw new Error('Correction draft is ambiguous');
    const existing = matches[0];
    if (existing && existing.lastSaveRequestKey === args.requestKey) {
      if (
        existing.sourceRevision !== args.expectedRevision ||
        existing.sourceReviewRound !== args.expectedReviewRound ||
        existing.targetText !== args.targetText ||
        existing.contextNote !== args.contextNote ||
        existing.gloss !== args.gloss ||
        existing.partOfSpeech !== args.partOfSpeech
      )
        throw new Error('Save request key was reused with different content');
      return { draftVersion: existing.draftVersion, updatedAt: existing.updatedAt };
    }
    if ((existing?.draftVersion ?? 0) !== args.expectedDraftVersion)
      throw new Error('Correction draft version conflict');
    const now = Date.now();
    const draftVersion = args.expectedDraftVersion + 1;
    const fields = {
      sourceRevision: args.expectedRevision,
      sourceReviewRound: args.expectedReviewRound,
      draftVersion,
      lastSaveRequestKey: args.requestKey,
      targetText: args.targetText,
      contextNote: args.contextNote,
      gloss: args.gloss,
      partOfSpeech: args.partOfSpeech,
      updatedAt: now,
    };
    if (existing) await ctx.db.patch(existing._id, fields);
    else
      await ctx.db.insert('changaCorrectionDrafts', {
        ownerId: user._id,
        parentSubmissionId: parent._id,
        ...fields,
      });
    await ctx.db.insert('changaCorrectionOperations', {
      ownerId: user._id,
      parentSubmissionId: parent._id,
      operation: 'save',
      requestKey: args.requestKey,
      binding: operationBinding,
      draftVersion,
      updatedAt: now,
      createdAt: now,
    });
    return { draftVersion, updatedAt: now };
  },
});

const correctionSubmitArgs = {
  parentSubmissionId: v.id('changaSubmissions'),
  expectedClerkId: v.string(),
  expectedRevision: v.number(),
  expectedReviewRound: v.number(),
  expectedDraftVersion: v.number(),
  requestKey: v.string(),
  consent: consentValidator,
  consentPolicyVersion: v.string(),
};
const correctionSubmitValidator = v.object(correctionSubmitArgs);
type CorrectionSubmitArgs = Infer<typeof correctionSubmitValidator>;

async function submitContributionCorrection(
  ctx: MutationCtx,
  args: CorrectionSubmitArgs,
  recording?: PrivateRecording
): Promise<{ submissionId: Id<'changaSubmissions'> }> {
  requireCapability('changaIntake');
  const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
  const user = access.account;
  assertFiniteVersion(args.expectedRevision);
  assertFiniteVersion(args.expectedReviewRound);
  assertFiniteVersion(args.expectedDraftVersion);
  assertRequestKey(args.requestKey);
  const binding = JSON.stringify([
    user._id,
    args.parentSubmissionId,
    args.expectedRevision,
    args.expectedReviewRound,
    args.expectedDraftVersion,
    args.consent,
    args.consentPolicyVersion,
    ...(recording ? [recording.sha256, recording.mimeType] : []),
  ]);
  const receiptRows = await ctx.db
    .query('changaCorrectionOperations')
    .withIndex('by_owner_key', (q) => q.eq('ownerId', user._id).eq('requestKey', args.requestKey))
    .take(2);
  if (receiptRows.length > 1) throw new Error('Submit request key history is ambiguous');
  if (receiptRows[0]) {
    const receipt = receiptRows[0];
    if (
      receipt.operation !== 'submit' ||
      receipt.parentSubmissionId !== args.parentSubmissionId ||
      receipt.binding !== binding ||
      !receipt.successorSubmissionId
    )
      throw new Error('Submit request key was reused with different scope or consent');
    const parent = await ctx.db.get(args.parentSubmissionId);
    if (!parent || parent.userId !== user._id) throw new Error('Submit receipt owner is invalid');
    const chain = await boundedChain(ctx, parent, user._id);
    const saved = await ctx.db
      .query('changaCorrectionDrafts')
      .withIndex('by_owner_parent', (q) =>
        q.eq('ownerId', user._id).eq('parentSubmissionId', parent._id)
      )
      .take(2);
    if (
      parent.correctionSuccessorId !== receipt.successorSubmissionId ||
      !chain.rows.some(
        (row) =>
          row._id === receipt.successorSubmissionId && row.correctionPredecessorId === parent._id
      ) ||
      saved.length !== 1 ||
      saved[0].submittedSuccessorId !== receipt.successorSubmissionId ||
      saved[0].submitRequestKey !== args.requestKey ||
      saved[0].submitBinding !== binding ||
      saved[0].draftVersion !== args.expectedDraftVersion ||
      revisionOf(parent) !== args.expectedRevision ||
      roundOf(parent) !== args.expectedReviewRound
    )
      throw new Error('Submit receipt lineage is invalid');
    return { submissionId: receipt.successorSubmissionId };
  }
  const parent = await ctx.db.get(args.parentSubmissionId);
  if (!parent || parent.userId !== user._id) throw new Error('Unauthorized');
  const chain = await boundedChain(ctx, parent, user._id);
  if (chain.current._id !== parent._id || isWithdrawn(parent) || parent.status !== 'needs_fix')
    throw new Error('Only the current needs-fix submission can be corrected');
  if (revisionOf(parent) !== args.expectedRevision || roundOf(parent) !== args.expectedReviewRound)
    throw new Error('Correction source revision or review round is stale');
  if ((parent.correctionDepth ?? 0) >= 50)
    throw new Error('Correction lineage has reached 50 submitted corrections');
  const draftRows = await ctx.db
    .query('changaCorrectionDrafts')
    .withIndex('by_owner_parent', (q) =>
      q.eq('ownerId', user._id).eq('parentSubmissionId', parent._id)
    )
    .take(2);
  if (
    draftRows.length !== 1 ||
    draftRows[0].draftVersion !== args.expectedDraftVersion ||
    draftRows[0].sourceRevision !== args.expectedRevision ||
    draftRows[0].sourceReviewRound !== args.expectedReviewRound
  )
    throw new Error('Correction draft is missing or stale');
  const draft = draftRows[0];
  const task = await ctx.db.get(parent.taskId);
  if (
    !task ||
    requireChangaPilotTask(access, task.languageCode, task.taskType) !== task.languageCode ||
    parent.submissionType !== task.taskType ||
    parent.recordingMode !== task.recordingMode ||
    parent.languageCode !== task.languageCode
  )
    throw new Error('Task scope is unavailable');
  requireCorrectionTask(task);
  if (Boolean(task.recordingMode) !== Boolean(recording))
    throw new Error('Submit the required recording for this correction');
  if (recording) {
    requireCapability('changaAudio');
    requirePrivateRecordingConsent(args.consent);
  }
  const consent = await taskConsent(ctx, task, args.consent, args.consentPolicyVersion);
  assertTextLengths(draft);
  if (task.recordingMode !== 'read_phrase' && !draft.targetText.trim())
    throw new Error('Please provide an answer before submitting this correction');
  await requireSourceGrant(ctx, parent);
  const claim = await requireSubmittedClaim(ctx, parent, user._id, task);
  const claimId = claim._id;
  const now = Date.now();
  const hour = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_user_submittedAt', (q) =>
      q.eq('userId', user._id).gt('submittedAt', now - VELOCITY_WINDOW_MS)
    )
    .take(MAX_SUBMISSIONS_PER_HOUR + 1);
  const day = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_user_submittedAt', (q) =>
      q.eq('userId', user._id).gt('submittedAt', now - DAY_WINDOW_MS)
    )
    .take(MAX_SUBMISSIONS_PER_DAY + 1);
  if (hour.length >= MAX_SUBMISSIONS_PER_HOUR || day.length >= MAX_SUBMISSIONS_PER_DAY)
    throw new Error('You have reached the submission limit for now.');
  const activeVersion =
    (await getCurrentConsentPolicy(ctx.db))?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION;
  if (activeVersion !== consent.activeVersion)
    throw new Error('Consent policy changed; retry with current consent');
  const childId = await ctx.db.insert('changaSubmissions', {
    taskId: task._id,
    userId: user._id,
    submissionType: parent.submissionType,
    ...(parent.recordingMode ? { recordingMode: parent.recordingMode } : {}),
    languageCode: parent.languageCode,
    dialectCode: parent.dialectCode,
    regionCode: parent.regionCode,
    sourceText: parent.sourceText,
    targetText: task.recordingMode === 'read_phrase' ? '' : draft.targetText,
    contextNote: draft.contextNote,
    gloss: draft.gloss,
    partOfSpeech: draft.partOfSpeech,
    consent: { ...args.consent, grantedAt: now },
    consentPolicyVersion: args.consentPolicyVersion,
    license: parent.license,
    qualityFlags: [],
    status: 'submitted',
    revision: revisionOf(parent) + 1,
    reviewRound: 0,
    submittedAt: now,
    updatedAt: now,
    taskClaimId: claimId,
    correctionPredecessorId: parent._id,
    correctionRootId: chain.root._id,
    correctionDepth: (parent.correctionDepth ?? 0) + 1,
  });
  await withdrawOwnedSubmission(ctx, parent._id, parent, user._id);
  await ctx.db.patch(parent._id, { correctionSuccessorId: childId });
  await ctx.db.patch(chain.root._id, { correctionCurrentId: childId });
  await ctx.db.patch(claimId, { submissionId: childId });
  await insertConsentRecord(ctx.db, {
    userId: user._id,
    submissionId: childId,
    policyVersion: args.consentPolicyVersion,
    scopes: consent.scopes,
    attributionPreference: args.consent.allowPublicAttribution ? 'public' : 'private',
  });
  await ctx.db.patch(draft._id, {
    submittedSuccessorId: childId,
    submitRequestKey: args.requestKey,
    submitBinding: binding,
    submittedAt: now,
  });
  await ctx.db.insert('changaCorrectionOperations', {
    ownerId: user._id,
    parentSubmissionId: parent._id,
    operation: 'submit',
    requestKey: args.requestKey,
    binding,
    successorSubmissionId: childId,
    updatedAt: now,
    createdAt: now,
  });
  if (recording) await attachPrivateRecording(ctx, childId, recording);
  await enqueueSubmissionProcessing(ctx.db, childId, task.taskType, Boolean(recording));
  await runSubmissionChecks(ctx, childId);
  return { submissionId: childId };
}

export const submitCorrection = mutation({
  args: correctionSubmitValidator,
  handler: (ctx, args) => submitContributionCorrection(ctx, args),
});

export const submitRecordedCorrection = internalMutation({
  args: { ...correctionSubmitArgs, recording: privateRecordingValidator },
  handler: (ctx, { recording, ...args }) => submitContributionCorrection(ctx, args, recording),
});

export const submitAudioCorrection = action({
  args: { ...correctionSubmitArgs, bytes: v.bytes(), mimeType: v.string() },
  handler: async (
    ctx,
    { bytes, mimeType, ...args }
  ): Promise<{ submissionId: Id<'changaSubmissions'> }> => {
    const { expectedClerkId, consent, consentPolicyVersion } = args;
    return withPrivateRecording(
      ctx,
      {
        submissionId: args.parentSubmissionId,
        expectedClerkId,
        consent,
        consentPolicyVersion,
        correction: true,
      },
      { bytes, mimeType },
      (recording) =>
        ctx.runMutation(internal.changa.corrections.submitRecordedCorrection, {
          ...args,
          recording,
        })
    );
  },
});

export const withdrawMyContribution = mutation({
  args: { submissionId: v.id('changaSubmissions'), expectedClerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await owner(ctx, args.expectedClerkId);
    const source = await ctx.db.get(args.submissionId);
    if (!source || source.userId !== user._id) throw new Error('Submission not found');
    const chain = await boundedChain(ctx, source, user._id);
    const now = Date.now();
    for (const row of chain.rows) {
      if (row.status !== 'withdrawn' || row.withdrawnAt === undefined)
        await ctx.db.patch(row._id, {
          status: 'withdrawn',
          withdrawnAt: row.withdrawnAt ?? now,
          updatedAt: now,
        });
    }
    // Close every version's eligibility atomically, but spend the established
    // copy/membership cleanup budget on only one source per mutation.
    const current = (await ctx.db.get(chain.current._id))!;
    await withdrawOwnedSubmission(ctx, current._id, current, user._id);
    if (chain.rows.length > 1)
      await ctx.scheduler.runAfter(0, cleanupLineageRef, {
        ownerId: user._id,
        submissionIds: chain.rows.slice(0, -1).map((row) => row._id),
        index: 0,
      });
    return chain.current._id;
  },
});

export const cleanupLineageWithdrawal = internalMutation({
  args: {
    ownerId: v.id('users'),
    submissionIds: v.array(v.id('changaSubmissions')),
    index: v.number(),
  },
  handler: async (ctx, args): Promise<void> => {
    if (
      args.submissionIds.length > 50 ||
      !Number.isSafeInteger(args.index) ||
      args.index < 0 ||
      args.index >= args.submissionIds.length
    )
      throw new Error('Invalid lineage cleanup continuation');
    const row = await ctx.db.get(args.submissionIds[args.index]);
    if (row) {
      if (row.userId !== args.ownerId || !isWithdrawn(row))
        throw new Error('Lineage cleanup source is invalid');
      await withdrawOwnedSubmission(ctx, row._id, row, args.ownerId);
    }
    if (args.index + 1 < args.submissionIds.length)
      await ctx.scheduler.runAfter(0, cleanupLineageRef, {
        ...args,
        index: args.index + 1,
      });
  },
});
