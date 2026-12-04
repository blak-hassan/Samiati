import { mutation, query } from "../_generated/server";
import { v } from "convex/values";
import { getCurrentUser } from "../users/utils";

// Generate a unique invite code for a user.
//
// A contributor keeps a single code for their lifetime: sharing again returns
// the existing code instead of inserting a second row. Previously every share
// created a new invite, which made `getInviteStats` count shares rather than
// distinct invitees.
export const generateInviteCode = mutation({
    args: {
        channel: v.optional(v.string()),
        campaignId: v.optional(v.id("changaCampaigns")),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        const existing = args.campaignId
            ? await ctx.db
                  .query("changaInvites")
                  .withIndex("by_inviter_campaign", (q) =>
                      q.eq("inviterUserId", user._id).eq("campaignId", args.campaignId)
                  )
                  .order("desc")
                  .first()
            : await ctx.db
                  .query("changaInvites")
                  .withIndex("by_inviter", (q) => q.eq("inviterUserId", user._id))
                  .order("desc")
                  .first();

        if (existing && (args.campaignId ? existing.campaignId === args.campaignId : !existing.campaignId)) {
            return existing.inviteCode;
        }

        // Generate a short code from user ID + timestamp
        const suffix = args.campaignId ? `_${args.campaignId.slice(-4)}` : "";
        const code = `changa_${user._id.slice(-6)}${suffix}_${Date.now().toString(36)}`;

        await ctx.db.insert("changaInvites", {
            inviterUserId: user._id,
            campaignId: args.campaignId,
            inviteCode: code,
            channel: args.channel,
            clickCount: 0,
            createdAt: Date.now(),
        });

        return code;
    },
});

// Record when someone clicks an invite link.
export const recordInviteClick = mutation({
    args: {
        inviteCode: v.string(),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);

        const invite = await ctx.db
            .query("changaInvites")
            .withIndex("by_code", (q) => q.eq("inviteCode", args.inviteCode))
            .first();

        if (!invite) return null;

        // Keep the first click for attribution — a later click must not
        // overwrite who the invite actually brought in — while tracking total clicks.
        if (!invite.clickedAt) {
            await ctx.db.patch(invite._id, {
                clickedAt: Date.now(),
                clickedByUserId: user?._id,
                clickCount: (invite.clickCount ?? 0) + 1,
            });
        } else {
            await ctx.db.patch(invite._id, {
                clickCount: (invite.clickCount ?? 1) + 1,
            });
        }

        return invite.inviterUserId;
    },
});

// Record when an invited user makes their first contribution.
export const recordInviteConversion = mutation({
    args: {
        inviteCode: v.string(),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) return;

        const invite = await ctx.db
            .query("changaInvites")
            .withIndex("by_code", (q) => q.eq("inviteCode", args.inviteCode))
            .first();

        if (!invite || invite.firstContributionAt) return;

        await ctx.db.patch(invite._id, {
            firstContributionAt: Date.now(),
        });
    },
});

// Get invite stats for a user.
export const getInviteStats = query({
    args: {},
    handler: async (ctx) => {
        const user = await getCurrentUser(ctx);
        if (!user) return null;

        const invites = await ctx.db
            .query("changaInvites")
            .withIndex("by_inviter", (q) => q.eq("inviterUserId", user._id))
            .collect();

        const totalInvites = invites.length;
        const clickedInvites = invites.filter((i) => i.clickedAt).length;
        const convertedInvites = invites.filter((i) => i.firstContributionAt).length;

        return {
            totalInvites,
            clickedInvites,
            convertedInvites,
            conversionRate: totalInvites > 0
                ? Math.round((convertedInvites / totalInvites) * 100)
                : 0,
        };
    },
});

// Get a user's active invite code (most recent).
export const getMyInviteCode = query({
    args: {
        campaignId: v.optional(v.id("changaCampaigns")),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) return null;

        const invite = args.campaignId
            ? await ctx.db
                  .query("changaInvites")
                  .withIndex("by_inviter_campaign", (q) =>
                      q.eq("inviterUserId", user._id).eq("campaignId", args.campaignId)
                  )
                  .order("desc")
                  .first()
            : await ctx.db
                  .query("changaInvites")
                  .withIndex("by_inviter", (q) => q.eq("inviterUserId", user._id))
                  .order("desc")
                  .first();

        return invite?.inviteCode ?? null;
    },
});

export const getChallengeInviteStats = query({
    args: {
        campaignId: v.id("changaCampaigns"),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) return null;

        const [mine, allForCampaign] = await Promise.all([
            ctx.db
                .query("changaInvites")
                .withIndex("by_inviter_campaign", (q) =>
                    q.eq("inviterUserId", user._id).eq("campaignId", args.campaignId)
                )
                .order("desc")
                .first(),
            ctx.db
                .query("changaInvites")
                .withIndex("by_campaign", (q) => q.eq("campaignId", args.campaignId))
                .take(200),
        ]);

        const totalChallengeClicks = allForCampaign.reduce(
            (sum, row) => sum + (row.clickCount ?? (row.clickedAt ? 1 : 0)),
            0
        );
        const totalChallengeConversions = allForCampaign.filter(
            (row) => Boolean(row.firstContributionAt)
        ).length;

        return {
            inviteCode: mine?.inviteCode ?? null,
            myClicks: mine ? (mine.clickCount ?? (mine.clickedAt ? 1 : 0)) : 0,
            myConverted: mine?.firstContributionAt ? 1 : 0,
            totalChallengeInvites: allForCampaign.length,
            totalChallengeClicks,
            totalChallengeConversions,
        };
    },
});
