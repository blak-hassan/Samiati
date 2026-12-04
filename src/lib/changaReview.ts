export type PeerReviewVerdict =
  | 'accept'
  | 'minor_fix'
  | 'reject'
  | 'wrong_language'
  | 'duplicate'
  | 'unsafe';

export type ReviewIssueChipCode =
  | 'spelling_orthography'
  | 'unnatural_phrasing'
  | 'wrong_dialect_register'
  | 'meaning_mismatch'
  | 'incomplete_context'
  | 'literal_translation'
  | 'audio_quality'
  | 'spoken_prompt_mismatch';

export const PEER_REVIEW_VERDICTS: ReadonlyArray<{
  value: PeerReviewVerdict;
  label: string;
  shortLabel: string;
  shortcut: string;
  description: string;
  requiresFeedback?: boolean;
}> = [
  {
    value: 'accept',
    label: 'Accept',
    shortLabel: 'Accept',
    shortcut: '1',
    description: 'Accurate meaning, natural wording, right language.',
  },
  {
    value: 'minor_fix',
    label: 'Needs a small fix',
    shortLabel: 'Needs fix',
    shortcut: '2',
    description: 'Good core meaning, but needs a small spelling, phrasing, or context improvement.',
    requiresFeedback: true,
  },
  {
    value: 'reject',
    label: 'Inaccurate',
    shortLabel: 'Inaccurate',
    shortcut: '3',
    description: 'Meaning does not match the prompt or is clearly mistranslated.',
    requiresFeedback: true,
  },
  {
    value: 'wrong_language',
    label: 'Wrong language',
    shortLabel: 'Wrong language',
    shortcut: '4',
    description: 'Submitted in a different language than requested.',
  },
  {
    value: 'duplicate',
    label: 'Duplicate',
    shortLabel: 'Duplicate',
    shortcut: '5',
    description: 'Repeats the prompt verbatim or duplicates an existing entry.',
  },
  {
    value: 'unsafe',
    label: 'Unsafe content',
    shortLabel: 'Unsafe',
    shortcut: '6',
    description: 'Contains harassment, personal info, spam, or harmful content.',
  },
] as const;

export const REVIEW_ISSUE_CHIPS: ReadonlyArray<{
  code: ReviewIssueChipCode;
  label: string;
}> = [
  { code: 'spelling_orthography', label: 'Spelling / orthography' },
  { code: 'unnatural_phrasing', label: 'Unnatural phrasing' },
  { code: 'wrong_dialect_register', label: 'Wrong dialect / register' },
  { code: 'meaning_mismatch', label: 'Meaning mismatch' },
  { code: 'incomplete_context', label: 'Incomplete context' },
  { code: 'literal_translation', label: 'Too literal' },
] as const;

export const AUDIO_REVIEW_ISSUE_CHIPS: typeof REVIEW_ISSUE_CHIPS = [
  { code: 'audio_quality', label: 'Sound quality' },
  { code: 'spoken_prompt_mismatch', label: 'Spoken words differ' },
  { code: 'wrong_dialect_register', label: 'Language or variety mismatch' },
];

export const VERDICTS_REQUIRING_FEEDBACK: ReadonlySet<PeerReviewVerdict> = new Set([
  'minor_fix',
  'reject',
]);

export const MODERATION_REASON_TEMPLATES: ReadonlyArray<{
  label: string;
  text: string;
  suggestedResolution?: 'accepted' | 'rejected' | 'needs_fix' | 'resume_peer_review';
}> = [
  {
    label: 'Verified accurate',
    text: 'Verified meaning and spelling against natural everyday usage.',
    suggestedResolution: 'accepted',
  },
  {
    label: 'Dialect accepted',
    text: 'Accepted as valid regional dialect phrasing matching the prompt.',
    suggestedResolution: 'accepted',
  },
  {
    label: 'Minor spelling / phrasing fix',
    text: 'Core meaning is close; requested a small spelling or natural-phrasing update.',
    suggestedResolution: 'needs_fix',
  },
  {
    label: 'Meaning mismatch',
    text: 'Submitted text does not accurately preserve the meaning of the prompt.',
    suggestedResolution: 'rejected',
  },
  {
    label: 'Send back to peers',
    text: 'Returning to peer review for fresh independent verification.',
    suggestedResolution: 'resume_peer_review',
  },
  {
    label: 'Policy / safety rejection',
    text: 'Entry does not meet community safety or language guidelines.',
    suggestedResolution: 'rejected',
  },
] as const;

export const REVIEW_SESSION_GOAL = 10;

export function verdictRequiresFeedback(verdict: PeerReviewVerdict | null): boolean {
  return verdict !== null && VERDICTS_REQUIRING_FEEDBACK.has(verdict);
}

export function hasRequiredReviewFeedback(
  verdict: PeerReviewVerdict | null,
  issueCodes: readonly string[],
  comment: string
): boolean {
  if (!verdictRequiresFeedback(verdict)) return true;
  return issueCodes.length > 0 || comment.trim().length > 0;
}

