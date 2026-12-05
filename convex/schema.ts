import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import {
  changaAssignmentStatusValidator,
  changaAutoChecksValidator,
  changaCampaignStatusValidator,
  changaConsentScopeValidator,
  changaConsentValidator,
  changaRecordingModeValidator,
  changaExampleTypeValidator,
  changaInputFieldValidator,
  changaLicenseValidator,
  changaPriorityValidator,
  changaProcessingStatusValidator,
  changaProcessingTypeValidator,
  changaReleaseStatusValidator,
  changaRewardProfileValidator,
  changaRoleGrantStatusValidator,
  changaRoleProgressionValidator,
  changaSchemaFieldValidator,
  changaSourceModeValidator,
  changaSpeakerProfileValidator,
  changaSplitRecommendationValidator,
  changaSubmissionStatusValidator,
  changaTaskStatusValidator,
  changaTaskTypeValidator,
  changaValidatorRoleValidator,
  changaValidationVoteValidator,
} from './changa/validators';

export const productFeedbackKind = v.union(v.literal('feature'), v.literal('bug'));
// Mirrors FEEDBACK_TONES in src/lib/productFeedback.ts.
export const productFeedbackTone = v.union(
  v.literal('nice'),
  v.literal('want'),
  v.literal('urgent')
);
export const productFeedbackStatus = v.union(
  v.literal('open'),
  v.literal('gathering-interest'),
  v.literal('investigating'),
  v.literal('planned'),
  v.literal('in-progress'),
  v.literal('completed'),
  v.literal('declined')
);
export const productFeedbackTag = v.union(
  v.literal('chat'),
  v.literal('languages'),
  v.literal('accessibility'),
  v.literal('mobile'),
  v.literal('account'),
  v.literal('other')
);
export const productChangelogCategory = v.union(
  v.literal('new'),
  v.literal('improved'),
  v.literal('fixed')
);

