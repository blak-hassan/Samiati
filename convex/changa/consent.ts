import { assertPrivateReviewRecord } from './privateReviewMode';
import { internalMutation, mutation, query, type MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import type { GenericDatabaseReader } from "convex/server";
import { getCurrentUser, isModerator } from "../users/utils";
import { changaConsentScopeValidator } from "./validators";
import { FALLBACK_CONSENT_POLICY_VERSION } from "./constants";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import { RIGHTS_BATCH_SIZE, retireSourceCopies } from "./rights";

// Re-exported so existing imports keep working; the value itself now lives in
// ./constants.ts so the browser client can share it without pulling in the
// server-only module.
export { FALLBACK_CONSENT_POLICY_VERSION };

// Resolve the consent policy version that is currently authoritative.
//
// A published policy wins; until a data steward publishes one, the pilot
// fallback applies. This is the single source of truth used to validate the
// version a client claims to have agreed to — pinning the fallback here (as
// this module previously did) made every newly published policy unusable.
export async function getActiveConsentPolicyVersion(
    db: GenericDatabaseReader<DataModel>
): Promise<string> {
    const activePolicies = await db
        .query("changaConsentPolicies")
        .withIndex("by_isActive", (q) => q.eq("isActive", true))
        .collect();

    if (activePolicies.length === 0) {
        return FALLBACK_CONSENT_POLICY_VERSION;
    }

    // Several policies may be marked active; the one that took effect last is
    // the authoritative one.
    const latest = activePolicies.reduce((current, candidate) =>
        candidate.effectiveAt > current.effectiveAt ? candidate : current
    );

    return latest.policyVersion;
}

// Plain helper used by the submission pipeline: persists a versioned consent
// record for a submission without double-writing.
export async function insertConsentRecord(
    db: MutationCtx["db"],
    record: {
        userId: Id<"users">;
        submissionId: Id<"changaSubmissions">;
        policyVersion: string;
        scopes: Array<
            | "collection_storage"
            | "training"
            | "research"
            | "commercial_use"
            | "public_release"
            | "voice_use"
        >;
        attributionPreference: "public" | "private" | "pseudonymous";
    }
): Promise<Id<"changaConsentRecords">> {
    assertPrivateReviewRecord(record.scopes, record.attributionPreference);
    const existing = await db
        .query("changaConsentRecords")
        .withIndex("by_user_submission", (q) =>
            q.eq("userId", record.userId).eq("submissionId", record.submissionId)
        )
        .first();
    if (existing) return existing._id;

    return db.insert("changaConsentRecords", {
        ...record,
        grantedAt: Date.now(),
    });
}

// Publish or update a versioned consent policy (data steward / moderator only).
export const publishConsentPolicy = mutation({
    args: {
        policyVersion: v.string(),
        summaryText: v.string(),
        fullText: v.string(),
        requiredScopes: v.array(changaConsentScopeValidator),
        effectiveAt: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user || !isModerator(user)) {
            throw new Error("Unauthorized: Only moderators can publish consent policies");
        }

        const version = args.policyVersion.trim().slice(0, 100);
        const existing = await ctx.db
            .query("changaConsentPolicies")
            .withIndex("by_policyVersion", (q) => q.eq("policyVersion", version))
            .unique();
        if (existing) {
            throw new Error("A consent policy with this version already exists");
        }

        // Publishing a new policy retires the previous active one so exactly
        // one policy version is authoritative at any time.
        const previousActive = await ctx.db
            .query("changaConsentPolicies")
            .withIndex("by_isActive", (q) => q.eq("isActive", true))
            .collect();
        await Promise.all(
            previousActive.map((policy) => ctx.db.patch(policy._id, { isActive: false }))
        );

        const policyId = await ctx.db.insert("changaConsentPolicies", {
            policyVersion: version,
            effectiveAt: args.effectiveAt ?? Date.now(),
            summaryText: args.summaryText.trim().slice(0, 4000),
            fullText: args.fullText.trim().slice(0, 20000),
            requiredScopes: args.requiredScopes,
            isActive: true,
            createdBy: user._id,
            createdAt: Date.now(),
        });

        return policyId;
    },
});

