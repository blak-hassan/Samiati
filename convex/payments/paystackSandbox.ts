// The sandbox cannot use live keys, user phone numbers, production prices or subscriptions.
export const SANDBOX_AMOUNT_MINOR = 300;
export const SANDBOX_CURRENCY = "KES";
export const SANDBOX_PHONE = "+254710000000";
const URL = "https://api.paystack.co";
const SYNTHETIC_EMAIL = /^samiati-sandbox(?:[+.-][a-z0-9-]+)?@example\.com$/;

export function requireSandboxConfig(env: Record<string, string | undefined> = process.env): { key: string; subject: string; email: string } {
    const { SAMIATI_PAYSTACK_SANDBOX_KEY: key, SAMIATI_PAYSTACK_SANDBOX_SUBJECT: subject,
        SAMIATI_PAYSTACK_SANDBOX_EMAIL: email } = env;
    if (env.SAMIATI_ENABLE_PAYSTACK_SANDBOX !== "true" || env.SAMIATI_ENABLE_BILLING === "true" ||
        !env.CONVEX_CLOUD_URL || env.CONVEX_CLOUD_URL !== env.SAMIATI_PAYSTACK_SANDBOX_CONVEX_URL ||
        !key || !/^sk_test_[a-zA-Z0-9]+$/.test(key) || !subject || !email ||
        !SYNTHETIC_EMAIL.test(email)) {
        throw new Error("Paystack sandbox is not configured for this test environment.");
    }
    return { key, subject, email };
}

export function isSandboxReference(value: string) {
    return /^samiati-test-[0-9a-f]{32}$/.test(value);
}

function object(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

export function classifySandboxVerification(payload: unknown, reference: string, email: string) {
    const envelope = object(payload);
    const data = object(envelope.data);
    if (envelope.status !== true || !isSandboxReference(reference) || data.reference !== reference ||
        data.domain !== "test" || data.amount !== SANDBOX_AMOUNT_MINOR || data.currency !== SANDBOX_CURRENCY ||
        data.channel !== "mobile_money" || object(data.customer).email !== email) {
        throw new Error("Paystack verification did not match the sandbox order.");
    }
    switch (data.status) {
        case "success":
            if (typeof data.id !== "number" || !Number.isSafeInteger(data.id) || data.id <= 0) {
                throw new Error("Verified payment did not include a valid transaction ID.");
            }
            return { status: "verified" as const, transactionId: data.id };
        case "abandoned":
        case "failed":
        case "reversed":
            return { status: "not_paid" as const };
        case "ongoing":
        case "pending":
        case "processing":
        case "queued":
            return { status: "pending" as const };
        default:
            throw new Error("Unrecognized Paystack verification status.");
    }
}

export async function submitSandboxCharge(key: string, reference: string, email: string, send = fetch) {
    assertSafeProviderRequest(key, reference, email);
    const res = await send(`${URL}/charge`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ reference, email, amount: SANDBOX_AMOUNT_MINOR, currency: SANDBOX_CURRENCY,
            mobile_money: { phone: SANDBOX_PHONE, provider: "mpesa" } }),
    });
    const envelope = object(await res.json());
    const data = object(envelope.data);
    if (!res.ok || envelope.status !== true || data.reference !== reference) {
        throw new Error("Paystack did not acknowledge the sandbox charge.");
    }
}

export async function verifySandboxCharge(key: string, reference: string, email: string, send = fetch) {
    assertSafeProviderRequest(key, reference, email);
    const res = await send(`${URL}/transaction/verify/${reference}`, {
        headers: { Authorization: `Bearer ${key}` },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error("Paystack sandbox verification was unavailable.");
    return classifySandboxVerification(await res.json(), reference, email);
}

function assertSafeProviderRequest(key: string, reference: string, email: string) {
    if (!/^sk_test_[a-zA-Z0-9]+$/.test(key) || !isSandboxReference(reference) || !SYNTHETIC_EMAIL.test(email)) {
        throw new Error("A Paystack test secret, sandbox reference and synthetic email are required.");
    }
}
