import { mutation, query } from '../_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import {
  CHANGA_REVIEWER_UNLOCK_THRESHOLD,
  canAutoUnlockChangaReview,
  countAcceptedContributions,
  hasRevokedReviewerGrantForLanguage,
  isChangaPilotSubjectAdmitted,
  requireChangaLanguageManager,
  requireChangaPilotAccount,
  requireChangaPilotLanguage,
  requireChangaPilotManager,
} from '../lib/changaPilot';
import { voteFamily } from './reviewPolicy';
import { requireCapability } from '../lib/capabilities';

// Get the highest active, unexpired role grant for a user in a language.
export const getMyChangaRole = query({
    args: {
        languageCode: v.optional(v.string()),
        expectedClerkId: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
        if (args.languageCode === undefined) return null;
        const language = requireChangaPilotLanguage(access, args.languageCode);
        const user = access.account;
        if (user.role === "admin" || user.role === "moderator") return "language_moderator" as const;

        const grants = await ctx.db.query("changaRoleGrants")
            .withIndex("by_user_language", (q) =>
                q.eq("userId", user._id).eq("languageCode", language),
            )
            .take(51);
        if (grants.length > 50) throw new Error("Changa role history exceeds the supported limit");

        const now = Date.now();
        const active = grants
            .filter((grant) => grant.status === "active" && (grant.expiresAt === undefined || (Number.isFinite(grant.expiresAt) && grant.expiresAt > now)))
            .sort((a, b) => roleRank(b.role) - roleRank(a.role));

        if (active[0]?.role) {
            const top = active[0].role;
            if (
                top === "language_moderator" ||
                top === "verified_expert" ||
                top === "community_reviewer"
            ) {
                return top;
            }
        }

        if (canAutoUnlockChangaReview(access.policy) && !hasRevokedReviewerGrantForLanguage(grants, language)) {
            const acceptedCount = await countAcceptedContributions(
                ctx,
                user._id,
                CHANGA_REVIEWER_UNLOCK_THRESHOLD
            );
            if (acceptedCount >= CHANGA_REVIEWER_UNLOCK_THRESHOLD) {
                return "community_reviewer" as const;
            }
        }

        return active[0]?.role ?? null;
    },
});

export const getMyReviewerStatus = query({
    args: {
        languageCode: v.optional(v.string()),
        expectedClerkId: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
        const user = access.account;
        const acceptedCount = await countAcceptedContributions(ctx, user._id, 50);

        let role:
            | "new_contributor"
            | "contributor"
            | "trusted_contributor"
            | "community_reviewer"
            | "language_moderator"
            | "verified_expert"
            | null = null;
        let unlockedByContributions = false;
        let isRevoked = false;

        if (args.languageCode !== undefined) {
            const language = requireChangaPilotLanguage(access, args.languageCode);
            if (user.role === "admin" || user.role === "moderator") {
                role = "language_moderator";
            } else {
                const grants = await ctx.db
                    .query("changaRoleGrants")
                    .withIndex("by_user_language", (q) =>
                        q.eq("userId", user._id).eq("languageCode", language)
                    )
                    .take(51);
                if (grants.length > 50) {
                    throw new Error("Changa role history exceeds the supported limit");
                }
                const now = Date.now();
                const active = grants
                    .filter(
                        (grant) =>
                            grant.status === "active" &&
                            (grant.expiresAt === undefined ||
                                (Number.isFinite(grant.expiresAt) && grant.expiresAt > now))
                    )
                    .sort((a, b) => roleRank(b.role) - roleRank(a.role));
                const top = active[0]?.role ?? null;
                isRevoked = hasRevokedReviewerGrantForLanguage(grants, language);
                if (
                    top === "language_moderator" ||
                    top === "verified_expert" ||
                    top === "community_reviewer"
                ) {
                    role = top;
                } else if (canAutoUnlockChangaReview(access.policy) && !isRevoked && acceptedCount >= CHANGA_REVIEWER_UNLOCK_THRESHOLD) {
                    role = "community_reviewer";
                    unlockedByContributions = true;
                } else {
                    role = top;
                }
            }
        }

        const now = Date.now();
        const dayAgo = now - 24 * 60 * 60 * 1000;
        const recentVotes = await ctx.db
            .query("changaValidationVotes")
            .withIndex("by_validator", (q) => q.eq("validatorId", user._id))
            .order("desc")
            .take(100);

        const totalReviews = recentVotes.length;
        const todayReviewCount = recentVotes.filter((row) => row.createdAt >= dayAgo).length;

        let resolvedCount = 0;
        let agreedCount = 0;
        const checkedSubmissions = new Set<string>();
        for (const vote of recentVotes) {
            if (checkedSubmissions.size >= 40) break;
            const key = String(vote.submissionId);
            if (checkedSubmissions.has(key)) continue;
            checkedSubmissions.add(key);
            const submission = await ctx.db.get(vote.submissionId);
            if (!submission || submission.withdrawnAt !== undefined) continue;
            let finalFamily: "accept" | "reject" | "minor_fix" | null = null;
            if (submission.status === "validated" || submission.status === "curated") {
                finalFamily = "accept";
            } else if (submission.status === "rejected") {
                finalFamily = "reject";
            } else if (submission.status === "needs_fix") {
                finalFamily = "minor_fix";
            }
            if (!finalFamily) continue;
            const myFamily = voteFamily(vote.vote);
            if (!myFamily) continue;
            resolvedCount += 1;
            if (myFamily === finalFamily) agreedCount += 1;
        }

        const agreementRate =
            resolvedCount > 0 ? Math.round((agreedCount / resolvedCount) * 100) : null;

        return {
            languageCode: args.languageCode ?? null,
            role,
            unlockedByContributions,
            isRevoked,
            acceptedCount,
            requiredAcceptedCount: CHANGA_REVIEWER_UNLOCK_THRESHOLD,
            totalReviews,
            todayReviewCount,
            resolvedCount,
            agreedCount,
            agreementRate,
        };
    },
});

