import type { Doc, Id } from '../_generated/dataModel';

export const REVIEW_LIMIT = 50;
// The configured quorum reaches 100 and the admitted cohort can contain 200
// reviewers. Page size must not cap the number of votes on one item.
export const REVIEW_VOTE_LIMIT = 200;
export class ReviewUnavailableError extends Error {}
export const MAX_REVIEW_TEXT = 1000;
export const REVIEWABLE_STATUS = new Set(['in_validation', 'submitted']);
export type ReviewFamily = 'accept' | 'reject' | 'minor_fix';
export type ReviewTriageReason = 'vote_split' | 'peer_escalation' | 'flagged' | 'held';

export type ReviewItemDTO = {
  _id: Id<'changaSubmissions'>;
  taskId: Id<'changaTasks'>;
  submissionType: string;
  languageCode: string;
  dialectCode?: string;
  sourceText?: string;
  targetText?: string;
  transcriptText?: string;
  contextNote?: string;
  gloss?: string;
  partOfSpeech?: string;
  status: string;
  revision: number;
  reviewRound: number;
  requiresModerator: boolean;
  voteCount: number;
  acceptCount: number;
  rejectCount: number;
  campaignId?: Id<'changaCampaigns'>;
  campaignTitle?: string;
  taskInstructions?: string;
  submittedAt?: number;
  triageReason?: ReviewTriageReason;
  assignmentStatus?: 'open' | 'assigned';
  assignedToMe?: boolean;
};

export function currentRevision(submission: Doc<'changaSubmissions'>): number {
  const revision = submission.revision ?? 1;
  if (!Number.isSafeInteger(revision) || revision < 1)
    throw new Error('Review revision is invalid');
  return revision;
}

export function currentRound(submission: Doc<'changaSubmissions'>): number {
  const round = submission.reviewRound ?? 0;
  if (!Number.isSafeInteger(round) || round < 0) throw new Error('Review round is invalid');
  return round;
}

export function voteFamily(vote: string): ReviewFamily | null {
  if (vote === 'accept') return 'accept';
  if (vote === 'minor_fix') return 'minor_fix';
  if (['reject', 'duplicate', 'unsafe', 'unclear_audio', 'wrong_language'].includes(vote))
    return 'reject';
  return null;
}

export function effectiveQuorum(
  task: Doc<'changaTasks'>,
  template: Doc<'changaTaskTemplates'> | null
): number {
  const values = [task.targetValidationCount, template?.requiresValidationCount ?? 0];
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0 || value > 100))
    throw new Error('Review quorum configuration is invalid');
  const positive = values.filter((value) => value > 0);
  return positive.length ? Math.max(...positive) : 2;
}

export function minimalReviewDTO(
  submission: Doc<'changaSubmissions'>,
  counts: { voteCount: number; acceptCount: number; rejectCount: number },
  requiresModerator: boolean,
  meta?: {
    campaignId?: Id<'changaCampaigns'>;
    campaignTitle?: string;
    taskInstructions?: string;
    triageReason?: ReviewTriageReason;
    assignmentStatus?: 'open' | 'assigned';
    assignedToMe?: boolean;
  }
): ReviewItemDTO {
  return {
    _id: submission._id,
    taskId: submission.taskId,
    submissionType: submission.submissionType,
    languageCode: submission.languageCode,
    dialectCode: submission.dialectCode,
    sourceText: submission.sourceText,
    targetText: submission.targetText,
    contextNote: submission.contextNote,
    gloss: submission.gloss,
    partOfSpeech: submission.partOfSpeech,
    status: submission.status,
    revision: currentRevision(submission),
    reviewRound: currentRound(submission),
    requiresModerator,
    ...counts,
    ...(submission.submittedAt !== undefined ? { submittedAt: submission.submittedAt } : {}),
    ...(meta?.campaignId !== undefined ? { campaignId: meta.campaignId } : {}),
    ...(meta?.campaignTitle ? { campaignTitle: meta.campaignTitle } : {}),
    ...(meta?.taskInstructions ? { taskInstructions: meta.taskInstructions } : {}),
    ...(meta?.triageReason ? { triageReason: meta.triageReason } : {}),
    ...(meta?.assignmentStatus ? { assignmentStatus: meta.assignmentStatus } : {}),
    ...(meta?.assignedToMe !== undefined ? { assignedToMe: meta.assignedToMe } : {}),
  };
}

export function assertBoundedString(value: string | undefined, max = MAX_REVIEW_TEXT): void {
  if (value !== undefined && value.length > max)
    throw new Error('Review text exceeds the supported limit');
}

export function isWithdrawn(submission: Doc<'changaSubmissions'>): boolean {
  return submission.status === 'withdrawn' || submission.withdrawnAt !== undefined;
}
