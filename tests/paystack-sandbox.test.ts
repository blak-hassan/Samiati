import { confirmSandboxOrder, readSandboxOrder, reconcileSandboxMpesa, reserveSandboxOrder, startSandboxMpesa } from "../convex/payments/paystack";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    classifySandboxVerification, requireSandboxConfig, submitSandboxCharge, verifySandboxCharge,
} from "../convex/payments/paystackSandbox";

const reference = "samiati-test-1234567890abcdef1234567890abcdef";
const key = "sk_test_example";
const email = "samiati-sandbox@example.com";
const isolated = "https://isolated.convex.cloud";
const config = {
    SAMIATI_ENABLE_PAYSTACK_SANDBOX: "true",
    SAMIATI_PAYSTACK_SANDBOX_KEY: key,
    SAMIATI_PAYSTACK_SANDBOX_SUBJECT: "test-operator",
    SAMIATI_PAYSTACK_SANDBOX_EMAIL: email,
    CONVEX_CLOUD_URL: isolated,
    SAMIATI_PAYSTACK_SANDBOX_CONVEX_URL: isolated,
};
const verified = { id: 123, reference, domain: "test", amount: 300, currency: "KES",
    channel: "mobile_money", customer: { email }, status: "success" };

describe("Paystack sandbox verification", () => {
    it("requires all isolation switches and preserves a synthetic billing identity", () => {
        expect(requireSandboxConfig(config)).toEqual({ subject: "test-operator", key, email });
    });
    it.each([
        { SAMIATI_ENABLE_PAYSTACK_SANDBOX: "false" }, { SAMIATI_ENABLE_BILLING: "true" },
        { SAMIATI_PAYSTACK_SANDBOX_KEY: "sk_live_example" },
        { SAMIATI_PAYSTACK_SANDBOX_CONVEX_URL: "https://another.convex.cloud" },
        { SAMIATI_PAYSTACK_SANDBOX_SUBJECT: undefined },
        { SAMIATI_PAYSTACK_SANDBOX_EMAIL: "real@example.net" },
    ])("rejects unsafe configuration %j", (override) => {
        expect(() => requireSandboxConfig({ ...config, ...override })).toThrow();
    });
    it("matches the verified provider success to the expected order", () => {
        expect(classifySandboxVerification({ status: true, data: verified }, reference, email))
            .toEqual({ status: "verified", transactionId: 123 });
    });
    it.each(["pending", "processing", "ongoing", "queued", "failed", "abandoned", "reversed"])(
        "does not grant a receipt for %s", (status) => {
            expect(classifySandboxVerification({ status: true, data: { ...verified, status } }, reference, email))
                .toEqual({ status: ["failed", "abandoned", "reversed"].includes(status) ? "not_paid" : "pending" });
        },
    );
    it.each([
        { amount: 1 }, { currency: "USD" }, { domain: "live" }, { channel: "card" },
        { customer: { email: "other@example.com" } }, { reference: "other" },
        { id: null }, { status: "unrecognized" },
    ])("rejects a mismatched provider result %j", (override) => {
        expect(() => classifySandboxVerification({ status: true, data: { ...verified, ...override } }, reference, email)).toThrow();
    });
    it("uses the fixture only, and does not treat the initial charge acknowledgement as paid", async () => {
        const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: true, data: { reference, status: "success" } }));
        await expect(submitSandboxCharge(key, reference, email, send)).resolves.toBeUndefined();
        const [url, init] = send.mock.calls[0];
        expect(url).toBe("https://api.paystack.co/charge");
        expect(init).toMatchObject({ method: "POST", redirect: "error" });
        expect(JSON.parse(String(init?.body))).toEqual({ amount: 300, currency: "KES", reference, email,
            mobile_money: { phone: "+254710000000", provider: "mpesa" } });
    });
    it("queries verification separately from the charge response", async () => {
        const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: true, data: verified }));
        await expect(verifySandboxCharge(key, reference, email, send)).resolves
            .toEqual({ status: "verified", transactionId: 123 });
        expect(send.mock.calls[0][0]).toBe(`https://api.paystack.co/transaction/verify/${reference}`);
    });
    it("never sends a provider request with a live key", async () => {
        const send = vi.fn<typeof fetch>();
        await expect(submitSandboxCharge("sk_live_example", reference, email, send)).rejects.toThrow();
        await expect(verifySandboxCharge("sk_live_example", reference, email, send)).rejects.toThrow();
        expect(send).not.toHaveBeenCalled();
    });
});