export default defineSchema({
  users: defineTable({
    name: v.string(),
    handle: v.string(),
    email: v.optional(v.string()),
    avatar: v.string(),
    bio: v.optional(v.string()),
    culturalBackground: v.optional(v.string()),
    location: v.optional(v.string()),
    isGuest: v.boolean(),
    clerkId: v.string(), // Links to Clerk User ID
    languages: v.optional(
      v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          level: v.string(),
          percent: v.number(),
        })
      )
    ),
    // Moderation & Roles
    role: v.optional(
      v.union(v.literal('admin'), v.literal('moderator'), v.literal('member'), v.literal('guest'))
    ), // Defaults to 'member' if not set
    moderatorStatus: v.optional(
      v.object({
        appliedAt: v.number(), // timestamp when user applied
        approvedAt: v.optional(v.number()),
        approvedBy: v.optional(v.id('users')),
        isActive: v.boolean(),
      })
    ),
    // Gamification & Social
    xp: v.optional(v.number()),
    level: v.optional(v.number()),
    badges: v.optional(v.array(v.string())),
    followerCount: v.optional(v.number()),
    followingCount: v.optional(v.number()),
    // Profile identity
    joinedAt: v.optional(v.number()), // Backfilled on first login for older accounts
    // Privacy controls (spec §25–26) — null/absent = defaults (public, all on)
    profileVisible: v.optional(v.boolean()), // default true
    showChanga: v.optional(v.boolean()), // default true
    voiceDataAllowed: v.optional(v.boolean()), // spec §26: voice contribution consent
    culturalDataAllowed: v.optional(v.boolean()), // spec §27: cultural data consent
    // Presence tracking
    lastSeen: v.optional(v.number()), // Timestamp of last activity
    isOnline: v.optional(v.boolean()), // Current online status
    // Account flags
    // Set from the Clerk identity's emailVerified claim only — never from
    // a client-supplied value.
    emailVerified: v.optional(v.boolean()),
    // Null/absent = onboarding not completed yet.
    onboardingCompleted: v.optional(v.boolean()),
    // Per-user notification switches. Every switch is optional so a
    // partially saved record is still valid.
    notificationPreferences: v.optional(
      v.object({
        pauseAll: v.optional(v.boolean()),
        changa: v.optional(v.boolean()),
        moderation: v.optional(v.boolean()),
        sessions: v.optional(v.boolean()),
        emailDigest: v.optional(v.boolean()),
      })
    ),
  })
    .index('by_clerkId', ['clerkId'])
    .index('by_handle', ['handle'])
    .index('by_role', ['role'])
    .index('by_isOnline', ['isOnline']),

  productFeedbackPosts: defineTable({
    authorId: v.id('users'),
    kind: productFeedbackKind,
    status: productFeedbackStatus,
    tag: v.optional(productFeedbackTag),
    tone: v.optional(productFeedbackTone),
    updateType: v.optional(productChangelogCategory),
    title: v.string(),
    body: v.string(),
    searchText: v.string(),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
    votes: v.number(),
    commentCount: v.number(),
    trendingScore: v.number(),
    visibility: v.union(v.literal('listed'), v.literal('merged'), v.literal('hidden')),
    mergedInto: v.optional(v.id('productFeedbackPosts')),
    attachmentIds: v.optional(v.array(v.id('_storage'))),
    contextRoute: v.optional(v.string()),
  })
    .index('by_new', ['visibility', 'createdAt'])
    .index('by_top', ['visibility', 'votes', 'createdAt'])
    .index('by_trending', ['visibility', 'trendingScore', 'createdAt'])
    .index('by_status', ['visibility', 'status', 'votes', 'createdAt'])
    .index('by_kind', ['visibility', 'kind', 'createdAt'])
    .searchIndex('search_text', {
      searchField: 'searchText',
      filterFields: ['visibility', 'kind', 'status', 'tag', 'updateType'],
    }),

  productFeedbackComments: defineTable({
    postId: v.id('productFeedbackPosts'),
    parentId: v.optional(v.id('productFeedbackComments')),
    authorId: v.id('users'),
    body: v.string(),
    votes: v.number(),
    pinned: v.boolean(),
    hidden: v.boolean(),
    editedAt: v.optional(v.number()),
    internal: v.optional(v.boolean()),
  })
    .index('by_post', ['postId'])
    .index('by_post_pinned', ['postId', 'pinned']),

  productFeedbackVotes: defineTable({
    target: v.union(v.id('productFeedbackPosts'), v.id('productFeedbackComments')),
    userId: v.id('users'),
  }).index('by_target_user', ['target', 'userId']),

  productFeedbackFollows: defineTable({
    postId: v.id('productFeedbackPosts'),
    userId: v.id('users'),
  })
    .index('by_post_user', ['postId', 'userId'])
    .index('by_user', ['userId']),

  productFeedbackEvents: defineTable({
    postId: v.id('productFeedbackPosts'),
    actorId: v.id('users'),
    kind: v.union(v.literal('status_changed'), v.literal('merged'), v.literal('category_changed')),
    fromValue: v.optional(v.string()),
    toValue: v.optional(v.string()),
    note: v.optional(v.string()),
    createdAt: v.number(),
  }).index('by_post', ['postId', 'createdAt']),

  productChangelogEntries: defineTable({
    title: v.string(),
    body: v.string(),
    category: v.optional(productChangelogCategory),
    stage: v.optional(productFeedbackStatus),
    version: v.optional(v.string()),
    authorId: v.id('users'),
    linkedPostIds: v.optional(v.array(v.id('productFeedbackPosts'))),
    coverImageId: v.optional(v.id('_storage')),
    publishedAt: v.number(),
    updatedAt: v.optional(v.number()),
    hidden: v.boolean(),
  }).index('by_published', ['hidden', 'publishedAt']),

  conversations: defineTable({
    title: v.string(),
    date: v.string(), // Display date string
    messageCount: v.number(),
    isPinned: v.boolean(),
    lastActive: v.number(), // Timestamp
    // Participants could be added here for multi-user
    userId: v.string(), // Owner/Participant
    clientRequestId: v.optional(v.string()),
    language: v.optional(v.string()),
    languageCode: v.optional(v.string()),
    category: v.optional(v.string()),
    activeGenerationId: v.optional(v.id('generationRequests')),
  })
    .index('by_user', ['userId'])
    .index('by_user_lastActive', ['userId', 'lastActive'])
    .index('by_user_request', ['userId', 'clientRequestId']),

  messages: defineTable({
    conversationId: v.id('conversations'),
    sender: v.string(), // 'user' | 'ai' | other userId
    text: v.string(),
    translatedText: v.optional(v.string()),
    targetLanguage: v.optional(v.string()),
    timestamp: v.number(),
    feedback: v.optional(v.union(v.literal('up'), v.literal('down'))),
    comments: v.optional(v.array(v.string())),
    image: v.optional(v.string()), // URL handling
    clientMessageId: v.optional(v.string()),
  })
    .index('by_conversation', ['conversationId'])
    .index('by_conversation_client', ['conversationId', 'clientMessageId']),

  generationRequests: defineTable({
    ownerId: v.string(),
    clerkId: v.string(),
    requestId: v.string(),
    draftId: v.string(),
    payloadDigest: v.string(),
    claimNonce: v.string(),
    conversationId: v.id('conversations'),
    status: v.union(
      v.literal('queued'),
      v.literal('running'),
      v.literal('succeeded'),
      v.literal('failed'),
      v.literal('unknown')
    ),
    query: v.string(),
    document: v.optional(v.string()),
    languageCode: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
    userMessageTimestamp: v.number(),
    attempt: v.number(),
    budgetDay: v.string(),
    reservedMicroUsd: v.number(),
    errorCode: v.optional(
      v.union(
        v.literal('unavailable'),
        v.literal('busy'),
        v.literal('timeout'),
        v.literal('provider'),
        v.literal('invalid_request')
      )
    ),
    errorMessage: v.optional(v.string()),
    requestedModel: v.optional(v.string()),
    providerRequestId: v.optional(v.string()),
    answer: v.optional(v.string()),
    streamingAnswer: v.optional(v.string()),
    assistantMessageTimestamp: v.optional(v.number()),
    usage: v.optional(
      v.object({
        prompt_tokens: v.optional(v.number()),
        completion_tokens: v.optional(v.number()),
        total_tokens: v.optional(v.number()),
      })
    ),
  })
    .index('by_owner_request', ['ownerId', 'requestId'])
    .index('by_owner_conversation_created', ['ownerId', 'conversationId', 'createdAt']),

  generationBudgets: defineTable({
    day: v.string(),
    reservedMicroUsd: v.number(),
    requestCount: v.number(),
  }).index('by_day', ['day']),

  posts: defineTable({
    type: v.string(), // 'fireplace' | 'proverb' | 'standard' | 'question'
    authorId: v.id('users'),
    communityId: v.optional(v.id('communities')),
    content: v.string(),
    image: v.optional(v.string()), // URL
    altText: v.optional(v.string()),
    timestamp: v.number(), // Store as number for sorting
    stats: v.object({
      replies: v.number(),
      reposts: v.number(),
      likes: v.number(),
      validations: v.number(),
    }),
    isFireplace: v.optional(v.boolean()),
    fireplaceViewers: v.optional(v.number()),
    // Handling arrays of strings for simple IDs
    fireplaceSpeakers: v.optional(v.array(v.string())),
    languageTag: v.optional(v.string()),
    isBounty: v.optional(v.boolean()),
    poll: v.optional(
      v.object({
        options: v.array(
          v.object({
            id: v.string(),
            label: v.string(),
            votes: v.number(),
          })
        ),
        totalVotes: v.number(),
        endsAt: v.string(), // or number
      })
    ),
    cw: v.optional(v.string()), // Content Warning
    // Set when a post is edited so the feed can show an "edited" marker.
    editedAt: v.optional(v.number()),
  })
    .index('by_timestamp', ['timestamp'])
    .index('by_community_timestamp', ['communityId', 'timestamp'])
    .index('by_fireplace_timestamp', ['isFireplace', 'timestamp'])
    .index('by_author', ['authorId']),

  likes: defineTable({
    userId: v.id('users'),
    postId: v.id('posts'),
  })
    .index('by_post', ['postId', 'userId'])
    .index('by_user', ['userId']),

  notifications: defineTable({
    userId: v.id('users'),
    type: v.string(), // 'challenge' | 'contribution' | etc
    title: v.string(),
    message: v.string(),
    time: v.number(),
    isRead: v.boolean(),
    targetScreen: v.string(),
    metadata: v.optional(v.any()),
  })
    .index('by_user', ['userId'])
    .index('by_user_type_isRead', ['userId', 'type', 'isRead'])
    .index('by_user_isRead', ['userId', 'isRead']),

  contributions: defineTable({
    userId: v.id('users'),
    type: v.string(), // 'Word' | 'Story'
    title: v.string(),
    subtitle: v.string(),
    status: v.string(),
    statusColor: v.string(),
    dotColor: v.string(),
    icon: v.string(),
    likes: v.number(),
    dislikes: v.number(),
    commentsCount: v.number(),
    content: v.optional(v.string()), // Actual content
    language: v.optional(v.string()),
    dialect: v.optional(v.string()),
    partOfSpeech: v.optional(v.string()),
    phoneticText: v.optional(v.string()),
    examples: v.optional(
      v.array(
        v.object({
          local: v.string(),
          translation: v.string(),
        })
      )
    ),
    verificationScore: v.optional(v.number()),
    verifiedBy: v.optional(v.array(v.id('users'))),
    moderatorNotes: v.optional(v.string()),
  })
    .index('by_user', ['userId'])
    .index('by_status', ['status']),

  changaTaskTemplates: defineTable({
    name: v.string(),
    taskType: changaTaskTypeValidator,
    instructions: v.string(),
    sourceMode: changaSourceModeValidator,
    inputSchema: v.array(changaSchemaFieldValidator),
    outputSchema: v.array(changaSchemaFieldValidator),
    requiresAudio: v.boolean(),
    requiresTranslation: v.boolean(),
    requiresValidationCount: v.number(),
    // Versioned task contract: every task instance records the template
    // version it was generated from, so a raw submission is always
    // traceable to the contract and rubric that produced it.
    templateVersion: v.number(),
    rubricVersion: v.optional(v.string()),
    riskTier: v.optional(v.union(v.literal('low'), v.literal('medium'), v.literal('high'))),
    destinationDataProduct: v.optional(v.string()),
    requiredConsentScopes: v.optional(v.array(changaConsentScopeValidator)),
    isActive: v.boolean(),
    createdBy: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_taskType', ['taskType'])
    .index('by_isActive', ['isActive']),

  changaCampaigns: defineTable({
    title: v.string(),
    description: v.string(),
    languageCode: v.optional(v.string()),
    taskTypes: v.array(changaTaskTypeValidator),
    goalCount: v.number(),
    currentCount: v.number(),
    defaultValidationCount: v.optional(v.number()),
    publishedReleaseId: v.optional(v.id('changaDatasetReleases')),
    rewardProfile: v.optional(changaRewardProfileValidator),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    status: changaCampaignStatusValidator,
    createdBy: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_status', ['status'])
    .index('by_publishedReleaseId', ['publishedReleaseId'])
    .index('by_language_status_endAt', ['languageCode', 'status', 'endAt'])
    .index('by_language_status', ['languageCode', 'status']),

  changaCampaignMemberships: defineTable({
    campaignId: v.id('changaCampaigns'),
    userId: v.id('users'),
    joinedAt: v.number(),
    sharedAt: v.optional(v.number()),
    alias: v.optional(v.string()),
  })
    .index('by_campaign_user', ['campaignId', 'userId'])
    .index('by_campaign_sharedAt', ['campaignId', 'sharedAt'])
    .index('by_campaign_alias', ['campaignId', 'alias'])
    .index('by_user', ['userId']),

  changaCampaignProposals: defineTable({
    title: v.string(),
    description: v.string(),
    languageCode: v.optional(v.string()),
    taskTypes: v.array(changaTaskTypeValidator),
    goalCount: v.number(),
    suggestedDurationDays: v.optional(v.number()),
    rationale: v.optional(v.string()),
    status: v.union(
      v.literal('pending'),
      v.literal('approved'),
      v.literal('adapted'),
      v.literal('rejected')
    ),
    createdCampaignId: v.optional(v.id('changaCampaigns')),
    proposedBy: v.id('users'),
    reviewedBy: v.optional(v.id('users')),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_status', ['status'])
    .index('by_proposedBy', ['proposedBy']),

  changaTasks: defineTable({
    templateId: v.optional(v.id('changaTaskTemplates')),
    // Snapshot of the template contract version that generated this task.
    templateVersion: v.optional(v.number()),
    campaignId: v.optional(v.id('changaCampaigns')),
    challengeId: v.optional(v.id('challenges')),
    taskType: changaTaskTypeValidator,
    recordingMode: v.optional(changaRecordingModeValidator),
    languageCode: v.string(),
    dialectCode: v.optional(v.string()),
    regionCode: v.optional(v.string()),
    domain: v.optional(v.string()),
    difficulty: v.optional(
      v.union(v.literal('beginner'), v.literal('intermediate'), v.literal('advanced'))
    ),
    promptSourceText: v.optional(v.string()),
    promptTargetText: v.optional(v.string()),
    promptAudioAssetId: v.optional(v.string()),
    promptFields: v.optional(v.array(changaInputFieldValidator)),
    priority: changaPriorityValidator,
    rewardProfile: v.optional(changaRewardProfileValidator),
    status: changaTaskStatusValidator,
    targetSubmissionCount: v.number(),
    targetValidationCount: v.number(),
    createdBy: v.optional(v.id('users')),
    createdAt: v.number(),
    expiresAt: v.optional(v.number()),
  })
    .index('by_language_status', ['languageCode', 'status'])
    .index('by_language_status_recording', ['languageCode', 'status', 'recordingMode'])
    .index('by_language_status_priority_createdAt', [
      'languageCode',
      'status',
      'priority',
      'createdAt',
    ])
    .index('by_campaign_status', ['campaignId', 'status'])
    .index('by_taskType_status', ['taskType', 'status'])
    .index('by_status', ['status']),

  changaPilotTelemetryDays: defineTable({
    userId: v.id('users'),
    day: v.number(),
    starts: v.number(),
    skips: v.number(),
    submissions: v.number(),
    firstSubmission: v.boolean(),
    reviews: v.number(),
    reviewDurationMs: v.number(),
    sessions: v.array(
      v.object({
        id: v.string(),
        submissions: v.number(),
      })
    ),
  })
    .index('by_user_day', ['userId', 'day'])
    .index('by_day', ['day']),

  changaPilotFixtureBatches: defineTable({
    key: v.string(),
    actorUserId: v.id('users'),
    campaignId: v.id('changaCampaigns'),
    taskIds: v.array(v.id('changaTasks')),
  }).index('by_key', ['key']),

  changaTaskClaims: defineTable({
    taskId: v.id('changaTasks'),
    userId: v.id('users'),
    status: v.union(
      v.literal('active'),
      v.literal('released'),
      v.literal('submitted'),
      v.literal('expired')
    ),
    claimedAt: v.number(),
    expiresAt: v.number(),
    submissionId: v.optional(v.id('changaSubmissions')),
    skipReason: v.optional(v.string()),
  })
    .index('by_task_status', ['taskId', 'status'])
    .index('by_user_status', ['userId', 'status'])
    .index('by_user_task', ['userId', 'taskId']),

  changaSubmissions: defineTable({
    taskId: v.id('changaTasks'),
    userId: v.optional(v.id('users')),
    submissionType: changaTaskTypeValidator,
    recordingMode: v.optional(changaRecordingModeValidator),
    languageCode: v.string(),
    dialectCode: v.optional(v.string()),
    regionCode: v.optional(v.string()),
    sourceText: v.optional(v.string()),
    targetText: v.optional(v.string()),
    transcriptText: v.optional(v.string()),
    contextNote: v.optional(v.string()),
    gloss: v.optional(v.string()),
    partOfSpeech: v.optional(v.string()),
    speakerProfile: v.optional(changaSpeakerProfileValidator),
    consent: changaConsentValidator,
    consentPolicyVersion: v.optional(v.string()),
    license: changaLicenseValidator,
    qualityFlags: v.optional(v.array(v.string())),
    autoChecks: v.optional(changaAutoChecksValidator),
    status: changaSubmissionStatusValidator,
    // Client-generated idempotency key: a retried request with the same
    // key returns the existing submission instead of creating a duplicate.
    clientIdempotencyKey: v.optional(v.string()),
    revision: v.optional(v.number()),
    reviewRound: v.optional(v.number()),
    withdrawnAt: v.optional(v.number()),
    submittedAt: v.optional(v.number()),
    updatedAt: v.number(),
    draftVersion: v.optional(v.number()),
    lastDraftRequestKey: v.optional(v.string()),
    taskClaimId: v.optional(v.id('changaTaskClaims')),
    startRequestKey: v.optional(v.string()),
    submitRequestKey: v.optional(v.string()),
    correctionPredecessorId: v.optional(v.id('changaSubmissions')),
    correctionSuccessorId: v.optional(v.id('changaSubmissions')),
    correctionRootId: v.optional(v.id('changaSubmissions')),
    correctionDepth: v.optional(v.number()),
    correctionCurrentId: v.optional(v.id('changaSubmissions')),
    moderationReady: v.optional(v.boolean()),
    curatedExampleId: v.optional(v.id('changaCuratedExamples')),
  })
    .index('by_user_status', ['userId', 'status'])
    .index('by_user_updatedAt', ['userId', 'updatedAt'])
    .index('by_user_task_status', ['userId', 'taskId', 'status'])
    .index('by_user_draft_key', ['userId', 'lastDraftRequestKey'])
    .index('by_user_start_key', ['userId', 'startRequestKey'])
    .index('by_user_submit_key', ['userId', 'submitRequestKey'])
    .index('by_user_submittedAt', ['userId', 'submittedAt'])
    .index('by_correction_predecessor', ['correctionPredecessorId'])
    .index('by_task_status', ['taskId', 'status'])
    .index('by_language_status', ['languageCode', 'status'])
    .index('by_language_status_type_withdrawn_successor', [
      'languageCode',
      'status',
      'submissionType',
      'withdrawnAt',
      'correctionSuccessorId',
      'moderationReady',
    ])
    .index('by_status', ['status'])
    .index('by_user_key', ['userId', 'clientIdempotencyKey']),

  changaCorrectionDrafts: defineTable({
    ownerId: v.id('users'),
    parentSubmissionId: v.id('changaSubmissions'),
    sourceRevision: v.number(),
    sourceReviewRound: v.number(),
    draftVersion: v.number(),
    lastSaveRequestKey: v.string(),
    targetText: v.string(),
    contextNote: v.optional(v.string()),
    gloss: v.optional(v.string()),
    partOfSpeech: v.optional(v.string()),
    updatedAt: v.number(),
    submittedSuccessorId: v.optional(v.id('changaSubmissions')),
    submitRequestKey: v.optional(v.string()),
    submitBinding: v.optional(v.string()),
    submittedAt: v.optional(v.number()),
  })
    .index('by_owner_parent', ['ownerId', 'parentSubmissionId'])
    .index('by_owner_save_key', ['ownerId', 'lastSaveRequestKey'])
    .index('by_owner_submit_key', ['ownerId', 'submitRequestKey']),

  changaCorrectionOperations: defineTable({
    ownerId: v.id('users'),
    parentSubmissionId: v.id('changaSubmissions'),
    operation: v.union(v.literal('save'), v.literal('submit')),
    requestKey: v.string(),
    binding: v.string(),
    draftVersion: v.optional(v.number()),
    successorSubmissionId: v.optional(v.id('changaSubmissions')),
    updatedAt: v.number(),
    createdAt: v.number(),
  })
    .index('by_owner_key', ['ownerId', 'requestKey'])
    .index('by_owner_parent', ['ownerId', 'parentSubmissionId']),

  changaSubmissionAssets: defineTable({
    submissionId: v.id('changaSubmissions'),
    storageId: v.id('_storage'),
    assetType: v.union(v.literal('audio'), v.literal('image')),
    mimeType: v.string(),
    durationMs: v.optional(v.number()),
    sampleRate: v.optional(v.number()),
    channels: v.optional(v.number()),
    sizeBytes: v.optional(v.number()),
    sha256: v.optional(v.string()),
    waveformPreview: v.optional(v.string()),
    asrText: v.optional(v.string()),
    asrConfidence: v.optional(v.number()),
    snrScore: v.optional(v.number()),
    clippingScore: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_submission', ['submissionId'])
    .index('by_storage', ['storageId'])
    .index('by_assetType', ['assetType']),

  changaProcessingRuns: defineTable({
    submissionId: v.id('changaSubmissions'),
    assetId: v.optional(v.id('changaSubmissionAssets')),
    processor: changaProcessingTypeValidator,
    status: changaProcessingStatusValidator,
    result: v.optional(v.any()),
    error: v.optional(v.string()),
    // Provenance for reproducible processing: which model/config version
    // produced this result, and what input it consumed.
    modelVersion: v.optional(v.string()),
    configVersion: v.optional(v.string()),
    inputRef: v.optional(v.string()),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index('by_submission', ['submissionId'])
    .index('by_submission_status', ['submissionId', 'status'])
    .index('by_status', ['status']),

  changaLanguageRequests: defineTable({
    userId: v.id('users'),
    name: v.string(),
    variety: v.string(),
    normalized: v.string(),
    role: v.union(v.literal('none'), v.literal('contributor'), v.literal('reviewer'), v.literal('both')),
    createdAt: v.number(),
  }).index('by_user', ['userId']),


  changaPermissionPreferences: defineTable({
    userId: v.id('users'),
    remember: v.boolean(),
    acceptedPolicyVersion: v.optional(v.string()),
    acceptedAt: v.optional(v.number()),
  }).index('by_user', ['userId']),

  changaConsentPolicies: defineTable({
    policyVersion: v.string(),
    effectiveAt: v.number(),
    summaryText: v.string(),
    fullText: v.string(),
    requiredScopes: v.array(changaConsentScopeValidator),
    isActive: v.boolean(),
    createdBy: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_policyVersion', ['policyVersion'])
    .index('by_isActive', ['isActive']),

  changaConsentRecords: defineTable({
    userId: v.id('users'),
    submissionId: v.optional(v.id('changaSubmissions')),
    policyVersion: v.string(),
    scopes: v.array(changaConsentScopeValidator),
    attributionPreference: v.union(
      v.literal('public'),
      v.literal('private'),
      v.literal('pseudonymous')
    ),
    grantedAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index('by_user', ['userId'])
    .index('by_user_submission', ['userId', 'submissionId']),

  changaValidationAssignments: defineTable({
    submissionId: v.id('changaSubmissions'),
    assignedTo: v.optional(v.id('users')),
    roleRequired: changaValidatorRoleValidator,
    status: changaAssignmentStatusValidator,
    assignedAt: v.number(),
    completedAt: v.optional(v.number()),
    sourceRevision: v.optional(v.number()),
    reviewRound: v.optional(v.number()),
    requestKey: v.optional(v.string()),
    requestedBy: v.optional(v.id('users')),
  })
    .index('by_submission_status', ['submissionId', 'status'])
    .index('by_submission_revision_round_status', [
      'submissionId',
      'sourceRevision',
      'reviewRound',
      'status',
    ])
    .index('by_submission_request_key', ['submissionId', 'requestKey'])
    .index('by_requester_request_key', ['requestedBy', 'requestKey'])
    .index('by_assignedTo_status', ['assignedTo', 'status']),

  changaValidationVotes: defineTable({
    submissionId: v.id('changaSubmissions'),
    validatorId: v.id('users'),
    validatorRole: changaValidatorRoleValidator,
    vote: changaValidationVoteValidator,
    confidence: v.optional(v.number()),
    issueCodes: v.optional(v.array(v.string())),
    comment: v.optional(v.string()),
    suggestedFix: v.optional(v.string()),
    trustSnapshot: v.optional(v.number()),
    createdAt: v.number(),
    sourceRevision: v.optional(v.number()),
    reviewRound: v.optional(v.number()),
    requestKey: v.optional(v.string()),
  })
    .index('by_submission', ['submissionId'])
    .index('by_validator', ['validatorId'])
    .index('by_submission_revision_round', ['submissionId', 'sourceRevision', 'reviewRound'])
    .index('by_validator_submission_revision_round', [
      'validatorId',
      'submissionId',
      'sourceRevision',
      'reviewRound',
    ])
    .index('by_validator_request_key', ['validatorId', 'requestKey'])
    .index('by_submission_request_key', ['submissionId', 'requestKey']),

  changaDatasetReleases: defineTable({
    name: v.string(),
    version: v.string(),
    languageScope: v.optional(v.array(v.string())),
    criteria: v.optional(v.string()),
    exampleCount: v.number(),
    releaseNotes: v.optional(v.string()),
    createdAt: v.number(),
    createdBy: v.id('users'),
  })
    .index('by_version', ['version'])
    .index('by_createdAt', ['createdAt']),

  changaCuratedExamples: defineTable({
    sourceSubmissionId: v.id('changaSubmissions'),
    exampleType: changaExampleTypeValidator,
    languageCode: v.string(),
    dialectCode: v.optional(v.string()),
    regionCode: v.optional(v.string()),
    sourceText: v.optional(v.string()),
    targetText: v.optional(v.string()),
    transcriptText: v.optional(v.string()),
    contextText: v.optional(v.string()),
    audioAssetId: v.optional(v.id('changaSubmissionAssets')),
    qualityScore: v.optional(v.number()),
    reviewSummary: v.optional(v.string()),
    splitRecommendation: v.optional(changaSplitRecommendationValidator),
    releaseStatus: changaReleaseStatusValidator,
    datasetReleaseId: v.optional(v.id('changaDatasetReleases')),
    createdAt: v.number(),
  })
    .index('by_language_releaseStatus', ['languageCode', 'releaseStatus'])
    .index('by_releaseStatus_createdAt', ['releaseStatus', 'createdAt'])
    .index('by_sourceSubmission', ['sourceSubmissionId']),

  changaUserStats: defineTable({
    userId: v.id('users'),
    contributionCount: v.number(),
    validationCount: v.number(),
    acceptRate: v.number(),
    reviewAgreementRate: v.number(),
    trustScore: v.number(),
    streakDays: v.number(),
    lastActiveDate: v.optional(v.string()),
    topLanguages: v.optional(v.array(v.string())),
    badges: v.optional(v.array(v.string())),
  })
    .index('by_user', ['userId'])
    .index('by_trustScore', ['trustScore']),

  changaRoleGrants: defineTable({
    userId: v.id('users'),
    languageCode: v.optional(v.string()),
    role: changaRoleProgressionValidator,
    grantedBy: v.id('users'),
    status: changaRoleGrantStatusValidator,
    grantedAt: v.number(),
    expiresAt: v.optional(v.number()),
  })
    .index('by_user_language', ['userId', 'languageCode'])
    .index('by_role_status', ['role', 'status']),

  changaDecisions: defineTable({
    submissionId: v.id('changaSubmissions'),
    decision: v.union(
      v.literal('accepted'),
      v.literal('rejected'),
      v.literal('needs_fix'),
      v.literal('escalated'),
      v.literal('retired')
    ),
    reason: v.optional(v.string()),
    resolverId: v.id('users'),
    evidenceVersion: v.optional(v.string()),
    createdAt: v.number(),
    sourceRevision: v.optional(v.number()),
    reviewRound: v.optional(v.number()),
    requestKey: v.optional(v.string()),
    resolution: v.optional(
      v.union(
        v.literal('accepted'),
        v.literal('rejected'),
        v.literal('needs_fix'),
        v.literal('resume_peer_review')
      )
    ),
  })
    .index('by_submission', ['submissionId'])
    .index('by_resolver', ['resolverId'])
    .index('by_createdAt', ['createdAt'])
    .index('by_resolver_request_key', ['resolverId', 'requestKey'])
    .index('by_submission_revision_round', ['submissionId', 'sourceRevision', 'reviewRound'])
    .index('by_submission_request_key', ['submissionId', 'requestKey']),

  changaEvaluationSets: defineTable({
    name: v.string(),
    languageCode: v.string(),
    description: v.optional(v.string()),
    accessRole: v.union(v.literal('admin'), v.literal('moderator'), v.literal('expert')),
    isFrozen: v.boolean(),
    createdAt: v.number(),
    createdBy: v.id('users'),
  })
    .index('by_language', ['languageCode'])
    .index('by_isFrozen', ['isFrozen']),

  changaEvaluationItems: defineTable({
    evaluationSetId: v.id('changaEvaluationSets'),
    exampleId: v.id('changaCuratedExamples'),
    split: changaSplitRecommendationValidator,
    addedAt: v.number(),
    addedBy: v.id('users'),
  })
    .index('by_evaluationSet', ['evaluationSetId'])
    .index('by_example', ['exampleId']),

  changaReleaseMembers: defineTable({
    releaseId: v.id('changaDatasetReleases'),
    exampleId: v.id('changaCuratedExamples'),
    split: changaSplitRecommendationValidator,
    addedAt: v.number(),
  })
    .index('by_release', ['releaseId'])
    .index('by_example', ['exampleId']),

  changaInvites: defineTable({
    inviterUserId: v.id('users'),
    campaignId: v.optional(v.id('changaCampaigns')),
    inviteCode: v.string(),
    channel: v.optional(v.string()), // "whatsapp", "sms", "twitter", "clipboard", etc.
    clickCount: v.optional(v.number()),
    clickedAt: v.optional(v.number()),
    clickedByUserId: v.optional(v.id('users')),
    firstContributionAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_code', ['inviteCode'])
    .index('by_inviter', ['inviterUserId'])
    .index('by_inviter_campaign', ['inviterUserId', 'campaignId'])
    .index('by_campaign', ['campaignId']),

  reports: defineTable({
    type: v.union(v.literal('comment'), v.literal('link'), v.literal('post')),
    targetId: v.string(), // ID of the reported content
    targetContent: v.string(), // The actual content being reported
    contextTitle: v.string(), // Where it was reported from (e.g., "The Art of Ife")
    contextId: v.optional(v.string()), // ID of parent (story, post, etc)
    reasons: v.array(v.string()), // ['Spam', 'Hate Speech', etc]
    reporterId: v.id('users'),
    timestamp: v.number(),
    status: v.union(
      v.literal('pending'),
      v.literal('approved'),
      v.literal('hidden'),
      v.literal('deleted'),
      v.literal('warned')
    ),
    resolvedAt: v.optional(v.number()),
    resolvedBy: v.optional(v.id('users')),
    moderatorNotes: v.optional(v.string()),
  })
    .index('by_status', ['status'])
    .index('by_target', ['targetId'])
    .index('by_reporter', ['reporterId'])
    .index('by_timestamp', ['timestamp']),

  moderationActions: defineTable({
    reportId: v.id('reports'),
    moderatorId: v.id('users'),
    action: v.string(), // 'Hide', 'Delete', 'Approve', 'Warn User'
    timestamp: v.number(),
    notes: v.optional(v.string()),
  })
    .index('by_report', ['reportId'])
    .index('by_moderator', ['moderatorId'])
    .index('by_timestamp', ['timestamp']),

  followers: defineTable({
    followerId: v.id('users'),
    followingId: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_follower', ['followerId'])
    .index('by_following', ['followingId'])
    .index('by_follower_following', ['followerId', 'followingId']),

  communities: defineTable({
    name: v.string(),
    description: v.string(),
    avatar: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    memberCount: v.number(),
    isPrivate: v.boolean(),
    category: v.string(),
    createdBy: v.id('users'),
    createdAt: v.number(),
  }).index('by_category', ['category']),

  communityMembers: defineTable({
    communityId: v.id('communities'),
    userId: v.id('users'),
    role: v.union(v.literal('admin'), v.literal('moderator'), v.literal('member')),
    joinedAt: v.number(),
  })
    .index('by_community', ['communityId'])
    .index('by_community_user', ['communityId', 'userId'])
    .index('by_user', ['userId']),

  dmConversations: defineTable({
    participant1: v.id('users'),
    participant2: v.id('users'),
    lastMessage: v.string(), // Preview
    lastMessageTime: v.number(),
    unreadCountP1: v.number(),
    unreadCountP2: v.number(),
    typingUntilP1: v.optional(v.number()), // Timestamp when P1 typing expires
    typingUntilP2: v.optional(v.number()), // Timestamp when P2 typing expires
  })
    .index('by_participant1', ['participant1'])
    .index('by_participant2', ['participant2'])
    .index('by_lastMessage', ['lastMessageTime']),

  dmMessages: defineTable({
    conversationId: v.id('dmConversations'),
    senderId: v.id('users'),
    content: v.string(),
    image: v.optional(v.string()),
    isRead: v.boolean(),
    timestamp: v.number(),
  })
    .index('by_conversation', ['conversationId'])
    .index('by_timestamp', ['timestamp']),

  challenges: defineTable({
    title: v.string(),
    description: v.string(),
    type: v.string(),
    xpReward: v.number(),
    deadline: v.number(),
    createdBy: v.id('users'),
    status: v.union(v.literal('active'), v.literal('ended'), v.literal('upcoming')),
  }).index('by_status', ['status']),

  challengeEntries: defineTable({
    challengeId: v.id('challenges'),
    userId: v.id('users'),
    content: v.string(),
    submittedAt: v.number(),
    status: v.union(v.literal('pending'), v.literal('winner'), v.literal('rejected')),
  })
    .index('by_challenge', ['challengeId'])
    .index('by_user', ['userId']),

  comments: defineTable({
    targetType: v.union(v.literal('post'), v.literal('contribution')),
    targetId: v.string(),
    authorId: v.id('users'),
    content: v.string(),
    parentId: v.optional(v.id('comments')), // For nested replies
    likes: v.number(),
    dislikes: v.number(),
    timestamp: v.number(),
  })
    .index('by_target', ['targetType', 'targetId'])
    .index('by_author', ['authorId']),

  commentVotes: defineTable({
    commentId: v.id('comments'),
    userId: v.id('users'),
    vote: v.union(v.literal('up'), v.literal('down')),
  })
    .index('by_comment', ['commentId', 'userId'])
    .index('by_user', ['userId']),

  // Phase 3: Reposts table
  reposts: defineTable({
    userId: v.id('users'),
    postId: v.id('posts'),
    timestamp: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_post', ['postId'])
    .index('by_user_post', ['userId', 'postId']),

  // Phase 3: Bookmarks table
  bookmarks: defineTable({
    userId: v.id('users'),
    postId: v.id('posts'),
    timestamp: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_post', ['postId'])
    .index('by_user_post', ['userId', 'postId']),

  // Validations table - tracks user verification of posts
  validations: defineTable({
    userId: v.id('users'),
    postId: v.id('posts'),
    timestamp: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_post', ['postId'])
    .index('by_user_post', ['userId', 'postId']),

  // Generic sliding-window rate-limit counters. `key` identifies the
  // throttled scope (e.g. "ai:chat:user:<id>", "sms:<phone>", "guest-create").
  rateLimits: defineTable({
    key: v.string(),
    windowStart: v.number(),
    count: v.number(),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  // ── Subscription & Billing (Paystack) ──────────────────────────────────

  subscriptions: defineTable({
    userId: v.id('users'),
    plan: v.union(
      v.literal('free'),
      v.literal('learner'),
      v.literal('fluent'),
      v.literal('organization')
    ),
    status: v.union(
      v.literal('pending'),
      v.literal('active'),
      v.literal('past_due'),
      v.literal('canceled'),
      v.literal('expired')
    ),
    // Paystack references
    paystackCustomerCode: v.optional(v.string()),
    paystackSubscriptionCode: v.optional(v.string()),
    paystackPlanCode: v.optional(v.string()),
    // Billing periods
    currentPeriodStart: v.number(),
    currentPeriodEnd: v.number(),
    // For organization tier
    seatCount: v.optional(v.number()),
    customPriceCents: v.optional(v.number()),
    // Metadata
    createdAt: v.number(),
    updatedAt: v.number(),
    canceledAt: v.optional(v.number()),
    // Dunning
    failedPaymentAttempts: v.number(),
    lastFailedPaymentAt: v.optional(v.number()),
    nextRetryAt: v.optional(v.number()),
  })
    .index('by_user', ['userId'])
    .index('by_status', ['status'])
    .index('by_currentPeriodEnd', ['currentPeriodEnd']),

  // Sandbox records are not consulted by the live entitlement or receipt code.
  paystackSandboxOrders: defineTable({
    reference: v.string(),
    subject: v.string(),
    email: v.string(),
    status: v.union(v.literal('pending'), v.literal('not_paid'), v.literal('verified')),
    testReceiptId: v.optional(v.string()),
    verifiedAt: v.optional(v.number()),
  })
    .index('by_reference', ['reference'])
    .index('by_subject', ['subject']),

  billingEvents: defineTable({
    userId: v.id('users'),
    subscriptionId: v.id('subscriptions'),
    type: v.union(
      v.literal('subscription.created'),
      v.literal('subscription.renewed'),
      v.literal('subscription.upgraded'),
      v.literal('subscription.downgraded'),
      v.literal('subscription.canceled'),
      v.literal('payment.succeeded'),
      v.literal('payment.failed'),
      v.literal('payment.retried'),
      v.literal('usage.limit_reached')
    ),
    amountCents: v.number(),
    currency: v.string(),
    paystackReference: v.optional(v.string()),
    description: v.string(),
    metadata: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_subscription', ['subscriptionId'])
    .index('by_type', ['type'])
    .index('by_createdAt', ['createdAt']),

  // ── Discover ──────────────────────────────────────────────────────────────

  // Raw ingested items from external sources (temporary, pruned after 7 days)
  discoverRawItems: defineTable({
    processedAt: v.optional(v.number()),
    sourceId: v.string(), // "rss:nation-africa", "gdelt:event-123"
    sourceUrl: v.string(),
    title: v.string(),
    description: v.string(),
    publishedAt: v.number(),
    ingestedAt: v.number(),
    raw: v.string(), // full raw data JSON
    imageUrl: v.optional(v.string()),
    feedName: v.optional(v.string()),
    feedDomain: v.optional(v.string()),
  })
    .index('by_source_published', ['sourceId', 'publishedAt'])
    .index('by_ingested', ['ingestedAt'])
    .index('by_processed_ingested', ['processedAt', 'ingestedAt']),

  // Normalized items ready for clustering
  discoverItems: defineTable({
    rawItemId: v.id('discoverRawItems'),
    sourceDomain: v.string(),
    title: v.string(),
    description: v.string(),
    url: v.string(),
    publishedAt: v.number(),
    language: v.string(),
    country: v.string(),
    county: v.optional(v.string()),
    category: v.string(),
    entities: v.array(v.string()),
    imageUrl: v.optional(v.string()),
    status: v.string(), // "raw" | "clustered" | "enriched" | "archived"
  })
    .index('by_status', ['status'])
    .index('by_category_published', ['category', 'publishedAt'])
    .index('by_published', ['publishedAt']),

  // Clusters of articles about the same event
  discoverClusters: defineTable({
    topicTitle: v.string(),
    itemIds: v.array(v.id('discoverItems')),
    sourceDomains: v.array(v.string()),
    category: v.string(),
    country: v.string(),
    newestPublishedAt: v.number(),
    sourceCount: v.number(),
    status: v.string(), // "active" | "archived"
    trendScore: v.number(),
    summary: v.string(),
    whyTrending: v.string(),
    suggestedQuery: v.string(),
    imageUrl: v.optional(v.string()),
    cachedSources: v.optional(
      v.array(
        v.object({
          domain: v.string(),
          name: v.string(),
          url: v.string(),
          title: v.string(),
        })
      )
    ),
  })
    .index('by_status_trendScore', ['status', 'trendScore'])
    .index('by_category_status', ['category', 'status'])
    .index('by_newest', ['newestPublishedAt']),

  // User engagement with Discover topics
  discoverEngagement: defineTable({
    userId: v.id('users'),
    clusterId: v.id('discoverClusters'),
    action: v.string(), // "click" | "read" | "explore" | "save" | "share" | "dismiss"
    timestamp: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_cluster', ['clusterId']),

  // User interest scores per category
  discoverUserInterests: defineTable({
    userId: v.id('users'),
    category: v.string(),
    score: v.number(),
    updatedAt: v.number(),
  }).index('by_user', ['userId']),

  // Source reputation lookup
  discoverSourceReputation: defineTable({
    domain: v.string(),
    tier: v.number(),
    label: v.string(),
    trustScore: v.number(),
    isKenyan: v.boolean(),
    isAfrican: v.boolean(),
  }).index('by_domain', ['domain']),


  radaFollows: defineTable({
    userId: v.id('users'),
    kind: v.union(v.literal('writer'), v.literal('publisher')),
    key: v.string(),
  }).index('by_user_kind_key', ['userId', 'kind', 'key']),

  radaEditorialMeta: defineTable({
    url: v.string(),
    domain: v.string(),
    publishedAt: v.number(),
    writerKey: v.optional(v.string()),
  }).index('by_url', ['url']).index('by_published', ['publishedAt']),

  radaNewsState: defineTable({
    key: v.string(),
    checkedAt: v.number(),
    feedsChecked: v.number(),
  }).index('by_key', ['key']),
  // Independent writers / voices highlighted on Rada...
  radaWriters: defineTable({
    name: v.string(),
    bio: v.string(),
    topics: v.array(v.string()),
    platform: v.string(), // "Substack" | "Medium" | "Personal site" | etc.
    externalUrl: v.string(),
    avatarUrl: v.optional(v.string()),
    featured: v.boolean(),
    sortOrder: v.number(),
  })
    .index('by_featured', ['featured'])
    .index('by_sort', ['sortOrder']),

  // In-app feedback on AI responses (thumbs up/down, reasons, corrections)
  feedback: defineTable({
    userId: v.id('users'),
    messageId: v.optional(v.string()), // ID of the message being rated (client-generated or Convex _id)
    conversationId: v.optional(v.string()), // Conversation context
    type: v.union(v.literal('up'), v.literal('down')),
    reason: v.optional(v.string()), // Why the user rated down
    correction: v.optional(v.string()), // User's suggested fix
    contextType: v.union(
      v.literal('chat'),
      v.literal('translate'),
      v.literal('voice'),
      v.literal('tts'),
      v.literal('search')
    ),
    language: v.optional(v.string()), // Target language at time of feedback
    originalText: v.optional(v.string()), // The AI response that was rated
    // Short public reference the user can quote to support or a moderator.
    // Derived from the document id, so it is stable for the life of the row.
    code: v.optional(v.string()),
    // Set once the correction has been sent to Changa for community review.
    changaSubmissionId: v.optional(v.id('changaSubmissions')),
    timestamp: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_message', ['messageId'])
    .index('by_type', ['type'])
    .index('by_context', ['contextType'])
    .index('by_code', ['code']),

  // Monthly usage counters per user
  usageTracking: defineTable({
    userId: v.id('users'),
    periodStart: v.number(),
    periodEnd: v.number(),
    chatMessages: v.number(),
    translateRequests: v.number(),
    voiceMessages: v.number(),
    voiceMinutes: v.number(),
  }).index('by_user_period', ['userId', 'periodStart']),

  // Public waitlist — one-click join from the landing page.
  waitlist: defineTable({
    joinedVia: v.union(v.literal('clerk'), v.literal('guest')),
    clerkId: v.optional(v.string()),
    visitorId: v.optional(v.string()),
    position: v.optional(v.number()),
    joinedAt: v.number(),
  })
    .index('by_clerkId', ['clerkId'])
    .index('by_visitorId', ['visitorId']),

  musheneeWaitlist: defineTable({
    memberKey: v.string(),
  }).index('by_memberKey', ['memberKey']),

  // One row per waitlist for a live total without scanning registrations.
  waitlistStats: defineTable({
    key: v.string(),
    count: v.number(),
  }).index('by_key', ['key']),
});
