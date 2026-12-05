import type { QueryCtx, MutationCtx } from '../_generated/server';
import type { Doc } from '../_generated/dataModel';
import { isCapabilityEnabled } from './capabilities';
import { FIRST_PUBLIC_TEXT_POLICY_VERSION, isPrivateReviewOnly } from '../changa/privateReviewMode';

export type ChangaPilotLanguage =
  | 'sheng'
  | 'sw'
  | 'en'
  | 'ki'
  | 'luo'
  | 'luy'
  | 'kam'
  | 'kln'
  | 'mer'
  | 'mas'
  | 'guz'
  | 'so';
export type ChangaPilotTextTaskType =
  'lexicon_entry' | 'phrase_translation' | 'sentence_translation';

export type ChangaPilotPolicy = {
  subjects: ReadonlySet<string>;
  languages: ReadonlySet<ChangaPilotLanguage>;
  openAccess?: boolean;
};

export function isChangaPilotSubjectAdmitted(
  policy: ChangaPilotPolicy,
  clerkId: string
): boolean {
  return Boolean(policy.openAccess) || policy.subjects.has(clerkId);
}

export type ChangaPilotAccount = Pick<Doc<'users'>, '_id' | 'clerkId' | 'isGuest' | 'role'>;
export type ChangaPilotAccess = {
  account: ChangaPilotAccount;
  policy: ChangaPilotPolicy;
};
export type ChangaPilotCtx = QueryCtx | MutationCtx;