// Grant or revoke a language-scoped role. Only moderators/admins can grant.
export const grantChangaRole = mutation({
    args: {
        userId: v.id("users"),
        languageCode: v.optional(v.string()),
        expectedClerkId: v.optional(v.string()),
        role: v.union(
            v.literal("new_contributor"),
            v.literal("contributor"),
            v.literal("trusted_contributor"),
            v.literal("community_reviewer"),
            v.literal("language_moderator"),
            v.literal("verified_expert"),
        ),
    },
    handler: async (ctx, args) => {
        requireCapability("changaIntake");
        const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
        const isGlobalManager =
            access.account.role === "admin" || access.account.role === "moderator";
        if (args.languageCode === undefined) {
            if (!isGlobalManager) requireChangaPilotManager(access);
            throw new Error("Select a permitted role language");
        }
        const languageCode = await requireChangaLanguageManager(ctx, access, args.languageCode);
        if (
            !isGlobalManager &&
            (args.role === "language_moderator" || args.role === "verified_expert")
        ) {
            throw new Error("Changa manager access denied");
        }
        const target = await ctx.db.get(args.userId);
        if (
            !target ||
            target.isGuest ||
            !target.clerkId ||
            !isChangaPilotSubjectAdmitted(access.policy, target.clerkId)
        )
            throw new Error("Role target must be an existing pilot cohort member");

        // Revoke any existing active grant for this scope so the new one supersedes it.
        const existing = await ctx.db.query("changaRoleGrants")
            .withIndex("by_user_language", (q) =>
                q.eq("userId", args.userId).eq("languageCode", languageCode),
            )
            .take(51);
        if (existing.length > 50) throw new Error("Changa role history exceeds the supported limit");

        const active = existing.find((grant) => grant.status === "active" && grant.role === args.role &&
            (grant.expiresAt === undefined || (Number.isFinite(grant.expiresAt) && grant.expiresAt > Date.now())));
        if (active) {
            // Reusing the desired row must still supersede any conflicting
            // active grant; otherwise an explicit downgrade leaves authority.
            await Promise.all(existing
                .filter((grant) => grant._id !== active._id && grant.status === "active")
                .map((grant) => ctx.db.patch(grant._id, { status: "revoked" })));
            return active._id;
        }
        if (existing.length >= 50) throw new Error("Changa role history exceeds the supported limit");

        await Promise.all(existing
            .filter((grant) => grant.status === "active")
            .map((grant) => ctx.db.patch(grant._id, { status: "revoked" })));

        return ctx.db.insert("changaRoleGrants", {
            userId: args.userId,
            languageCode,
            role: args.role,
            grantedBy: access.account._id,
            status: "active",
            grantedAt: Date.now(),
        });
    },
});

// Revision-bound audited gold evidence is not currently available. Do not
// infer calibration from a free-text review summary or scan vote history.
export const getReviewerCalibration = query({
  args: {
    userId: v.optional(v.id('users')),
    languageCode: v.optional(v.string()),
    expectedClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const access = await requireChangaPilotAccount(ctx, args.expectedClerkId);
    if (args.userId !== undefined && args.userId !== access.account._id)
      throw new Error('Changa calibration only exposes the authenticated owner');
    if (args.languageCode !== undefined) requireChangaPilotLanguage(access, args.languageCode);
    return {
      sampleSize: 0,
      goldAccuracy: null,
      available: false as const,
      reason: 'no_revision_bound_gold_evidence' as const,
    };
  },
});

// Retired compatibility symbol. Boolean caller claims are not authoritative
// evidence and this function intentionally performs no database reads/writes.
export async function recordValidationStats(
  _ctx: { db: MutationCtx['db'] },
  _userId: Id<'users'>,
  _params: { voteAccepted: boolean; agreesWithOutcome: boolean }
): Promise<never> {
  void _ctx;
  void _userId;
  void _params;
  throw new Error('Incremental Changa statistics writer is retired; use bounded recomputation');
}

// Retained registered API and validators for compatibility; execution is
// retired because caller-supplied booleans cannot establish review outcomes.
export const updateUserStatsAfterVote = mutation({
  args: {
    userId: v.id('users'),
    voteAccepted: v.boolean(),
    agreesWithOutcome: v.boolean(),
  },
  handler: async (_ctx, _args) => {
    void _ctx;
    void _args;
    throw new Error('Caller-supplied Changa statistics updates are retired');
  },
});

export type UserStatsDoc = Doc<'changaUserStats'>;

function roleRank(role: string | undefined): number {
    const ranks: Record<string, number> = {
        new_contributor: 1,
        contributor: 2,
        trusted_contributor: 3,
        community_reviewer: 4,
        language_moderator: 6,
        verified_expert: 5,
    };
    return ranks[role || ""] ?? 0;
}
