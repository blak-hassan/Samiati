import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

export const RIGHTS_BATCH_SIZE = 50;
export const MAX_CANDIDATE_LIMIT = 100;

type ReadDb = QueryCtx["db"] | MutationCtx["db"];
type WriteDb = MutationCtx["db"];

export type SourceRights = {
    source: Doc<"changaSubmissions">;
    grant: Doc<"changaConsentRecords">;
};

/** Keep evaluation examples out of every training membership write path. */
export async function assertNotInEvaluationSet(
    db: ReadDb,
    exampleId: Id<"changaCuratedExamples">,
): Promise<void> {
    const item = await db.query("changaEvaluationItems")
        .withIndex("by_example", (q) => q.eq("exampleId", exampleId))
        .first();
    if (item) throw new Error("This example is in an evaluation set and cannot be used for training");
}

export async function assertNoTrainingMembership(
    db: ReadDb,
    exampleId: Id<"changaCuratedExamples">,
): Promise<void> {
    const members = await db.query("changaReleaseMembers")
        .withIndex("by_example", (q) => q.eq("exampleId", exampleId))
        .take(RIGHTS_BATCH_SIZE + 1);
    if (members.length > RIGHTS_BATCH_SIZE) throw new Error("Release membership history exceeds the synchronous safety bound");
    if (members.some(member => member.split === "train")) throw new Error("This example is already in a training release and cannot be used for evaluation");
}

export async function getCurrentSourceRights(
    db: ReadDb,
    submissionId: Id<"changaSubmissions">,
): Promise<SourceRights | null> {
    const source = await db.get(submissionId);
    if (!source || source.withdrawnAt !== undefined || source.status === "withdrawn" || source.status === "rejected") return null;
    if (!source.userId || !source.consentPolicyVersion) return null;
    if (!source.consent?.isGranted || !source.consent.allowTraining) return null;

    const grants = await db.query("changaConsentRecords")
        .withIndex("by_user_submission", (q) =>
            q.eq("userId", source.userId!).eq("submissionId", submissionId),
        )
        .take(2);
    if (grants.length !== 1) return null;
    const grant = grants[0];
    if (grant.revokedAt !== undefined || grant.userId !== source.userId ||
        grant.submissionId !== submissionId || grant.policyVersion !== source.consentPolicyVersion) {
        return null;
    }
    if (!grant.scopes.includes("collection_storage") || !grant.scopes.includes("training")) return null;
    return { source, grant };
}

export function matchesCurrentReleasePayload(
    source: Doc<"changaSubmissions">,
    example: Doc<"changaCuratedExamples">,
): boolean {
    return source.languageCode === example.languageCode &&
        source.dialectCode === example.dialectCode &&
        source.regionCode === example.regionCode &&
        source.sourceText === example.sourceText &&
        source.targetText === example.targetText &&
        source.transcriptText === example.transcriptText &&
        source.contextNote === example.contextText;
}

export function validatedLimit(limit: number | undefined): number {
    const value = limit ?? 50;
    if (!Number.isInteger(value) || value < 1 || value > MAX_CANDIDATE_LIMIT) {
        throw new Error(`Candidate limit must be an integer between 1 and ${MAX_CANDIDATE_LIMIT}`);
    }
    return value;
}

/**
 * Transition active release membership and counts together. A legacy
 * datasetReleaseId by itself is deliberately ignored; membership rows are the
 * authoritative indication that an example is currently exported.
 */
export async function transitionReleaseMembership(
    db: WriteDb,
    example: Doc<"changaCuratedExamples">,
    nextStatus: Doc<"changaCuratedExamples">["releaseStatus"],
    nextReleaseId?: Id<"changaDatasetReleases">,
    split = example.splitRecommendation ?? "train",
): Promise<void> {
    if (nextStatus === "exported" && !nextReleaseId) {
        throw new Error("An exported example must belong to a dataset release");
    }

    if (nextStatus === "exported" && split === "train") {
        await assertNotInEvaluationSet(db, example._id);
    }

    const memberships = await db.query("changaReleaseMembers")
        .withIndex("by_example", (q) => q.eq("exampleId", example._id))
        .take(RIGHTS_BATCH_SIZE + 1);
    if (memberships.length > RIGHTS_BATCH_SIZE) {
        throw new Error("Release membership history exceeds the synchronous safety bound");
    }

    const existingTarget = memberships.find((member) =>
        nextStatus === "exported" && member.releaseId === nextReleaseId,
    );
    const keep = existingTarget;

    for (const member of memberships) {
        if (member._id === keep?._id) continue;
        await db.delete(member._id);
        const release = await db.get(member.releaseId);
        if (release) {
            await db.patch(release._id, { exampleCount: Math.max(0, release.exampleCount - 1) });
        }
    }

    if (nextStatus === "exported" && nextReleaseId) {
        const release = await db.get(nextReleaseId);
        if (!release) throw new Error("Dataset release not found");
        if (keep) {
            if (keep.split !== split) await db.patch(keep._id, { split });
        } else {
            await db.insert("changaReleaseMembers", {
                releaseId: nextReleaseId,
                exampleId: example._id,
                split,
                addedAt: Date.now(),
            });
            await db.patch(release._id, { exampleCount: release.exampleCount + 1 });
        }
    }
}

/** Retire a source's active copies and remove each bounded membership safely. */
export async function retireSourceCopies(
    db: WriteDb,
    submissionId: Id<"changaSubmissions">,
    copyCursor?: string,
): Promise<{ copyCursor?: string; copiesDone: boolean }> {
    let cursor = copyCursor;
    for (let processed = 0; processed < RIGHTS_BATCH_SIZE; processed++) {
        // Re-read the pending copy from the cursor preceding it until its
        // memberships drain. Only then advance the independent copy cursor.
        const copies = await db.query("changaCuratedExamples")
            .withIndex("by_sourceSubmission", (q) => q.eq("sourceSubmissionId", submissionId))
            .paginate({ numItems: 1, cursor: cursor ?? null });
        const copy = copies.page[0];
        if (!copy) return { copiesDone: true };

        const memberships = await db.query("changaReleaseMembers")
            .withIndex("by_example", (q) => q.eq("exampleId", copy._id))
            .take(RIGHTS_BATCH_SIZE + 1);
        const membershipBatch = memberships.slice(0, RIGHTS_BATCH_SIZE);
        for (const member of membershipBatch) {
            await db.delete(member._id);
            const release = await db.get(member.releaseId);
            if (release) {
                await db.patch(release._id, { exampleCount: Math.max(0, release.exampleCount - 1) });
            }
        }

        // Retirement is idempotent and safe even while memberships drain
        // because the source was withdrawn before this helper is first called.
        await db.patch(copy._id, { releaseStatus: "retired", datasetReleaseId: undefined });
        if (memberships.length > RIGHTS_BATCH_SIZE) {
            return {
                copyCursor: cursor,
                copiesDone: false,
            };
        }
        cursor = copies.continueCursor;
        if (copies.isDone) return { copiesDone: true };
    }
    return { copyCursor: cursor, copiesDone: false };
}