describe("isolated Convex receipt", () => {
    afterEach(() => vi.unstubAllEnvs());
    function setConfig() {
        for (const [name, value] of Object.entries(config)) vi.stubEnv(name, value);
    }

    it("does not call the provider or reserve an order for another account", async () => {
        setConfig();
        const ctx = {
            auth: { getUserIdentity: async () => ({ subject: "another-user" }) },
            runMutation: vi.fn(),
        };
        const run = (startSandboxMpesa as unknown as {
            _handler: (ctx: unknown) => Promise<unknown>;
        })._handler;
        await expect(run(ctx)).rejects.toThrow("Unauthorized");
        expect(ctx.runMutation).not.toHaveBeenCalled();
    });

    it("creates at most one test receipt and never makes a subscription write", async () => {
        setConfig();
        const run = (confirmSandboxOrder as unknown as {
            _handler: (ctx: unknown, args: unknown) => Promise<string>;
        })._handler;
        const order = { reference, subject: config.SAMIATI_PAYSTACK_SANDBOX_SUBJECT, email, status: "pending" };
        const db = {
            get: vi.fn(async () => order),
            patch: vi.fn(async (_id: string, changes: object) => { Object.assign(order, changes); }),
            insert: vi.fn(),
        };
        const args = { reference, subject: order.subject, orderId: "order" };
        await expect(run({ db }, { ...args, result: { status: "pending" } })).resolves.toBe("pending");
        expect(db.patch).not.toHaveBeenCalled();
        await expect(run({ db }, { ...args, result: { status: "not_paid" } })).resolves.toBe("not_paid");
        await expect(run({ db }, { ...args, result: { status: "verified", transactionId: 123 } })).resolves.toBe("verified");
        await expect(run({ db }, { ...args, result: { status: "verified", transactionId: 123 } })).resolves.toBe("verified");
        await expect(run({ db }, { ...args, result: { status: "pending" } })).resolves.toBe("verified");
        expect(db.patch.mock.calls).toEqual([
            ["order", { status: "not_paid" }],
            ["order", { status: "verified", testReceiptId: "123", verifiedAt: expect.any(Number) }],
        ]);
        expect(db.insert).not.toHaveBeenCalled();
    });
});

describe("Paystack application contract", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it("reserves a test order, reconciles Paystack responses and keeps one receipt on repeat", async () => {
        for (const [name, value] of Object.entries(config)) vi.stubEnv(name, value);
        type TestRow = Record<string, unknown>;
        let order: TestRow | undefined;
        type OrderPredicate = (row: TestRow) => boolean;
        const db = {
            query: vi.fn((table: string) => {
                expect(table).toBe("paystackSandboxOrders");
                return {
                    withIndex: (_index: string, apply: (q: { eq: (field: string, value: unknown) => OrderPredicate }) => OrderPredicate) => {
                        const filter = apply({ eq: (field, value) => (row) => row[field] === value });
                        const matching = () => order && filter(order) ? order : null;
                        return { unique: async () => matching(), order: () => ({ first: async () => matching() }) };
                    },
                };
            }),
            insert: vi.fn(async (table: string, fields: TestRow) => {
                expect(table).toBe("paystackSandboxOrders");
                order = { ...fields, _id: "order", _creationTime: Date.now() };
                return "order";
            }),
            get: vi.fn(async (id: string) => order?._id === id ? order : null),
            patch: vi.fn(async (id: string, fields: TestRow) => {
                expect(order?._id).toBe(id);
                Object.assign(order!, fields);
            }),
        };
        const auth = { getUserIdentity: async () => ({ subject: config.SAMIATI_PAYSTACK_SANDBOX_SUBJECT }) };
        const handlers = [reserveSandboxOrder, readSandboxOrder, confirmSandboxOrder, startSandboxMpesa, reconcileSandboxMpesa]
            .map((fn) => (fn as unknown as { _handler: (ctx: unknown, args: unknown) => Promise<unknown> })._handler);
        const [reserve, read, confirm, start, reconcile] = handlers;
        const ctx = {
            auth,
            runMutation: vi.fn(async (_fn: unknown, args: object) => ("result" in args ? confirm : reserve)({ db }, args)),
            runQuery: vi.fn(async (_fn: unknown, args: object) => read({ db }, args)),
        };
        let realShapeStatus = "pending";
        const send = vi.fn<typeof fetch>(async (url, init) => {
            if (String(url).endsWith("/charge")) {
                const body = JSON.parse(String(init?.body));
                expect(body).toMatchObject({ amount: 300, currency: "KES", email,
                    mobile_money: { phone: "+254710000000", provider: "mpesa" } });
                expect(body.reference).toBe(order?.reference);
                return Response.json({ status: true, data: { reference: body.reference, status: "success" } });
            }
            expect(String(url)).toBe(`https://api.paystack.co/transaction/verify/${order?.reference}`);
            // Shape of the separately observed test-mode provider response, using fake IDs.
            return Response.json({ status: true, data: { ...verified, reference: order?.reference, status: realShapeStatus } });
        });
        vi.stubGlobal("fetch", send);

        const started = await start(ctx, {});
        expect(started).toMatchObject({ reference: expect.stringMatching(/^samiati-test-/), acknowledged: true });
        expect(order).toMatchObject({ status: "pending" });
        expect(order).not.toHaveProperty("testReceiptId");

        const args = { reference: order?.reference };
        await expect(reconcile(ctx, args)).resolves.toEqual({ status: "pending" });
        expect(db.patch).not.toHaveBeenCalled();
        realShapeStatus = "abandoned";
        await expect(reconcile(ctx, args)).resolves.toEqual({ status: "not_paid" });
        expect(order).not.toHaveProperty("testReceiptId");
        realShapeStatus = "success";
        await expect(reconcile(ctx, args)).resolves.toEqual({ status: "verified", testReceiptId: "123" });
        await expect(reconcile(ctx, args)).resolves.toEqual({ status: "verified", testReceiptId: "123" });
        expect(send).toHaveBeenCalledTimes(4);
        expect(db.insert).toHaveBeenCalledTimes(1);
        expect(db.patch.mock.calls.filter(([, fields]) => "testReceiptId" in fields)).toHaveLength(1);
    });
});
