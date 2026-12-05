import { v } from 'convex/values';
import { internalMutation } from '../_generated/server';
import { parseChangaPilotPolicy } from '../lib/changaPilot';

import { FIRST_PUBLIC_TEXT_POLICY_VERSION as VERSION } from './privateReviewMode';
const PROMPTS = [
  'The shop opens at eight in the morning.',
  'Please let me know when you get home.',
  'We can meet near the market after lunch.',
  'I left my umbrella on the bus.',
  'If it rains, we will move the meeting indoors.',
] as const;

// Deployment-operator commissioning command. Creates only the inaugural
// bounded campaign; never grants app-wide authority or opens intake.
export const prepareFirstTextCampaign = internalMutation({
  args: { reviewerClerkId: v.string() },
  handler: async (ctx, args) => {
    if (
      process.env.SAMIATI_CHANGA_BOOTSTRAP_FIRST_TEXT !== 'true' ||
      process.env.SAMIATI_CHANGA_PRIVATE_REVIEW_ONLY !== 'true' ||
      process.env.SAMIATI_ENABLE_CHANGA_INTAKE === 'true' ||
      process.env.SAMIATI_ENABLE_CHANGA_AUDIO === 'true' ||
      process.env.SAMIATI_ENABLE_DATASET_RELEASE === 'true' ||
      process.env.SAMIATI_ENABLE_CHANGA_WORKER === 'true'
    )
      throw new Error('Closed private review setup required');

    const access = parseChangaPilotPolicy();
    if (
      !access ||
      access.openAccess ||
      access.subjects.size !== 1 ||
      !access.subjects.has(args.reviewerClerkId) ||
      access.languages.size !== 1 ||
      !access.languages.has('sw')
    )
      throw new Error('Expected the single named Kiswahili reviewer');

    const users = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', args.reviewerClerkId))
      .take(2);
    const reviewer = users[0];
    if (users.length !== 1 || !reviewer || reviewer.isGuest)
      throw new Error('Named reviewer must have a real Samiati account');

    const [tasks, campaigns, policies, grants] = await Promise.all([
      ctx.db.query('changaTasks').take(1),
      ctx.db.query('changaCampaigns').take(1),
      ctx.db.query('changaConsentPolicies').take(1),
      ctx.db.query('changaRoleGrants').take(1),
    ]);
    if (tasks.length || campaigns.length || policies.length || grants.length)
      throw new Error('First campaign setup requires empty launch tables');

    const now = Date.now();
    const expiresAt = now + 14 * 86400000;
    const campaignId = await ctx.db.insert('changaCampaigns', {
      title: 'Kiswahili in Everyday Life',
      description:
        'Translate short English sentences into natural Kiswahili. This first round has five slots. Text is for private human review only.',
      languageCode: 'sw',
      taskTypes: ['sentence_translation'],
      status: 'active',
      startAt: now,
      endAt: expiresAt,
      goalCount: PROMPTS.length,
      currentCount: 0,
      defaultValidationCount: 1,
      createdBy: reviewer._id,
      createdAt: now,
    });
    await ctx.db.insert('changaConsentPolicies', {
      policyVersion: VERSION,
      effectiveAt: now,
      isActive: true,
      createdBy: reviewer._id,
      createdAt: now,
      requiredScopes: ['collection_storage'],
      summaryText:
        'Samiati stores your original translation for authorized human review only. No AI training, research, public attribution, or dataset release.',
      fullText:
        'This round is for adults aged 18 or over. Joining is optional. By agreeing, you allow Samiati to store your original text translation with your account and show the text to authorized reviewers to test and review Changa contributions. Do not include names, contact information, or other personal details. Do not submit someone else’s text. We do not use this round’s contributions for AI training, research, public attribution, or public datasets. To stop participating, use the withdrawal option in My activity or contact Samiati using the link in the Privacy Policy. See the Privacy Policy for information about retention and data requests.',
    });
    await ctx.db.insert('changaRoleGrants', {
      userId: reviewer._id,
      languageCode: 'sw',
      role: 'community_reviewer',
      grantedBy: reviewer._id,
      status: 'active',
      grantedAt: now,
    });
    for (const promptSourceText of PROMPTS)
      await ctx.db.insert('changaTasks', {
        campaignId,
        taskType: 'sentence_translation',
        languageCode: 'sw',
        domain: 'first_public_text_round',
        difficulty: 'beginner',
        priority: 'normal',
        promptSourceText,
        status: 'open',
        targetSubmissionCount: 1,
        targetValidationCount: 1,
        expiresAt,
        createdBy: reviewer._id,
        createdAt: now,
      });
    return { tasks: PROMPTS.length, policyVersion: VERSION, reviewerRole: 'community_reviewer' };
  },
});