export function getReviewRubric(taskType: string, languageName: string): string[] {
  switch (taskType) {
    case 'audio_reading':
      return [
        'Listen for clear speech without background voices or heavy noise.',
        `The speaker uses ${languageName} and says the prompted phrase or the written word.`,
        'Natural local pronunciation is welcome. Report sound quality separately from language issues.',
      ];
    case 'lexicon_entry':
    case 'Vocabulary':
    case 'Word':
      return [
        `Entry is a genuine word or expression in ${languageName} with clear spelling.`,
        'Meaning/gloss accurately explains how speakers use the word.',
        'Register, part of speech, or dialect notes make sense (no spam or wrong language).',
      ];
    case 'sentence_translation':
    case 'Proverb':
    case 'Story':
      return [
        'Full sentence meaning, tone, and nuance match the prompt accurately.',
        `Reads naturally in ${languageName} rather than a stiff word-for-word translation.`,
        'Spelling, punctuation, and context are clear with no unsafe or off-language text.',
      ];
    case 'cultural_context':
      return [
        'Cultural context is respectful, clear, and grounded in real usage.',
        `Examples and phrasing accurately reflect ${languageName} conventions.`,
        'Free of personal info, stereotypes, or off-topic content.',
      ];
    case 'dialect_mapping':
      return [
        `Variant accurately matches the stated dialect or region of ${languageName}.`,
        'Equivalent meaning matches the reference term without distortion.',
        'Spelling is consistent and free of duplicate or wrong-language entries.',
      ];
    case 'phrase_translation':
    case 'Translation':
    default:
      return [
        'Meaning matches the prompt accurately.',
        `Reads naturally in ${languageName}.`,
        'No wrong language, duplicate text, or unsafe content.',
      ];
  }
}

const VOTE_LABELS: Record<string, string> = {
  accept: 'Accept',
  minor_fix: 'Needs a small fix',
  reject: 'Inaccurate',
  wrong_language: 'Wrong language',
  duplicate: 'Duplicate',
  unsafe: 'Unsafe content',
  audio_quality: 'Sound quality',
  spoken_prompt_mismatch: 'Spoken words differ',
  unclear_audio: 'Unclear sample',
};

export function formatReviewVoteLabel(vote: string): string {
  return VOTE_LABELS[vote] ?? vote.replaceAll('_', ' ');
}

const ISSUE_CODE_LABELS: Record<string, string> = {
  spelling_orthography: 'Spelling / orthography',
  unnatural_phrasing: 'Unnatural phrasing',
  wrong_dialect_register: 'Wrong dialect / register',
  meaning_mismatch: 'Meaning mismatch',
  incomplete_context: 'Incomplete context',
  literal_translation: 'Too literal',
  wrong_language: 'Wrong language',
  duplicate: 'Duplicate',
  unsafe: 'Unsafe content',
};

export function formatReviewIssueCode(code: string): string {
  return ISSUE_CODE_LABELS[code] ?? code.replaceAll('_', ' ');
}

const QUALITY_FLAG_LABELS: Record<string, string> = {
  potential_duplicate: 'Potential duplicate match',
  pii_detected: 'Possible personal information',
  profanity_detected: 'Flagged wording',
  language_mismatch: 'Language check warning',
  too_short: 'Very short answer',
  needs_adjudication: 'Needs moderator adjudication',
};

export function formatQualityFlagLabel(flag: string): string {
  return QUALITY_FLAG_LABELS[flag] ?? flag.replaceAll('_', ' ');
}

const PROCESSOR_LABELS: Record<string, string> = {
  basic_task_check: 'Basic task check',
  language_id: 'Language detection',
  duplicate_detection: 'Duplicate check',
  moderation: 'Safety moderation check',
};

export function formatProcessorLabel(processor: string): string {
  return PROCESSOR_LABELS[processor] ?? processor.replaceAll('_', ' ');
}

const TRIAGE_REASON_LABELS: Record<string, string> = {
  vote_split: 'Vote split',
  peer_escalation: 'Peer escalation',
  flagged: 'Flagged check',
  held: 'Held entry',
};

export function formatTriageReasonLabel(reason: string | undefined): string {
  if (!reason) return 'Needs review';
  return TRIAGE_REASON_LABELS[reason] ?? reason.replaceAll('_', ' ');
}

const DECISION_LABELS: Record<string, string> = {
  accepted: 'Accepted',
  rejected: 'Rejected',
  needs_fix: 'Needs fix',
  escalated: 'Escalated',
  retired: 'Retired',
  resume_peer_review: 'Resumed peer review',
};

export function formatModerationDecisionLabel(
  decision: string,
  resolution?: string
): string {
  if (resolution && DECISION_LABELS[resolution]) return DECISION_LABELS[resolution];
  return DECISION_LABELS[decision] ?? decision.replaceAll('_', ' ');
}

export function getReviewerBadge(totalReviews: number, agreementRate: number | null): string {
  if (totalReviews >= 50 && (agreementRate === null || agreementRate >= 85)) {
    return 'Language Guardian';
  }
  if (totalReviews >= 25 && (agreementRate === null || agreementRate >= 80)) {
    return 'Trusted Verifier';
  }
  if (totalReviews >= 10) {
    return 'Steady Reviewer';
  }
  if (totalReviews >= 1) {
    return 'Active Reviewer';
  }
  return 'New Reviewer';
}
