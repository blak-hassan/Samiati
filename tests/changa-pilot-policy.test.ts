import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ChangaPilotAccess,
  ChangaPilotCtx,
  ChangaPilotPolicy,
} from '../convex/lib/changaPilot';
import {
  isChangaPilotTextTaskType,
  normalizeChangaPilotLanguage,
  parseChangaPilotPolicy,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
  requireChangaPilotReviewer,
  requireChangaPilotTask,
} from '../convex/lib/changaPilot';

const policyEnv = {
  SAMIATI_ENABLE_CHANGA_PILOT: 'true',
  SAMIATI_CHANGA_PILOT_SUBJECTS: 'pilot_one, pilot-two\npilot_three',
  SAMIATI_CHANGA_PILOT_LANGUAGES: 'sheng',
};

function access(options: { role?: 'admin' | 'moderator' | 'member' } = {}): ChangaPilotAccess {
  return {
    account: {
      _id: 'user-id' as ChangaPilotAccess['account']['_id'],
      clerkId: 'pilot_one',
      isGuest: false,
      role: options.role ?? 'member',
    },
    policy: {
      subjects: new Set(['pilot_one']),
      languages: new Set(['sheng', 'sw', 'en']),
    },
  };
}

function reviewerContext(
  grants: Array<Record<string, unknown>>,
  onTake?: (n: number) => void,
  acceptedSubmissions: Array<Record<string, unknown>> = []
): ChangaPilotCtx {
  const db = {
    query: vi.fn((table?: string) => ({
      withIndex: vi.fn((name: string, build: (query: { eq: ReturnType<typeof vi.fn> }) => unknown) => {
        const indexQuery = { eq: vi.fn().mockReturnThis() };
        if (table === 'changaSubmissions') {
          expect(name).toBe('by_user_status');
          build(indexQuery);
          return {
            take: vi.fn(async () => acceptedSubmissions),
          };
        }
        expect(name).toBe('by_user_language');
        build(indexQuery);
        expect(indexQuery.eq.mock.calls).toEqual([
          ['userId', 'user-id'],
          ['languageCode', 'sheng'],
        ]);
        return {
          take: vi.fn(async (limit: number) => {
            onTake?.(limit);
            return grants;
          }),
        };
      }),
    })),
  };
  return { db } as unknown as ChangaPilotCtx;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Changa pilot policy parsing', () => {
  it('requires the exact true flag and valid, bounded server configuration', () => {
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_ENABLE_CHANGA_PILOT: 'TRUE' })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_ENABLE_CHANGA_PILOT: 'false' })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_ENABLE_TEXT_AI: 'false' })
    ).not.toBeNull();
    expect(parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_SUBJECTS: '' })).toBeNull();
    expect(parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_LANGUAGES: '' })).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_SUBJECTS: 'bad subject' })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_SUBJECTS: 'x'.repeat(30_001) })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_LANGUAGES: 'x'.repeat(513) })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({
        ...policyEnv,
        SAMIATI_CHANGA_PILOT_SUBJECTS: Array(202).fill('s').join(','),
      })
    ).toBeNull();
  });

  it('deduplicates cohort subjects and accepts only canonical languages plus sh', () => {
    const parsed = parseChangaPilotPolicy({
      ...policyEnv,
      SAMIATI_CHANGA_PILOT_SUBJECTS: 'pilot_one,pilot_one',
      SAMIATI_CHANGA_PILOT_LANGUAGES: 'sh,sw,en',
    });
    expect(parsed?.subjects).toEqual(new Set(['pilot_one']));
    expect(parsed?.languages).toEqual(new Set(['sheng', 'sw', 'en']));
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_LANGUAGES: 'sh,sheng' })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_LANGUAGES: 'SH' })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_LANGUAGES: 'en,fr' })
    ).toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_LANGUAGES: 'en,en' })
    ).toBeNull();
  });

  it('enforces subject count and length at their exact bounds', () => {
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_SUBJECTS: 's'.repeat(128) })
    ).not.toBeNull();
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_SUBJECTS: 's'.repeat(129) })
    ).toBeNull();
    const subjects = Array.from({ length: 200 }, (_, index) => `subject_${index}`);
    expect(
      parseChangaPilotPolicy({ ...policyEnv, SAMIATI_CHANGA_PILOT_SUBJECTS: subjects.join(',') })
        ?.subjects.size
    ).toBe(200);
    expect(
      parseChangaPilotPolicy({
        ...policyEnv,
        SAMIATI_CHANGA_PILOT_SUBJECTS: [...subjects, 'another'].join(','),
      })
    ).toBeNull();
  });

  it('normalizes only the explicit Sheng alias and admits fixed text task types', () => {
    expect(normalizeChangaPilotLanguage('sh')).toBe('sheng');
    expect(normalizeChangaPilotLanguage('sheng')).toBe('sheng');
    expect(normalizeChangaPilotLanguage('SH')).toBeNull();
    expect(normalizeChangaPilotLanguage('en ')).toBeNull();
    expect(normalizeChangaPilotLanguage('fr')).toBeNull();
    for (const type of ['lexicon_entry', 'phrase_translation', 'sentence_translation']) {
      expect(isChangaPilotTextTaskType(type)).toBe(true);
      expect(requireChangaPilotTask(access(), 'sh', type)).toBe('sheng');
    }
    for (const type of [
      'audio_reading',
      'transcription',
      'cultural_context',
      'dialect_mapping',
      'validation',
      undefined,
    ]) {
      expect(isChangaPilotTextTaskType(type)).toBe(false);
      expect(() => requireChangaPilotTask(access(), 'sheng', type)).toThrow();
    }
  });
});

