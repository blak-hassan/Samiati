import type { MutationCtx, QueryCtx } from '../_generated/server';
import type { Doc, Id } from '../_generated/dataModel';
import { requireChangaPilotTask, type ChangaPilotAccess } from '../lib/changaPilot';
import { isChangaRecordingMode } from './recordingFormats';

export const TASK_CLAIM_DURATION_MS = 20 * 60 * 1000;
export const MAX_CONCURRENT_CLAIMS = 10;
export const MAX_TASK_CAPACITY = 100;
const MAX_TASK_HISTORY_ROWS = 100;

type DbCtx = QueryCtx | MutationCtx;
const SUPPORTED_TEXT_CONSENT_SCOPES = new Set(['collection_storage', 'training', 'research']);

export function assertRecordingTaskContract(task: Pick<
  Doc<'changaTasks'>,
  'taskType' | 'recordingMode' | 'promptSourceText' | 'templateId' | 'campaignId' | 'challengeId' | 'promptAudioAssetId' | 'promptFields'
>): void {
  if (task.taskType !== 'audio_reading') {
    if (task.recordingMode) throw new Error('Recording format requires an audio task');
    return;
  }
  if (
    !isChangaRecordingMode(task.recordingMode) ||
    !task.promptSourceText?.trim() ||
    task.promptSourceText.length > 500 ||
    task.templateId || task.campaignId || task.challengeId ||
    task.promptAudioAssetId || task.promptFields?.length
  ) throw new Error('This Changa recording prompt is unavailable');
}

export function isTextOnlyTaskTemplate(template: Doc<'changaTaskTemplates'>): boolean {
  return (
    !template.requiresAudio &&
    ![...template.inputSchema, ...template.outputSchema].some(
      (field) => field.inputType === 'audio'
    ) &&
    !(template.requiredConsentScopes ?? []).some(
      (scope) => !SUPPORTED_TEXT_CONSENT_SCOPES.has(scope)
    )
  );
}

export function assertSafeCapacity(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_TASK_CAPACITY) {
    throw new Error('Task capacity must be a positive integer no greater than 100');
  }
}

export async function assertCanReacquireClaim(
  ctx: DbCtx,
  userId: Id<'users'>,
  claim: Doc<'changaTaskClaims'>,
  now: number
): Promise<void> {
  if (claim.status === 'active' && claim.expiresAt > now) return;
  const activeClaims = await ctx.db
    .query('changaTaskClaims')
    .withIndex('by_user_status', (q) => q.eq('userId', userId).eq('status', 'active'))
    .take(MAX_CONCURRENT_CLAIMS + 1);
  if (activeClaims.length > MAX_CONCURRENT_CLAIMS)
    throw new Error('Active claim history exceeds the supported limit');
  if (activeClaims.filter((row) => row.expiresAt > now).length >= MAX_CONCURRENT_CLAIMS) {
    throw new Error('You have too many active task claims. Finish or release one first.');
  }
}

export async function requireEligibleTask(
  ctx: DbCtx,
  access: ChangaPilotAccess,
  task: Doc<'changaTasks'> | null,
  now: number,
  checkCapacity: boolean
): Promise<Doc<'changaTasks'>> {
  if (!task) throw new Error('This task is no longer available');
  const language = requireChangaPilotTask(access, task.languageCode, task.taskType);
  assertRecordingTaskContract(task);
  if (language !== task.languageCode) throw new Error('Task language is not canonical');
  if (
    task.status !== 'open' ||
    (task.expiresAt !== undefined && (!Number.isFinite(task.expiresAt) || task.expiresAt <= now))
  ) {
    throw new Error('This task is no longer available');
  }
  assertSafeCapacity(task.targetSubmissionCount);

  if (task.templateId) {
    const template = await ctx.db.get(task.templateId);
    if (
      !template ||
      !template.isActive ||
      template.taskType !== task.taskType ||
      !isTextOnlyTaskTemplate(template) ||
      (task.templateVersion !== undefined && template.templateVersion !== task.templateVersion)
    ) {
      throw new Error("This task's template is no longer available");
    }
  }
  if (task.campaignId) {
    const campaign = await ctx.db.get(task.campaignId);
    if (
      !campaign ||
      campaign.status !== 'active' ||
      !Number.isFinite(campaign.startAt) ||
      campaign.startAt > now ||
      (campaign.endAt !== undefined &&
        (!Number.isFinite(campaign.endAt) || campaign.endAt <= now)) ||
      !campaign.taskTypes.includes(task.taskType) ||
      (campaign.languageCode !== undefined && campaign.languageCode !== task.languageCode) ||
      !Number.isSafeInteger(campaign.goalCount) ||
      campaign.goalCount < 1
    ) {
      throw new Error("This task's campaign is no longer available");
    }
  }

  if (checkCapacity) await requireTaskCapacity(ctx, task, now);
  return task;
}

