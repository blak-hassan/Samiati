/** Server-only transport for OpenRouter, OpenAI and Hugging Face chat completions. */
export const TEXT_INFERENCE_ENDPOINT = "https://router.huggingface.co/v1/chat/completions";
export const DEFAULT_CHAT_MODEL = "BlakHasan/Sunflower-Gemma4-E2B";
export const OPENAI_INFERENCE_ENDPOINT = "https://api.openai.com/v1/chat/completions";
export const DEFAULT_OPENAI_MODEL = "gpt-4.1-mini";
export const OPENROUTER_INFERENCE_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "openrouter/free";
export const TEXT_INFERENCE_DEADLINE_MS = 20_000;

function inferenceConfiguration() {
    const provider = process.env.SAMIATI_TEXT_PROVIDER?.trim() || "huggingface";
    if (provider === "openrouter") return {
        provider, endpoint: OPENROUTER_INFERENCE_ENDPOINT,
        apiKey: process.env.OPENROUTER_API_KEY?.trim(),
        model: process.env.SAMIATI_OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL,
    } as const;
    if (provider === "openai") return {
        provider, endpoint: OPENAI_INFERENCE_ENDPOINT,
        apiKey: process.env.OPENAI_API_KEY?.trim(),
        model: process.env.SAMIATI_OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
    } as const;
    if (provider === "huggingface") return {
        provider, endpoint: TEXT_INFERENCE_ENDPOINT,
        apiKey: process.env.HUGGINGFACE_API_KEY?.trim(),
        model: process.env.SAMIATI_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL,
    } as const;
    return null;
}

/** Safe readiness check; it reveals no credential values or provider response metadata. */
export function isTextInferenceConfigured(): boolean {
    const config = inferenceConfiguration();
    return !!config?.apiKey && validModel(config.model, config.provider);
}

const MAX_MESSAGES = 50;
// Search composes a 5,000-character question, 8,000-character document and
// instructions into one message; caller-specific limits remain narrower.
const MAX_MESSAGE_LENGTH = 20_000;
const MAX_TOTAL_CHARACTERS = 50_000;
const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_OUTPUT_LENGTH = 64_000;
const MIN_MAX_TOKENS = 1;
const MAX_MAX_TOKENS = 4096;
const MAX_TEMPERATURE = 2;

export type TextInferenceMessage = {
    role: "system" | "user" | "assistant";
    content: string;
};

export type TextInferenceUsage = {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
};

export type TextInferenceErrorCode =
    | "missing_config"
    | "invalid_request"
    | "authentication"
    | "rate_limited"
    | "upstream"
    | "redirect"
    | "network"
    | "timeout"
    | "malformed_response";

export type TextInferenceResult =
    | { ok: true; content: string; requestId: string | null; model: string; provider: "huggingface" | "openai" | "openrouter"; usage: TextInferenceUsage | null }
    | { ok: false; code: TextInferenceErrorCode; safeMessage: string; retryable: boolean; requestId: string | null };

export type TextInferenceOptions = {
    maxTokens?: number;
    temperature?: number;
    onDelta?: (accumulatedContent: string) => void | Promise<void>;
};

const SAFE_MESSAGES: Record<TextInferenceErrorCode, string> = {
    missing_config: "Text inference is not configured.",
    invalid_request: "The text inference request is invalid.",
    authentication: "Text inference authentication failed.",
    rate_limited: "Text inference is temporarily rate limited. Please try again later.",
    upstream: "Text inference is temporarily unavailable. Please try again later.",
    redirect: "Text inference could not be reached safely.",
    network: "Text inference could not be reached. Please try again.",
    timeout: "Text inference timed out. Please try again.",
    malformed_response: "Text inference returned an invalid response.",
};

function failure(code: TextInferenceErrorCode, retryable: boolean, requestId: string | null = null): TextInferenceResult {
    return { ok: false, code, safeMessage: SAFE_MESSAGES[code], retryable, requestId };
}

function validModel(model: string, provider: "huggingface" | "openai" | "openrouter"): boolean {
    // Free-only routing is intentional: never silently dispatch to a paid model.
    if (provider === "openrouter") return model === DEFAULT_OPENROUTER_MODEL
        || /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*:free$/.test(model);
    if (provider === "openai") return /^gpt-4\.1(?:-mini|-nano)?(?:-2025-04-14)?$/.test(model);
    return /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*(?::[A-Za-z0-9][A-Za-z0-9._-]*)?$/.test(model);
}

