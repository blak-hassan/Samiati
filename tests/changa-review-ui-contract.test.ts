// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';
import schema from '../convex/schema';
import { api } from '../convex/_generated/api';

const modules = import.meta.glob('../convex/**/*.ts');
async function fixture() {
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_PILOT', 'true');
  vi.stubEnv('SAMIATI_ENABLE_CHANGA_INTAKE', 'true');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_LANGUAGES', 'sw');
  vi.stubEnv('SAMIATI_CHANGA_PILOT_SUBJECTS', 'owner,peer,moderator');
  const t = convexTest(schema, modules);
  const rows = await t.run(async (ctx) => {
    const owner = await ctx.db.insert('users', {
      clerkId: 'owner',
      email: 'owner@t.test',
      name: 'Owner',
      handle: 'owner',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const peer = await ctx.db.insert('users', {
      clerkId: 'peer',
      email: 'peer@t.test',
      name: 'Peer',
      handle: 'peer',
      avatar: '',
      isGuest: false,
      role: 'member',
    });
    const moderator = await ctx.db.insert('users', {
      clerkId: 'moderator',
      email: 'moderator@t.test',
      name: 'Moderator',
      handle: 'moderator',
      avatar: '',
      isGuest: false,
      role: 'admin',
    });
    await ctx.db.insert('changaRoleGrants', {
      userId: peer,
      languageCode: 'sw',
      role: 'community_reviewer',
      status: 'active',
      grantedBy: moderator,
      grantedAt: 1,
    });
    await ctx.db.insert('changaRoleGrants', {
      userId: moderator,
      languageCode: 'sw',
      role: 'language_moderator',
      status: 'active',
      grantedBy: moderator,
      grantedAt: 1,
    });
    const taskId = await ctx.db.insert('changaTasks', {
      taskType: 'phrase_translation',
      languageCode: 'sw',
      status: 'open',
      priority: 'normal',
      targetSubmissionCount: 1,
      targetValidationCount: 2,
      createdAt: 1,
    });
    const submissionId = await ctx.db.insert('changaSubmissions', {
      taskId,
      userId: owner,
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
      consentPolicyVersion: 'policy-1',
      license: 'internal',
      status: 'in_validation',
      revision: 1,
      reviewRound: 0,
      submittedAt: 1,
      updatedAt: 1,
      qualityFlags: ['safe_flag_sentinel'],
    });
    await ctx.db.insert('changaConsentRecords', {
      userId: owner,
      submissionId,
      policyVersion: 'policy-1',
      scopes: ['collection_storage'],
      attributionPreference: 'private',
      grantedAt: 1,
    });
    await ctx.db.insert('changaProcessingRuns', {
      submissionId,
      processor: 'moderation',
      status: 'completed',
      result: { provider_secret_sentinel: 'hidden' },
      error: 'raw_error_sentinel',
      modelVersion: 'private_model_sentinel',
      inputRef: 'private_input_sentinel',
      createdAt: 1,
    });
    await ctx.db.insert('changaValidationVotes', {
      submissionId,
      validatorId: peer,
      validatorRole: 'peer',
      vote: 'accept',
      issueCodes: ['safe_issue_sentinel'],
      comment: 'safe_comment_sentinel',
      createdAt: 2,
      sourceRevision: 1,
      reviewRound: 0,
    });
    return { submissionId, peer, moderator };
  });
  return { t, ...rows };
}
afterEach(() => vi.unstubAllEnvs());

describe('registered moderator bundle projection', () => {
  it.each([9, 10])('preserves valid %i-code vote evidence for moderation', async (count) => {
    const f = await fixture();
    const issueCodes = Array.from({ length: count }, (_, i) => `issue-${i}`);
    await f.t
      .withIdentity({ subject: 'peer' })
      .mutation(api.changa.validation.submitValidationVote, {
        submissionId: f.submissionId,
        vote: 'accept',
        issueCodes,
      });
    await expect(
      f.t.withIdentity({ subject: 'moderator' }).query(api.changa.validation.getValidationBundle, {
        submissionId: f.submissionId,
        expectedClerkId: 'moderator',
      })
    ).resolves.toMatchObject({ votes: [{ issueCodes }] });
  });
  it('keeps peer data blind and exposes only bounded moderator evidence', async () => {
    const f = await fixture();
    const peer = await f.t
      .withIdentity({ subject: 'peer' })
      .query(api.changa.validation.getValidationBundle, {
        submissionId: f.submissionId,
        expectedClerkId: 'peer',
      });
    expect(peer).not.toHaveProperty('moderationContext');
    expect(peer?.votes).toEqual([]);
    expect(peer?.viewerRole).toBe('peer');
    expect(peer?.canResolve).toBe(false);
    const moderator = await f.t
      .withIdentity({ subject: 'moderator' })
      .query(api.changa.validation.getValidationBundle, {
        submissionId: f.submissionId,
        expectedClerkId: 'moderator',
      });
    expect(moderator?.viewerRole).toBe('moderator');
    expect(moderator?.canResolve).toBe(false);
    expect(moderator?.moderationContext).toEqual({
      qualityFlags: ['safe_flag_sentinel'],
      processingRuns: [{ processor: 'moderation', status: 'completed' }],
      escalationReasons: [],
    });
    const serialized = JSON.stringify(moderator);
    for (const sentinel of [
      'provider_secret_sentinel',
      'raw_error_sentinel',
      'private_model_sentinel',
      'private_input_sentinel',
    ])
      expect(serialized).not.toContain(sentinel);
    expect(serialized).toContain('safe_issue_sentinel');
    expect(serialized).toContain('safe_comment_sentinel');
    expect(serialized).not.toContain(String(f.peer));
    expect(serialized).not.toContain(String(f.moderator));
  });
  it('fails closed when moderator processor evidence exceeds its explicit bound', async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let index = 0; index < 10; index++)
        await ctx.db.insert('changaProcessingRuns', {
          submissionId: f.submissionId,
          processor: 'moderation',
          status: 'queued',
          createdAt: index + 2,
        });
    });
    await expect(
      f.t.withIdentity({ subject: 'moderator' }).query(api.changa.validation.getValidationBundle, {
        submissionId: f.submissionId,
        expectedClerkId: 'moderator',
      })
    ).rejects.toThrow(/processing evidence exceeds/i);
  });
});
