import { describe, expect, it, vi } from "vitest";
import type { RegisteredQuery } from "convex/server";
import type { QueryCtx } from "../convex/_generated/server";
import type { Id } from "../convex/_generated/dataModel";

vi.mock("../convex/_generated/server", () => ({
  query: (definition: unknown) => definition,
  internalQuery: (definition: unknown) => definition,
  action: (definition: unknown) => definition,
  internalAction: (definition: unknown) => definition,
  internalMutation: (definition: unknown) => definition,
}));

import { getDashboard } from "../convex/profile/queries";
import { getTransaction } from "../convex/payments/paystack";

type Row = { _id: string; [field: string]: unknown };
type Tables = Record<string, Row[]>;
type IndexQuery = { eq: (field: string, value: unknown) => IndexQuery };
type QueryChain = {
  withIndex: (index: string, filter: (q: IndexQuery) => unknown) => QueryChain;
  order: (direction: string) => QueryChain;
  unique: () => Promise<Row | null>;
  first: () => Promise<Row | null>;
  take: (count: number) => Promise<Row[]>;
};
const ownerId = "owner" as Id<"users">;
const otherId = "other" as Id<"users">;
const owner = {
  _id: ownerId, _creationTime: 10, clerkId: "clerk_owner", name: "Owner", handle: "owner_handle",
  avatar: "avatar", bio: "bio", culturalBackground: "culture", location: "Nairobi", xp: 4, level: 2,
  badges: ["profile badge"], followerCount: 99, followingCount: 88, languages: [], role: "member",
  isGuest: false, email: "owner@example.test", emailVerified: true, clerkSecret: "private",
  profileVisible: true, showChanga: true, voiceDataAllowed: false, culturalDataAllowed: false,
};
const other = { ...owner, _id: otherId, clerkId: "clerk_other", handle: "other_handle", role: "admin" };
const contribution = (id: string, status: string, userId = ownerId, targetText = `${status} target`) => ({
  _id: id, userId, submissionType: "phrase_translation", languageCode: "sw", status,
  targetText, updatedAt: 100, transcriptText: `${status} transcript`,
});

function registeredHandler<Args extends Record<string, unknown>, Result>(registered: RegisteredQuery<"public" | "internal", Args, Result>) {
  const query = registered as unknown as { _handler?: (ctx: QueryCtx, args: Args) => Promise<Result>; handler?: (ctx: QueryCtx, args: Args) => Promise<Result> };
  return query._handler ?? query.handler!;
}

function context(subject: string | null = owner.clerkId, overrides: Tables = {}) {
  const tables: Tables = {
    users: [{ ...owner }, { ...other }, { ...owner, _id: "private_target", clerkId: "clerk_private_target", handle: "private_target", profileVisible: false }],
    followers: [{ _id: "follower", followerId: otherId, followingId: ownerId }],
    changaSubmissions: [
      contribution("accepted", "validated"), contribution("curated", "curated"),
      contribution("draft", "draft"), contribution("rejected", "rejected"),
      contribution("withdrawn", "withdrawn"), contribution("needs_fix", "needs_fix"),
      contribution("review", "in_validation"), contribution("foreign", "validated", otherId),
      { ...contribution("private_target_submission", "curated", "private_target" as Id<"users">, "private profile target snippet"), _id: "private_target_submission" },
    ],
    changaUserStats: [{ _id: "stats", userId: ownerId, trustScore: 98, reviewAgreementRate: 0.9, streakDays: 6, badges: ["private badge"] }],
    changaValidationVotes: [
      { _id: "vote", validatorId: ownerId, submissionId: "draft", vote: "accept", createdAt: 200 },
      { _id: "private_target_vote", validatorId: ownerId, submissionId: "private_target_submission", vote: "accept", createdAt: 190 },
    ],
    changaRoleGrants: [{ _id: "role", userId: ownerId, languageCode: "sw", role: "mentor", status: "active" }],
    contributions: [{ _id: "legacy", userId: ownerId }],
    billingEvents: [
      { _id: "event", userId: ownerId, paystackReference: "owner-secret" },
      { _id: "foreign_event", userId: otherId },
    ],
    ...overrides,
  };
  const indexReads: Array<{ table: string; index: string; predicates: [string, unknown][] }> = [];
  const db = {
    query: vi.fn((table: string) => {
      let rows = [...(tables[table] ?? [])];
      const chain: QueryChain = {
        withIndex: (index: string, filter: (q: IndexQuery) => unknown) => {
          const predicates: [string, unknown][] = [];
          const q: IndexQuery = { eq: (field: string, value: unknown) => { predicates.push([field, value]); return q; } };
          filter(q);
          rows = rows.filter((row) => predicates.every(([field, value]) => row[field] === value));
          indexReads.push({ table, index, predicates });
          return chain;
        },
        order: () => chain,
        unique: async () => rows.length > 1 ? Promise.reject(new Error("not unique")) : rows[0] ?? null,
        first: async () => rows[0] ?? null,
        take: async (count: number) => rows.slice(0, count),
      };
      return chain;
    }),
    get: vi.fn(async (id: string) => Object.values(tables).flat().find((row) => row._id === id) ?? null),
  };
  const ctx = {
    db,
    auth: { getUserIdentity: vi.fn(async () => subject === null ? null : { subject }) },
  } as unknown as QueryCtx;
  return { ctx, db, tables, indexReads };
}

