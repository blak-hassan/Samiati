import { v } from "convex/values";
import { anyApi } from "convex/server";
import { internalMutation, internalQuery, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { getCurrentUser, isGuestUser } from "./users/utils";
import { AI_SERVICE_LIMITS } from "./lib/aiQuota";
import { admitAiAccount } from "./lib/betaAccess";
import { isCapabilityEnabled } from "./lib/capabilities";
import { checkRateLimit } from "./lib/rateLimit";
import { GENERATION_ANSWER_MAX, GENERATION_CONTEXT_CHARS, GENERATION_CONTEXT_MESSAGES, GENERATION_RESERVED_MESSAGES, GENERATION_TTL_MS, safeError, type GenerationStatus, type SafeGenerationErrorCode } from "./lib/generationContracts";
import { configuredGenerationLanguage, configuredGenerationLanguages, generationBudgetSettings, generationConfigurationReady } from "./lib/generationPolicy";

const expectedArgs = { expectedClerkId: v.string() };

async function requireOwner(ctx: QueryCtx | MutationCtx, expectedClerkId: string) {
    const user = await getCurrentUser(ctx);
    if (!user || isGuestUser(user) || user.clerkId !== expectedClerkId) throw new Error("Authenticated account required");
    return user;
}

type ProjectionInput = Pick<Doc<"generationRequests">, "requestId" | "conversationId" | "status" | "createdAt" | "languageCode" | "query" | "userMessageTimestamp">
    & Partial<Pick<Doc<"generationRequests">, "errorCode" | "answer" | "streamingAnswer" | "assistantMessageTimestamp" | "usage" | "requestedModel">>;

function projection(request: ProjectionInput) {
    const error = request.errorCode ? safeError(request.errorCode) : undefined;
    return {
        requestId: request.requestId,
        conversationId: request.conversationId,
        status: request.status,
        createdAt: request.createdAt,
        languageCode: request.languageCode,
        userMessage: {
            id: `u_${request.requestId}`,
            text: request.query,
            timestamp: request.userMessageTimestamp,
            sender: "user" as const,
            targetLanguage: request.languageCode,
        },
        ...(request.status === "running" && request.streamingAnswer ? { streamingText: request.streamingAnswer } : {}),
        ...(request.status === "succeeded" ? { assistantMessage: {
            id: `a_${request.requestId}`,
            text: request.answer,
            timestamp: request.assistantMessageTimestamp,
            sender: "ai" as const,
            targetLanguage: request.languageCode,
        } } : {}),
        ...(error ? { errorCode: error.code, errorMessage: error.message } : {}),
        ...(request.status === "succeeded" && request.usage ? { usage: request.usage } : {}),
        ...(request.status === "succeeded" && request.requestedModel ? { requestedModel: request.requestedModel } : {}),
    };
}

export const reserve = internalMutation({
    args: {
        expectedClerkId: v.string(), requestId: v.string(), draftId: v.string(), conversationId: v.optional(v.id("conversations")),
        query: v.string(), document: v.optional(v.string()), languageCode: v.string(), payloadDigest: v.string(), claimNonce: v.string(),
    },
    handler: async (ctx, args): Promise<ReturnType<typeof projection>> => {
        const user = await requireOwner(ctx, args.expectedClerkId);
        const ownerId = String(user._id);
        const existing = await ctx.db.query("generationRequests")
            .withIndex("by_owner_request", q => q.eq("ownerId", ownerId).eq("requestId", args.requestId)).first();
        if (existing) {
            if (existing.payloadDigest !== args.payloadDigest) throw new Error("Generation request key conflicts with a different payload");
            return projection(existing);
        }

        const admission = admitAiAccount(user, args.expectedClerkId, process.env.SAMIATI_AI_ALLOWED_CLERK_IDS);
        const language = configuredGenerationLanguage(args.languageCode);
        const budgetSettings = generationBudgetSettings();
        if (!admission.allowed || !isCapabilityEnabled("textAi") || !language || !budgetSettings || !generationConfigurationReady()) {
            throw new Error(safeError("unavailable").message);
        }

        let conversation;
        if (args.conversationId) {
            conversation = await ctx.db.get(args.conversationId);
            if (!conversation || conversation.userId !== ownerId) throw new Error("Conversation unavailable");
        } else {
            conversation = await ctx.db.query("conversations")
                .withIndex("by_user_request", q => q.eq("userId", ownerId).eq("clientRequestId", args.draftId)).first();
            if (!conversation) {
                const now = Date.now();
                const id = await ctx.db.insert("conversations", {
                    title: args.query.slice(0, 80), date: new Date(now).toISOString(), messageCount: 0,
                    isPinned: false, lastActive: now, userId: ownerId, clientRequestId: args.draftId,
                    language: language.name, languageCode: language.code,
                });
                conversation = await ctx.db.get(id);
            }
        }
        if (!conversation) throw new Error("Conversation unavailable");
        if (conversation.activeGenerationId) throw new Error(safeError("busy").message);
        const existingMessages = await ctx.db.query("messages")
            .withIndex("by_conversation", q => q.eq("conversationId", conversation._id)).take(501);
        if (existingMessages.length + GENERATION_RESERVED_MESSAGES > 500) throw new Error("Conversation message limit reached");

        const limits = AI_SERVICE_LIMITS.free.chat;
        for (const [windowName, window] of [["hourly", limits.hourly], ["daily", limits.daily]] as const) {
            const result = await checkRateLimit(ctx.db, `ai:chat:${windowName}:${args.expectedClerkId}`, window.windowMs, window.max);
            if (!result.allowed) throw new Error("You have reached the free chat limit. Please try again later.");
        }

        const now = Date.now();
        const day = new Date(now).toISOString().slice(0, 10);
        const budget = await ctx.db.query("generationBudgets").withIndex("by_day", q => q.eq("day", day)).first();
        const current = budget?.reservedMicroUsd ?? 0;
        if (!Number.isSafeInteger(current) || current < 0 || !Number.isSafeInteger(budget?.requestCount ?? 0) || (budget?.requestCount ?? 0) < 0 || current > budgetSettings.daily - budgetSettings.reservation) {
            throw new Error("Text generation daily reservation limit reached.");
        }
        if (budget) await ctx.db.patch(budget._id, { reservedMicroUsd: current + budgetSettings.reservation, requestCount: budget.requestCount + 1 });
        else await ctx.db.insert("generationBudgets", { day, reservedMicroUsd: budgetSettings.reservation, requestCount: 1 });

        const requestId = await ctx.db.insert("generationRequests", {
            ownerId, clerkId: args.expectedClerkId, requestId: args.requestId, draftId: args.draftId,
            payloadDigest: args.payloadDigest, claimNonce: args.claimNonce, conversationId: conversation._id,
            status: "queued", query: args.query, ...(args.document === undefined ? {} : { document: args.document }),
            languageCode: language.code, createdAt: now, expiresAt: now + GENERATION_TTL_MS,
            userMessageTimestamp: now, attempt: 0, budgetDay: day, reservedMicroUsd: budgetSettings.reservation,
        });
        await ctx.db.patch(conversation._id, { activeGenerationId: requestId });
        await ctx.scheduler.runAfter(0, anyApi.generation.runRequest, { requestId, claimNonce: args.claimNonce });
        await ctx.scheduler.runAfter(GENERATION_TTL_MS, anyApi.generationState.expireRequest, { requestId });
        return projection({
            requestId: args.requestId, conversationId: conversation._id, status: "queued", createdAt: now,
            languageCode: language.code, query: args.query, userMessageTimestamp: now,
        });
    },
});

export const claim = internalMutation({
    args: { requestId: v.id("generationRequests"), claimNonce: v.string() },
    handler: async (ctx, args): Promise<{ requestId: Id<"generationRequests">; conversationId: Id<"conversations">; query: string; document?: string; languageCode: string; messages: Array<{ role: "user" | "assistant"; content: string }> } | null> => {
        const request = await ctx.db.get(args.requestId);
        if (!request || request.status !== "queued" || request.attempt !== 0 || request.claimNonce !== args.claimNonce) return null;
        if (request.expiresAt <= Date.now()) {
            await terminalize(ctx, request, "unknown", "timeout");
            return null;
        }
        const user = await ctx.db.get(request.ownerId as Id<"users">);
        const admission = admitAiAccount(user, request.clerkId, process.env.SAMIATI_AI_ALLOWED_CLERK_IDS);
        const conversation = await ctx.db.get(request.conversationId);
        if (!admission.allowed || !isCapabilityEnabled("textAi") || !configuredGenerationLanguage(request.languageCode) || !generationBudgetSettings() || !generationConfigurationReady()) {
            await terminalize(ctx, request, "failed", "unavailable");
            return null;
        }
        if (!conversation || conversation.userId !== request.ownerId || conversation.activeGenerationId !== request._id) {
            await terminalize(ctx, request, "failed", "provider");
            return null;
        }
        const rows = await ctx.db.query("messages")
            .withIndex("by_conversation", q => q.eq("conversationId", request.conversationId))
            .order("desc").take(GENERATION_CONTEXT_MESSAGES);
        const messages: Array<{ role: "user" | "assistant"; content: string }> = [];
        let charCount = 0;
        for (const row of rows) {
            if ((row.sender !== "user" && row.sender !== "ai") || typeof row.text !== "string" || !row.text.trim() || typeof row.timestamp !== "number" || !Number.isFinite(row.timestamp) || row.timestamp < 0) continue;
            const remaining = GENERATION_CONTEXT_CHARS - charCount;
            if (remaining <= 0) break;
            if (row.text.length > remaining) break;
            const content = row.text;
            messages.push({ role: row.sender === "ai" ? "assistant" : "user", content });
            charCount += content.length;
        }
        messages.reverse();
        await ctx.db.patch(request._id, { status: "running", attempt: 1 });
        return { requestId: request._id, conversationId: request.conversationId, query: request.query, document: request.document, languageCode: request.languageCode, messages };
    },
});

async function terminalize(ctx: MutationCtx, request: Doc<"generationRequests">, status: Extract<GenerationStatus, "failed" | "unknown">, errorCode: SafeGenerationErrorCode) {
    const conversation = await ctx.db.get(request.conversationId);
    if (conversation?.activeGenerationId === request._id) await ctx.db.patch(conversation._id, { activeGenerationId: undefined });
    await ctx.db.patch(request._id, { status, document: undefined, streamingAnswer: undefined, errorCode });
}

export const updateStream = internalMutation({
    args: {
        requestId: v.id("generationRequests"),
        claimNonce: v.string(),
        content: v.string(),
    },
    handler: async (ctx, args): Promise<null> => {
        const request = await ctx.db.get(args.requestId);
        if (!request || request.status !== "running" || request.attempt !== 1 || request.claimNonce !== args.claimNonce) return null;
        if (request.expiresAt <= Date.now()) return null;
        await ctx.db.patch(request._id, { streamingAnswer: args.content.slice(0, GENERATION_ANSWER_MAX) });
        return null;
    },
});

export const finish = internalMutation({
    args: {
        requestId: v.id("generationRequests"), claimNonce: v.string(), result: v.union(
            v.object({ ok: v.literal(true), content: v.string(), requestedModel: v.string(), requestId: v.union(v.string(), v.null()), usage: v.union(v.object({ prompt_tokens: v.optional(v.number()), completion_tokens: v.optional(v.number()), total_tokens: v.optional(v.number()) }), v.null()) }),
            v.object({ ok: v.literal(false), code: v.string() }),
        ),
    },
    handler: async (ctx, args): Promise<null> => {
        const request = await ctx.db.get(args.requestId);
        if (!request || request.status !== "running" || request.attempt !== 1 || request.claimNonce !== args.claimNonce) return null;
        if (request.expiresAt <= Date.now()) {
            await terminalize(ctx, request, "unknown", "timeout");
            return null;
        }
        const conversation = await ctx.db.get(request.conversationId);
        if (!conversation || conversation.userId !== request.ownerId || conversation.activeGenerationId !== request._id) {
            await terminalize(ctx, request, "failed", "provider");
            return null;
        }
        if (!args.result.ok) {
            await terminalize(ctx, request, args.result.code === "timeout" ? "unknown" : "failed", args.result.code === "timeout" ? "timeout" : "provider");
            return null;
        }
        if (!args.result.content.trim() || args.result.content.length > 10_000) {
            await terminalize(ctx, request, "failed", "provider");
            return null;
        }
        const persistedMessages = await ctx.db.query("messages")
            .withIndex("by_conversation", q => q.eq("conversationId", conversation._id)).take(501);
        if (persistedMessages.length + GENERATION_RESERVED_MESSAGES > 500) {
            await terminalize(ctx, request, "failed", "provider");
            return null;
        }
        const existingUserMessage = await ctx.db.query("messages")
            .withIndex("by_conversation_client", q => q.eq("conversationId", conversation._id).eq("clientMessageId", `u_${request.requestId}`)).first();
        const existingAssistantMessage = await ctx.db.query("messages")
            .withIndex("by_conversation_client", q => q.eq("conversationId", conversation._id).eq("clientMessageId", `a_${request.requestId}`)).first();
        if (existingUserMessage || existingAssistantMessage) {
            await terminalize(ctx, request, "failed", "provider");
            return null;
        }
        const now = Date.now();
        await ctx.db.insert("messages", {
            conversationId: conversation._id, sender: "user", text: request.query, timestamp: request.userMessageTimestamp,
            targetLanguage: request.languageCode, clientMessageId: `u_${request.requestId}`,
        });
        await ctx.db.insert("messages", {
            conversationId: conversation._id, sender: "ai", text: args.result.content, timestamp: now,
            targetLanguage: request.languageCode, clientMessageId: `a_${request.requestId}`,
        });
        await ctx.db.patch(conversation._id, {
            messageCount: persistedMessages.length + 2, lastActive: now, languageCode: request.languageCode,
            activeGenerationId: undefined,
        });
        await ctx.db.patch(request._id, {
            status: "succeeded", document: undefined, streamingAnswer: undefined, answer: args.result.content, assistantMessageTimestamp: now,
            requestedModel: args.result.requestedModel, providerRequestId: args.result.requestId ?? undefined,
            usage: args.result.usage ?? undefined,
        });
        return null;
    },
});

export const expireRequest = internalMutation({
    args: { requestId: v.id("generationRequests") },
    handler: async (ctx, { requestId }): Promise<null> => {
        const request = await ctx.db.get(requestId);
        if (!request || (request.status !== "queued" && request.status !== "running")) return null;
        if (request.expiresAt > Date.now()) {
            await ctx.scheduler.runAfter(request.expiresAt - Date.now(), anyApi.generationState.expireRequest, { requestId });
            return null;
        }
        await terminalize(ctx, request, "unknown", "timeout");
        return null;
    },
});

export const getRequest = query({
    args: { ...expectedArgs, requestId: v.string() },
    handler: async (ctx, { expectedClerkId, requestId }): Promise<ReturnType<typeof projection> | null> => {
        const user = await requireOwner(ctx, expectedClerkId);
        const request = await ctx.db.query("generationRequests")
            .withIndex("by_owner_request", q => q.eq("ownerId", String(user._id)).eq("requestId", requestId)).first();
        if (!request) return null;
        return projection(request);
    },
});

export const getLatestRequest = query({
    args: { ...expectedArgs, conversationId: v.id("conversations") },
    handler: async (ctx, { expectedClerkId, conversationId }): Promise<ReturnType<typeof projection> | null> => {
        const user = await requireOwner(ctx, expectedClerkId);
        const conversation = await ctx.db.get(conversationId);
        if (!conversation || conversation.userId !== String(user._id)) return null;
        const request = await ctx.db.query("generationRequests")
            .withIndex("by_owner_conversation_created", q => q.eq("ownerId", String(user._id)).eq("conversationId", conversationId))
            .order("desc").first();
        return request ? projection(request) : null;
    },
});

export const getCapabilities = query({
    args: {},
    handler: async (): Promise<{ languages: ReturnType<typeof configuredGenerationLanguages>; enabled: boolean }> => ({
        languages: configuredGenerationLanguages(), enabled: generationConfigurationReady(),
    }),
});

export const inspectRequest = internalQuery({
    args: { requestId: v.id("generationRequests") },
    handler: async (ctx, { requestId }) => ctx.db.get(requestId),
});