function validateRequest(messages: TextInferenceMessage[], options: TextInferenceOptions): boolean {
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) return false;
    let totalCharacters = 0;
    for (const message of messages) {
        if (!message || !["system", "user", "assistant"].includes(message.role)) return false;
        if (typeof message.content !== "string" || !message.content.trim() || message.content.length > MAX_MESSAGE_LENGTH) return false;
        totalCharacters += message.content.length;
        if (totalCharacters > MAX_TOTAL_CHARACTERS) return false;
    }
    const maxTokens = options.maxTokens ?? 1024;
    const temperature = options.temperature ?? 0.7;
    return Number.isInteger(maxTokens) && maxTokens >= MIN_MAX_TOKENS && maxTokens <= MAX_MAX_TOKENS
        && Number.isFinite(temperature) && temperature >= 0 && temperature <= MAX_TEMPERATURE;
}

function requestIdFrom(response: Response): string | null {
    const value = response.headers.get("x-request-id") ?? response.headers.get("x-amzn-requestid");
    return value && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : null;
}

function validUsage(value: unknown): TextInferenceUsage | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const usage = value as Record<string, unknown>;
    const keys = ["prompt_tokens", "completion_tokens", "total_tokens"] as const;
    const result: TextInferenceUsage = {};
    for (const key of keys) {
        if (key in usage) {
            const count = usage[key];
            if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return null;
            result[key] = count;
        }
    }
    return Object.keys(result).length ? result : null;
}

async function readBoundedJson(
    response: Response,
    signal: AbortSignal,
    setActiveReader: (reader: ReadableStreamDefaultReader<Uint8Array>) => void,
): Promise<unknown> {
    if (!response.body) throw new Error("empty_body");
    const reader = response.body.getReader();
    setActiveReader(reader);
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
        while (true) {
            if (signal.aborted) throw new Error("aborted");
            const { done, value } = await reader.read();
            if (done) break;
            length += value.byteLength;
            if (length > MAX_RESPONSE_BYTES) throw new Error("too_large");
            chunks.push(value);
        }
    } finally {
        void reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

async function readBoundedStream(
    response: Response,
    signal: AbortSignal,
    setActiveReader: (reader: ReadableStreamDefaultReader<Uint8Array>) => void,
    onDelta: (accumulatedContent: string) => void | Promise<void>,
): Promise<{ content: string; usage: TextInferenceUsage | null }> {
    if (!response.body) throw new Error("empty_body");
    const reader = response.body.getReader();
    setActiveReader(reader);
    const decoder = new TextDecoder("utf-8");
    let totalBytes = 0;
    let buffer = "";
    let accumulated = "";
    let usage: TextInferenceUsage | null = null;
    let streamDone = false;

    const processLine = async (rawLine: string) => {
        const line = rawLine.trim();
        if (!line || !line.startsWith("data:")) return;
        const payload = line.slice(5).trim();
        if (!payload) return;
        if (payload === "[DONE]") {
            streamDone = true;
            return;
        }
        const parsed = JSON.parse(payload) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("malformed");
        }
        const rawUsage = (parsed as { usage?: unknown }).usage;
        if (rawUsage !== undefined && rawUsage !== null) {
            const parsedUsage = validUsage(rawUsage);
            if (parsedUsage) usage = parsedUsage;
        }
        const choices = (parsed as { choices?: unknown }).choices;
        if (!Array.isArray(choices) || !choices.length) return;
        const first = choices[0];
        if (!first || typeof first !== "object") throw new Error("malformed");
        const delta = (first as { delta?: unknown }).delta;
        if (!delta || typeof delta !== "object") return;
        const piece = (delta as { content?: unknown }).content;
        if (typeof piece === "string" && piece.length > 0) {
            accumulated += piece;
            if (accumulated.length > MAX_OUTPUT_LENGTH) throw new Error("too_large");
            try {
                await onDelta(accumulated);
            } catch {
                // Preview callback failures must never abort provider consumption.
            }
        }
    };

    try {
        while (!streamDone) {
            if (signal.aborted) throw new Error("aborted");
            const { done, value } = await reader.read();
            if (done) break;
            totalBytes += value.byteLength;
            if (totalBytes > MAX_RESPONSE_BYTES) throw new Error("too_large");
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? "";
            for (const line of lines) {
                await processLine(line);
                if (streamDone) break;
            }
        }
        buffer += decoder.decode();
        if (!streamDone && buffer.trim()) {
            for (const line of buffer.split(/\r?\n/)) {
                await processLine(line);
                if (streamDone) break;
            }
        }
    } finally {
        void reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }

    return { content: accumulated, usage };
}