const LANGUAGES = new Set<ChangaPilotLanguage>([
  'sheng',
  'sw',
  'en',
  'ki',
  'luo',
  'luy',
  'kam',
  'kln',
  'mer',
  'mas',
  'guz',
  'so',
]);
const TEXT_TASK_TYPES = new Set<ChangaPilotTextTaskType>([
  'lexicon_entry',
  'phrase_translation',
  'sentence_translation',
]);
const SUBJECT_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function parseDelimited(value: string): string[] {
  return value
    .split(/[\r\n,]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function normalizeChangaPilotLanguage(value: unknown): ChangaPilotLanguage | null {
  if (typeof value !== 'string') return null;
  if (value === 'sh') return 'sheng';
  return LANGUAGES.has(value as ChangaPilotLanguage) ? (value as ChangaPilotLanguage) : null;
}

export function isChangaPilotTextTaskType(value: unknown): value is ChangaPilotTextTaskType {
  return typeof value === 'string' && TEXT_TASK_TYPES.has(value as ChangaPilotTextTaskType);
}

export function parseChangaPilotPolicy(
  env: Record<string, string | undefined> = process.env
): ChangaPilotPolicy | null {
  if (env.SAMIATI_ENABLE_CHANGA_PILOT !== 'true') return null;

  const rawSubjects = env.SAMIATI_CHANGA_PILOT_SUBJECTS;
  const rawLanguages = env.SAMIATI_CHANGA_PILOT_LANGUAGES;
  const openAccess =
    env.SAMIATI_CHANGA_OPEN_ACCESS === 'true' || rawSubjects?.trim() === '*';
  if (openAccess && env.SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY === 'true') {
    // An explicit bounded public text round is separate from the legacy open
    // switch. Refuse conflicting media, worker or dataset-release settings.
    if (
      env.SAMIATI_CHANGA_PUBLIC_TEXT_ROUND !== 'true' ||
      env.SAMIATI_CHANGA_OPEN_ACCESS !== 'true' ||
      rawSubjects?.trim() === '*' ||
      rawLanguages?.trim() !== 'sw' ||
      env.SAMIATI_ENABLE_CHANGA_AUDIO === 'true' ||
      env.SAMIATI_ENABLE_CHANGA_WORKER === 'true' ||
      env.SAMIATI_ENABLE_DATASET_RELEASE === 'true'
    ) return null;
  }
  if (!rawLanguages || rawLanguages.length > 512) {
    return null;
  }

  let subjects = new Set<string>();
  if (!openAccess) {
    if (!rawSubjects || rawSubjects.length > 30_000) {
      return null;
    }
    const subjectEntries = parseDelimited(rawSubjects);
    if (
      subjectEntries.length === 0 ||
      subjectEntries.length > 200 ||
      subjectEntries.some((subject) => !SUBJECT_PATTERN.test(subject))
    ) {
      return null;
    }
    subjects = new Set(subjectEntries);
  }

  const languageEntries = parseDelimited(rawLanguages);
  if (languageEntries.length === 0 || languageEntries.length > LANGUAGES.size) return null;
  const languages = new Set<ChangaPilotLanguage>();
  for (const entry of languageEntries) {
    const language = normalizeChangaPilotLanguage(entry);
    if (!language || languages.has(language)) return null;
    languages.add(language);
  }

  return openAccess ? { subjects, languages, openAccess: true } : { subjects, languages };
}

export async function requireChangaPilotAccount(
  ctx: ChangaPilotCtx,
  expectedClerkId?: string
): Promise<ChangaPilotAccess> {
  const policy = parseChangaPilotPolicy();
  if (!policy) throw new Error('Changa pilot unavailable');

  if (policy.openAccess && isPrivateReviewOnly()) {
    const active = await ctx.db.query('changaConsentPolicies')
      .withIndex('by_isActive', (q) => q.eq('isActive', true)).take(2);
    const [published] = active;
    if (
      active.length !== 1 || published.policyVersion !== FIRST_PUBLIC_TEXT_POLICY_VERSION ||
      published.effectiveAt > Date.now() ||
      published.requiredScopes.length !== 1 ||
      published.requiredScopes[0] !== 'collection_storage'
    ) throw new Error('Changa pilot unavailable');
  }
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || (expectedClerkId !== undefined && expectedClerkId !== identity.subject)) {
    throw new Error('Changa pilot access denied');
  }
  const accounts = await ctx.db
    .query('users')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
    .take(2);
  const account = accounts.length === 1 ? accounts[0] : null;
  if (
    !account ||
    account.clerkId !== identity.subject ||
    account.isGuest ||
    !isChangaPilotSubjectAdmitted(policy, identity.subject)
  ) {
    throw new Error('Changa pilot access denied');
  }
  return {
    account: {
      _id: account._id,
      clerkId: account.clerkId,
      isGuest: account.isGuest,
      role: account.role,
    },
    policy,
  };
}

export function requireChangaPilotLanguage(
  access: ChangaPilotAccess,
  languageCode: unknown
): ChangaPilotLanguage {
  const language = normalizeChangaPilotLanguage(languageCode);
  if (!language || !access.policy.languages.has(language)) {
    throw new Error('Changa pilot language unavailable');
  }
  return language;
}

export function requireChangaPilotTask(
  access: ChangaPilotAccess,
  languageCode: unknown,
  taskType: unknown
): ChangaPilotLanguage {
  const language = requireChangaPilotLanguage(access, languageCode);
  if (
    !isChangaPilotTextTaskType(taskType) &&
    !(taskType === 'audio_reading' && isCapabilityEnabled('changaAudio'))
  ) {
    throw new Error('Changa pilot task unavailable');
  }
  return language;
}

export const CHANGA_REVIEWER_UNLOCK_THRESHOLD = 3;

export async function countAcceptedContributions(
  ctx: ChangaPilotCtx,
  userId: ChangaPilotAccount['_id'],
  cap = CHANGA_REVIEWER_UNLOCK_THRESHOLD
): Promise<number> {
  const fetchLimit = Math.max(cap + 5, 10);
  const [validated, curated] = await Promise.all([
    ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_status', (q) => q.eq('userId', userId).eq('status', 'validated'))
      .take(fetchLimit),
    ctx.db
      .query('changaSubmissions')
      .withIndex('by_user_status', (q) => q.eq('userId', userId).eq('status', 'curated'))
      .take(fetchLimit),
  ]);
  let count = 0;
  for (const row of validated) {
    if (row.withdrawnAt === undefined) count += 1;
  }
  for (const row of curated) {
    if (row.withdrawnAt === undefined) count += 1;
  }
  return count;
}

export function hasRevokedReviewerGrantForLanguage(
  grants: ReadonlyArray<Doc<'changaRoleGrants'>>,
  language: ChangaPilotLanguage
): boolean {
  return grants.some(
    (grant) =>
      grant.languageCode === language &&
      grant.status === 'revoked' &&
      (grant.role === 'community_reviewer' ||
        grant.role === 'verified_expert' ||
        grant.role === 'language_moderator')
  );
}

export function canAutoUnlockChangaReview(policy: ChangaPilotPolicy): boolean {
  return !(policy.openAccess && isPrivateReviewOnly());
}

export async function requireChangaPilotReviewer(
  ctx: ChangaPilotCtx,
  access: ChangaPilotAccess,
  languageCode: unknown
): Promise<'peer' | 'expert' | 'moderator'> {
  const language = requireChangaPilotLanguage(access, languageCode);
  if (access.account.role === 'admin' || access.account.role === 'moderator') return 'moderator';

  const grants = await ctx.db
    .query('changaRoleGrants')
    .withIndex('by_user_language', (q) =>
      q.eq('userId', access.account._id).eq('languageCode', language)
    )
    .take(51);
  if (grants.length > 50) throw new Error('Changa reviewer access denied');

  const now = Date.now();
  let strongest: 'peer' | 'expert' | 'moderator' | null = null;
  for (const grant of grants) {
    if (
      grant.languageCode !== language ||
      grant.status !== 'active' ||
      (grant.expiresAt !== undefined &&
        (!Number.isFinite(grant.expiresAt) || grant.expiresAt <= now))
    ) {
      continue;
    }
    const role =
      grant.role === 'language_moderator'
        ? 'moderator'
        : grant.role === 'verified_expert'
          ? 'expert'
          : grant.role === 'community_reviewer'
            ? 'peer'
            : null;
    if (role === 'moderator') return role;
    if (role === 'expert') strongest = 'expert';
    else if (role === 'peer' && strongest === null) strongest = 'peer';
  }
  if (strongest) return strongest;

  // Auto-unlock peer review for any signed-in user with at least 3 accepted contributions,
  // unless an explicit reviewer/expert/moderator grant for this language was revoked.
  if (
    canAutoUnlockChangaReview(access.policy) &&
    !hasRevokedReviewerGrantForLanguage(grants, language)
  ) {
    const accepted = await countAcceptedContributions(
      ctx,
      access.account._id,
      CHANGA_REVIEWER_UNLOCK_THRESHOLD
    );
    if (accepted >= CHANGA_REVIEWER_UNLOCK_THRESHOLD) {
      return 'peer';
    }
  }

  throw new Error('Changa reviewer access denied');
}

export function requireChangaPilotManager(access: ChangaPilotAccess): void {
  if (access.account.role !== 'admin' && access.account.role !== 'moderator') {
    throw new Error('Changa manager access denied');
  }
}

export async function hasLanguageModeratorGrant(
  ctx: ChangaPilotCtx,
  userId: ChangaPilotAccount['_id'],
  language: ChangaPilotLanguage
): Promise<boolean> {
  const grants = await ctx.db
    .query('changaRoleGrants')
    .withIndex('by_user_language', (q) => q.eq('userId', userId).eq('languageCode', language))
    .take(51);
  if (grants.length > 50) return false;
  const now = Date.now();
  return grants.some(
    (grant) =>
      grant.languageCode === language &&
      grant.status === 'active' &&
      grant.role === 'language_moderator' &&
      (grant.expiresAt === undefined ||
        (Number.isFinite(grant.expiresAt) && grant.expiresAt > now))
  );
}

export async function listChangaManagedLanguages(
  ctx: ChangaPilotCtx,
  access: ChangaPilotAccess
): Promise<ChangaPilotLanguage[]> {
  const languages = [...access.policy.languages];
  if (access.account.role === 'admin' || access.account.role === 'moderator') {
    return languages;
  }
  const managed: ChangaPilotLanguage[] = [];
  for (const language of languages) {
    if (await hasLanguageModeratorGrant(ctx, access.account._id, language)) {
      managed.push(language);
    }
  }
  return managed;
}

export async function requireChangaLanguageManager(
  ctx: ChangaPilotCtx,
  access: ChangaPilotAccess,
  languageCode: unknown
): Promise<ChangaPilotLanguage> {
  const language = requireChangaPilotLanguage(access, languageCode);
  if (access.account.role === 'admin' || access.account.role === 'moderator') {
    return language;
  }
  if (await hasLanguageModeratorGrant(ctx, access.account._id, language)) {
    return language;
  }
  throw new Error('Changa manager access denied');
}
