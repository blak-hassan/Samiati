import { internalMutation, internalQuery } from '../_generated/server';

// Keep the old invocation fail-closed so stale operator scripts surface the
// replacement instead of repeatedly inserting unattributed mixed-media work.
export const seedShengData = internalMutation({
  args: {},
  handler: async () => {
    throw new Error('Use changa/pilotFixtures:seedTextPilot with an explicit actor and language');
  },
});

export const countShengTasks = internalQuery({
  args: {},
  handler: async (ctx) => {
    const tasks = await ctx.db
      .query('changaTasks')
      .withIndex('by_language_status', (q) => q.eq('languageCode', 'sheng').eq('status', 'open'))
      .collect();
    const campaigns = await ctx.db
      .query('changaCampaigns')
      .withIndex('by_language_status', (q) => q.eq('languageCode', 'sheng').eq('status', 'active'))
      .collect();

    return {
      openTasks: tasks.length,
      activeCampaigns: campaigns.length,
      tasksByType: {
        translation: tasks.filter((t) => t.taskType === 'sentence_translation').length,
        audio: tasks.filter((t) => t.taskType === 'audio_reading').length,
        validation: tasks.filter((t) => t.taskType === 'validation').length,
      },
    };
  },
});
