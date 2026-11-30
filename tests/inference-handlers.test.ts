import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendMessage as sendChatMessage } from '../convex/chat';
import { search, searchInternal, sendMessage as sendSunflowerMessage } from '../convex/sunflower';

const secretToken = 'handler-test-secret';
const defaultModel = 'BlakHasan/Sunflower-Gemma4-E2B';
type ActionContext = {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
  runMutation: (
    reference: unknown,
    args: unknown
  ) => Promise<{ allowed: boolean; message?: string | null }>;
};
type HandlerArgs = Record<string, unknown>;
type RegisteredAction = { _handler: (ctx: ActionContext, args: HandlerArgs) => Promise<unknown> };
const handler = (action: unknown) => (action as RegisteredAction)._handler;

function context(authenticated = true, allowed = true): ActionContext {
  return {
    auth: { getUserIdentity: vi.fn(async () => (authenticated ? { subject: 'test-user' } : null)) },
    runMutation: vi.fn(async () => ({ allowed, message: allowed ? null : 'quota denied' })),
  };
}

function okResponse(content = 'A safe answer') {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubEnv('HUGGINGFACE_API_KEY', secretToken);
  vi.stubEnv('SAMIATI_CHAT_MODEL', '');
  vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'false');
  vi.stubEnv('SAMIATI_ENABLE_LEGACY_AI', 'true');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('legacy inference handler compatibility', () => {
  it('accepts the existing maximum question and document together', async () => {
    const fetchMock = vi.fn(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const result = await handler(search)(context(), {
      query: 'q'.repeat(5000),
      document: 'd'.repeat(8000),
      language: 'English',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ answer: 'A safe answer' });
  });
  it('keeps unauthenticated chat and search from consuming quota or calling the provider', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    for (const [action, args] of [
      [sendChatMessage, { messages: [{ role: 'user', content: 'hi' }] }],
      [sendSunflowerMessage, { userMessage: 'hi', conversationHistory: [] }],
      [search, { query: 'hi', language: 'English' }],
    ] as const) {
      const ctx = context(false);
      await expect(handler(action)(ctx, args)).rejects.toThrow('Unauthorized');
      expect(ctx.runMutation).not.toHaveBeenCalled();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps quota rejection ahead of provider calls', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const ctx = context(true, false);
    await expect(
      handler(sendChatMessage)(ctx, { messages: [{ role: 'user', content: 'hi' }] })
    ).rejects.toThrow('quota denied');
    expect(ctx.runMutation).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('preserves sendMessage string output and the chat completion body contract', async () => {
    process.env.SAMIATI_CHAT_MODEL = 'org/model:provider';
    const fetchMock = vi.fn<typeof fetch>(async () => okResponse('Hello there'));
    vi.stubGlobal('fetch', fetchMock);
    const result = await handler(sendChatMessage)(context(), {
      messages: [{ role: 'user', content: 'hi' }],
      targetLanguage: 'Swahili',
    });
    expect(result).toBe('Hello there');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://router.huggingface.co/v1/chat/completions');
    expect(init?.redirect).toBe('error');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: 'org/model:provider',
      messages: [
        { role: 'system', content: expect.stringContaining('Swahili') },
        { role: 'user', content: 'hi' },
      ],
      max_tokens: 350,
      temperature: 0.7,
    });
  });

  it('retains sunflower string output and the search result shape', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(okResponse('Friendly reply'))
      .mockResolvedValueOnce(okResponse('Answer [1]\nSOURCES: 1\nFOLLOWUPS: More?||Compare?'));
    vi.stubGlobal('fetch', fetchMock);
    const chatResult = await handler(sendSunflowerMessage)(context(), {
      userMessage: 'hi',
      conversationHistory: [],
    });
    expect(chatResult).toBe('Friendly reply');
    const searchResult = await handler(search)(context(), {
      query: 'question',
      language: 'English',
      links: [{ title: 'Source', url: 'https://example.test' }],
    });
    expect(searchResult).toEqual({
      answer: 'Answer [1]',
      sources: [{ title: 'Source', url: 'https://example.test' }],
      followUps: ['More?', 'Compare?'],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).model).toBe(defaultModel);
  });

  it('uses the same transport for internal search', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => okResponse('Internal answer'));
    vi.stubGlobal('fetch', fetchMock);
    const result = await handler(searchInternal)(context(false), {
      query: 'question',
      language: 'English',
    });
    expect(result).toEqual({ answer: 'Internal answer', sources: [], followUps: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://router.huggingface.co/v1/chat/completions');
  });

  it('returns safe ERROR-prefixed outputs on provider failures without logging upstream details', async () => {
    const errorSpy = vi.spyOn(console, 'error');
    const logSpy = vi.spyOn(console, 'log');
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(
        async () => new Response('secret provider message and token', { status: 503 })
      )
    );
    const chat = await handler(sendChatMessage)(context(), {
      messages: [{ role: 'user', content: 'hi' }],
    });
    const sunflower = await handler(sendSunflowerMessage)(context(), {
      userMessage: 'hi',
      conversationHistory: [],
    });
    const searchResult = (await handler(search)(context(), {
      query: 'hi',
      language: 'English',
    })) as { answer: string; sources: unknown[]; followUps: unknown[] };
    const serialized = JSON.stringify([chat, sunflower, searchResult]);
    expect(chat).toMatch(/^ERROR:/);
    expect(sunflower).toMatch(/^ERROR:/);
    expect(searchResult).toEqual({
      answer: expect.stringMatching(/^ERROR:/),
      sources: [],
      followUps: [],
    });
    expect(serialized).not.toMatch(/secret|provider message|token/);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('does not turn malformed success payloads into apparent answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(
        async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })
      )
    );
    const chat = await handler(sendChatMessage)(context(), {
      messages: [{ role: 'user', content: 'hi' }],
    });
    const searchResult = (await handler(searchInternal)(context(), {
      query: 'hi',
      language: 'English',
    })) as { answer: string; sources: unknown[]; followUps: unknown[] };
    expect(chat).toMatch(/^ERROR:/);
    expect(chat).not.toBe('N/A');
    expect(searchResult).toEqual({
      answer: expect.stringMatching(/^ERROR:/),
      sources: [],
      followUps: [],
    });
  });

  it('keeps existing handler-side size validation and avoids provider work', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const chat = await handler(sendChatMessage)(context(), {
      messages: [{ role: 'user', content: 'x'.repeat(5001) }],
    });
    const sunflower = await handler(sendSunflowerMessage)(context(), {
      userMessage: 'x'.repeat(10001),
      conversationHistory: [],
    });
    expect(chat).toMatch(/^ERROR: Message too long/);
    expect(sunflower).toMatch(/^ERROR: Message too long/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
