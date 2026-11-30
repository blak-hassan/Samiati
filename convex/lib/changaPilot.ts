import type { QueryCtx, MutationCtx } from '../_generated/server';
import type { Doc } from '../_generated/dataModel';

export type ChangaPilotLanguage = 'sheng' | 'sw' | 'en';
export type ChangaPilotTextTaskType =
  'lexicon_entry' | 'phrase_translation' | 'sentence_translation';

export type ChangaPilotPolicy = {
  subjects: ReadonlySet<string>;
  languages: ReadonlySet<ChangaPilotLanguage>;
};

export type ChangaPilotAccount = Pick<Doc<'users'>, '_id' | 'clerkId' | 'isGuest' | 'role'>;
export type ChangaPilotAccess = {
  account: ChangaPilotAccount;
  policy: ChangaPilotPolicy;
};
export type ChangaPilotCtx = QueryCtx | MutationCtx;

const LANGUAGES = new Set<ChangaPilotLanguage>(['sheng', 'sw', 'en']);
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
  if (!rawSubjects || rawSubjects.length > 30_000 || !rawLanguages || rawLanguages.length > 512) {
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

  const languageEntries = parseDelimited(rawLanguages);
  if (languageEntries.length === 0 || languageEntries.length > 3) return null;
  const languages = new Set<ChangaPilotLanguage>();
  for (const entry of languageEntries) {
    const language = normalizeChangaPilotLanguage(entry);
    if (!language || languages.has(language)) return null;
    languages.add(language);
  }

  return { subjects: new Set(subjectEntries), languages };
}

export async function requireChangaPilotAccount(
  ctx: ChangaPilotCtx,
  expectedClerkId?: string
): Promise<ChangaPilotAccess> {
  const policy = parseChangaPilotPolicy();
  if (!policy) throw new Error('Changa pilot unavailable');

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
    !policy.subjects.has(identity.subject)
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
  if (!isChangaPilotTextTaskType(taskType)) {
    throw new Error('Changa pilot task unavailable');
  }
  return language;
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
  if (!strongest) throw new Error('Changa reviewer access denied');
  return strongest;
}

export function requireChangaPilotManager(access: ChangaPilotAccess): void {
  if (access.account.role !== 'admin' && access.account.role !== 'moderator') {
    throw new Error('Changa manager access denied');
  }
}
