import { afterEach, describe, expect, it, vi } from 'vitest';
import { enforceAiQuota } from '../convex/lib/aiSecurity';
import { admitAiAccount, parseAiAllowlist } from '../convex/lib/betaAccess';
import type { AiService } from '../convex/lib/aiQuota';

type User = { clerkId: string; isGuest?: boolean; role?: string };
type RateLimitDoc = {
  _id: string;
  key: string;
  windowStart: number;
  count: number;
  updatedAt: number;
};
type Query = {
  withIndex: (
    name: string,
    build?: (q: { eq: (field: string, value: unknown) => unknown }) => unknown
  ) => Query;
  unique: () => Promise<User | null>;
  collect: () => Promise<RateLimitDoc[]>;
};
type FakeContext = {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
  db: {
    query: (table: string) => Query;
    insert: (table: string, value: Omit<RateLimitDoc, '_id'>) => Promise<string>;
    patch: (id: string, value: Partial<RateLimitDoc>) => Promise<void>;
    delete: (id: string) => Promise<void>;
  };
  operations: string[];
  counters: RateLimitDoc[];
};
const mutationHandler = (
  enforceAiQuota as unknown as {
    _handler: (
      ctx: FakeContext,
      args: {
        service: 'chat' | 'search' | 'translate' | 'tts' | 'asr';
        subject: string;
        tier: 'free' | 'learner' | 'fluent' | 'organization';
      }
    ) => Promise<{ allowed: boolean; message: string | null }>;
  }
)._handler;

function context(identity: string | null, user: User | null): FakeContext {
  const operations: string[] = [];
  const counters: RateLimitDoc[] = [];
  const ctx = {
    auth: {
      getUserIdentity: vi.fn(async () => (identity === null ? null : { subject: identity })),
    },
    operations,
    counters,
    db: {
      query: (table: string) => {
        operations.push(`query:${table}`);
        let index = '';
        let indexedKey: string | undefined;
        return {
          withIndex(
            name: string,
            build?: (q: { eq: (field: string, value: unknown) => unknown }) => unknown
          ) {
            index = name;
            build?.({
              eq: (field, value) => {
                operations.push(`eq:${table}:${field}:${String(value)}`);
                if (field === 'key' && typeof value === 'string') indexedKey = value;
                return null;
              },
            });
            return this;
          },
          unique: async () => {
            operations.push('unique:users');
            return index === 'by_clerkId' ? user : null;
          },
          collect: async () => {
            operations.push('collect:rateLimits');
            return table === 'rateLimits' && index === 'by_key'
              ? counters.filter((counter) => counter.key === indexedKey)
              : [];
          },
        };
      },
      insert: async (table: string, value: Omit<RateLimitDoc, '_id'>) => {
        operations.push(`insert:${table}`);
        const id = `counter-${counters.length + 1}`;
        counters.push({ ...value, _id: id });
        return id;
      },
      patch: async (id: string, value: Partial<RateLimitDoc>) => {
        operations.push('patch:rateLimits');
        const current = counters.find((counter) => counter._id === id);
        if (current) Object.assign(current, value);
      },
      delete: async (id: string) => {
        operations.push('delete:rateLimits');
        const index = counters.findIndex((counter) => counter._id === id);
        if (index >= 0) counters.splice(index, 1);
      },
    },
  } satisfies FakeContext;
  return ctx;
}

const args = (subject = 'user_123', service: AiService = 'chat') => ({
  service,
  subject,
  tier: 'free' as const,
});

afterEach(() => vi.unstubAllEnvs());

