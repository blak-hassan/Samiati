import type { Id } from "../_generated/dataModel";
import { isSandboxReference, requireSandboxConfig, submitSandboxCharge, verifySandboxCharge } from "./paystackSandbox";
import { v } from "convex/values";
import { action, internalAction, internalMutation, internalQuery, query } from "../_generated/server";
import { internal } from "../_generated/api";
import { getCurrentUser } from "../users/utils";
import { requireCapability } from "../lib/capabilities";

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY!;
const PAYSTACK_BASE_URL = "https://api.paystack.co";

// ── Internal Queries ────────────────────────────────────────────────────────

/**
 * Internal query to look up a user by Clerk ID and verify subscription ownership.
 * Returns the user's Convex ID if the subscription belongs to them, null otherwise.
 */
export const verifySubscriptionOwnership = internalQuery({
    args: {
        clerkId: v.string(),
        subscriptionId: v.id("subscriptions"),
    },
    handler: async (ctx, args) => {
        const user = await ctx.db
            .query("users")
            .withIndex("by_clerkId", (q) => q.eq("clerkId", args.clerkId))
            .unique();

        if (!user) return null;

        const subscription = await ctx.db.get(args.subscriptionId);
        if (!subscription) return null;
        if (subscription.userId !== user._id) return null;

        return { userId: user._id, plan: subscription.plan };
    },
});

async function paystackHeaders() {
    requireCapability("billing");
    return {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
    };
}

// ── Queries ──────────────────────────────────────────────────────────────────

export const getTransaction = query({
    args: { transactionId: v.id("billingEvents") },
    handler: async (ctx, args) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");
        const transaction = await ctx.db.get(args.transactionId);
        if (!transaction || transaction.userId !== user._id) return null;
        return transaction;
    },
});

// ── Mutations ────────────────────────────────────────────────────────────────

export const saveCustomer = internalMutation({
    args: {
        userId: v.id("users"),
        paystackCustomerCode: v.string(),
    },
    handler: async (ctx, args) => {
        const sub = await ctx.db
            .query("subscriptions")
            .withIndex("by_user", (q) => q.eq("userId", args.userId))
            .first();

        if (sub) {
            await ctx.db.patch(sub._id, {
                paystackCustomerCode: args.paystackCustomerCode,
                updatedAt: Date.now(),
            });
        }
    },
});

// The old split activation and receipt mutations have no callers. Keep live
// entitlement writes out of the sandbox and require a reviewed atomic path.
export const createCustomer = internalAction({
    args: {
        userId: v.id("users"),
        email: v.string(),
        name: v.string(),
    },
    handler: async (ctx, args) => {
        const res = await fetch(`${PAYSTACK_BASE_URL}/customer`, {
            method: "POST",
            headers: await paystackHeaders(),
            body: JSON.stringify({
                email: args.email,
                first_name: args.name.split(" ")[0],
                last_name: args.name.split(" ").slice(1).join(" ") || undefined,
                metadata: { userId: args.userId },
            }),
        });

        const data = await res.json();
        if (!data.status) throw new Error(`Paystack customer creation failed: ${data.message}`);

        await ctx.runMutation(internal.payments.paystack.saveCustomer, {
            userId: args.userId,
            paystackCustomerCode: data.data.customer_code,
        });

        return data.data;
    },
});

/**
 * Initialize a Paystack transaction (for card payments).
 */