describe('Changa pilot reviewer and manager permissions', () => {
  it('projects an admitted account without unrelated private profile fields', async () => {
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'pilot_one');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng');
    const account = {
      _id: 'user-id',
      clerkId: 'pilot_one',
      role: 'member',
      isGuest: false,
      email: 'private-profile-sentinel@example.test',
      settings: { privateNote: 'private-setting-sentinel' },
    };
    const ctx = {
      auth: { getUserIdentity: vi.fn(async () => ({ subject: 'pilot_one' })) },
      db: {
        query: vi.fn(() => ({ withIndex: vi.fn(() => ({ take: vi.fn(async () => [account]) })) })),
      },
    } as unknown as ChangaPilotCtx;
    const admitted = await requireChangaPilotAccount(ctx);
    expect(admitted.account).toEqual({
      _id: 'user-id',
      clerkId: 'pilot_one',
      role: 'member',
      isGuest: false,
    });
    expect(JSON.stringify(admitted.account)).not.toContain('private-profile-sentinel');
    expect(JSON.stringify(admitted.account)).not.toContain('private-setting-sentinel');
  });

  it('denies anonymous callers with enabled policy before reading accounts', async () => {
    for (const [key, value] of Object.entries(policyEnv)) vi.stubEnv(key, value);
    const query = vi.fn();
    const ctx = {
      auth: { getUserIdentity: vi.fn(async () => null) },
      db: { query },
    } as unknown as ChangaPilotCtx;
    await expect(requireChangaPilotAccount(ctx)).rejects.toThrow('Changa pilot access denied');
    expect(query).not.toHaveBeenCalled();
  });

  it('denies an inconsistent stored identity from a bounded account lookup', async () => {
    for (const [key, value] of Object.entries(policyEnv)) vi.stubEnv(key, value);
    const take = vi.fn(async () => [{ ...access().account, clerkId: 'another-subject' }]);
    const index = { eq: vi.fn().mockReturnThis() };
    const ctx = {
      auth: { getUserIdentity: vi.fn(async () => ({ subject: 'pilot_one' })) },
      db: {
        query: vi.fn(() => ({
          withIndex: vi.fn((name: string, build: (query: typeof index) => unknown) => {
            expect(name).toBe('by_clerkId');
            build(index);
            return { take };
          }),
        })),
      },
    } as unknown as ChangaPilotCtx;
    await expect(requireChangaPilotAccount(ctx)).rejects.toThrow('Changa pilot access denied');
    expect(index.eq).toHaveBeenCalledWith('clerkId', 'pilot_one');
    expect(take).toHaveBeenCalledWith(2);
  });

  it('denies an explicitly mismatched expected subject without querying the account', async () => {
    vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'pilot_one');
    vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sheng');
    const query = vi.fn();
    const ctx = {
      auth: { getUserIdentity: vi.fn(async () => ({ subject: 'pilot_one' })) },
      db: { query },
    } as unknown as ChangaPilotCtx;
    await expect(requireChangaPilotAccount(ctx, 'another-subject')).rejects.toThrow(
      'Changa pilot access denied'
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('requires an admitted exact language before a grant lookup', async () => {
    const policy: ChangaPilotPolicy = {
      subjects: new Set(['pilot_one']),
      languages: new Set(['sheng']),
    };
    const admitted = { ...access(), policy };
    const ctx = reviewerContext([{ role: 'community_reviewer', status: 'active' }]);
    await expect(requireChangaPilotReviewer(ctx, admitted, 'sw')).rejects.toThrow();
    expect(ctx.db.query).not.toHaveBeenCalled();
    expect(() => requireChangaPilotLanguage(admitted, undefined)).toThrow();
  });

  it('uses a bounded exact user-language index read and strongest active permission', async () => {
    const grants = [
      { languageCode: 'sheng', role: 'community_reviewer', status: 'active' },
      { languageCode: 'sheng', role: 'verified_expert', status: 'active', expiresAt: undefined },
    ];
    const ctx = reviewerContext(grants, (limit) => expect(limit).toBe(51));
    await expect(requireChangaPilotReviewer(ctx, access(), 'sheng')).resolves.toBe('expert');
  });

  it('ignores revoked, expired, zero, now, nonfinite, omitted-language and low-rank grants', async () => {
    const now = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const ctx = reviewerContext([
      { languageCode: 'sheng', role: 'verified_expert', status: 'revoked' },
      { languageCode: 'sheng', role: 'verified_expert', status: 'active', expiresAt: now - 1 },
      { languageCode: 'sheng', role: 'verified_expert', status: 'active', expiresAt: 0 },
      { languageCode: 'sheng', role: 'verified_expert', status: 'active', expiresAt: now },
      { languageCode: 'sheng', role: 'verified_expert', status: 'active', expiresAt: Number.NaN },
      {
        languageCode: 'sheng',
        role: 'verified_expert',
        status: 'active',
        expiresAt: Number.POSITIVE_INFINITY,
      },
      { languageCode: 'sheng', role: 'contributor', status: 'active' },
      { languageCode: 'sheng', role: 'trusted_contributor', status: 'active' },
    ]);
    await expect(requireChangaPilotReviewer(ctx, access(), 'sheng')).rejects.toThrow();
    await expect(
      requireChangaPilotReviewer(
        reviewerContext([{ role: 'community_reviewer', status: 'active' }]),
        access(),
        'sheng'
      )
    ).rejects.toThrow();
    await expect(
      requireChangaPilotReviewer(
        reviewerContext([
          {
            languageCode: 'sheng',
            role: 'community_reviewer',
            status: 'active',
            expiresAt: now + 1,
          },
        ]),
        access(),
        'sheng'
      )
    ).resolves.toBe('peer');
  });

  it('maps language moderator grants to moderator and denies role-history overflow', async () => {
    await expect(
      requireChangaPilotReviewer(
        reviewerContext([{ languageCode: 'sheng', role: 'language_moderator', status: 'active' }]),
        access(),
        'sheng'
      )
    ).resolves.toBe('moderator');
    await expect(
      requireChangaPilotReviewer(
        reviewerContext(
          Array.from({ length: 51 }, () => ({
            languageCode: 'sheng',
            role: 'community_reviewer',
            status: 'active',
          }))
        ),
        access(),
        'sheng'
      )
    ).rejects.toThrow();
  });

  it('grants global moderator status only for an already admitted language without a role read', async () => {
    const query = vi.fn();
    const ctx = { db: { query } } as unknown as ChangaPilotCtx;
    await expect(
      requireChangaPilotReviewer(ctx, access({ role: 'moderator' }), 'sheng')
    ).resolves.toBe('moderator');
    await expect(
      requireChangaPilotReviewer(ctx, access({ role: 'admin' }), 'fr')
    ).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
  });

  it('allows persisted global managers only after admission and never from client status fields', async () => {
    expect(() => requireChangaPilotManager(access({ role: 'admin' }))).not.toThrow();
    expect(() => requireChangaPilotManager(access({ role: 'moderator' }))).not.toThrow();
    expect(() => requireChangaPilotManager(access())).toThrow();
    const fake = {
      ...access(),
      account: { ...access().account, role: 'member', moderatorStatus: { isActive: true } },
    } as unknown as ChangaPilotAccess;
    expect(() => requireChangaPilotManager(fake)).toThrow();
  });
});
