import { v } from 'convex/values';
import { internalMutation } from '../_generated/server';
import type { Id } from '../_generated/dataModel';
import { requireCapability } from '../lib/capabilities';
import {
  isChangaPilotSubjectAdmitted,
  parseChangaPilotPolicy,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
  type ChangaPilotLanguage,
} from '../lib/changaPilot';

const FIXTURE_VERSION = 'text-pilot-v1';
const TASK_TYPES = ['lexicon_entry', 'phrase_translation', 'sentence_translation'] as const;
const PROMPTS: Record<ChangaPilotLanguage, Record<(typeof TASK_TYPES)[number], string>> = {
  sheng: {
    lexicon_entry: 'Friend',
    phrase_translation: 'See you later.',
    sentence_translation: 'I am on my way to the market.',
  },
  sw: {
    lexicon_entry: 'Neighbour',
    phrase_translation: 'Good morning.',
    sentence_translation: 'We will meet at the shop tomorrow.',
  },
  en: {
    lexicon_entry: 'Rafiki',
    phrase_translation: 'Karibu tena.',
    sentence_translation: 'Tutakutana sokoni kesho.',
  },
  ki: {
    lexicon_entry: 'Home',
    phrase_translation: 'How are you?',
    sentence_translation: 'We will meet at the market tomorrow.',
  },
  luo: {
    lexicon_entry: 'Friend',
    phrase_translation: 'Good morning.',
    sentence_translation: 'I am going to the market.',
  },
  luy: {
    lexicon_entry: 'Peace',
    phrase_translation: 'Welcome home.',
    sentence_translation: 'Let us meet tomorrow morning.',
  },
  kam: {
    lexicon_entry: 'Rain',
    phrase_translation: 'How are you doing?',
    sentence_translation: 'We are heading to the market.',
  },
  kln: {
    lexicon_entry: 'Friend',
    phrase_translation: 'Good morning.',
    sentence_translation: 'We will meet at home tomorrow.',
  },
  mer: {
    lexicon_entry: 'Harvest',
    phrase_translation: 'Welcome back.',
    sentence_translation: 'I am on my way to the shop.',
  },
  mas: {
    lexicon_entry: 'Home',
    phrase_translation: 'Hello friend.',
    sentence_translation: 'We will meet tomorrow morning.',
  },
  guz: {
    lexicon_entry: 'Morning',
    phrase_translation: 'How did you sleep?',
    sentence_translation: 'We are going to the market.',
  },
  so: {
    lexicon_entry: 'Friend',
    phrase_translation: 'Peace be with you.',
    sentence_translation: 'We will meet at the market tomorrow.',
  },
};

// An internal operator command for a disposable dev deployment. The batch
// row and its work are inserted in one transaction. Concurrent calls read the
// same indexed key, so Convex can retry a conflicting creation as a lookup.
export const seedTextPilot = internalMutation({
  args: {
    actorUserId: v.id('users'),
    languageCode: v.string(),
  },
  returns: v.object({
    campaignId: v.id('changaCampaigns'),
    taskIds: v.array(v.id('changaTasks')),
    created: v.boolean(),
  }),
  handler: async (ctx, args) => {
    if (process.env.SAMIATI_ENABLE_CHANGA_PILOT_FIXTURES !== 'true') {
      throw new Error('Changa pilot fixtures are disabled');
    }
    requireCapability('changaIntake');
    const policy = parseChangaPilotPolicy();
    if (!policy) throw new Error('Changa pilot unavailable');

    const actor = await ctx.db.get(args.actorUserId);
    if (!actor || actor.isGuest || !isChangaPilotSubjectAdmitted(policy, actor.clerkId)) {
      throw new Error('Changa fixture actor unavailable');
    }
    const access = { account: actor, policy };
    requireChangaPilotManager(access);
    const languageCode = requireChangaPilotLanguage(access, args.languageCode);
    const accounts = await ctx.db
      .query('users')
      .withIndex('by_clerkId', (q) => q.eq('clerkId', actor.clerkId))
      .take(2);
    if (accounts.length !== 1) throw new Error('Changa fixture actor unavailable');

    const key = `${FIXTURE_VERSION}:${languageCode}`;
    const batches = await ctx.db
      .query('changaPilotFixtureBatches')
      .withIndex('by_key', (q) => q.eq('key', key))
      .take(2);
    if (batches.length > 1) throw new Error('Changa fixture batch is ambiguous');
    const batch = batches[0];
    if (batch) {
      if (batch.actorUserId !== actor._id) {
        throw new Error('Changa fixture batch has a different actor');
      }
      if (batch.taskIds.length !== TASK_TYPES.length) {
        throw new Error('Changa fixture batch is incomplete');
      }
      const [campaign, ...tasks] = await Promise.all([
        ctx.db.get(batch.campaignId),
        ...batch.taskIds.map((taskId) => ctx.db.get(taskId)),
      ]);
      if (
        !campaign ||
        campaign.createdBy !== actor._id ||
        tasks.some(
          (task, index) =>
            !task ||
            task.createdBy !== actor._id ||
            task.campaignId !== batch.campaignId ||
            task.languageCode !== languageCode ||
            task.taskType !== TASK_TYPES[index]
        )
      ) {
        throw new Error('Changa fixture batch is incomplete');
      }
      return { campaignId: batch.campaignId, taskIds: batch.taskIds, created: false };
    }

    const now = Date.now();
    const capacity = 5;
    const campaignId = await ctx.db.insert('changaCampaigns', {
      title: `Changa text pilot fixture (${languageCode})`,
      description: 'Sample tasks for verifying the Changa contribution and review flow.',
      languageCode,
      taskTypes: [...TASK_TYPES],
      status: 'active',
      startAt: now,
      goalCount: TASK_TYPES.length * capacity,
      currentCount: 0,
      createdBy: actor._id,
      createdAt: now,
    });
    const taskIds: Id<'changaTasks'>[] = [];
    for (const taskType of TASK_TYPES) {
      const taskId = await ctx.db.insert('changaTasks', {
        campaignId,
        taskType,
        languageCode,
        domain: 'pilot_fixture',
        promptSourceText: PROMPTS[languageCode][taskType],
        priority: 'normal',
        status: 'open',
        targetSubmissionCount: capacity,
        targetValidationCount: 1,
        createdBy: actor._id,
        createdAt: now,
      });
      taskIds.push(taskId);
    }
    await ctx.db.insert('changaPilotFixtureBatches', {
      key,
      actorUserId: actor._id,
      campaignId,
      taskIds,
    });
    return { campaignId, taskIds, created: true };
  },
});
