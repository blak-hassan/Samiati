import { v } from "convex/values";
import { action, mutation, query } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";
import { getCurrentUser } from "./users/utils";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAuthenticatedAction, enforceAiQuotaAction } from "./lib/aiSecurity";
import { inferText, type TextInferenceMessage } from "./lib/textInference";
import { requireLegacyAi } from "./lib/capabilities";

// =============================================================================
// CHAT SERVICE — text inference via OpenRouter / OpenAI / HuggingFace
// =============================================================================
// Provider is selected by SAMIATI_TEXT_PROVIDER (openrouter | openai | huggingface).
// API key is read from the matching *_API_KEY Convex env var.
// =============================================================================

const MAX_CHAT_MESSAGE_LENGTH = 5000;
const MAX_MESSAGES_HISTORY = 20;
const MAX_PAGE_SIZE = 100;
const MAX_CONVERSATION_MESSAGES = 500;
const MAX_BATCH_MESSAGES = 50;
const MAX_BATCH_TEXT = 100_000;
const MAX_TEXT_LENGTH = 10_000;
const UNAVAILABLE = "Conversation unavailable";
const accountArgs = { expectedClerkId: v.optional(v.string()) };

async function requireAccount(ctx: Parameters<typeof getCurrentUser>[0], expectedClerkId?: string) {
    const user = await getCurrentUser(ctx);
    if (!user || user.isGuest) throw new Error("Authenticated account required");
    // This assertion binds queued client work and query cache keys to a sign-in.
    // It never selects an owner or replaces the authenticated identity.
    if (expectedClerkId !== undefined && user.clerkId !== expectedClerkId) {
        throw new Error("Account changed. Reload your conversations.");
    }
    return user;
}

function checkPageSize(paginationOpts: { numItems: number }) {
    if (!Number.isInteger(paginationOpts.numItems) || paginationOpts.numItems < 1 || paginationOpts.numItems > MAX_PAGE_SIZE) {
        throw new Error(`Page size must be between 1 and ${MAX_PAGE_SIZE}`);
    }
}

function checkOptionalLabel(value: string | undefined, name: string, max: number) {
    if (value !== undefined && (!value.trim() || value.length > max)) throw new Error(`Invalid ${name}`);
}

async function ownedConversation(ctx: QueryCtx | MutationCtx, conversationId: Id<"conversations">, ownerId: string) {
    const conversation = await ctx.db.get(conversationId);
    if (!conversation || conversation.userId !== ownerId) throw new Error(UNAVAILABLE);
    return conversation;
}

export const listConversations = query({
    args: { ...accountArgs, paginationOpts: paginationOptsValidator },
    handler: async (ctx, { paginationOpts, expectedClerkId }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        checkPageSize(paginationOpts);
        return ctx.db.query("conversations")
            .withIndex("by_user_lastActive", q => q.eq("userId", String(user._id)))
            .order("desc")
            .paginate(paginationOpts);
    },
});

/** Returns bounded, metadata-only totals for the authenticated account. */
export const getConversationStats = query({
    args: accountArgs,
    handler: async (ctx, { expectedClerkId }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        const rows = await ctx.db.query("conversations")
            .withIndex("by_user", q => q.eq("userId", String(user._id)))
            .take(1001);
        const countedRows = rows.slice(0, 1000);
        return {
            conversationCount: countedRows.length,
            messageCount: countedRows.reduce((total, conversation) => total + conversation.messageCount, 0),
            complete: rows.length <= 1000,
        };
    },
});

export const getConversation = query({
    args: { ...accountArgs, conversationId: v.id("conversations") },
    handler: async (ctx, { conversationId, expectedClerkId }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        const conversation = await ctx.db.get(conversationId);
        return conversation?.userId === String(user._id) ? conversation : null;
    },
});

export const listMessages = query({
    args: { ...accountArgs, conversationId: v.id("conversations"), paginationOpts: paginationOptsValidator },
    handler: async (ctx, { conversationId, paginationOpts, expectedClerkId }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        checkPageSize(paginationOpts);
        await ownedConversation(ctx, conversationId, String(user._id));
        return ctx.db.query("messages")
            .withIndex("by_conversation", q => q.eq("conversationId", conversationId))
            .order("asc")
            .paginate(paginationOpts);
    },
});

export const createConversation = mutation({
    args: {
        ...accountArgs,
        clientRequestId: v.string(), title: v.optional(v.string()), language: v.optional(v.string()), languageCode: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const user = await requireAccount(ctx, args.expectedClerkId);
        checkOptionalLabel(args.clientRequestId, "client request id", 128);
        checkOptionalLabel(args.title, "title", 200);
        checkOptionalLabel(args.language, "language", 100);
        checkOptionalLabel(args.languageCode, "language code", 35);
        const ownerId = String(user._id);
        const existing = await ctx.db.query("conversations")
            .withIndex("by_user_request", q => q.eq("userId", ownerId).eq("clientRequestId", args.clientRequestId))
            .first();
        if (existing) return existing._id;
        const now = Date.now();
        return ctx.db.insert("conversations", {
            title: args.title ?? "New conversation", date: new Date(now).toISOString(), messageCount: 0,
            isPinned: false, lastActive: now, userId: ownerId, clientRequestId: args.clientRequestId,
            ...(args.language === undefined ? {} : { language: args.language }),
            ...(args.languageCode === undefined ? {} : { languageCode: args.languageCode }),
        });
    },
});