// The active published policy, or null when the pilot fallback is in effect.
export const getActiveConsentPolicy = query({
    args: {},
    handler: async (ctx) => {
        const activePolicies = await ctx.db
            .query("changaConsentPolicies")
            .withIndex("by_isActive", (q) => q.eq("isActive", true))
            .collect();

        if (activePolicies.length === 0) return null;

        // Several policies may be marked active; the one that took effect last
        // is the authoritative one. The client renders this exact policy and
        // echoes its version back on submission.
        return activePolicies.reduce((current, candidate) =>
            candidate.effectiveAt > current.effectiveAt ? candidate : current
        );
    },
});

// Record a granted consent snapshot for a submission. The record names the
// policy version and scopes the contributor actually agreed to, so consent is
// never inferred from a stale checkbox.
export const recordConsent = mutation({
    args: {
        submissionId: v.id("changaSubmissions"),
        policyVersion: v.string(),
        scopes: v.array(changaConsentScopeValidator),
        attributionPreference: v.union(
            v.literal("public"),
            v.literal("private"),
            v.literal("pseudonymous")
        ),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        const submission = await ctx.db.get(args.submissionId);
        if (!submission) throw new Error("Submission not found");
        if (submission.userId !== user._id) throw new Error("Unauthorized");
        if (submission.status === "withdrawn" || submission.withdrawnAt !== undefined)
            throw new Error("Withdrawn submissions cannot receive new consent");

        assertPrivateReviewRecord(args.scopes, args.attributionPreference);
        const activePolicyVersion = await getActiveConsentPolicyVersion(ctx.db);
        if (args.policyVersion !== activePolicyVersion) {
            throw new Error(
                "This task needs the latest consent policy. Please refresh and try again."
            );
        }
        if (submission.consentPolicyVersion !== args.policyVersion) {
            throw new Error("Consent policy version does not match the submission snapshot");
        }
        if (
            !submission.consent?.isGranted ||
            args.scopes.includes("training") !== Boolean(submission.consent.allowTraining) ||
            args.scopes.includes("research") !== Boolean(submission.consent.allowResearch) ||
            args.attributionPreference !==
                (submission.consent.allowPublicAttribution ? "public" : "private")
        ) {
            throw new Error("Consent scopes do not match the submission snapshot");
        }

        const policy = await ctx.db
            .query("changaConsentPolicies")
            .withIndex("by_policyVersion", (q) => q.eq("policyVersion", args.policyVersion))
            .unique();
        if (policy && policy.requiredScopes.some((scope) => !args.scopes.includes(scope))) {
            throw new Error("Consent is missing a required scope from the policy snapshot");
        }

        const existing = await ctx.db
            .query("changaConsentRecords")
            .withIndex("by_user_submission", (q) =>
                q.eq("userId", user._id).eq("submissionId", args.submissionId)
            )
            .take(2);
        if (existing.length > 1)
            throw new Error("Ambiguous consent history; new consent cannot be recorded");
        if (existing.length === 1) {
            if (existing[0].revokedAt !== undefined)
                throw new Error("Revoked consent cannot be re-granted for this submission");
            return existing[0]._id;
        }

        return ctx.db.insert("changaConsentRecords", {
            userId: user._id,
            submissionId: args.submissionId,
            policyVersion: args.policyVersion,
            scopes: args.scopes,
            attributionPreference: args.attributionPreference,
            grantedAt: Date.now(),
        });
    },
});

/** Reuse the established synchronous rights closure and bounded cleanup for
 * both version-specific consent revocation and correction replacement. */