const dashboard = registeredHandler(getDashboard);
const transaction = registeredHandler(getTransaction);

describe("profile and billing query privacy", () => {
  it.each([null, "clerk_other"])("rejects anonymous or foreign billing reads (%s)", async (subject) => {
    const { ctx } = context(subject);
    if (subject === null) await expect(transaction(ctx, { transactionId: "event" as Id<"billingEvents"> })).rejects.toThrow("Unauthorized");
    else await expect(transaction(ctx, { transactionId: "event" as Id<"billingEvents"> })).resolves.toBeNull();
  });

  it("allows only the billing owner and preserves safe missing-record behavior", async () => {
    const { ctx } = context();
    await expect(transaction(ctx, { transactionId: "event" as Id<"billingEvents"> })).resolves.toMatchObject({ _id: "event" });
    await expect(transaction(ctx, { transactionId: "missing" as Id<"billingEvents"> })).resolves.toBeNull();
  });

  it("returns full owner dashboard data and supports current user, id and handle lookup", async () => {
    for (const args of [{}, { userId: ownerId }, { handle: owner.handle }]) {
      const { ctx, indexReads } = context();
      const result = await dashboard(ctx, args);
      expect(result?.profile, JSON.stringify(args)).toMatchObject({ email: owner.email, clerkSecret: "private", isMe: true });
      expect(result?.contribution.trustScore).toBe(98);
      expect(result?.timeline.some((event) => event.status === "draft")).toBe(true);
      expect(indexReads).toContainEqual({ table: "users", index: "by_clerkId", predicates: [["clerkId", owner.clerkId]] });
    }
  });

  it("rejects stale account assertions before reading profile aggregates", async () => {
    const { ctx, db } = context(owner.clerkId);
    await expect(dashboard(ctx, { expectedClerkId: "clerk_other" })).resolves.toBeNull();
    expect(db.query.mock.calls.map(([table]) => table)).toEqual(["users", "users"]);
  });

  it("requires the asserted account to be authenticated", async () => {
    const { ctx, db } = context(null);
    await expect(dashboard(ctx, { expectedClerkId: "clerk_owner" })).resolves.toBeNull();
    expect(db.query.mock.calls.map(([table]) => table)).toEqual([]);
  });

  it("returns null for another user's private profile before follower or Changa aggregates", async () => {
    const privateOther = { ...other, profileVisible: false };
    const { ctx, db } = context(owner.clerkId, { users: [{ ...owner }, privateOther] });
    await expect(dashboard(ctx, { userId: otherId })).resolves.toBeNull();
    expect(db.query.mock.calls.map(([table]) => table)).toEqual(["users"]);
  });

  it("returns null for an unknown profile lookup", async () => {
    const { ctx } = context();
    await expect(dashboard(ctx, { handle: "missing_profile" })).resolves.toBeNull();
  });

  it("uses an allowlist for public profiles and exposes accepted Changa only", async () => {
    const { ctx, indexReads } = context("clerk_other");
    const result = await dashboard(ctx, { userId: ownerId });
    expect(Object.keys(result!.profile).sort()).toEqual(["avatar", "badges", "bio", "culturalBackground", "followerCount", "followingCount", "handle", "isFollowing", "isGuest", "isMe", "languages", "level", "location", "name", "role", "xp"].sort());
    expect(result!.profile).not.toHaveProperty("email");
    expect(result!.profile).not.toHaveProperty("clerkSecret");
    expect(result!.profile.role).toBe("member");
    expect(result!.timeline.some((event) => event.snippet?.includes("private profile target"))).toBe(false);
    expect(result!.timeline.some((event) => event.kind === "validation" && event.id === "private_target_vote")).toBe(false);
    expect(result!.timeline.map((event) => event.id)).toEqual(expect.arrayContaining(["accepted", "curated"]));
    expect(result!.timeline.map((event) => event.id).sort()).toEqual(["accepted", "curated"]);
    expect(result!.timeline.some((event) => event.snippet?.includes("draft"))).toBe(false);
    expect(result!.contribution.total).toBe(2);
    expect(result!.contribution.acceptRate).toBe(0);
    expect(result!.contribution.trustScore).toBe(0);
    expect(result!.contribution.reviewAgreementRate).toBe(0);
    expect(result!.contribution.validationCount).toBe(0);
    expect(result!.contribution.badges).toEqual([]);
    expect(result!.legacyContributionCount).toBe(0);
    expect(indexReads).toContainEqual({ table: "changaSubmissions", index: "by_user_status", predicates: [["userId", ownerId]] });
  });

  it("suppresses all public Changa aggregates, timeline and roles when showChanga is false", async () => {
    const profile = { ...owner, showChanga: false };
    const { ctx, db } = context("clerk_other", { users: [profile, { ...other }] });
    const result = await dashboard(ctx, { userId: ownerId });
    expect(result?.contribution).toMatchObject({ total: 0, accepted: 0, validationCount: 0, trustScore: 0, byType: {}, byLanguage: {}, badges: [] });
    expect(result?.timeline).toEqual([]);
    expect(result?.activeRoles).toEqual([]);
    expect(db.query.mock.calls.map(([table]) => table)).not.toContain("changaSubmissions");
  });

  it("preserves the public moderator badge without exposing private account fields", async () => {
    const { ctx } = context(null, { users: [{ ...owner, role: "moderator" }] });
    const result = await dashboard(ctx, { handle: owner.handle });
    expect(result?.profile.role).toBe("moderator");
    expect(result?.profile).not.toHaveProperty("clerkId");
    expect(result?.profile).not.toHaveProperty("email");
    expect(result?.profile).not.toHaveProperty("voiceDataAllowed");
  });

  it("rejects an anonymous private-profile handle lookup before activity reads", async () => {
    const { ctx, db } = context(null, { users: [{ ...owner, profileVisible: false }] });
    await expect(dashboard(ctx, { handle: owner.handle })).resolves.toBeNull();
    expect(db.query.mock.calls.map(([table]) => table)).toEqual(["users"]);
  });

  it("omits validation targets whose author hides Changa, even when the target is accepted", async () => {
    const hiddenId = "hidden_changa" as Id<"users">;
    const { ctx } = context(null, {
      users: [{ ...owner }, { ...other }, { ...other, _id: hiddenId, showChanga: false }],
      changaSubmissions: [contribution("hidden_target", "validated", hiddenId, "hidden target")],
      changaValidationVotes: [{ _id: "hidden_vote", validatorId: ownerId, submissionId: "hidden_target", vote: "accept", createdAt: 200 }],
    });
    const result = await dashboard(ctx, { userId: ownerId });
    expect(result?.timeline).toEqual([]);
  });
});