export const initializeTransaction = internalAction({
    args: {
        userId: v.id("users"),
        subscriptionId: v.id("subscriptions"),
        email: v.string(),
        amountCents: v.number(),
        currency: v.string(),
    },
    handler: async (ctx, args) => {
        requireCapability("billing");
        const callbackUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/paystack/callback`;

        const res = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
            method: "POST",
            headers: await paystackHeaders(),
            body: JSON.stringify({
                email: args.email,
                amount: args.amountCents,
                currency: args.currency,
                callback_url: callbackUrl,
                metadata: {
                    userId: args.userId,
                    subscriptionId: args.subscriptionId,
                    plan: "samiati",
                },
            }),
        });

        const data = await res.json();
        if (!data.status) throw new Error(`Paystack init failed: ${data.message}`);

        return {
            authorizationUrl: data.data.authorization_url,
            reference: data.data.reference,
            accessCode: data.data.access_code,
        };
    },
});

/**
 * Retired legacy verification. The browser callback no longer grants access.
 */
export const verifyTransaction = internalAction({
    args: { reference: v.string() },
    handler: async () => {
        throw new Error("Legacy Paystack verification is disabled. Use the isolated sandbox for provider tests.");
    },
});
/**
 * Create a Paystack subscription (for recurring card billing).
 */
export const createSubscription = internalAction({
    args: {
        planCode: v.string(),
        customerCode: v.string(),
        startDate: v.number(),
    },
    handler: async (ctx, args) => {
        const res = await fetch(`${PAYSTACK_BASE_URL}/subscription`, {
            method: "POST",
            headers: await paystackHeaders(),
            body: JSON.stringify({
                customer: args.customerCode,
                plan: args.planCode,
                start_date: new Date(args.startDate).toISOString().split("T")[0],
            }),
        });

        const data = await res.json();
        if (!data.status) throw new Error(`Paystack subscription failed: ${data.message}`);
        return data.data;
    },
});

/**
 * Cancel a Paystack subscription.
 */
export const cancelSubscription = internalAction({
    args: {
        subscriptionCode: v.string(),
    },
    handler: async (ctx, args) => {
        const res = await fetch(`${PAYSTACK_BASE_URL}/subscription/disable`, {
            method: "POST",
            headers: await paystackHeaders(),
            body: JSON.stringify({
                code: args.subscriptionCode,
                token: args.subscriptionCode,
            }),
        });

        const data = await res.json();
        return data;
    },
});

/**
 * Create a Paystack plan (for each tier).
 */
export const createPlan = internalAction({
    args: {
        name: v.string(),
        amount: v.number(),
        currency: v.string(),
        interval: v.union(v.literal("monthly"), v.literal("annually")),
    },
    handler: async (ctx, args) => {
        const res = await fetch(`${PAYSTACK_BASE_URL}/plan`, {
            method: "POST",
            headers: await paystackHeaders(),
            body: JSON.stringify({
                name: args.name,
                amount: args.amount,
                currency: args.currency,
                interval: args.interval,
            }),
        });

        const data = await res.json();
        if (!data.status) throw new Error(`Paystack plan creation failed: ${data.message}`);
        return data.data;
    },
});

// ── Public Actions (accessible from frontend) ────────────────────────────────

/**
 * Initialize a Paystack transaction (public action for frontend).
 * SECURITY: amountCents is NOT taken from the client. The price is derived
 * server-side from the subscription's plan to prevent payment amount manipulation.
 */
export const initializePayment = action({
    args: {
        subscriptionId: v.id("subscriptions"),
        email: v.string(),
        currency: v.string(),
    },
    handler: async (ctx, args): Promise<{ authorizationUrl: string; reference: string; accessCode: string }> => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) throw new Error("Unauthorized");
        requireCapability("billing");

        // Verify subscription ownership and get plan (IDOR protection)
        const ownership = await ctx.runQuery(internal.payments.paystack.verifySubscriptionOwnership, {
            clerkId: identity.subject,
            subscriptionId: args.subscriptionId,
        });

        if (!ownership) {
            throw new Error("Unauthorized: subscription not found or does not belong to user");
        }

        // Derive price server-side from the plan (prevents amount tampering)
        const planPrices: Record<string, number> = {
            learner: 500,
            fluent: 1500,
        };
        const amountCents = planPrices[ownership.plan] ?? 0;
        if (amountCents <= 0) {
            throw new Error("Invalid plan: cannot initialize payment");
        }

        return await ctx.runAction(internal.payments.paystack.initializeTransaction, {
            userId: ownership.userId,
            subscriptionId: args.subscriptionId,
            email: args.email,
            amountCents,
            currency: args.currency,
        });
    },
});

// ── Isolated M-PESA provider smoke test ──────────────────────────────────────
// This sandbox never writes subscriptions, real receipts, usage or entitlements.
export const reserveSandboxOrder = internalMutation({
    args: { reference: v.string(), subject: v.string() },
    handler: async (ctx, { reference, subject }): Promise<Id<"paystackSandboxOrders">> => {
        const config = requireSandboxConfig();
        if (subject !== config.subject || !isSandboxReference(reference)) throw new Error("Unauthorized");
        const now = Date.now();
        const latest = await ctx.db.query("paystackSandboxOrders")
            .withIndex("by_subject", q => q.eq("subject", subject)).order("desc").first();
        if (latest && now - latest._creationTime < 30_000) {
            throw new Error("Wait before starting another sandbox order.");
        }
        return await ctx.db.insert("paystackSandboxOrders", { reference, subject, email: config.email, status: "pending" });
    },
});

export const readSandboxOrder = internalQuery({
    args: { reference: v.string(), subject: v.string() },
    handler: async (ctx, { reference, subject }) => {
        const config = requireSandboxConfig();
        if (subject !== config.subject || !isSandboxReference(reference)) throw new Error("Unauthorized");
        const order = await ctx.db.query("paystackSandboxOrders")
            .withIndex("by_reference", q => q.eq("reference", reference)).unique();
        return order?.subject === subject ? order : null;
    },
});

type SandboxStatus = "pending" | "not_paid" | "verified";

export const confirmSandboxOrder = internalMutation({
    args: { orderId: v.id("paystackSandboxOrders"), subject: v.string(), reference: v.string(),
        result: v.union(
            v.object({ status: v.literal("verified"), transactionId: v.number() }),
            v.object({ status: v.literal("not_paid") }),
            v.object({ status: v.literal("pending") }),
        ),
    },
    handler: async (ctx, { orderId, subject, reference, result }): Promise<SandboxStatus> => {
        const config = requireSandboxConfig();
        const order = await ctx.db.get(orderId);
        if (subject !== config.subject || order?.subject !== subject ||
            order.reference !== reference || order.email !== config.email) throw new Error("Unauthorized");
        // An independently verified success supersedes a prior pending or unsuccessful check.
        // Only the first verified result records a test receipt. Later checks cannot issue another.
        if (order.status === "verified") return "verified";
        if (result.status === "verified") {
            await ctx.db.patch(orderId, { status: "verified", testReceiptId: String(result.transactionId), verifiedAt: Date.now() });
            return "verified";
        }
        if (result.status === "not_paid" && order.status === "pending") {
            await ctx.db.patch(orderId, { status: "not_paid" });
            return "not_paid";
        }
        return order.status;
    },
});

export const startSandboxMpesa = action({
    args: {},
    handler: async (ctx): Promise<{ reference: string; acknowledged: boolean }> => {
        const { key, subject, email } = requireSandboxConfig();
        if ((await ctx.auth.getUserIdentity())?.subject !== subject) throw new Error("Unauthorized");
        const reference = `samiati-test-${crypto.randomUUID().replace(/-/g, "")}`;
        await ctx.runMutation(internal.payments.paystack.reserveSandboxOrder, { reference, subject });
        try {
            await submitSandboxCharge(key, reference, email);
            return { reference, acknowledged: true };
        } catch {
            // On a network failure the charge may have reached Paystack. Do not retry the charge;
            // give the tester the same reference to reconcile instead.
            return { reference, acknowledged: false };
        }
    },
});

export const reconcileSandboxMpesa = action({
    args: { reference: v.string() },
    handler: async (ctx, { reference }): Promise<{ status: SandboxStatus; testReceiptId?: string }> => {
        const { key, subject } = requireSandboxConfig();
        if ((await ctx.auth.getUserIdentity())?.subject !== subject) throw new Error("Unauthorized");
        const order = await ctx.runQuery(internal.payments.paystack.readSandboxOrder, { reference, subject });
        if (!order) throw new Error("Sandbox order not found.");
        if (order.status === "verified") return { status: "verified", testReceiptId: order.testReceiptId };

        const result = await verifySandboxCharge(key, reference, order.email);
        const status = await ctx.runMutation(internal.payments.paystack.confirmSandboxOrder, {
            orderId: order._id, subject, reference, result,
        });
        // Re-read the persisted result instead of returning the transport response; another
        // reconciliation could win the race and store the receipt first.
        const final = status === "verified"
            ? await ctx.runQuery(internal.payments.paystack.readSandboxOrder, { reference, subject })
            : null;
        return final?.testReceiptId ? { status, testReceiptId: final.testReceiptId } : { status };
    },
});