export const appendMessages = mutation({
    args: {
        ...accountArgs,
        conversationId: v.id("conversations"),
        messages: v.array(v.object({ clientMessageId: v.string(), sender: v.union(v.literal("user"), v.literal("ai")), text: v.string(), timestamp: v.number(), targetLanguage: v.optional(v.string()) })),
    },
    handler: async (ctx, { conversationId, messages, expectedClerkId }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        const ownerId = String(user._id);
        const conversation = await ownedConversation(ctx, conversationId, ownerId);
        if (conversation.activeGenerationId) throw new Error("Conversation unavailable while a response is in progress");
        if (messages.length > MAX_BATCH_MESSAGES) throw new Error("Batch may contain at most 50 messages");
        let batchText = 0;
        for (const message of messages) {
            checkOptionalLabel(message.clientMessageId, "client message id", 128);
            if (message.text.length > MAX_TEXT_LENGTH) throw new Error("Message exceeds 10,000 characters");
            if (!Number.isFinite(message.timestamp) || message.timestamp < 0) throw new Error("Invalid message timestamp");
            checkOptionalLabel(message.targetLanguage, "target language", 100);
            batchText += message.text.length;
        }
        if (batchText > MAX_BATCH_TEXT) throw new Error("Batch text exceeds 100,000 characters");

        const existingRows = await ctx.db.query("messages")
            .withIndex("by_conversation", q => q.eq("conversationId", conversationId)).take(MAX_CONVERSATION_MESSAGES + 1);
        if (existingRows.length > MAX_CONVERSATION_MESSAGES) throw new Error("Conversation exceeds the safe beta message limit");
        const existingByClientId = new Map(
            existingRows.flatMap((row) => (row.clientMessageId ? [[row.clientMessageId, row] as const] : []))
        );
        const additions = [];
        const seenInBatch = new Map<string, typeof messages[number]>();
        for (const message of messages) {
            const inBatch = seenInBatch.get(message.clientMessageId);
            if (inBatch) {
                if (inBatch.sender !== message.sender || inBatch.text !== message.text || inBatch.timestamp !== message.timestamp || inBatch.targetLanguage !== message.targetLanguage) {
                    throw new Error("Conflicting duplicate client message id");
                }
                continue;
            }
            seenInBatch.set(message.clientMessageId, message);
            const previous = existingByClientId.get(message.clientMessageId);
            if (previous) {
                if (previous.sender !== message.sender || previous.text !== message.text || previous.timestamp !== message.timestamp || previous.targetLanguage !== message.targetLanguage) {
                    throw new Error("Conflicting duplicate client message id");
                }
                continue;
            }
            additions.push(message);
        }
        if (existingRows.length + additions.length > MAX_CONVERSATION_MESSAGES) throw new Error("Conversation message limit reached");
        for (const message of additions) await ctx.db.insert("messages", { ...message, conversationId });
        if (additions.length) await ctx.db.patch(conversationId, { messageCount: existingRows.length + additions.length, lastActive: Date.now() });
        return { inserted: additions.length };
    },
});

export const updateConversation = mutation({
    args: { ...accountArgs, conversationId: v.id("conversations"), title: v.optional(v.string()), isPinned: v.optional(v.boolean()), language: v.optional(v.string()), languageCode: v.optional(v.string()) },
    handler: async (ctx, { conversationId, expectedClerkId, ...updates }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        const conversation = await ownedConversation(ctx, conversationId, String(user._id));
        checkOptionalLabel(updates.title, "title", 200);
        checkOptionalLabel(updates.language, "language", 100);
        checkOptionalLabel(updates.languageCode, "language code", 35);
        const patch = Object.fromEntries(Object.entries(updates).filter(([, value]) => value !== undefined));
        await ctx.db.patch(conversation._id, patch);
        return null;
    },
});

export const deleteConversation = mutation({
    args: { ...accountArgs, conversationId: v.id("conversations") },
    handler: async (ctx, { conversationId, expectedClerkId }) => {
        const user = await requireAccount(ctx, expectedClerkId);
        await ownedConversation(ctx, conversationId, String(user._id));
        const messages = await ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", conversationId)).take(MAX_CONVERSATION_MESSAGES + 1);
        if (messages.length > MAX_CONVERSATION_MESSAGES) throw new Error("Cannot safely delete a legacy conversation with more than 500 messages");
        for (const message of messages) await ctx.db.delete(message._id);
        await ctx.db.delete(conversationId);
        return null;
    },
});

export const sendMessage = action({
    args: {
        messages: v.array(
            v.object({
                role: v.string(),
                content: v.string(),
            })
        ),
        targetLanguage: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        await requireAuthenticatedAction(ctx);
        requireLegacyAi();
        await enforceAiQuotaAction(ctx, "chat");

        const limitedMessages = args.messages.slice(-MAX_MESSAGES_HISTORY);
        const oversizedMessage = limitedMessages.find((msg) => msg.content.length > MAX_CHAT_MESSAGE_LENGTH);
        if (oversizedMessage) {
            return "ERROR: Message too long. Please keep messages under 5,000 characters.";
        }

        const targetLang = args.targetLanguage || "English";
        const messages: TextInferenceMessage[] = [
            {
                role: "system",
                content: `You are Samiati, a friendly chat assistant. Your goal is to chat naturally with the user. Reply in ${targetLang} language only. Keep responses short, casual, and friendly. Never explain or define words unless the user explicitly asks.`,
            },
            ...limitedMessages.map(msg => ({
                role: msg.role as "user" | "assistant",
                content: msg.content,
            })),
        ];

        try {
            const result = await inferText(messages, { maxTokens: 350, temperature: 0.7 });
            return result.ok ? result.content : `ERROR: ${result.safeMessage}`;
        } catch {
            return "ERROR: Text inference failed. Please try again.";
        }
    },
});
