import { v } from "convex/values";

export const GENERATION_ID_MAX = 96;
export const GENERATION_QUERY_MAX = 5_000;
export const GENERATION_DOCUMENT_MAX = 8_000;
export const GENERATION_ANSWER_MAX = 10_000;
export const GENERATION_CONTEXT_MESSAGES = 20;
export const GENERATION_CONTEXT_CHARS = 16_000;
export const GENERATION_TTL_MS = 60_000;
export const GENERATION_RESERVED_MESSAGES = 2;
export const GENERATION_ID_PATTERN = /^[A-Za-z0-9_-]{1,96}$/;

export const generationStatusValidator = v.union(
    v.literal("queued"),
    v.literal("running"),
    v.literal("succeeded"),
    v.literal("failed"),
    v.literal("unknown"),
);

export type GenerationStatus = "queued" | "running" | "succeeded" | "failed" | "unknown";
export type SafeGenerationErrorCode = "unavailable" | "busy" | "timeout" | "provider" | "invalid_request";

export function validGenerationId(value: string): boolean {
    return GENERATION_ID_PATTERN.test(value);
}

export function normalizeGenerationInput(query: string, document?: string) {
    const normalizedQuery = query.trim();
    if (!normalizedQuery || normalizedQuery.length > GENERATION_QUERY_MAX) {
        throw new Error("Invalid generation question");
    }
    if (document !== undefined && document.length > GENERATION_DOCUMENT_MAX) {
        throw new Error("Attached document exceeds 8,000 characters");
    }
    return { query: normalizedQuery, ...(document === undefined ? {} : { document }) };
}

export function safeError(code: SafeGenerationErrorCode) {
    const messages: Record<SafeGenerationErrorCode, string> = {
        unavailable: "Text generation is currently unavailable.",
        busy: "This conversation already has a response in progress.",
        timeout: "The response status is unknown. Start a new request if needed.",
        provider: "A response could not be generated. Please try a new request.",
        invalid_request: "This generation request is invalid.",
    };
    return { code, message: messages[code] };
}
