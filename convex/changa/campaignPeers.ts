import { v } from 'convex/values';
import type { Id } from '../_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from '../_generated/server';
import {
  isChangaPilotSubjectAdmitted,
  parseChangaPilotPolicy,
  requireChangaPilotAccount,
} from '../lib/changaPilot';
import { validAccountingCampaign } from './campaignAccounting';

const DAY_MS = 86_400_000;
const DAY_COUNT = 7;
const MAX_PEERS = 20;
const MAX_TASKS = 200;
const MAX_RECENT_SUBMISSIONS = 100;
const ALIAS_PREFIX = 'Peer ';
const args = { campaignId: v.id('changaCampaigns'), expectedClerkId: v.string() };

function enabled() {
  return process.env.SAMIATI_ENABLE_CHANGA_PEER_ACTIVITY === 'true';
}

async function owner(ctx: QueryCtx | MutationCtx, expectedClerkId: string) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity || !expectedClerkId || identity.subject !== expectedClerkId)
    throw new Error('Challenge activity unavailable');
  const users = await ctx.db
    .query('users')
    .withIndex('by_clerkId', (q) => q.eq('clerkId', identity.subject))
    .take(2);
  if (users.length !== 1 || users[0].isGuest) throw new Error('Challenge activity unavailable');
  return users[0];
}

function membership(
  ctx: QueryCtx | MutationCtx,
  campaignId: Id<'changaCampaigns'>,
  userId: Id<'users'>
) {
  return ctx.db
    .query('changaCampaignMemberships')
    .withIndex('by_campaign_user', (q) => q.eq('campaignId', campaignId).eq('userId', userId))
    .unique();
}

async function activeChallenge(
  ctx: QueryCtx | MutationCtx,
  input: { campaignId: Id<'changaCampaigns'>; expectedClerkId: string }
) {
  if (!enabled()) return null;
  const access = await requireChangaPilotAccount(ctx, input.expectedClerkId);
  const campaign = await ctx.db.get(input.campaignId);
  const now = Date.now();
  if (
    !campaign ||
    !validAccountingCampaign(access, campaign) ||
    campaign.status !== 'active' ||
    campaign.startAt > now ||
    (campaign.endAt !== undefined && campaign.endAt <= now)
  )
    return null;
  return campaign;
}

const present = (state: { alias?: string; joinedAt: number; sharedAt?: number } | null) => ({
  joined: Boolean(state),
  sharing: Boolean(state?.alias && state.sharedAt !== undefined),
  ...(state?.alias && state.sharedAt !== undefined ? { alias: state.alias } : {}),
});

