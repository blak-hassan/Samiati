// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
const subjects = ['notification-owner', 'notification-reviewer', 'notification-manager'];
const policyVersion = 'changa-pilot-v1';

type OwnerPreferences = {
  pauseAll?: boolean;
  changa?: boolean;
};

async function fixture(ownerPreferences?: OwnerPreferences) {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', subjects.join(','));
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert('users', {
      clerkId: 'notification-owner',
      email: 'owner@example.test',
      name: 'Owner',
      handle: 'notification-owner',
      avatar: '',
      isGuest: false,
      role: 'member',
      ...(ownerPreferences ? { notificationPreferences: ownerPreferences } : {}),
    });
    const reviewerId = await ctx.db.insert('users', {
      clerkId: 'notification-reviewer',
      email: 'reviewer@example.test',
      name: 'Reviewer',
      handle: 'notification-reviewer',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    await ctx.db.insert('changaRoleGrants', {
      userId: reviewerId,
      languageCode: 'sw',
      role: 'community_reviewer',
      status: 'active',
      grantedBy: ownerId,
      grantedAt: 1,
    });
    const managerId = await ctx.db.insert('users', {
      clerkId: 'notification-manager',
      email: 'manager@example.test',
      name: 'Manager',
      handle: 'notification-manager',
      avatar: '',
      isGuest: false,
      role: 'moderator',
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      status: 'open',
      priority: 'normal',
      targetSubmissionCount: 1,
      targetValidationCount: 1,
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: ownerId,
      submissionType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'Hello',
      targetText: 'Habari',
      consent: {
        isGranted: true,
        allowTraining: false,
        allowResearch: false,
        allowPublicAttribution: false,
        grantedAt: 1,
      },
      consentPolicyVersion: policyVersion,
      license: 'internal',
      status: 'in_validation',
      revision: 1,
      submittedAt: 1,
      updatedAt: 1,
    });
    await ctx.db.insert('changaConsentRecords', {
      userId: ownerId,
      submissionId,
      policyVersion,
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    return { ownerId, taskId, submissionId, managerId };
  });
  return { t, ...ids };
}

afterEach(() => vi.unstubAllEnvs());

describe('Changa review outcome notifications', () => {
  it.each([
    ['accept', 'validated', /accepted after review/i],
    ['minor_fix', 'needs_fix', /small fix/i],
    ['reject', 'rejected', /not accepted/i],
  ] as const)(
    'notifies the contributor when a %s vote decides the review',
    async (vote, status, text) => {
      const f = await fixture();
      const result = await f.t
        .withIdentity({ subject: 'notification-reviewer' })
        .mutation(api.changa.validation.submitValidationVote, {
          submissionId: f.submissionId,
          vote,
        });
      expect(result.status).toBe(status);

      const notifications = await f.t.run((ctx) =>
        ctx.db
          .query('notifications')
          .withIndex('by_user', (q) => q.eq('userId', f.ownerId))
          .collect()
      );
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toMatchObject({
        userId: f.ownerId,
        type: 'changa',
        isRead: false,
        targetScreen: 'CHANGA_ACTIVITY',
        metadata: {
          submissionId: f.submissionId,
          taskType: 'phrase_translation',
          languageCode: 'sw',
          status,
        },
      });
      expect(notifications[0].message).toMatch(text);
      expect(notifications[0].message).toContain('Kiswahili');
      expect(notifications[0].message).not.toContain('Habari');
      expect(notifications[0].title).toMatch(/Changa contribution/i);
    }
  );

  it('notifies when a moderator resolves a held review', async () => {
    const f = await fixture();
    const manager = f.t.withIdentity({ subject: 'notification-manager' });
    await manager.mutation(api.changa.validation.assignModeratorReview, {
      submissionId: f.submissionId,
      assignedTo: f.managerId,
      requestKey: 'assign-held',
    });
    const result = await manager.mutation(api.changa.validation.resolveModeration, {
      submissionId: f.submissionId,
      expectedClerkId: 'notification-manager',
      expectedRevision: 1,
      expectedReviewRound: 0,
      resolution: 'accepted',
      reason: 'Reviewed the current text and stored evidence',
      requestKey: 'resolve-held',
    });
    expect(result.status).toBe('validated');
    const notifications = await f.t.run((ctx) =>
      ctx.db
        .query('notifications')
        .withIndex('by_user', (q) => q.eq('userId', f.ownerId))
        .collect()
    );
    expect(notifications).toHaveLength(1);
    expect(notifications[0].metadata).toMatchObject({
      submissionId: f.submissionId,
      status: 'validated',
    });
  });

  it('returns a direct fix link target only to the owner while the requested revision is current', async () => {
    const f = await fixture();
    const reviewer = f.t.withIdentity({ subject: 'notification-reviewer' });
    const owner = f.t.withIdentity({ subject: 'notification-owner' });
    await reviewer.mutation(api.changa.validation.submitValidationVote, {
      submissionId: f.submissionId,
      vote: 'minor_fix',
    });
    const list = api.changa.notifications.listMyReviewUpdates;
    const args = { expectedClerkId: 'notification-owner' };
    await expect(reviewer.query(list, args)).rejects.toThrow(/access denied/i);
    await expect(
      reviewer.query(list, { expectedClerkId: 'notification-reviewer' })
    ).resolves.toEqual([]);
    const updates = await owner.query(list, args);
    expect(updates).toMatchObject([{ correctionSubmissionId: f.submissionId }]);
    expect(JSON.stringify(updates)).not.toContain('Habari');
    await f.t.run((ctx) =>
      ctx.db.patch(f.submissionId, { status: 'withdrawn', withdrawnAt: Date.now() })
    );
    await expect(owner.query(list, args)).resolves.toEqual([]);
  });

  it.each([
    ['Changa switched off', { changa: false }],
    ['all notifications paused', { pauseAll: true }],
  ] as const)('respects account preferences when %s', async (_label, preferences) => {
    const f = await fixture(preferences);
    const result = await f.t
      .withIdentity({ subject: 'notification-reviewer' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
      });
    expect(result.status).toBe('validated');
    const notifications = await f.t.run((ctx) =>
      ctx.db
        .query('notifications')
        .withIndex('by_user', (q) => q.eq('userId', f.ownerId))
        .collect()
    );
    expect(notifications).toHaveLength(0);
  });
});
