/* eslint-disable @typescript-eslint/no-explicit-any -- compact in-memory Convex database/auth doubles */
import { describe, expect, it } from "vitest";
import * as chat from "../convex/chat";

type Row = Record<string, any> & { _id: string };
type Table = "users" | "conversations" | "messages";

function harness(actor: Row | null, seed: Partial<Record<Table, Row[]>> = {}) {
  const rows: Record<Table, Row[]> = {
    users: [...(seed.users ?? [])], conversations: [...(seed.conversations ?? [])], messages: [...(seed.messages ?? [])],
  };
  let next = 1;
  const db: any = {
    query(table: Table) {
      let selected = [...rows[table]];
      const api: any = {
        withIndex(_name: string, callback?: (q: any) => any) {
          const filters: [string, unknown][] = [];
          callback?.({ eq: (field: string, value: unknown) => { filters.push([field, value]); return { eq: (f: string, v: unknown) => { filters.push([f, v]); return {}; } }; } });
          selected = selected.filter(row => filters.every(([field, value]) => row[field] === value));
          return api;
        },
        order(direction: "asc" | "desc") { selected.sort((a, b) => { const left = table === "conversations" ? a.lastActive : a._creationTime; const right = table === "conversations" ? b.lastActive : b._creationTime; return direction === "asc" ? left - right : right - left; }); return api; },
        async paginate(opts: { numItems: number; cursor?: string | null }) {
          const offset = opts.cursor ? Number(opts.cursor) : 0;
          const page = selected.slice(offset, offset + opts.numItems);
          const end = offset + page.length;
          return { page, isDone: end >= selected.length, continueCursor: end >= selected.length ? null : String(end) };
        },
        async first() { return selected[0] ?? null; },
        async unique() { return selected[0] ?? null; },
        async take(n: number) { return selected.slice(0, n); },
        async collect() { return selected; },
      };
      return api;
    },
    async get(id: string) { return [...rows.conversations, ...rows.users, ...rows.messages].find(row => row._id === id) ?? null; },
    async insert(table: Table, value: Record<string, unknown>) { const row = { ...value, _id: `${table}_${next++}`, _creationTime: Date.now() }; rows[table].push(row); return row._id; },
    async patch(id: string, value: Record<string, unknown>) { const row = rows.conversations.find(item => item._id === id); if (row) Object.assign(row, value); },
    async delete(id: string) { for (const table of Object.keys(rows) as Table[]) rows[table] = rows[table].filter(row => row._id !== id); },
  };
  const ctx = { db, auth: { getUserIdentity: async () => actor ? { subject: actor.clerkId } : null } };
  return { ctx, rows };
}