export async function requireTaskCapacity(
  ctx: DbCtx,
  task: Doc<'changaTasks'>,
  now: number,
  reserveAdditional = true
): Promise<void> {
  assertSafeCapacity(task.targetSubmissionCount);
  const statuses = ['submitted', 'needs_fix', 'in_validation', 'validated', 'curated'] as const;
  let countedSubmissions = 0;
  const completedRows: Doc<'changaSubmissions'>[] = [];
  const linkedClaimIds = new Set<Id<'changaTaskClaims'>>();
  const liveSubmissionIds = new Set<Id<'changaSubmissions'>>();
  const withdrawnSubmissionIds = new Set<Id<'changaSubmissions'>>();
  const drafts = await ctx.db
    .query('changaSubmissions')
    .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', 'draft'))
    .take(MAX_TASK_HISTORY_ROWS + 1);
  if (drafts.length > MAX_TASK_HISTORY_ROWS)
    throw new Error('Task allocation history is too large to verify');
  for (const draft of drafts) {
    if (draft.status === 'withdrawn' || draft.withdrawnAt !== undefined) {
      withdrawnSubmissionIds.add(draft._id);
      continue;
    }
    // A draft is not completed work. It consumes capacity only through its
    // one correctly linked, live claim reservation.
    liveSubmissionIds.add(draft._id);
  }
  for (const status of statuses) {
    const rows = await ctx.db
      .query('changaSubmissions')
      .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', status))
      .take(MAX_TASK_HISTORY_ROWS + 1);
    if (rows.length > MAX_TASK_HISTORY_ROWS)
      throw new Error('Task allocation history is too large to verify');
    for (const row of rows) {
      if (row.status === 'withdrawn' || row.withdrawnAt !== undefined) {
        withdrawnSubmissionIds.add(row._id);
        continue;
      }
      liveSubmissionIds.add(row._id);
      if (row.submissionType !== task.taskType || row.languageCode !== task.languageCode)
        throw new Error('Task allocation history is ambiguous');
      completedRows.push(row);
      countedSubmissions += 1;
    }
  }

  const activeClaims = await ctx.db
    .query('changaTaskClaims')
    .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', 'active'))
    .take(MAX_TASK_HISTORY_ROWS + 1);
  if (activeClaims.length > MAX_TASK_HISTORY_ROWS)
    throw new Error('Task allocation history is too large to verify');
  const allClaims = [...activeClaims];
  for (const status of ['submitted', 'released', 'expired'] as const) {
    if (status === 'submitted') continue;
    const rows = await ctx.db
      .query('changaTaskClaims')
      .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', status))
      .take(MAX_TASK_HISTORY_ROWS + 1);
    if (rows.length > MAX_TASK_HISTORY_ROWS)
      throw new Error('Task allocation history is too large to verify');
    allClaims.push(...rows);
  }
  const submittedClaims = await ctx.db
    .query('changaTaskClaims')
    .withIndex('by_task_status', (q) => q.eq('taskId', task._id).eq('status', 'submitted'))
    .take(MAX_TASK_HISTORY_ROWS + 1);
  if (submittedClaims.length > MAX_TASK_HISTORY_ROWS)
    throw new Error('Task allocation history is too large to verify');
  allClaims.push(...submittedClaims);
  for (const submission of completedRows) {
    const reverse = allClaims.filter((claim) => claim.submissionId === submission._id);
    if (submission.taskClaimId !== undefined) {
      const claim = await ctx.db.get(submission.taskClaimId);
      if (
        !claim ||
        claim.taskId !== task._id ||
        claim.userId !== submission.userId ||
        claim.submissionId !== submission._id ||
        reverse.length !== 1 ||
        reverse[0]._id !== claim._id
      )
        throw new Error('Task allocation history is ambiguous');
      linkedClaimIds.add(claim._id);
    } else if (
      reverse.length > 1 ||
      (reverse.length === 1 &&
        (reverse[0].userId !== submission.userId || reverse[0].taskId !== task._id))
    ) {
      throw new Error('Task allocation history is ambiguous');
    } else if (reverse.length === 1) {
      linkedClaimIds.add(reverse[0]._id);
    }
  }
  // Resolve draft links in both directions. Legacy records without an
  // explicit submission.taskClaimId are accepted only when the claim points
  // back uniquely; ambiguous or unlinked drafts fail closed.
  for (const draft of drafts.filter((row) => !withdrawnSubmissionIds.has(row._id))) {
    if (draft.submissionType !== task.taskType || draft.languageCode !== task.languageCode)
      throw new Error('Task allocation history is ambiguous');
    const links = allClaims.filter((claim) => claim.submissionId === draft._id);
    if (draft.taskClaimId !== undefined) {
      const claim = await ctx.db.get(draft.taskClaimId);
      if (
        !claim ||
        claim.taskId !== task._id ||
        claim.userId !== draft.userId ||
        claim.submissionId !== draft._id ||
        links.length !== 1 ||
        links[0]._id !== claim._id
      )
        throw new Error('Task allocation history is ambiguous');
      linkedClaimIds.add(claim._id);
    } else if (links.length === 1 && links[0].userId === draft.userId) {
      linkedClaimIds.add(links[0]._id);
    } else {
      throw new Error('Task allocation history is ambiguous');
    }
  }
  const completedSubmissionIds = new Set(completedRows.map((row) => row._id));
  const liveReservations = activeClaims.filter(
    (claim) =>
      claim.expiresAt > now &&
      !(claim.submissionId && withdrawnSubmissionIds.has(claim.submissionId)) &&
      // Only completed work is already counted above. A live draft still
      // needs its claim reservation, even though its links were validated.
      !(claim.submissionId && completedSubmissionIds.has(claim.submissionId))
  ).length;

  let orphanedSubmittedClaims = 0;
  for (const claim of submittedClaims) {
    if (
      linkedClaimIds.has(claim._id) ||
      (claim.submissionId && liveSubmissionIds.has(claim.submissionId))
    )
      continue;
    if (claim.submissionId) {
      const submission = await ctx.db.get(claim.submissionId);
      if (
        submission?.taskId === task._id &&
        submission.userId === claim.userId &&
        (submission.status === 'withdrawn' || submission.withdrawnAt !== undefined)
      ) {
        withdrawnSubmissionIds.add(submission._id);
        continue;
      }
    }
    orphanedSubmittedClaims += 1;
  }
  const occupied = countedSubmissions + liveReservations + orphanedSubmittedClaims;
  if (
    reserveAdditional
      ? occupied >= task.targetSubmissionCount
      : occupied > task.targetSubmissionCount
  ) {
    throw new Error('This task has reached its submission capacity');
  }
}

export function isWithdrawn(submission: Doc<'changaSubmissions'>): boolean {
  return submission.status === 'withdrawn' || submission.withdrawnAt !== undefined;
}

export function assertFiniteVersion(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Draft version must be a nonnegative safe integer');
  }
}

export function assertRequestKey(value: string): void {
  if (value.length < 1 || value.length > 100 || !/^[\x21-\x7e]+$/.test(value)) {
    throw new Error('Request key must be 1 to 100 printable ASCII characters');
  }
}

export function assertTextLengths(values: {
  targetText: string;
  contextNote?: string;
  gloss?: string;
  partOfSpeech?: string;
}): void {
  if (values.targetText.length > 5000) throw new Error('Answer must be 5000 characters or fewer');
  if ((values.contextNote?.length ?? 0) > 1000)
    throw new Error('Context note must be 1000 characters or fewer');
  if ((values.gloss?.length ?? 0) > 500) throw new Error('Gloss must be 500 characters or fewer');
  if ((values.partOfSpeech?.length ?? 0) > 50)
    throw new Error('Part of speech must be 50 characters or fewer');
}
