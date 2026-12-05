import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RegisteredAction } from "convex/server";
import type { ActionCtx } from "../convex/_generated/server";
import { processRenewals } from "../convex/payments/billing";
import { processQueuedRuns } from "../convex/changa/worker";
import {
    cleanup,
    clusterAndEnrich,
    computeTrendScores,
    fetchAndProcess,
} from "../convex/discover/cron";

type HandlerArgs = Record<string, unknown>;
function getHandler<Args extends HandlerArgs, Result>(
    registered: RegisteredAction<"public" | "internal", Args, Result>,
) {
    return (registered as unknown as { _handler: (ctx: ActionCtx, args: Args) => Result })._handler;
}

const FLAG_KEYS = [
    "SAMIATI_ENABLE_VOICE",
    "SAMIATI_ENABLE_SMS",
    "SAMIATI_ENABLE_BILLING",
    "SAMIATI_ENABLE_CHANGA_WORKER",
    "SAMIATI_ENABLE_DISCOVER_WORKERS",
] as const;
const saved = new Map<string, string | undefined>();

beforeEach(() => {
    for (const key of FLAG_KEYS) {
        saved.set(key, process.env[key]);
        delete process.env[key];
    }
});
afterEach(() => {
    for (const key of FLAG_KEYS) {
        const value = saved.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
    vi.doUnmock("convex/server");
    vi.resetModules();
});

function actionContext() {
    const ctx = {
        runQuery: vi.fn(async () => []),
        runMutation: vi.fn(async () => undefined),
        runAction: vi.fn(async () => ({ fetched: 1, stored: 1, processed: 1 })),
        storage: { getUrl: vi.fn(async () => null) },
    };
    return ctx as unknown as ActionCtx & typeof ctx;
}

describe("runtime guards for recurring workers", () => {
    it("returns zero renewals without reading subscriptions", async () => {
        const ctx = actionContext();
        expect(await getHandler(processRenewals)(ctx, {})).toEqual({ renewed: 0, retried: 0 });
        expect(ctx.runQuery).not.toHaveBeenCalled();
        expect(ctx.runMutation).not.toHaveBeenCalled();
        expect(ctx.runAction).not.toHaveBeenCalled();
    });

    it("keeps Changa queued runs untouched when the worker is disabled", async () => {
        const ctx = actionContext();
        expect(await getHandler(processQueuedRuns)(ctx, {})).toBe(0);
        expect(ctx.runQuery).not.toHaveBeenCalled();
        expect(ctx.runMutation).not.toHaveBeenCalled();
        expect(ctx.runAction).not.toHaveBeenCalled();
        expect(ctx.storage.getUrl).not.toHaveBeenCalled();
    });

    it.each([
        ["fetchAndProcess", fetchAndProcess, { fetched: 0, stored: 0, processed: 0 }],
        ["clusterAndEnrich", clusterAndEnrich, { clustered: 0, enriched: 0 }],
        ["computeTrendScores", computeTrendScores, { scored: 0 }],
        ["cleanup", cleanup, { archivedItems: 0, archivedClusters: 0 }],
    ] as const)("returns the neutral result for Discover %s", async (_name, registered, expected) => {
        const ctx = actionContext();
        expect(await getHandler(registered)(ctx, {})).toEqual(expected);
        expect(ctx.runAction).not.toHaveBeenCalled();
        expect(ctx.runQuery).not.toHaveBeenCalled();
        expect(ctx.runMutation).not.toHaveBeenCalled();
    });

    it("runs an already queued Changa invocation when explicitly enabled", async () => {
        process.env.SAMIATI_ENABLE_CHANGA_WORKER = "true";
        const ctx = actionContext();
        expect(await getHandler(processQueuedRuns)(ctx, {})).toBe(0);
        expect(ctx.runQuery).toHaveBeenCalledOnce();
    });

    it("runs a Discover wrapper when explicitly enabled", async () => {
        process.env.SAMIATI_ENABLE_DISCOVER_WORKERS = "true";
        const ctx = actionContext();
        expect(await getHandler(fetchAndProcess)(ctx, {})).toEqual({ fetched: 1, stored: 1, processed: 1 });
        expect(ctx.runAction).toHaveBeenCalledTimes(2);
    });

    it("runs renewal reads when explicitly enabled", async () => {
        process.env.SAMIATI_ENABLE_BILLING = "true";
        const ctx = actionContext();
        expect(await getHandler(processRenewals)(ctx, {})).toEqual({ renewed: 0, retried: 0 });
        expect(ctx.runQuery).toHaveBeenCalledTimes(2);
    });
});

describe("cron registration guards", () => {
    async function registeredCronNames(env: Record<string, string>) {
        vi.resetModules();
        for (const key of FLAG_KEYS) delete process.env[key];
        Object.assign(process.env, env);
        const registrations: string[] = [];
        vi.doMock("convex/server", async (importOriginal) => {
            const actual = await importOriginal<typeof import("convex/server")>();
            return {
                ...actual,
                cronJobs: () => ({
                    interval: (name: string) => registrations.push(name),
                    daily: (name: string) => registrations.push(name),
                }),
            };
        });
        const cronModule = await import("../convex/crons");
        expect(cronModule.default).toBeDefined();
        vi.doUnmock("convex/server");
        return registrations;
    }

    it("omits deferred jobs while preserving safe presence and archive jobs", async () => {
        const names = await registeredCronNames({});
        expect(names).toEqual([
            "purge-expired-changa-pilot-telemetry",
            "cleanup-stale-presence",
            "archive-expired-challenges",
            "complete-expired-changa-campaigns",
            "rada-curated-editorial-refresh",
        ]);
    });

    it("registers exactly the enabled deferred jobs independently", async () => {
        const names = await registeredCronNames({
            SAMIATI_ENABLE_BILLING: "true",
            SAMIATI_ENABLE_CHANGA_WORKER: "true",
            SAMIATI_ENABLE_DISCOVER_WORKERS: "true",
        });
        expect(names).toEqual([
            "purge-expired-changa-pilot-telemetry",
            "cleanup-stale-presence",
            "archive-expired-challenges",
            "complete-expired-changa-campaigns",
            "changa-processing-worker",
            "process-subscription-renewals",
            "discover-fetch-and-process",
            "discover-cluster-and-enrich",
            "discover-compute-trend-scores",
            "discover-cleanup",
            "rada-curated-editorial-refresh",
        ]);
    });

    it("does not register jobs for non-exact true values", async () => {
        const names = await registeredCronNames({
            SAMIATI_ENABLE_BILLING: "True",
            SAMIATI_ENABLE_CHANGA_WORKER: "1",
            SAMIATI_ENABLE_DISCOVER_WORKERS: "true ",
        });
        expect(names).toEqual([
            "purge-expired-changa-pilot-telemetry",
            "cleanup-stale-presence",
            "archive-expired-challenges",
            "complete-expired-changa-campaigns",
            "rada-curated-editorial-refresh",
        ]);
    });
});
