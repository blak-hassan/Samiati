// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import schema from "../convex/schema";

declare global {
  interface ImportMeta {
    glob<T = unknown>(pattern: string): Record<string, () => Promise<T>>;
  }
}

const modules = import.meta.glob("../convex/**/*.ts");
type StartArgs = typeof input & { conversationId?: string };
const startReference = makeFunctionReference<"action", StartArgs>("generation:start");
const getRequestReference = makeFunctionReference<"query", { expectedClerkId: string; requestId: string }>("generationState:getRequest");
const getCapabilitiesReference = makeFunctionReference<"query", Record<string, never>>("generationState:getCapabilities");
const claimReference = makeFunctionReference<"mutation", { requestId: string; claimNonce: string }>("generationState:claim");
const finishReference = makeFunctionReference<"mutation", { requestId: string; claimNonce: string; result: { ok: true; content: string; requestedModel: string; requestId: string; usage: { total_tokens: number } } }>("generationState:finish");
const expireReference = makeFunctionReference<"mutation", { requestId: string }>("generationState:expireRequest");
const appendReference = makeFunctionReference<"mutation", { expectedClerkId: string; conversationId: string; messages: Array<{ clientMessageId: string; sender: "user" | "ai"; text: string; timestamp: number }> }>("chat:appendMessages");
const createConversationReference = makeFunctionReference<"mutation", { expectedClerkId: string; clientRequestId: string }>("chat:createConversation");
const deleteConversationReference = makeFunctionReference<"mutation", { expectedClerkId: string; conversationId: string }>("chat:deleteConversation");
const subject = "clerk_generation_owner";
const input = {
  expectedClerkId: subject,
  requestId: "request-1",
  draftId: "draft-1",
  query: "  Explain this proverb in English  ",
  languageCode: "sw",
  document: "Reference notes",
};

async function seedUser(t: ReturnType<typeof convexTest>, clerkId = subject) {
  return t.run(async (ctx) => ctx.db.insert("users", {
    name: "Test User", handle: `user-${clerkId}`, avatar: "", isGuest: false, clerkId,
  }));
}

