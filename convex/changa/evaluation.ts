import { mutation, query } from "../_generated/server";
import { v } from "convex/values";
import { getCurrentUser, isModerator } from "../users/utils";
import { requireCapability } from "../lib/capabilities";
import { changaSplitRecommendationValidator } from "./validators";
import type { Id } from "../_generated/dataModel";
import { assertNoTrainingMembership, getCurrentSourceRights, transitionReleaseMembership, validatedLimit } from "./rights";

// Create an evaluation set. Evaluation items are authored/selected under a
// different workflow and held separately from the normal task/review feed.
export const createEvaluationSet = mutation({
    args: {
        name: v.string(),
        languageCode: v.string(),
        description: v.optional(v.string()),
        accessRole: v.union(
            v.literal("admin"),
            v.literal("moderator"),
            v.literal("expert"),
        ),
    },
    handler: async (ctx, args) => {
        requireCapability("datasetRelease");
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can create evaluation sets");
        }

        return ctx.db.insert("changaEvaluationSets", {
            name: args.name.trim().slice(0, 200),
            languageCode: args.languageCode,
            description: args.description?.trim().slice(0, 2000),
            accessRole: args.accessRole,
            isFrozen: false,
            createdAt: Date.now(),
            createdBy: user._id,
        });
    },
});

// Add a curated example to an evaluation set. Prevents contamination by
// refusing to add an example that is already in a training release.
export const addEvaluationItem = mutation({
    args: {
        evaluationSetId: v.id("changaEvaluationSets"),
        exampleId: v.id("changaCuratedExamples"),
        split: changaSplitRecommendationValidator,
    },
    handler: async (ctx, args) => {
        requireCapability("datasetRelease");
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can add evaluation items");
        }

        const evaluationSet = await ctx.db.get(args.evaluationSetId);
        if (!evaluationSet) throw new Error("Evaluation set not found");
        if (evaluationSet.isFrozen) {
            throw new Error("This evaluation set is frozen and cannot be modified");
        }

        const example = await ctx.db.get(args.exampleId);
        if (!example) throw new Error("Curated example not found");
        if (example.releaseStatus === "retired") throw new Error("Retired examples cannot be used for evaluation");
        const rights = await getCurrentSourceRights(ctx.db, example.sourceSubmissionId);
        if (!rights || rights.source.status !== "curated") {
            throw new Error("Current collection and training consent is required for evaluation examples");
        }

        await assertNoTrainingMembership(ctx.db, args.exampleId);

        // Prevent duplicate membership.
        const previousItems = await ctx.db.query("changaEvaluationItems")
            .withIndex("by_example", (q) => q.eq("exampleId", args.exampleId))
            .take(51);
        if (previousItems.length > 50) throw new Error("Evaluation membership history exceeds the synchronous safety bound");
        const existing = previousItems.find(item => item.evaluationSetId === args.evaluationSetId);
        if (existing) return existing._id;

        return ctx.db.insert("changaEvaluationItems", {
            evaluationSetId: args.evaluationSetId,
            exampleId: args.exampleId,
            split: args.split,
            addedAt: Date.now(),
            addedBy: user._id,
        });
    },
});

// Freeze an evaluation set so it can no longer be modified. This is the
// "no-training guardrail" — frozen sets are the only ones used for evaluation.
export const freezeEvaluationSet = mutation({
    args: {
        evaluationSetId: v.id("changaEvaluationSets"),
    },
    handler: async (ctx, args) => {
        requireCapability("datasetRelease");
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can freeze evaluation sets");
        }

        const evaluationSet = await ctx.db.get(args.evaluationSetId);
        if (!evaluationSet) throw new Error("Evaluation set not found");

        await ctx.db.patch(args.evaluationSetId, { isFrozen: true });
        return args.evaluationSetId;
    },
});

// Add a curated example to a dataset release with a split assignment.
// A release may reference an example, not mutate it.
export const addReleaseMember = mutation({
    args: {
        releaseId: v.id("changaDatasetReleases"),
        exampleId: v.id("changaCuratedExamples"),
        split: changaSplitRecommendationValidator,
    },
    handler: async (ctx, args) => {
        requireCapability("datasetRelease");
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can add release members");
        }

        const release = await ctx.db.get(args.releaseId);
        if (!release) throw new Error("Dataset release not found");

        const example = await ctx.db.get(args.exampleId);
        if (!example) throw new Error("Curated example not found");
        if (example.releaseStatus !== "approved" && example.releaseStatus !== "exported") {
            throw new Error("Example must be approved before it can be added to a release");
        }
        const rights = await getCurrentSourceRights(ctx.db, example.sourceSubmissionId);
        if (!rights || rights.source.status !== "curated") {
            throw new Error("Current collection and training consent is required for release membership");
        }
        if (!rights.grant.scopes.includes("public_release") || !rights.grant.scopes.includes("commercial_use")) {
            throw new Error("Explicit public release and commercial use consent is required for release membership");
        }
        await transitionReleaseMembership(ctx.db, example, "exported", args.releaseId, args.split);
        const member = await ctx.db.query("changaReleaseMembers")
            .withIndex("by_example", (q) => q.eq("exampleId", args.exampleId))
            .first();
        if (!member || member.releaseId !== args.releaseId) throw new Error("Release membership transition failed");
        return member._id;
    },
});

// List evaluation sets (moderator/expert only).
export const listEvaluationSets = query({
    args: {
        languageCode: v.optional(v.string()),
        limit: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can view evaluation sets");
        }

        const sets = await ctx.db.query("changaEvaluationSets")
            .withIndex("by_language", (q) => q.eq("languageCode", args.languageCode ?? ""))
            .collect();

        return sets.slice(0, args.limit ?? 50);
    },
});

// List release members for a dataset release.
export const listReleaseMembers = query({
    args: {
        releaseId: v.id("changaDatasetReleases"),
        limit: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        requireCapability("datasetRelease");
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can view release members");
        }
        if (!await ctx.db.get(args.releaseId)) throw new Error("Dataset release not found");

        const limit = validatedLimit(args.limit);
        const members = await ctx.db.query("changaReleaseMembers")
            .withIndex("by_release", (q) => q.eq("releaseId", args.releaseId))
            .take(limit);
        const eligible = [];
        for (const member of members) {
            const example = await ctx.db.get(member.exampleId);
            if (!example || (example.releaseStatus !== "approved" && example.releaseStatus !== "exported")) continue;
            const rights = await getCurrentSourceRights(ctx.db, example.sourceSubmissionId);
            if (!rights || rights.source.status !== "curated" ||
                !rights.grant.scopes.includes("public_release") || !rights.grant.scopes.includes("commercial_use")) continue;
            eligible.push(member);
        }
        return eligible;
    },
});

export type EvaluationSetId = Id<"changaEvaluationSets">;