function utcDay(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export const get = query({
  args,
  handler: async (ctx, input) => {
    const user = await owner(ctx, input.expectedClerkId);
    const ownMembership = await membership(ctx, input.campaignId, user._id);
    // Permit the member to revoke and leave even if intake or campaign access is later paused.
    const campaign = await activeChallenge(ctx, input).catch(() => null);
    if (!campaign) return { status: 'unavailable' as const, ...present(ownMembership) };
    if (!ownMembership)
      return {
        status: 'ready' as const,
        ...present(null),
        sharingAllowed: false,
        days: [],
        peers: [],
      };
    const policy = parseChangaPilotPolicy();
    if (!policy) return { status: 'unavailable' as const, ...present(ownMembership) };
    const now = Date.now();
    const midnight = Math.floor(now / DAY_MS) * DAY_MS;
    const firstDay = midnight - (DAY_COUNT - 1) * DAY_MS;
    const days = Array.from({ length: DAY_COUNT }, (_, index) => utcDay(firstDay + index * DAY_MS));

    // Bound fanout. If task scope cannot be established safely, return no peer counts.
    const tasks = await ctx.db
      .query('changaTasks')
      .withIndex('by_campaign_status', (q) => q.eq('campaignId', campaign._id))
      .take(MAX_TASKS + 1);
    if (tasks.length > MAX_TASKS)
      return { status: 'unavailable' as const, ...present(ownMembership) };
    const taskIds = new Set(
      tasks.filter((t) => t.languageCode === campaign.languageCode).map((t) => t._id)
    );
    const opted = await ctx.db
      .query('changaCampaignMemberships')
      .withIndex('by_campaign_sharedAt', (q) => q.eq('campaignId', campaign._id).gt('sharedAt', 0))
      .order('desc')
      .take(MAX_PEERS + 1);

    const peers = (
      await Promise.all(
        opted
          .filter((peer) => peer.userId !== user._id)
          .slice(0, MAX_PEERS)
          .map(async (peer) => {
            if (!peer.alias || !peer.sharedAt || peer.sharedAt < peer.joinedAt) return null;
            const peerUser = await ctx.db.get(peer.userId);
            if (
              !peerUser ||
              peerUser.isGuest ||
              !isChangaPilotSubjectAdmitted(policy, peerUser.clerkId) ||
              peerUser.showChanga === false ||
              peerUser.profileVisible === false
            )
              return null;
            const since = Math.max(firstDay, peer.joinedAt, peer.sharedAt, campaign.startAt);
            const recent = await ctx.db
              .query('changaSubmissions')
              .withIndex('by_user_submittedAt', (q) =>
                q.eq('userId', peer.userId).gte('submittedAt', since).lte('submittedAt', now)
              )
              .take(MAX_RECENT_SUBMISSIONS + 1);
            if (recent.length > MAX_RECENT_SUBMISSIONS) return null;
            const counts = Array<number>(DAY_COUNT).fill(0);
            for (const row of recent) {
              if (
                !taskIds.has(row.taskId) ||
                row.languageCode !== campaign.languageCode ||
                row.submittedAt === undefined ||
                row.withdrawnAt !== undefined ||
                row.correctionSuccessorId !== undefined ||
                !row.consent.isGranted ||
                (row.status !== 'validated' && row.status !== 'curated')
              )
                continue;
              const index = Math.floor((row.submittedAt - firstDay) / DAY_MS);
              if (index >= 0 && index < DAY_COUNT) counts[index] += 1;
            }
            // Nothing before this opt-in is included. Do not advertise inactive peers.
            if (counts.every((count) => count === 0)) return null;
            return { alias: peer.alias, counts };
          })
      )
    ).filter((peer) => peer !== null);
    return {
      status: 'ready' as const,
      ...present(ownMembership),
      sharingAllowed: user.showChanga !== false && user.profileVisible !== false,
      days,
      peers,
    };
  },
});

export const setJoined = mutation({
  args: { ...args, joined: v.boolean() },
  handler: async (ctx, input) => {
    const user = await owner(ctx, input.expectedClerkId);
    const mine = await membership(ctx, input.campaignId, user._id);
    if (!input.joined) {
      if (mine) await ctx.db.delete(mine._id);
      return present(null);
    }
    if (!(await activeChallenge(ctx, input))) throw new Error('Challenge activity unavailable');
    if (mine) return present(mine);
    const joinedAt = Date.now();
    await ctx.db.insert('changaCampaignMemberships', {
      campaignId: input.campaignId,
      userId: user._id,
      joinedAt,
    });
    return present({ joinedAt });
  },
});

export const setSharing = mutation({
  args: { ...args, sharing: v.boolean() },
  handler: async (ctx, input) => {
    const user = await owner(ctx, input.expectedClerkId);
    const mine = await membership(ctx, input.campaignId, user._id);
    if (!input.sharing) {
      if (mine) await ctx.db.patch(mine._id, { sharedAt: undefined, alias: undefined });
      return present(mine && { joinedAt: mine.joinedAt });
    }
    if (
      !(await activeChallenge(ctx, input)) ||
      !mine ||
      user.showChanga === false ||
      user.profileVisible === false
    )
      throw new Error(
        'Join the challenge and allow Changa activity in your privacy settings first'
      );
    if (mine.alias && mine.sharedAt !== undefined) return present(mine);
    const sharedAt = Date.now();
    for (let i = 0; i < 8; i++) {
      const alias =
        ALIAS_PREFIX +
        Math.floor(Math.random() * 0x100000000)
          .toString(16)
          .padStart(8, '0')
          .toUpperCase();
      const taken = await ctx.db
        .query('changaCampaignMemberships')
        .withIndex('by_campaign_alias', (q) =>
          q.eq('campaignId', input.campaignId).eq('alias', alias)
        )
        .first();
      if (taken) continue;
      await ctx.db.patch(mine._id, { sharedAt, alias });
      return present({ joinedAt: mine.joinedAt, sharedAt, alias });
    }
    throw new Error('Could not assign a challenge alias. Please try again.');
  },
});