describe('AI admission policy', () => {
  it('parses only bounded opaque exact subjects and fails closed on malformed policy', () => {
    expect([...(parseAiAllowlist('user_123,\nuser-456') ?? [])]).toEqual(['user_123', 'user-456']);
    expect(parseAiAllowlist(undefined)).toBeNull();
    expect(parseAiAllowlist(' ')).toBeNull();
    expect(parseAiAllowlist('user_123,*')).toBeNull();
    expect(parseAiAllowlist(`user_${'x'.repeat(130)}`)).toBeNull();
    expect(parseAiAllowlist(Array.from({ length: 201 }, (_, i) => `u${i}`).join(','))).toBeNull();
  });

  it.each([
    ['anonymous identity', null, null, 'user_123'],
    ['missing database user', 'user_123', null, 'user_123'],
    ['guest account', 'user_123', { clerkId: 'user_123', isGuest: true }, 'user_123'],
    ['caller subject mismatch', 'user_123', { clerkId: 'user_123' }, 'other_user'],
    ['noninvited administrator', 'user_123', { clerkId: 'user_123', role: 'admin' }, 'user_123'],
  ] as const)(
    'rejects %s before reading or writing quota counters',
    async (_case, identity, user, subject) => {
      vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'user-allowed');
      const ctx = context(identity, user);
      const result = await mutationHandler(ctx, args(subject));
      expect(result.allowed).toBe(false);
      expect(result.message).toBeTruthy();
      expect(ctx.operations.some((op) => op.includes('rateLimits'))).toBe(false);
      expect(JSON.stringify(result)).not.toContain('user_123');
    }
  );

  it('denies malformed or absent server policy without echoing policy data', async () => {
    const ctx = context('user_123', { clerkId: 'user_123' });
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'user_123,*');
    const result = await mutationHandler(ctx, args());
    expect(result.allowed).toBe(false);
    expect(JSON.stringify(result)).not.toContain('user_123');
    expect(ctx.operations.some((op) => op.includes('rateLimits'))).toBe(false);
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', '');
    expect((await mutationHandler(ctx, args())).allowed).toBe(false);
  });

  it('admits an exact invited account and uses the existing hourly and daily counters', async () => {
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'other,user_123');
    vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'true');
    const ctx = context('user_123', { clerkId: 'user_123', role: 'member' });
    const result = await mutationHandler(ctx, args());
    expect(result).toEqual({ allowed: true, message: null });
    expect(ctx.counters).toHaveLength(2);
    expect(ctx.counters.map(({ key }) => key)).toEqual([
      expect.stringMatching(/^ai:chat:hourly:user_123$/),
      expect.stringMatching(/^ai:chat:daily:user_123$/),
    ]);
  });

  it('admits legacy-only diagnostics under the same exact account allowlist', async () => {
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'user_123');
    vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'false');
    vi.stubEnv('SAMIATI_ENABLE_LEGACY_AI', 'true');
    const ctx = context('user_123', { clerkId: 'user_123', role: 'admin' });
    expect((await mutationHandler(ctx, args())).allowed).toBe(true);
    expect(ctx.counters).toHaveLength(2);
    const uninvited = context('user_123', { clerkId: 'user_123', role: 'admin' });
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'someone_else');
    expect((await mutationHandler(uninvited, args())).allowed).toBe(false);
    expect(uninvited.counters).toHaveLength(0);
  });

  it('does not let legacy flag enable text service quota when managed text is on', async () => {
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'user_123');
    vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'true');
    vi.stubEnv('SAMIATI_ENABLE_LEGACY_AI', 'true');
    const ctx = context('user_123', { clerkId: 'user_123' });
    expect((await mutationHandler(ctx, args())).allowed).toBe(true);
  });

  it.each(['chat', 'search', 'translate'] as const)(
    'blocks %s when text capability is off before quota access',
    async (service) => {
      vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'user_123');
      vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'false');
      const ctx = context('user_123', { clerkId: 'user_123' });
      const result = await mutationHandler(ctx, args('user_123', service));
      expect(result.allowed).toBe(false);
      expect(ctx.operations.some((op) => op.includes('rateLimits'))).toBe(false);
    }
  );

  it('keeps voice admission tied to the same invited account and separate voice switch', async () => {
    vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'user_123');
    vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'false');
    const admitted = context('user_123', { clerkId: 'user_123' });
    expect((await mutationHandler(admitted, args('user_123', 'tts'))).allowed).toBe(true);
    expect(admitted.counters).toHaveLength(2);
    const rejected = context('user_123', { clerkId: 'user_123' });
    expect((await mutationHandler(rejected, args('other_user', 'asr'))).allowed).toBe(false);
    expect(rejected.operations.some((op) => op.includes('rateLimits'))).toBe(false);
  });

  it('does not grant administrator or substring matches in the pure policy', () => {
    const noninvitedAdmin: User = { clerkId: 'prefix-user_123-suffix', role: 'admin' };
    const invitedAdmin: User = { clerkId: 'user_123', role: 'admin' };
    expect(admitAiAccount(noninvitedAdmin, noninvitedAdmin.clerkId, 'user_123').allowed).toBe(
      false
    );
    expect(admitAiAccount(invitedAdmin, invitedAdmin.clerkId, 'user_123').allowed).toBe(true);
  });
});