export async function withdrawOwnedSubmission(
    ctx: MutationCtx,
    submissionId: Id<"changaSubmissions">,
    submission: Doc<"changaSubmissions">,
    userId: Id<"users">
): Promise<void> {
    const now = Date.now();
    if (submission.status !== "withdrawn" || submission.withdrawnAt === undefined) {
        await ctx.db.patch(submissionId, {
            status: "withdrawn",
            withdrawnAt: submission.withdrawnAt ?? now,
            updatedAt: now,
        });
    }
    const records = await ctx.db
        .query("changaConsentRecords")
        .withIndex("by_user_submission", (q) =>
            q.eq("userId", userId).eq("submissionId", submissionId)
        )
        .paginate({ numItems: RIGHTS_BATCH_SIZE, cursor: null });
    for (const record of records.page) {
        if (record.revokedAt === undefined) await ctx.db.patch(record._id, { revokedAt: now });
    }
    if (submission.recordingMode) {
        const asset = await ctx.db.query("changaSubmissionAssets")
            .withIndex("by_submission", (q) => q.eq("submissionId", submissionId)).unique();
        if (asset && await ctx.db.system.get(asset.storageId)) await ctx.storage.delete(asset.storageId);
    }
    const cleanup = await retireSourceCopies(ctx.db, submissionId);
    if (!records.isDone || !cleanup.copiesDone) {
        await ctx.scheduler.runAfter(0, internal.changa.consent.cleanupWithdrawal, {
            submissionId,
            grantCursor: records.isDone ? undefined : records.continueCursor,
            grantsDone: records.isDone,
            copyCursor: cleanup.copyCursor,
            copiesDone: cleanup.copiesDone,
        });
    }
}

// Revoke consent for a submission. The record keeps the original grant for
// auditability and marks revocation; the linked submission is withdrawn from
// any future allocation or export.
export const revokeConsent = mutation({
    args: {
        submissionId: v.id("changaSubmissions"),
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        const submission = (await ctx.db.get(args.submissionId)) as Doc<"changaSubmissions"> | null;
        if (!submission) throw new Error("Submission not found");
        if (submission.userId !== user._id) throw new Error("Unauthorized");

        await withdrawOwnedSubmission(ctx, args.submissionId, submission, user._id);

        return args.submissionId;
    },
});

/** Internal continuation for exceptional historical fan-out. Source status
 * is already withdrawn, so release eligibility is closed before this runs. */
export const cleanupWithdrawal = internalMutation({
    args: {
        submissionId: v.id("changaSubmissions"),
        grantCursor: v.optional(v.string()),
        grantsDone: v.optional(v.boolean()),
        copyCursor: v.optional(v.string()),
        copiesDone: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const submission = await ctx.db.get(args.submissionId);
        if (
            !submission ||
            (submission.status !== "withdrawn" && submission.withdrawnAt === undefined) ||
            !submission.userId
        )
            return;
        const now = Date.now();
        let grantsDone = args.grantsDone ?? false;
        let grantCursor = args.grantCursor;
        if (!grantsDone) {
            const records = await ctx.db
                .query("changaConsentRecords")
                .withIndex("by_user_submission", (q) =>
                    q.eq("userId", submission.userId!).eq("submissionId", args.submissionId)
                )
                .paginate({ numItems: RIGHTS_BATCH_SIZE, cursor: grantCursor ?? null });
            for (const record of records.page) {
                if (record.revokedAt === undefined)
                    await ctx.db.patch(record._id, { revokedAt: now });
            }
            grantsDone = records.isDone;
            grantCursor = records.isDone ? undefined : records.continueCursor;
        }

        let copiesDone = args.copiesDone ?? false;
        let copyCursor = args.copyCursor;
        if (!copiesDone) {
            const cleanup = await retireSourceCopies(ctx.db, args.submissionId, copyCursor);
            copiesDone = cleanup.copiesDone;
            copyCursor = cleanup.copyCursor;
        }
        if (!grantsDone || !copiesDone) {
            await ctx.scheduler.runAfter(0, internal.changa.consent.cleanupWithdrawal, {
                submissionId: args.submissionId,
                grantCursor,
                grantsDone,
                copyCursor,
                copiesDone,
            });
        }
    },
});

export type ConsentRecord = Doc<"changaConsentRecords">;
export type ConsentPolicy = Doc<"changaConsentPolicies">;
export type ConsentPolicyId = Id<"changaConsentPolicies">;
