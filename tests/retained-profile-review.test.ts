// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';
import { makeFunctionReference } from 'convex/server';
import schema from '../convex/schema';

const modules = import.meta.glob('../convex/**/*.ts');
const profile = makeFunctionReference<'query', { userId?: string; handle?: string }>(
  'users/queries:getProfile'
);
const backfill = makeFunctionReference<'mutation', Record<string, never>>(
  'users/mutations:backfillJoinedAt'
);

async function fixture(t: ReturnType<typeof convexTest>) {
  return t.run(async (ctx) => {
    const owner = await ctx.db.insert('users', {
      clerkId: 'profile-owner',
      name: 'Public name',
      handle: 'public-name',
      avatar: '',
      isGuest: false,
      role: 'moderator',
      profileVisible: true,
      showChanga: false,
      email: 'private@example.test',
      emailVerified: true,
      onboardingCompleted: true,
      voiceDataAllowed: false,
      culturalDataAllowed: false,
      lastSeen: 1,
      isOnline: true,
      moderatorStatus: { appliedAt: 1, isActive: true },
      notificationPreferences: { pauseAll: true, emailDigest: false },
    });
    const viewer = await ctx.db.insert('users', {
      clerkId: 'ordinary-viewer',
      name: 'Viewer',
      handle: 'viewer',
      avatar: '',
      isGuest: false,
    });
    return { owner, viewer };
  });
}

describe('retained profile and housekeeping privacy', () => {
  it('omits private account controls from anonymous and foreign public reads', async () => {
    const t = convexTest(schema, modules);
    const { owner } = await fixture(t);
    const results = [
      await t.query(profile, { handle: 'public-name' }),
      await t.withIdentity({ subject: 'ordinary-viewer' }).query(profile, { userId: owner }),
    ];
    for (const result of results) {
      expect(result).toMatchObject({ name: 'Public name', role: 'moderator', isMe: false });
      for (const field of [
        'notificationPreferences',
        'voiceDataAllowed',
        'culturalDataAllowed',
        'emailVerified',
        'onboardingCompleted',
        'clerkId',
        'email',
        'moderatorStatus',
        'lastSeen',
        'isOnline',
        'profileVisible',
        'showChanga',
      ]) {
        expect(result).not.toHaveProperty(field);
      }
    }
  });

  it('preserves owner data and denies private profile reads', async () => {
    const t = convexTest(schema, modules);
    const { owner } = await fixture(t);
    const own = await t.withIdentity({ subject: 'profile-owner' }).query(profile, {});
    expect(own).toMatchObject({
      email: 'private@example.test',
      isMe: true,
      notificationPreferences: { pauseAll: true },
      voiceDataAllowed: false,
    });
    await t.run((ctx) => ctx.db.patch(owner, { profileVisible: false }));
    expect(await t.query(profile, { userId: owner })).toBeNull();
    expect(
      await t.withIdentity({ subject: 'ordinary-viewer' }).query(profile, { userId: owner })
    ).toBeNull();
  });

  it('keeps the existing moderator-only backfill closed to ordinary and anonymous users', async () => {
    const t = convexTest(schema, modules);
    const { owner, viewer } = await fixture(t);
    await expect(t.mutation(backfill, {})).rejects.toThrow(/Unauthorized/);
    await expect(
      t.withIdentity({ subject: 'ordinary-viewer' }).mutation(backfill, {})
    ).rejects.toThrow(/Unauthorized/);
    const rows = await t.run(async (ctx) => [await ctx.db.get(owner), await ctx.db.get(viewer)]);
    expect(rows.every((row) => row?.joinedAt === undefined)).toBe(true);
    await expect(
      t.withIdentity({ subject: 'profile-owner' }).mutation(backfill, {})
    ).resolves.toMatchObject({ patched: 2 });
  });
});