const invoke = (definition: any, ctx: any, args: any) => definition._handler(ctx, args);
const account = (id: string, isGuest = false, role = "member"): Row => ({ _id: id, clerkId: `clerk_${id}`, isGuest, role });
const convo = (id: string, userId: string, extras: object = {}): Row => ({ _id: id, title: "Legacy", date: "2020-01-01", messageCount: 1, isPinned: false, lastActive: 1, userId, _creationTime: 1, ...extras });
const msg = (id: string, conversationId: string, extras: object = {}): Row => ({ _id: id, conversationId, sender: "user", text: "legacy", timestamp: 1, _creationTime: 1, ...extras });
const page = { numItems: 10, cursor: null };

 describe("conversation backend security and limits", () => {
  it("rejects anonymous and guest calls on reads and writes", async () => {
    const anonymous = harness(null);
    await expect(invoke(chat.listConversations, anonymous.ctx, { paginationOpts: page })).rejects.toThrow("Authenticated account required");
    await expect(invoke(chat.createConversation, anonymous.ctx, { clientRequestId: "r" })).rejects.toThrow("Authenticated account required");
    await expect(invoke(chat.listMessages, anonymous.ctx, { conversationId: "c", paginationOpts: page })).rejects.toThrow("Authenticated account required");
    await expect(invoke(chat.appendMessages, anonymous.ctx, { conversationId: "c", messages: [] })).rejects.toThrow("Authenticated account required");
    await expect(invoke(chat.updateConversation, anonymous.ctx, { conversationId: "c", title: "x" })).rejects.toThrow("Authenticated account required");
    await expect(invoke(chat.deleteConversation, anonymous.ctx, { conversationId: "c" })).rejects.toThrow("Authenticated account required");
    await expect(invoke(chat.getConversation, anonymous.ctx, { conversationId: "c" })).rejects.toThrow("Authenticated account required");
    const guest = harness(account("g", true), { users: [account("g", true)] });
    await expect(invoke(chat.getConversation, guest.ctx, { conversationId: "c" })).rejects.toThrow("Authenticated account required");
  });

  it("allows owners, hides foreign metadata, and uniformly rejects foreign writes", async () => {
    const owner = account("u"), otherAdmin = account("a", false, "admin");
    const data = { users: [owner, otherAdmin], conversations: [convo("c1", "u"), convo("c2", "a")] };
    const own = harness(owner, data);
    expect(await invoke(chat.getConversation, own.ctx, { conversationId: "c1" })).toMatchObject({ _id: "c1" });
    expect(await invoke(chat.getConversation, own.ctx, { conversationId: "c2" })).toBeNull();
    await expect(invoke(chat.listMessages, own.ctx, { conversationId: "c2", paginationOpts: page })).rejects.toThrow("Conversation unavailable");
    await invoke(chat.updateConversation, own.ctx, { conversationId: "c1", title: "Updated", isPinned: true });
    expect(own.rows.conversations[0]).toMatchObject({ title: "Updated", isPinned: true });
    const admin = harness(otherAdmin, data);
    await expect(invoke(chat.updateConversation, admin.ctx, { conversationId: "c1", title: "stolen" })).rejects.toThrow("Conversation unavailable");
    await expect(invoke(chat.appendMessages, admin.ctx, { conversationId: "c1", messages: [] })).rejects.toThrow("Conversation unavailable");
    await expect(invoke(chat.deleteConversation, admin.ctx, { conversationId: "c1" })).rejects.toThrow("Conversation unavailable");
  });

  it("pages owner records, orders message pages chronologically, and serves legacy optional fields", async () => {
    const user = account("u");
    const data = { users: [user], conversations: [convo("old", "u", { lastActive: 1 }), convo("new", "u", { lastActive: 2, language: "Swahili" })], messages: [msg("m2", "old", { _creationTime: 2 }), msg("m1", "old", { _creationTime: 1 })] };
    const h = harness(user, data);
    expect((await invoke(chat.listConversations, h.ctx, { paginationOpts: page })).page.map((x: Row) => x._id)).toEqual(["new", "old"]);
    expect((await invoke(chat.listMessages, h.ctx, { conversationId: "old", paginationOpts: page })).page.map((x: Row) => x._id)).toEqual(["m1", "m2"]);
    await expect(invoke(chat.listConversations, h.ctx, { paginationOpts: { numItems: 101 } })).rejects.toThrow("Page size");
  });

  it("creates idempotently and appends idempotently while rejecting conflicting IDs and limits", async () => {
    const user = account("u"), h = harness(user, { users: [user] });
    const args = { clientRequestId: "req-1", title: "Hello", languageCode: "sw" };
    const id = await invoke(chat.createConversation, h.ctx, args);
    expect(await invoke(chat.createConversation, h.ctx, args)).toBe(id);
    const batch = { conversationId: id, messages: [{ clientMessageId: "m1", sender: "user", text: "Hi", timestamp: 10 }] };
    expect(await invoke(chat.appendMessages, h.ctx, batch)).toEqual({ inserted: 1 });
    expect(await invoke(chat.appendMessages, h.ctx, batch)).toEqual({ inserted: 0 });
    await expect(invoke(chat.appendMessages, h.ctx, { ...batch, messages: [{ ...batch.messages[0], text: "Changed" }] })).rejects.toThrow("Conflicting duplicate");
    await expect(invoke(chat.appendMessages, h.ctx, { conversationId: id, messages: [{ ...batch.messages[0], text: "x".repeat(10_001) }] })).rejects.toThrow("10,000");
    await expect(invoke(chat.appendMessages, h.ctx, { conversationId: id, messages: Array.from({ length: 51 }, (_, i) => ({ clientMessageId: `m${i}`, sender: "user", text: "x", timestamp: i })) })).rejects.toThrow("at most 50");
    await expect(invoke(chat.appendMessages, h.ctx, { conversationId: id, messages: Array.from({ length: 40 }, (_, i) => ({ clientMessageId: `big${i}`, sender: "user", text: "x".repeat(2_501), timestamp: i })) })).rejects.toThrow("100,000");
    await expect(invoke(chat.createConversation, h.ctx, { clientRequestId: "r2", title: "x".repeat(201) })).rejects.toThrow("title");
    await expect(invoke(chat.createConversation, h.ctx, { clientRequestId: "x".repeat(129) })).rejects.toThrow("client request id");
    expect(h.rows.conversations[0].messageCount).toBe(1);
  });

  it("deletes only the exact owned conversation and refuses legacy oversized deletion", async () => {
    const user = account("u"), data = { users: [user], conversations: [convo("c", "u"), convo("foreign", "elsewhere")], messages: [msg("m", "c"), msg("fm", "foreign")] };
    const h = harness(user, data);
    await invoke(chat.deleteConversation, h.ctx, { conversationId: "c" });
    expect(h.rows.conversations.map(x => x._id)).toEqual(["foreign"]);
    expect(h.rows.messages.map(x => x._id)).toEqual(["fm"]);
    const huge = harness(user, { users: [user], conversations: [convo("huge", "u")], messages: Array.from({ length: 501 }, (_, i) => msg(`m${i}`, "huge")) });
    await expect(invoke(chat.deleteConversation, huge.ctx, { conversationId: "huge" })).rejects.toThrow("legacy conversation");
    expect(huge.rows.conversations).toHaveLength(1);
    expect(huge.rows.messages).toHaveLength(501);
  });

  const operations = [
    { name: "listConversations", args: { paginationOpts: page } },
    { name: "getConversation", args: { conversationId: "c" } },
    { name: "listMessages", args: { conversationId: "c", paginationOpts: page } },
    { name: "createConversation", args: { clientRequestId: "request" } },
    { name: "appendMessages", args: { conversationId: "c", messages: [] } },
    { name: "updateConversation", args: { conversationId: "c", title: "updated" } },
    { name: "deleteConversation", args: { conversationId: "c" } },
  ] as const;

  describe.each(operations)("$name account boundary", ({ name, args }) => {
    it("rejects cached or queued work bound to a different sign-in", async () => {
      const user = account("u"), h = harness(user, {
        users: [user], conversations: [convo("c", "u")], messages: [msg("m", "c")],
      });
      const before = structuredClone(h.rows);
      await expect(invoke(chat[name], h.ctx, { ...args, expectedClerkId: "clerk_other" })).rejects.toThrow("Account changed");
      expect(h.rows).toEqual(before);
    });

    it.each(["anonymous", "unresolved", "guest"])("rejects %s without changing records", async (kind) => {
      const user = account("u", kind === "guest");
      const h = harness(kind === "anonymous" ? null : user, {
        users: kind === "unresolved" ? [] : [user],
        conversations: [convo("c", "u")], messages: [msg("m", "c")],
      });
      const before = structuredClone(h.rows);
      await expect(invoke(chat[name], h.ctx, args)).rejects.toThrow("Authenticated account required");
      expect(h.rows).toEqual(before);
    });
  });

  it("does not reuse another account's idempotency key or include its records in pages", async () => {
    const owner = account("u"), admin = account("a", false, "admin");
    const h = harness(admin, {
      users: [owner, admin],
      conversations: [convo("owner_conversation", "u", { clientRequestId: "shared-key" })],
    });
    const id = await invoke(chat.createConversation, h.ctx, { clientRequestId: "shared-key" });
    expect(id).not.toBe("owner_conversation");
    const result = await invoke(chat.listConversations, h.ctx, { paginationOpts: page });
    expect(result.page.map((row: Row) => row._id)).toEqual([id]);
  });

  it("accepts the matching account binding without persisting it as conversation metadata", async () => {
    const user = account("u"), h = harness(user, { users: [user] });
    const id = await invoke(chat.createConversation, h.ctx, { clientRequestId: "bound", expectedClerkId: user.clerkId });
    await invoke(chat.updateConversation, h.ctx, { conversationId: id, expectedClerkId: user.clerkId, title: "changed" });
    const result = await invoke(chat.getConversation, h.ctx, { conversationId: id, expectedClerkId: user.clerkId });
    expect(result.title).toBe("changed");
    expect(result.userId).toBe("u");
    expect(result).not.toHaveProperty("expectedClerkId");
  });

  it("returns successive conversation and message pages without leaking another account", async () => {
    const user = account("u");
    const h = harness(user, {
      users: [user], conversations: [convo("old", "u"), convo("new", "u", { lastActive: 2 }), convo("foreign", "a")],
      messages: [msg("m1", "old"), msg("m2", "old", { _creationTime: 2 }), msg("fm", "foreign")],
    });
    const first = await invoke(chat.listConversations, h.ctx, { paginationOpts: { numItems: 1, cursor: null } });
    const second = await invoke(chat.listConversations, h.ctx, { paginationOpts: { numItems: 1, cursor: first.continueCursor } });
    expect([...first.page, ...second.page].map((row: Row) => row._id)).toEqual(["new", "old"]);
    const messages = await invoke(chat.listMessages, h.ctx, { conversationId: "old", paginationOpts: { numItems: 1, cursor: null } });
    const more = await invoke(chat.listMessages, h.ctx, { conversationId: "old", paginationOpts: { numItems: 1, cursor: messages.continueCursor } });
    expect([...messages.page, ...more.page].map((row: Row) => row._id)).toEqual(["m1", "m2"]);
  });

  it.each([0, -1, 1.5, 101, NaN, Infinity])("rejects invalid page size %s on both list endpoints", async (numItems) => {
    const user = account("u"), h = harness(user, { users: [user], conversations: [convo("c", "u")] });
    await expect(invoke(chat.listConversations, h.ctx, { paginationOpts: { numItems, cursor: null } })).rejects.toThrow("Page size");
    await expect(invoke(chat.listMessages, h.ctx, { conversationId: "c", paginationOpts: { numItems, cursor: null } })).rejects.toThrow("Page size");
  });

  it("rejects conflicting duplicate IDs before inserting any part of a batch", async () => {
    const user = account("u"), h = harness(user, { users: [user], conversations: [convo("c", "u")] });
    const message = { clientMessageId: "same", sender: "user", text: "first", timestamp: 1 };
    await expect(invoke(chat.appendMessages, h.ctx, { conversationId: "c", messages: [message, { ...message, text: "conflict" }] })).rejects.toThrow("Conflicting duplicate");
    expect(h.rows.messages).toEqual([]);
    expect(await invoke(chat.appendMessages, h.ctx, { conversationId: "c", messages: [message, message] })).toEqual({ inserted: 1 });
    expect(h.rows.messages).toHaveLength(1);
    expect(h.rows.conversations[0].messageCount).toBe(1);
  });

  it("allows an identical retry at the message limit but rejects a new record", async () => {
    const user = account("u");
    const messages = Array.from({ length: 500 }, (_, index) => msg(`m${index}`, "c", { clientMessageId: `client${index}` }));
    const h = harness(user, { users: [user], conversations: [convo("c", "u", { messageCount: 500 })], messages });
    const existing = { clientMessageId: "client0", sender: "user", text: "legacy", timestamp: 1 };
    expect(await invoke(chat.appendMessages, h.ctx, { conversationId: "c", messages: [existing] })).toEqual({ inserted: 0 });
    await expect(invoke(chat.appendMessages, h.ctx, { conversationId: "c", messages: [{ ...existing, clientMessageId: "new" }] })).rejects.toThrow("message limit reached");
    expect(h.rows.messages).toHaveLength(500);
  });

  it("limits public transcript roles to user and ai in the actual Convex validator", () => {
    const schema = JSON.parse((chat.appendMessages as unknown as { exportArgs: () => string }).exportArgs());
    expect(schema.value.messages.fieldType.value.value.sender.fieldType).toEqual({
      type: "union", value: [{ type: "literal", value: "user" }, { type: "literal", value: "ai" }],
    });
  });
});