function responseError(status: number, requestId: string | null): TextInferenceResult {
    if (status === 401 || status === 403) return failure("authentication", false, requestId);
    if (status === 429) return failure("rate_limited", true, requestId);
    if (status >= 500) return failure("upstream", true, requestId);
    return failure("malformed_response", false, requestId);
}

/** Performs one bounded request. Caller-controlled endpoints and model IDs are intentionally unsupported. */
export async function inferText(
    messages: TextInferenceMessage[],
    options: TextInferenceOptions = {},
): Promise<TextInferenceResult> {
    if (!validateRequest(messages, options)) return failure("invalid_request", false);

    const config = inferenceConfiguration();
    if (!config) return failure("missing_config", false);
    const { apiKey, model, provider, endpoint } = config;
    if (!apiKey) return failure("missing_config", false);
    if (!validModel(model, provider)) return failure("invalid_request", false);

    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    let response: Response | undefined;
    let activeReader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const deadline = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
            timedOut = true;
            controller.abort();
            reject(new Error("deadline"));
        }, TEXT_INFERENCE_DEADLINE_MS);
    });

    try {
        const operation = (async (): Promise<TextInferenceResult> => {
            response = await fetch(endpoint, {
                method: "POST",
                redirect: "error",
                signal: controller.signal,
                headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                    model,
                    messages,
                    ...(provider === "openai"
                        ? {
                              max_completion_tokens: options.maxTokens ?? 1024,
                              store: false,
                              ...(options.onDelta ? { stream: true, stream_options: { include_usage: true } } : {}),
                          }
                        : {
                              max_tokens: options.maxTokens ?? 1024,
                              ...(options.onDelta ? { stream: true } : {}),
                          }),
                    temperature: options.temperature ?? 0.7,
                }),
            });
            const requestId = requestIdFrom(response);
            if (response.status >= 300 && response.status < 400) return failure("redirect", false, requestId);
            if (!response.ok) return responseError(response.status, requestId);

            const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
            if (options.onDelta && contentType.includes("text/event-stream")) {
                let streamed: { content: string; usage: TextInferenceUsage | null };
                try {
                    streamed = await readBoundedStream(
                        response,
                        controller.signal,
                        reader => { activeReader = reader; },
                        options.onDelta,
                    );
                } catch {
                    if (timedOut) return failure("timeout", true, requestId);
                    return failure("malformed_response", false, requestId);
                }
                if (!streamed.content.trim() || streamed.content.length > MAX_OUTPUT_LENGTH) {
                    return failure("malformed_response", false, requestId);
                }
                return {
                    ok: true,
                    content: streamed.content.trim(),
                    requestId,
                    model,
                    provider,
                    usage: streamed.usage,
                };
            }

            let data: unknown;
            try {
                data = await readBoundedJson(response, controller.signal, reader => { activeReader = reader; });
            } catch {
                if (timedOut) return failure("timeout", true, requestId);
                return failure("malformed_response", false, requestId);
            }
            if (!data || typeof data !== "object" || Array.isArray(data)) return failure("malformed_response", false, requestId);
            const choices = (data as { choices?: unknown }).choices;
            if (!Array.isArray(choices) || !choices.length) return failure("malformed_response", false, requestId);
            const first = choices[0];
            if (!first || typeof first !== "object") return failure("malformed_response", false, requestId);
            const message = (first as { message?: unknown }).message;
            if (!message || typeof message !== "object") return failure("malformed_response", false, requestId);
            const content = (message as { content?: unknown }).content;
            if (typeof content !== "string" || !content.trim() || content.length > MAX_OUTPUT_LENGTH) {
                return failure("malformed_response", false, requestId);
            }
            return {
                ok: true,
                content: content.trim(),
                requestId,
                model,
                provider,
                usage: validUsage((data as { usage?: unknown }).usage),
            };
        })();
        return await Promise.race([operation, deadline]);
    } catch {
        if (timedOut) return failure("timeout", true);
        if (response && response.status >= 300 && response.status < 400) return failure("redirect", false, requestIdFrom(response));
        return failure("network", true, response ? requestIdFrom(response) : null);
    } finally {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
        if (!controller.signal.aborted) controller.abort();
        if (activeReader) void activeReader.cancel().catch(() => undefined);
        if (response?.body) void response.body.cancel().catch(() => undefined);
    }
}
