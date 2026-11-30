// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import schema from "../convex/schema";
import type { Doc } from "../convex/_generated/dataModel";

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob("../convex/**/*.ts");
const revoke = makeFunctionReference<"mutation", { submissionId: string }>("changa/consent:revokeConsent");
const record = makeFunctionReference<"mutation", { submissionId: string; policyVersion: string; scopes: string[]; attributionPreference: "public" | "private" | "pseudonymous" }>("changa/consent:recordConsent");
const promote = makeFunctionReference<"mutation", { submissionId: string; exampleType: "parallel_text" }>("changa/curation:promoteSubmissionToCuratedExample");
const approve = makeFunctionReference<"mutation", { exampleId: string; releaseStatus: "candidate" | "approved" | "exported" | "retired" | "gold"; datasetReleaseId?: string }>("changa/curation:approveCuratedExample");
const retire = makeFunctionReference<"mutation", { exampleId: string }>("changa/curation:retireCuratedExample");
const addReleaseMember = makeFunctionReference<"mutation", { releaseId: string; exampleId: string; split: "train" }>("changa/evaluation:addReleaseMember");
const listCandidates = makeFunctionReference<"query", { languageCode?: string; limit?: number }>("changa/curation:listCuratedCandidates");
const listReleaseCandidates = makeFunctionReference<"query", { languageCode?: string; limit?: number }>("changa/curation:listDatasetReleaseCandidates");
const listReleaseMembers = makeFunctionReference<"query", { releaseId: string; limit?: number }>("changa/evaluation:listReleaseMembers");
const addEvaluationItem = makeFunctionReference<"mutation", { evaluationSetId: string; exampleId: string; split: "test" }>("changa/evaluation:addEvaluationItem");
const subject = "consent-owner";
const moderatorSubject = "consent-moderator";

function configured() {
  vi.stubEnv("SAMIATI_ENABLE_CHANGA_INTAKE", "false");
  vi.stubEnv("SAMIATI_ENABLE_DATASET_RELEASE", "true");
}

async function seed(t: ReturnType<typeof convexTest>, options: {
  status?: "validated" | "curated" | "withdrawn";
  scopes?: string[];
  consent?: boolean;
  version?: string;
  duplicateGrants?: number;
  role?: "member" | "moderator";
  ownerSubject?: string;
  grantVersion?: string;
  moderatorSubject?: string;
  sourceText?: string;
} = {}) {
  return t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      name: "Owner", handle: `owner-${Math.random()}`, avatar: "", isGuest: false, clerkId: options.ownerSubject ?? subject,
    });
    const currentModeratorSubject = options.moderatorSubject ?? moderatorSubject;
    const moderatorId = await ctx.db.insert("users", {
      name: "Moderator", handle: `moderator-${Math.random()}`, avatar: "", isGuest: false,
      clerkId: currentModeratorSubject, role: options.role ?? "moderator",
    });
    const taskId = await ctx.db.insert("changaTasks", {
      taskType: "transcription", languageCode: "sw", priority: "normal", status: "open",
      targetSubmissionCount: 1, targetValidationCount: 1, createdAt: 1,
    });
    const submissionId = await ctx.db.insert("changaSubmissions", {
      taskId, userId: ownerId, submissionType: "transcription", languageCode: "sw",
      sourceText: options.sourceText ?? "private source", targetText: "private answer", consentPolicyVersion: options.version ?? "policy-v1",
      consent: { isGranted: options.consent ?? true, allowTraining: options.consent ?? true, allowResearch: false, allowPublicAttribution: false, grantedAt: 1 },
      license: "internal", status: options.status ?? "validated", updatedAt: 1,
    });
    for (let i = 0; i < (options.duplicateGrants ?? 1); i++) {
      await ctx.db.insert("changaConsentRecords", {
        userId: ownerId, submissionId, policyVersion: options.grantVersion ?? options.version ?? "policy-v1",
        scopes: options.scopes ?? ["collection_storage", "training", "public_release", "commercial_use"],
        attributionPreference: "private", grantedAt: i + 1,
      });
    }
    return { ownerId, moderatorId, taskId, submissionId };
  });
}

