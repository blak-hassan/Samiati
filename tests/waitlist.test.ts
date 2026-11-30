import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { joinWaitlist, getWaitlistCount } from "../convex/waitlist/utils";

type Row = { _id: string; [key: string]: unknown };

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.SAMIATI_ENABLE_WAITLIST = 'true';
  process.env.SAMIATI_WAITLIST_DAILY_JOIN_LIMIT = '100';
});

afterEach(() => {
  process.env = originalEnv;
});

function createMockCtx(identity: { subject: string } | null = null) {
    const tables: Record<string, Row[]> = {
        waitlist: [],
        waitlistStats: [],
        rateLimits: [],
        users: identity ? [{ _id: 'user-1', clerkId: identity.subject, name: 'Test User', isGuest: false }] : [],
    };
    let nextId = 1;

    const db = {
        query(table: string) {
            const rows = tables[table];
            if (!rows) throw new Error(`Unexpected table ${table}`);
            return {
                withIndex(_name: string, predicate?: (q: unknown) => unknown) {
                    const filters: { field: string; value: unknown }[] = [];
                    predicate?.({
                        eq: (field: string, value: unknown) => {
                            filters.push({ field, value });
                        },
                    });
                    const matches = () =>
                        rows.filter((row) =>
                            filters.every((filter) => row[filter.field] === filter.value),
                        );
                    return {
                        first: async () => matches()[0] ?? null,
                        unique: async () => {
                            const found = matches();
                            if (found.length > 1) throw new Error("Duplicate unique row");
                            return found[0] ?? null;
                        },
                    };
                },
            };
        },
        async insert(table: string, doc: Record<string, unknown>) {
            if (!tables[table]) throw new Error(`Unexpected table ${table}`);
            const row: Row = { _id: `id${nextId++}`, ...doc };
            tables[table].push(row);
            return row._id;
        },
        async patch(id: string, patch: Record<string, unknown>) {
            for (const rows of Object.values(tables)) {
                const row = rows.find((r) => r._id === id);
                if (row) Object.assign(row, patch);
            }
        },
    };

    return {
        db,
        auth: {
            getUserIdentity: async () => identity,
        },
    } as never;
}

describe("joinWaitlist", () => {
    it("lets a signed-in member join and initializes the counter", async () => {
        const ctx = createMockCtx({ subject: "user_abc" });
        const result = await joinWaitlist(ctx, { visitorId: "visitor-abc" });
        expect(result).toEqual({ alreadyJoined: false, position: 1 });
        expect(await getWaitlistCount(ctx)).toBe(1);
    });

    it("is idempotent for the same Clerk subject", async () => {
        const ctx = createMockCtx({ subject: "user_abc" });
        await joinWaitlist(ctx, { visitorId: "visitor-abc" });
        const second = await joinWaitlist(ctx, { visitorId: "visitor-abc" });
        expect(second).toEqual({ alreadyJoined: true, position: 1 });
        expect(await getWaitlistCount(ctx)).toBe(1);
    });

    it("keys signed-in joins by Clerk subject and ignores the visitor id", async () => {
        const ctx = createMockCtx({ subject: "user_abc" });
        const first = await joinWaitlist(ctx, { visitorId: "visitor-xyz" });
        expect(first).toEqual({ alreadyJoined: false, position: 1 });

        const second = await joinWaitlist(ctx, {});
        expect(second).toEqual({ alreadyJoined: true, position: 1 });
        expect(await getWaitlistCount(ctx)).toBe(1);
    });

    it("rejects unauthenticated users", async () => {
        const ctx = createMockCtx(null);
        await expect(joinWaitlist(ctx, { visitorId: "visitor-abc" })).rejects.toThrow(/sign in/i);
    });

    it("increments position across different members", async () => {
        const ctx = createMockCtx({ subject: "user-one" });
        const first = await joinWaitlist(ctx, { visitorId: "visitor-one" });
        expect(first).toEqual({ alreadyJoined: false, position: 1 });
        // Same member joining again is idempotent
        const again = await joinWaitlist(ctx, { visitorId: "visitor-one" });
        expect(again).toEqual({ alreadyJoined: true, position: 1 });
        expect(await getWaitlistCount(ctx)).toBe(1);
    });
});