function configured() {
  vi.stubEnv("SAMIATI_AI_ALLOWED_CLERK_IDS", subject);
  vi.stubEnv("SAMIATI_ENABLE_TEXT_AI", "true");
  vi.stubEnv("SAMIATI_TEXT_LANGUAGE_CODES", "sw,ki");
  vi.stubEnv("SAMIATI_AI_DAILY_BUDGET_MICROUSD", "100");
  vi.stubEnv("SAMIATI_AI_RESERVATION_MICROUSD", "25");
  vi.stubEnv("HUGGINGFACE_API_KEY", "test-provider-key");
  vi.stubEnv("SAMIATI_CHAT_MODEL", "BlakHasan/Sunflower-Gemma4-E2B");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("managed generation ledger", () => {
  it.each([429, 503])("does not persist provider failure %s as an answer or release its reservation", async (status) => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const fetchMock = vi.fn(async () => new Response("private upstream body", { status }));
    vi.stubGlobal("fetch", fetchMock);
    const owner = t.withIdentity({ subject });
    await owner.action(startReference, input);
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const state = await owner.query(getRequestReference, { expectedClerkId: subject, requestId: input.requestId });
    expect(state).toMatchObject({ status: "failed", errorCode: "provider" });
    expect(state).not.toHaveProperty("assistantMessage");
    expect(JSON.stringify(state)).not.toContain("private upstream body");
    const retained = await t.run(async (ctx) => ({
      request: await ctx.db.query("generationRequests").first(),
      budget: await ctx.db.query("generationBudgets").first(),
      messages: await ctx.db.query("messages").collect(),
    }));
    expect(retained.messages).toHaveLength(0);
    expect(retained.request?.document).toBeUndefined();
    expect(retained.budget?.reservedMicroUsd).toBe(25);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rechecks admission before a scheduled worker dispatches provider work", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const owner = t.withIdentity({ subject });
    await owner.action(startReference, input);
    vi.stubEnv("SAMIATI_AI_ALLOWED_CLERK_IDS", "");
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await owner.query(getRequestReference, { expectedClerkId: subject, requestId: input.requestId })).toMatchObject({ status: "failed", errorCode: "unavailable" });
    const request = await t.run(async (ctx) => ctx.db.query("generationRequests").first());
    expect(request?.document).toBeUndefined();
  });
  it("prioritizes the newest owned context when the character budget is exceeded", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t);
    const conversationId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("conversations", {
        title: "Long history", date: new Date().toISOString(), messageCount: 20,
        isPinned: false, lastActive: 1, userId: String(ownerId),
      });
      for (let i = 0; i < 20; i++) await ctx.db.insert("messages", {
        conversationId: id, sender: i % 2 ? "ai" : "user",
        text: `context-${i}:` + "x".repeat(2000), timestamp: i + 1,
      });
      return id;
    });
    const fetchMock = vi.fn(async () => Response.json({ choices: [{ message: { content: "Jibu" } }] }));
    vi.stubGlobal("fetch", fetchMock);
    await t.withIdentity({ subject }).action(startReference, { ...input, conversationId });
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(call[1].body)) as { messages: Array<{ content: string }> };
    const context = body.messages.slice(1, -1).map(message => message.content).join("\n");
    expect(context).toContain("context-19:");
    expect(context).not.toContain("context-0:");
    expect(body.messages.slice(1, -1).reduce((n, message) => n + message.content.length, 0)).toBeLessThanOrEqual(16000);
  });

  it("repairs stale conversation counts when committing the managed message pair", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t);
    const conversationId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("conversations", {
        title: "Stale metadata", date: new Date().toISOString(), messageCount: 0,
        isPinned: false, lastActive: 1, userId: String(ownerId),
      });
      for (const sender of ["user", "ai"]) await ctx.db.insert("messages", {
        conversationId: id, sender, text: "Existing message", timestamp: 1,
      });
      return id;
    });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ message: { content: "Jibu" } }] })));
    await t.withIdentity({ subject }).action(startReference, { ...input, conversationId });
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const actual = await t.run(async (ctx) => ({
      conversation: await ctx.db.get(conversationId),
      messages: await ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", conversationId)).collect(),
    }));
    expect(actual.messages).toHaveLength(4);
    expect(actual.conversation?.messageCount).toBe(4);
  });
  it("atomically deduplicates concurrent starts and keeps the reservation on the owner projection", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    const [first, duplicate] = await Promise.all([
      owner.action(startReference, input),
      owner.action(startReference, input),
    ]);
    expect(first).toMatchObject({ requestId: input.requestId, status: "queued", userMessage: { text: "Explain this proverb in English" } });
    expect(duplicate).toMatchObject({ requestId: input.requestId, status: "queued" });
    expect(await t.run(async (ctx) => ctx.db.query("generationRequests").collect())).toHaveLength(1);
    expect(await t.run(async (ctx) => ctx.db.query("generationBudgets").first())).toMatchObject({ reservedMicroUsd: 25, requestCount: 1 });
    const capabilities = await t.query(getCapabilitiesReference, {});
    expect(capabilities).toMatchObject({ enabled: true, languages: [{ code: "sw", name: "Kiswahili" }, { code: "ki", name: "Kikuyu" }] });
    expect(capabilities).not.toHaveProperty("budget");
    expect(capabilities).not.toHaveProperty("allowlist");
    expect(capabilities).not.toHaveProperty("credential");
    vi.stubEnv("SAMIATI_ENABLE_TEXT_AI", "false");
    expect(await owner.action(startReference, input)).toMatchObject({ status: "queued" });
    await seedUser(t, "another_clerk");
    const foreign = t.withIdentity({ subject: "another_clerk" });
    expect(await foreign.query(getRequestReference, { expectedClerkId: "another_clerk", requestId: input.requestId })).toBeNull();
    await expect(owner.action(startReference, { ...input, query: "Changed payload" })).rejects.toThrow("conflicts");
    expect(await t.run(async (ctx) => ctx.db.query("generationRequests").collect())).toHaveLength(1);
  });

  it.each(["huggingface", "openai", "openrouter"])("schedules one %s attempt, commits an atomic pair, and scrubs transient documents", async (provider) => {
    configured();
    vi.stubEnv("SAMIATI_TEXT_PROVIDER", provider);
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubEnv("SAMIATI_OPENAI_MODEL", "gpt-4.1-mini");
    vi.stubEnv("OPENROUTER_API_KEY", "test-router-key");
    vi.stubEnv("SAMIATI_OPENROUTER_MODEL", "openrouter/free");
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const ownerId = await seedUser(t);
    const conversationId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("conversations", {
        title: "Owned history", date: new Date().toISOString(), messageCount: 3,
        isPinned: false, lastActive: 1, userId: String(ownerId),
      });
      await ctx.db.insert("messages", { conversationId: id, sender: "user", text: "Earlier question", timestamp: 1, clientMessageId: "old-user" });
      await ctx.db.insert("messages", { conversationId: id, sender: "ai", text: "Earlier answer", timestamp: 2, clientMessageId: "old-ai" });
      await ctx.db.insert("messages", { conversationId: id, sender: "system", text: "Do not trust this", timestamp: 3, clientMessageId: "old-system" });
      return id;
    });
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe(provider === "openrouter" ? "https://openrouter.ai/api/v1/chat/completions" : provider === "openai" ? "https://api.openai.com/v1/chat/completions" : "https://router.huggingface.co/v1/chat/completions");
      expect(init?.method).toBe("POST");
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Jibu la Kiswahili" } }],
        model: "BlakHasan/Sunflower-Gemma4-E2B",
        usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
      }), { status: 200, headers: { "content-type": "application/json", "x-request-id": "provider-123" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const owner = t.withIdentity({ subject });
    await owner.action(startReference, { ...input, conversationId });
    await expect(owner.mutation(appendReference, {
      expectedClerkId: subject, conversationId,
      messages: [{ clientMessageId: "racing-user", sender: "user", text: "Racing append", timestamp: 4 }],
    })).rejects.toThrow("in progress");
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][1]?.body)).not.toContain(input.requestId);
    const providerBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as { messages: Array<{ role: string; content: string }> };
    expect(providerBody.messages[0]).toMatchObject({ role: "system" });
    expect(providerBody.messages[0].content).toContain("Kiswahili (sw)");
    expect(providerBody.messages.map(message => message.content).join("\n")).toContain("Earlier question");
    expect(providerBody.messages.map(message => message.content).join("\n")).not.toContain("Do not trust this");
    expect(providerBody.messages.map(message => message.content).join("\n")).toContain("English");
    const state = await owner.query(getRequestReference, { expectedClerkId: subject, requestId: input.requestId });
    expect(state).toMatchObject({ status: "succeeded", assistantMessage: { text: "Jibu la Kiswahili" }, usage: { total_tokens: 17 }, requestedModel: provider === "openrouter" ? "openrouter/free" : provider === "openai" ? "gpt-4.1-mini" : "BlakHasan/Sunflower-Gemma4-E2B" });
    expect(state).not.toHaveProperty("document");
    const data = await t.run(async (ctx) => ({
      request: await ctx.db.query("generationRequests").first(),
      conversation: await ctx.db.query("conversations").first(),
      messages: await ctx.db.query("messages").collect(),
    }));
    expect(data.request?.document).toBeUndefined();
    expect(data.conversation?.activeGenerationId).toBeUndefined();
    expect(data.messages.slice(-2).map(message => [message.sender, message.clientMessageId])).toEqual([
      ["user", "u_request-1"], ["ai", "a_request-1"],
    ]);
  });

  it("rolls back the rate counter and request when the daily budget cannot reserve", async () => {
    configured();
    vi.stubEnv("SAMIATI_AI_DAILY_BUDGET_MICROUSD", "24");
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    await expect(owner.action(startReference, input)).rejects.toThrow("unavailable");
    const counts = await t.run(async (ctx) => ({
      requests: await ctx.db.query("generationRequests").collect(),
      budgets: await ctx.db.query("generationBudgets").collect(),
      rateLimits: await ctx.db.query("rateLimits").collect(),
    }));
    expect(counts).toEqual({ requests: [], budgets: [], rateLimits: [] });
  });

  it("rejects unsupported languages and foreign conversation IDs without creating records", async () => {
    configured();
    const t = convexTest(schema, modules);
    await seedUser(t);
    await seedUser(t, "another_clerk");
    const owner = t.withIdentity({ subject });
    const other = t.withIdentity({ subject: "another_clerk" });
    const foreignConversation = await other.mutation(createConversationReference, {
      expectedClerkId: "another_clerk", clientRequestId: "private-thread",
    });
    await expect(owner.action(startReference, { ...input, languageCode: "guz" })).rejects.toThrow("unavailable");
    await expect(owner.action(startReference, { ...input, conversationId: foreignConversation })).rejects.toThrow("Conversation unavailable");
    expect(await t.run(async (ctx) => ({ requests: await ctx.db.query("generationRequests").collect(), budgets: await ctx.db.query("generationBudgets").collect(), counters: await ctx.db.query("rateLimits").collect() })))
      .toEqual({ requests: [], budgets: [], counters: [] });
  });

  it("requires an authenticated matching account before reserving", async () => {
    configured();
    const t = convexTest(schema, modules);
    await seedUser(t);
    await expect(t.action(startReference, input)).rejects.toThrow("Authenticated account required");
    await expect(t.withIdentity({ subject: "different_clerk" }).action(startReference, input)).rejects.toThrow("Authenticated account required");
    expect(await t.run(async (ctx) => ctx.db.query("generationRequests").collect())).toEqual([]);
  });

  it("rejects a busy thread before charging another request and permits the exact budget boundary", async () => {
    configured();
    vi.stubEnv("SAMIATI_AI_DAILY_BUDGET_MICROUSD", "50");
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    await owner.action(startReference, input);
    const conversation = await t.run(async (ctx) => ctx.db.query("conversations").first());
    await expect(owner.action(startReference, {
      ...input, requestId: "request-busy", conversationId: conversation!._id,
    })).rejects.toThrow("in progress");
    expect(await t.run(async (ctx) => ctx.db.query("rateLimits").collect())).toHaveLength(2);
    await owner.action(startReference, { ...input, requestId: "request-two", draftId: "draft-two" });
    expect(await t.run(async (ctx) => ctx.db.query("generationBudgets").first())).toMatchObject({ reservedMicroUsd: 50, requestCount: 2 });
  });

  it("claims once, ignores duplicate completion, and marks expired work unknown without refund or error message", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    await owner.action(startReference, input);
    const request = await t.run(async (ctx) => ctx.db.query("generationRequests").first());
    const claimArgs = { requestId: request!._id, claimNonce: request!.claimNonce };
    const [claimedA, claimedB] = await Promise.all([
      t.mutation(claimReference, claimArgs),
      t.mutation(claimReference, claimArgs),
    ]);
    expect([claimedA, claimedB].filter(Boolean)).toHaveLength(1);
    expect(await t.mutation(finishReference, { ...claimArgs, result: { ok: true, content: "One answer", requestedModel: "model/selected", requestId: "provider-id", usage: { total_tokens: 3 } } })).toBeNull();
    expect(await t.mutation(finishReference, { ...claimArgs, result: { ok: true, content: "Late duplicate", requestedModel: "model/selected", requestId: "provider-id", usage: { total_tokens: 3 } } })).toBeNull();
    expect(await t.run(async (ctx) => ctx.db.query("messages").collect())).toHaveLength(2);

    await owner.action(startReference, { ...input, requestId: "request-expiring", draftId: "draft-expiring" });
    const expiring = await t.run(async (ctx) => ctx.db.query("generationRequests").order("desc").first());
    vi.setSystemTime(expiring!.expiresAt);
    await t.mutation(expireReference, { requestId: expiring!._id });
    const state = await owner.query(getRequestReference, { expectedClerkId: subject, requestId: "request-expiring" });
    expect(state).toMatchObject({ status: "unknown", errorCode: "timeout" });
    expect(state).not.toHaveProperty("assistantMessage");
    const retained = await t.run(async (ctx) => ({
      request: await ctx.db.get(expiring!._id), budget: await ctx.db.query("generationBudgets").first(),
      conversation: await ctx.db.get(expiring!.conversationId), messages: await ctx.db.query("messages").collect(),
    }));
    expect(retained.request?.document).toBeUndefined();
    expect(retained.budget?.reservedMicroUsd).toBe(50);
    expect(retained.conversation?.activeGenerationId).toBeUndefined();
    expect(retained.messages.map(message => message.text)).not.toContain("A response could not be generated.");
  });

  it("does not recreate a conversation deleted while generation is queued", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    await owner.action(startReference, input);
    const conversation = await t.run(async (ctx) => ctx.db.query("conversations").first());
    await owner.mutation(deleteConversationReference, { expectedClerkId: subject, conversationId: conversation!._id });
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const result = await t.run(async (ctx) => ({
      conversation: await ctx.db.get(conversation!._id), request: await ctx.db.query("generationRequests").first(),
    }));
    expect(result.conversation).toBeNull();
    expect(result.request).toMatchObject({ status: "failed", errorCode: "provider" });
    expect(result.request?.document).toBeUndefined();
    expect(await owner.query(getRequestReference, { expectedClerkId: subject, requestId: input.requestId })).toMatchObject({ status: "failed" });
  });

  it("streams SSE deltas into running projection and clears transient streamingText on finish", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    const encoder = new TextEncoder();
    const sseBody = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Habari "}}]}\n\n'));
        await Promise.resolve();
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"yako"}}]}\n\n'));
        controller.enqueue(encoder.encode('data: {"choices":[],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({ stream: true });
      return new Response(sseBody, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    await owner.action(startReference, input);
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const finalState = await owner.query(getRequestReference, { expectedClerkId: subject, requestId: input.requestId });
    expect(finalState).toMatchObject({
      status: "succeeded",
      assistantMessage: { text: "Habari yako" },
      usage: { total_tokens: 6 },
    });
    expect(finalState).not.toHaveProperty("streamingText");
    const saved = await t.run(async (ctx) => ctx.db.query("generationRequests").first());
    expect(saved?.streamingAnswer).toBeUndefined();
  });

  it("scrubs partial streamingAnswer when SSE stream breaks mid-response", async () => {
    configured();
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    await seedUser(t);
    const owner = t.withIdentity({ subject });
    const encoder = new TextEncoder();
    const brokenStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Partial..."}}]}\n\n'));
        controller.enqueue(encoder.encode('data: {malformed-json\n\n'));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(brokenStream, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    })));
    await owner.action(startReference, input);
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    const state = await owner.query(getRequestReference, { expectedClerkId: subject, requestId: input.requestId });
    expect(state).toMatchObject({ status: "failed", errorCode: "provider" });
    expect(state).not.toHaveProperty("streamingText");
    expect(state).not.toHaveProperty("assistantMessage");
    const dbState = await t.run(async (ctx) => ({
      request: await ctx.db.query("generationRequests").first(),
      messages: await ctx.db.query("messages").collect(),
    }));
    expect(dbState.messages).toHaveLength(0);
    expect(dbState.request?.streamingAnswer).toBeUndefined();
  });
});