async function seedExample(t: ReturnType<typeof convexTest>, submissionId: string, releaseIds: string[] = []) {
  return t.run(async (ctx) => {
    const exampleId = await ctx.db.insert("changaCuratedExamples", {
      sourceSubmissionId: submissionId as never, exampleType: "parallel_text", languageCode: "sw",
      sourceText: "private source", targetText: "private answer", releaseStatus: "candidate", createdAt: 1,
    });
    const ids: string[] = [];
    for (const [index] of releaseIds.entries()) {
      await ctx.db.insert("changaDatasetReleases", {
        name: `Release ${index}`, version: `v${index}`, exampleCount: index === 0 ? 1 : 0,
        createdAt: 1, createdBy: (await ctx.db.query("users").first())!._id,
      });
      // Use the just-created row to preserve schema-valid ids independent of
      // the caller's string placeholders.
      const release = await ctx.db.query("changaDatasetReleases").filter((q) => q.eq(q.field("version"), `v${index}`)).first();
      ids.push(release!._id);
      await ctx.db.insert("changaReleaseMembers", { releaseId: release!._id, exampleId, split: "train", addedAt: 1 });
    }
    return { exampleId, releaseIds: ids };
  });
}

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("Changa consent-derived release eligibility", () => {
  it("honors a historical withdrawal marker even if a stale workflow changed the status", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { version: "changa-pilot-v1" });
    await t.run(ctx => ctx.db.patch(submissionId as never, { withdrawnAt: 2 }));
    expect(await t.withIdentity({ subject: moderatorSubject }).query(listCandidates, { limit: 10 })).toEqual([]);
    await expect(t.withIdentity({ subject }).mutation(record, {
      submissionId, policyVersion: "changa-pilot-v1", scopes: ["collection_storage", "training"], attributionPreference: "private",
    })).rejects.toThrow("Withdrawn submissions");
  });
  it.each(["release", "evaluation"])("rejects evaluation insertion when historical %s membership exceeds the bounded scan", async (kind) => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    const setId = await t.run(async (ctx) => {
      const evaluationSetId = await ctx.db.insert("changaEvaluationSets", { name: "E", languageCode: "sw", accessRole: "moderator", isFrozen: false, createdAt: 1, createdBy: moderatorId });
      const releaseId = await ctx.db.insert("changaDatasetReleases", { name: "R", version: "R", exampleCount: 53, createdAt: 1, createdBy: moderatorId });
      for (let i = 0; i < 53; i++) {
        if (kind === "release") await ctx.db.insert("changaReleaseMembers", { releaseId, exampleId: exampleId as never, split: "dev", addedAt: 1 });
        else await ctx.db.insert("changaEvaluationItems", { evaluationSetId, exampleId: exampleId as never, split: "test", addedAt: 1, addedBy: moderatorId });
      }
      return evaluationSetId;
    });
    await expect(t.withIdentity({ subject: moderatorSubject }).mutation(addEvaluationItem, {
      evaluationSetId: setId, exampleId, split: "test",
    })).rejects.toThrow("synchronous safety bound");
  });
  it("blocks the separate release-membership endpoint while releases are disabled", async () => {
    vi.stubEnv("SAMIATI_ENABLE_DATASET_RELEASE", "false");
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseId = await t.run(async (ctx) => {
      await ctx.db.patch(exampleId as never, { releaseStatus: "approved" });
      return ctx.db.insert("changaDatasetReleases", { name: "R", version: "blocked", exampleCount: 0, createdAt: 1, createdBy: moderatorId });
    });
    await expect(t.withIdentity({ subject: moderatorSubject }).mutation(addReleaseMember, {
      releaseId, exampleId, split: "train",
    })).rejects.toThrow("Feature unavailable");
  });

  it("requires current public-release rights before direct release membership", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, {
      status: "curated", scopes: ["collection_storage", "training"],
    });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseId = await t.run(async (ctx) => {
      await ctx.db.patch(exampleId as never, { releaseStatus: "approved" });
      return ctx.db.insert("changaDatasetReleases", {
        name: "Needs rights", version: "needs-rights", exampleCount: 0, createdAt: 1, createdBy: moderatorId,
      });
    });
    await expect(t.withIdentity({ subject: moderatorSubject }).mutation(addReleaseMember, {
      releaseId, exampleId, split: "train",
    })).rejects.toThrow("public release and commercial use consent");
    expect(await t.run(async (ctx) => ctx.db.query("changaReleaseMembers").collect())).toHaveLength(0);
  });

  it("preserves frozen evaluation separation when approval creates a training membership", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseId = await t.run(async (ctx) => {
      const setId = await ctx.db.insert("changaEvaluationSets", { name: "Frozen", languageCode: "sw", accessRole: "moderator", isFrozen: true, createdAt: 1, createdBy: moderatorId });
      await ctx.db.insert("changaEvaluationItems", { evaluationSetId: setId, exampleId: exampleId as never, split: "test", addedAt: 1, addedBy: moderatorId });
      return ctx.db.insert("changaDatasetReleases", { name: "Train", version: "train", exampleCount: 0, createdAt: 1, createdBy: moderatorId });
    });
    await expect(t.withIdentity({ subject: moderatorSubject }).mutation(approve, {
      exampleId, releaseStatus: "exported", datasetReleaseId: releaseId,
    })).rejects.toThrow(/evaluation|training/i);
  });

  it("filters retired and withdrawn examples from bounded release-member reads", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseId = await t.run(async (ctx) => {
      const release = await ctx.db.insert("changaDatasetReleases", {
        name: "Visible", version: "visible-members", exampleCount: 0, createdAt: 1, createdBy: moderatorId,
      });
      await ctx.db.patch(exampleId as never, { releaseStatus: "approved" });
      return release;
    });
    const moderator = t.withIdentity({ subject: moderatorSubject });
    await moderator.mutation(addReleaseMember, { releaseId, exampleId, split: "train" });
    expect(await moderator.query(listReleaseMembers, { releaseId, limit: 10 })).toHaveLength(1);
    await t.withIdentity({ subject }).mutation(revoke, { submissionId });
    expect(await moderator.query(listReleaseMembers, { releaseId, limit: 10 })).toEqual([]);
  });

  it("drains release memberships left on an already retired historical copy", async () => {
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { status: "curated" });
    const { exampleId, releaseIds } = await seedExample(t, submissionId, ["R"]);
    await t.run(async (ctx) => ctx.db.patch(exampleId as never, { releaseStatus: "retired" }));
    await t.withIdentity({ subject }).mutation(revoke, { submissionId });
    expect(await t.run(async (ctx) => ctx.db.query("changaReleaseMembers").collect())).toHaveLength(0);
    expect((await t.run(async (ctx) => ctx.db.get(releaseIds[0] as never)) as Doc<"changaDatasetReleases">)?.exampleCount).toBe(0);
  });

  it("continues withdrawal across more than 50 historical copies, including retired rows", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    await t.run(async (ctx) => {
      for (let i = 0; i < 53; i++) {
        const exampleId = await ctx.db.insert("changaCuratedExamples", {
          sourceSubmissionId: submissionId as never, exampleType: "parallel_text", languageCode: "sw",
          sourceText: "source", targetText: "target", releaseStatus: i % 2 ? "retired" : "approved", createdAt: i + 1,
        });
        const releaseId = await ctx.db.insert("changaDatasetReleases", {
          name: `R${i}`, version: `copies-${i}`, exampleCount: 1, createdAt: 1, createdBy: moderatorId,
        });
        await ctx.db.insert("changaReleaseMembers", { releaseId, exampleId, split: "train", addedAt: 1 });
      }
    });
    await t.withIdentity({ subject }).mutation(revoke, { submissionId });
    for (let i = 0; i < 5; i++) await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
    const result = await t.run(async (ctx) => ({
      copies: await ctx.db.query("changaCuratedExamples").collect(),
      members: await ctx.db.query("changaReleaseMembers").collect(),
      releases: await ctx.db.query("changaDatasetReleases").collect(),
    }));
    expect(result.copies).toHaveLength(53);
    expect(result.copies.every((copy) => copy.releaseStatus === "retired" && !copy.datasetReleaseId)).toBe(true);
    expect(result.members).toHaveLength(0);
    expect(result.releases.every((release) => release.exampleCount === 0)).toBe(true);
  });

  it("continues membership cleanup beyond 50 rows on one already retired copy", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    await t.run(async (ctx) => {
      await ctx.db.patch(exampleId as never, { releaseStatus: "retired" });
      for (let i = 0; i < 53; i++) {
        const releaseId = await ctx.db.insert("changaDatasetReleases", {
          name: `R${i}`, version: `members-${i}`, exampleCount: 1, createdAt: 1, createdBy: moderatorId,
        });
        await ctx.db.insert("changaReleaseMembers", { releaseId, exampleId: exampleId as never, split: "train", addedAt: i + 1 });
      }
    });
    await t.withIdentity({ subject }).mutation(revoke, { submissionId });
    for (let i = 0; i < 5; i++) await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1));
    const result = await t.run(async (ctx) => ({
      members: await ctx.db.query("changaReleaseMembers").collect(),
      releases: await ctx.db.query("changaDatasetReleases").collect(),
    }));
    expect(result.members).toHaveLength(0);
    expect(result.releases.every((release) => release.exampleCount === 0)).toBe(true);
  });

  it("preserves the original revocation timestamp when withdrawal is repeated", async () => {
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { status: "curated" });
    await t.run(async (ctx) => {
      const grant = await ctx.db.query("changaConsentRecords").first();
      await ctx.db.patch(grant!._id, { revokedAt: 2 });
    });
    await t.withIdentity({ subject }).mutation(revoke, { submissionId });
    expect((await t.run(async (ctx) => ctx.db.query("changaConsentRecords").first()))?.revokedAt).toBe(2);
  });
  it("allows owner withdrawal while intake and release are off, revokes grants, retires copies and removes membership idempotently", async () => {
    vi.stubEnv("SAMIATI_ENABLE_DATASET_RELEASE", "false");
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { status: "curated" });
    const { exampleId, releaseIds } = await seedExample(t, submissionId, ["placeholder"]);
    const owner = t.withIdentity({ subject });

    await owner.mutation(revoke, { submissionId });
    await owner.mutation(revoke, { submissionId });
    const result = await t.run(async (ctx) => ({
      source: await ctx.db.get(submissionId as never), grant: await ctx.db.query("changaConsentRecords").first(),
      example: await ctx.db.get(exampleId as never), members: await ctx.db.query("changaReleaseMembers").collect(),
      release: await ctx.db.get(releaseIds[0] as never),
    }));
    expect((result.source as Doc<"changaSubmissions"> | null)?.status).toBe("withdrawn");
    expect(result.grant?.revokedAt).toBeTypeOf("number");
    expect(result.example as Doc<"changaCuratedExamples"> | null).toMatchObject({ releaseStatus: "retired" });
    expect((result.example as Doc<"changaCuratedExamples"> | null)?.datasetReleaseId).toBeUndefined();
    expect(result.members).toHaveLength(0);
    expect((result.release as Doc<"changaDatasetReleases"> | null)?.exampleCount).toBe(0);
  });

  it("enforces owner-only withdrawal for foreign and anonymous callers", async () => {
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t);
    await expect(t.withIdentity({ subject: "foreign" }).mutation(revoke, { submissionId })).rejects.toThrow("Unauthorized");
    await expect(t.mutation(revoke, { submissionId })).rejects.toThrow("Unauthorized");
  });

  it("drains exceptional grant fan-out in authenticated internal batches", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { duplicateGrants: 51 });
    await t.withIdentity({ subject }).mutation(revoke, { submissionId });
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const grants = await t.run(async (ctx) => ctx.db.query("changaConsentRecords").collect());
    expect(grants).toHaveLength(51);
    expect(grants.every((grant) => typeof grant.revokedAt === "number")).toBe(true);
  });

  it.each([
    { duplicateGrants: 0 },
    { duplicateGrants: 2 },
    { version: "different", grantVersion: "policy-v1" },
    { consent: false },
    { scopes: ["collection_storage"] },
  ])("fails promotion closed when current source rights are missing, ambiguous or mismatched (%o)", async (rights) => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, rights);
    await t.run(async (ctx) => ctx.db.insert("changaProcessingRuns", {
      submissionId: submissionId as never, processor: "basic_task_check", status: "completed", createdAt: 1,
    }));
    await expect(t.withIdentity({ subject: moderatorSubject }).mutation(promote, { submissionId, exampleType: "parallel_text" }))
      .rejects.toThrow();
  });

  it("does not return private candidate content and validates finite candidate bounds", async () => {
    configured();
    const t = convexTest(schema, modules);
    const privateSource = await seed(t, { scopes: ["collection_storage"], ownerSubject: "private-owner", sourceText: "not-for-curation" });
    const publicSource = await seed(t, { scopes: ["collection_storage", "training"], ownerSubject: "eligible-owner", moderatorSubject: "eligible-moderator", sourceText: "eligible-visible" });
    await seedExample(t, privateSource.submissionId);
    await seedExample(t, publicSource.submissionId);
    const moderator = t.withIdentity({ subject: "eligible-moderator" });
    const candidates = await moderator.query(listCandidates, { limit: 100 });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ _id: publicSource.submissionId, sourceText: "eligible-visible" });
    expect(JSON.stringify(candidates)).not.toContain("not-for-curation");
    await expect(moderator.query(listCandidates, { limit: 0 })).rejects.toThrow("between 1 and 100");
    await expect(moderator.query(listCandidates, { limit: 1.2 })).rejects.toThrow("between 1 and 100");
  });

  it("requires explicit public and commercial scopes for export and keeps counts correct across release moves", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseIds = await t.run(async (ctx) => Promise.all(["A", "B"].map((version) =>
      ctx.db.insert("changaDatasetReleases", { name: version, version, exampleCount: 0, createdAt: 1, createdBy: moderatorId }),
    )));
    const moderator = t.withIdentity({ subject: moderatorSubject });
    await moderator.mutation(approve, { exampleId, releaseStatus: "exported", datasetReleaseId: releaseIds[0] });
    await moderator.mutation(approve, { exampleId, releaseStatus: "exported", datasetReleaseId: releaseIds[1] });
    await moderator.mutation(approve, { exampleId, releaseStatus: "exported", datasetReleaseId: releaseIds[1] });
    expect((await t.run(async (ctx) => [await ctx.db.get(releaseIds[0]), await ctx.db.get(releaseIds[1])])).map((r) => r?.exampleCount)).toEqual([0, 1]);
    await moderator.mutation(approve, { exampleId, releaseStatus: "approved" });
    expect((await t.run(async (ctx) => [await ctx.db.get(releaseIds[0]), await ctx.db.get(releaseIds[1])])).map((r) => r?.exampleCount)).toEqual([0, 0]);
  });

  it("keeps export closed when public release scope is absent", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated", scopes: ["collection_storage", "training"] });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseId = await t.run(async (ctx) => ctx.db.insert("changaDatasetReleases", {
      name: "Closed", version: "closed", exampleCount: 0, createdAt: 1, createdBy: moderatorId,
    }));
    await expect(t.withIdentity({ subject: moderatorSubject }).mutation(approve, {
      exampleId, releaseStatus: "exported", datasetReleaseId: releaseId,
    })).rejects.toThrow("public release and commercial use consent");
  });

  it("prevents retired copy resurrection and makes retirement idempotent with exact count repair", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId, moderatorId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    const releaseId = await t.run(async (ctx) => ctx.db.insert("changaDatasetReleases", {
      name: "R", version: "retire", exampleCount: 1, createdAt: 1, createdBy: moderatorId,
    }));
    await t.run(async (ctx) => {
      await ctx.db.patch(exampleId as never, { releaseStatus: "exported", datasetReleaseId: releaseId });
      await ctx.db.insert("changaReleaseMembers", { releaseId, exampleId: exampleId as never, split: "train", addedAt: 1 });
    });
    const moderator = t.withIdentity({ subject: moderatorSubject });
    await moderator.mutation(retire, { exampleId });
    await moderator.mutation(retire, { exampleId });
    await expect(moderator.mutation(approve, { exampleId, releaseStatus: "approved" })).rejects.toThrow("cannot be reactivated");
    const result = await t.run(async (ctx) => ({ release: await ctx.db.get(releaseId), members: await ctx.db.query("changaReleaseMembers").collect() }));
    expect(result.release?.exampleCount).toBe(0);
    expect(result.members).toHaveLength(0);
  });

  it("does not recreate a retired copy through re-promotion or return candidates for a missing source", async () => {
    configured();
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { status: "curated" });
    const { exampleId } = await seedExample(t, submissionId);
    await t.run(async (ctx) => {
      await ctx.db.patch(exampleId as never, { releaseStatus: "retired" });
      await ctx.db.insert("changaProcessingRuns", {
        submissionId: submissionId as never, processor: "basic_task_check", status: "completed", createdAt: 1,
      });
    });
    const moderator = t.withIdentity({ subject: moderatorSubject });
    await expect(moderator.mutation(promote, { submissionId, exampleType: "parallel_text" })).resolves.toBe(exampleId);
    expect(await t.run(async (ctx) => ctx.db.query("changaCuratedExamples").collect())).toHaveLength(1);
    await t.run(async (ctx) => ctx.db.delete(submissionId as never));
    expect(await moderator.query(listReleaseCandidates, { limit: 20 })).toEqual([]);
  });

  it("refuses consent re-grant after withdrawal or a revoked grant", async () => {
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { status: "withdrawn" });
    await expect(t.withIdentity({ subject }).mutation(record, {
      submissionId, policyVersion: "policy-v1", scopes: ["collection_storage", "training"], attributionPreference: "private",
    })).rejects.toThrow("Withdrawn submissions");

    const revoked = convexTest(schema, modules);
    const eligible = await seed(revoked, { version: "changa-pilot-v1" });
    await revoked.run(async (ctx) => {
      const grant = await ctx.db.query("changaConsentRecords").first();
      await ctx.db.patch(grant!._id, { revokedAt: 2 });
    });
    await expect(revoked.withIdentity({ subject }).mutation(record, {
      submissionId: eligible.submissionId, policyVersion: "changa-pilot-v1", scopes: ["collection_storage", "training"], attributionPreference: "private",
    })).rejects.toThrow("Revoked consent");
  });

  it("does not record a grant against a different submission policy snapshot", async () => {
    const t = convexTest(schema, modules);
    const { submissionId } = await seed(t, { version: "old-policy", duplicateGrants: 0 });
    await expect(t.withIdentity({ subject }).mutation(record, {
      submissionId, policyVersion: "changa-pilot-v1", scopes: ["collection_storage", "training"], attributionPreference: "private",
    })).rejects.toThrow("does not match the submission snapshot");
  });

  it("rejects research and attribution values that disagree with the submission snapshot", async () => {
    const research = convexTest(schema, modules);
    const researchSource = await seed(research, { duplicateGrants: 0, version: "changa-pilot-v1" });
    await research.run(async (ctx) => ctx.db.patch(researchSource.submissionId as never, {
      consent: { isGranted: true, allowTraining: true, allowResearch: true, allowPublicAttribution: false, grantedAt: 1 },
    }));
    await expect(research.withIdentity({ subject }).mutation(record, {
      submissionId: researchSource.submissionId, policyVersion: "changa-pilot-v1",
      scopes: ["collection_storage", "training"], attributionPreference: "private",
    })).rejects.toThrow("Consent scopes do not match the submission snapshot");

    const attribution = convexTest(schema, modules);
    const attributionSource = await seed(attribution, { duplicateGrants: 0, version: "changa-pilot-v1" });
    await attribution.run(async (ctx) => ctx.db.patch(attributionSource.submissionId as never, {
      consent: { isGranted: true, allowTraining: true, allowResearch: false, allowPublicAttribution: true, grantedAt: 1 },
    }));
    await expect(attribution.withIdentity({ subject }).mutation(record, {
      submissionId: attributionSource.submissionId, policyVersion: "changa-pilot-v1",
      scopes: ["collection_storage", "training"], attributionPreference: "private",
    })).rejects.toThrow("Consent scopes do not match the submission snapshot");
  });

  it("uses the indexed language filter before a bounded release candidate read and rechecks current consent", async () => {
    configured();
    const t = convexTest(schema, modules);
    const source = await seed(t, { status: "curated", scopes: ["collection_storage", "training"] });
    const { exampleId } = await seedExample(t, source.submissionId);
    const moderator = t.withIdentity({ subject: moderatorSubject });
    expect(await moderator.query(listReleaseCandidates, { languageCode: "sw", limit: 10 })).toEqual([expect.objectContaining({ _id: exampleId })]);
    await t.run(async (ctx) => ctx.db.patch(source.submissionId as never, { status: "withdrawn" }));
    expect(await moderator.query(listReleaseCandidates, { languageCode: "sw", limit: 10 })).toEqual([]);
  });
});
