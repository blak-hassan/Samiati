import { makeFunctionReference } from 'convex/server';
import type { Id } from '../../convex/_generated/dataModel';
import type { ChangaRecordingMode } from '../../convex/changa/recordingFormats';

export type TextSnapshot = {
  targetText: string;
  contextNote?: string;
  gloss?: string;
  partOfSpeech?: string;
};
export type CorrectionRead = {
  sourceSubmissionId: Id<'changaSubmissions'>;
  currentSubmissionId: Id<'changaSubmissions'>;
  rootSubmissionId: Id<'changaSubmissions'>;
  task: {
    taskId: Id<'changaTasks'>;
    taskType: string;
    languageCode: string;
    sourceText?: string;
    recordingMode?: ChangaRecordingMode;
  };
  source: {
    revision: number;
    reviewRound: number;
    status: string;
    targetText?: string;
    contextNote?: string;
    gloss?: string;
    partOfSpeech?: string;
  };
  draft:
    | (TextSnapshot & {
        draftVersion: number;
        sourceRevision: number;
        sourceReviewRound: number;
        updatedAt: number;
        submittedSuccessorId?: Id<'changaSubmissions'>;
      })
    | null;
  needsFixExplanation: {
    decisionReasons: string[];
    voteComments: string[];
    issueCodes?: string[];
    suggestedFixes?: string[];
    automatedPeerNeedsFixMayHaveNoDecisionReason: boolean;
  };
};
export type WriteContext =
  | {
      status: 'ready';
      currentSubmissionId: Id<'changaSubmissions'>;
      taskId: Id<'changaTasks'>;
      revision: number;
      reviewRound: number;
      policy: {
        policyVersion: string;
        summaryText?: string;
        fullText?: string;
        requiredScopes: Array<'collection_storage' | 'training' | 'research'>;
        privateReviewOnly?: true;
      };
    }
  | { status: 'blocked'; currentSubmissionId: Id<'changaSubmissions'>; reason: string };
type OwnerArgs = { submissionId: Id<'changaSubmissions'>; expectedClerkId: string };
export const correctionRefs = {
  read: makeFunctionReference<'query', OwnerArgs, CorrectionRead>(
    'changa/corrections:getMyCorrection'
  ),
  context: makeFunctionReference<'query', OwnerArgs, WriteContext>(
    'changa/corrections:getCorrectionWriteContext'
  ),
  save: makeFunctionReference<
    'mutation',
    {
      expectedClerkId: string;
      parentSubmissionId: Id<'changaSubmissions'>;
      expectedRevision: number;
      expectedReviewRound: number;
      expectedDraftVersion: number;
      requestKey: string;
    } & TextSnapshot,
    { draftVersion: number; updatedAt: number }
  >('changa/corrections:saveCorrectionDraft'),
  submit: makeFunctionReference<
    'mutation',
    {
      expectedClerkId: string;
      parentSubmissionId: Id<'changaSubmissions'>;
      expectedRevision: number;
      expectedReviewRound: number;
      expectedDraftVersion: number;
      requestKey: string;
      consent: {
        isGranted: true;
        allowTraining: boolean;
        allowResearch: boolean;
        allowPublicAttribution: false;
        grantedAt: number;
      };
      consentPolicyVersion: string;
    },
    { submissionId: Id<'changaSubmissions'> }
  >('changa/corrections:submitCorrection'),
  withdraw: makeFunctionReference<'mutation', OwnerArgs, Id<'changaSubmissions'>>(
    'changa/corrections:withdrawMyContribution'
  ),
  history: makeFunctionReference<
    'query',
    { expectedClerkId: string; paginationOpts: { numItems: number; cursor: string | null } },
    {
      page: Array<{
        _id: Id<'changaSubmissions'>;
        taskId: Id<'changaTasks'>;
        submissionType: string;
        recordingMode?: ChangaRecordingMode;
        languageCode: string;
        status: string;
        revision: number;
        reviewRound: number;
        updatedAt: number;
        submittedAt?: number;
        previewText?: string;
        correctionSuccessorId?: Id<'changaSubmissions'>;
      }>;
      continueCursor: string;
      isDone: boolean;
    }
  >('changa/activity:listMyContributionHistory'),
};
