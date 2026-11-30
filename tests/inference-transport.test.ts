import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CHAT_MODEL,
  TEXT_INFERENCE_ENDPOINT,
  TEXT_INFERENCE_DEADLINE_MS,
  inferText,
} from '../convex/lib/textInference';

const fakeToken = 'test-only-secret-token';
const messages = [{ role: 'user' as const, content: 'hello' }];

function response(body: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...Object.fromEntries(new Headers(headers)) },
  });
}

beforeEach(() => {
  vi.stubEnv('HUGGINGFACE_API_KEY', fakeToken);
  vi.stubEnv('SAMIATI_CHAT_MODEL', '');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('text inference transport', () => {
  it('uses the official chat completion endpoint and preserves the full server model ID', async () => {
    process.env.SAMIATI_CHAT_MODEL = 'owner/model:provider-x';
    const fetchMock = vi.fn<typeof fetch>(async () =>
      response(
        {
          choices: [{ message: { content: '  hello back  ' } }],
          usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 },
        },
        200,
        { 'x-request-id': 'req-123' }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await inferText(messages, { maxTokens: 12, temperature: 0.4 });

    expect(result).toEqual({
      ok: true,
      content: 'hello back',
      requestId: 'req-123',
      model: 'owner/model:provider-x',
      provider: 'huggingface',
      usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [destination, init] = fetchMock.mock.calls[0];
    expect(destination).toBe(TEXT_INFERENCE_ENDPOINT);
    expect(init?.redirect).toBe('error');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${fakeToken}`,
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      model: 'owner/model:provider-x',
      messages,
      max_tokens: 12,
      temperature: 0.4,
    });
  });

  it('uses the existing full default model and never requires provider metadata', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      response({ choices: [{ message: { content: 'ok' } }] })
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await inferText(messages);
    expect(result.ok && result.model).toBe(DEFAULT_CHAT_MODEL);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).model).toBe(
      'BlakHasan/Sunflower-Gemma4-E2B'
    );
  });

  it('rejects invalid server models and missing configuration before fetch', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    process.env.SAMIATI_CHAT_MODEL = 'https://attacker.invalid/model';
    await expect(inferText(messages)).resolves.toMatchObject({
      ok: false,
      code: 'invalid_request',
    });
    delete process.env.HUGGINGFACE_API_KEY;
    process.env.SAMIATI_CHAT_MODEL = '';
    await expect(inferText(messages)).resolves.toMatchObject({ ok: false, code: 'missing_config' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['empty', [{ role: 'user', content: '   ' }]],
    ['invalid role', [{ role: 'tool', content: 'hi' }]],
    ['oversized message', [{ role: 'user', content: 'x'.repeat(20_001) }]],
    ['too many messages', Array.from({ length: 51 }, () => ({ role: 'user', content: 'x' }))],
    [
      'too much total text',
      Array.from({ length: 6 }, () => ({ role: 'user', content: 'x'.repeat(9_000) })),
    ],
  ])('rejects %s before fetch', async (_label, invalidMessages) => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    await expect(inferText(invalidMessages as typeof messages)).resolves.toMatchObject({
      ok: false,
      code: 'invalid_request',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ maxTokens: 0 }],
    [{ maxTokens: 4097 }],
    [{ maxTokens: 1.5 }],
    [{ temperature: Number.NaN }],
    [{ temperature: 2.1 }],
    [{ temperature: -0.1 }],
  ])('rejects invalid generation option %j', async (options) => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    await expect(inferText(messages, options)).resolves.toMatchObject({
      ok: false,
      code: 'invalid_request',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'authentication'],
    [403, 'authentication'],
    [429, 'rate_limited'],
    [503, 'upstream'],
    [400, 'malformed_response'],
  ] as const)('classifies status %s without exposing provider bodies', async (status, code) => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response('secret upstream body with token', { status })
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await inferText(messages);
    expect(result).toMatchObject({ ok: false, code });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a redirect response and sets redirect:error', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response('', {
          status: 302,
          headers: { location: 'https://attacker.invalid/collect' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(inferText(messages)).resolves.toMatchObject({
      ok: false,
      code: 'redirect',
      retryable: false,
    });
    expect(fetchMock.mock.calls[0][1]?.redirect).toBe('error');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('classifies a rejected fetch as a safe network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new Error('secret token and endpoint');
      })
    );
    const result = await inferText(messages);
    expect(result).toMatchObject({ ok: false, code: 'network', retryable: true });
    expect(JSON.stringify(result)).not.toMatch(/secret|endpoint|token/);
  });

  it.each([
    null,
    [],
    { choices: [] },
    { choices: [{ message: {} }] },
    { choices: [{ message: { content: ' ' } }] },
    { choices: [{ message: { content: 'x'.repeat(64_001) } }] },
  ])('rejects malformed or empty response payload %j', async (payload) => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => response(payload))
    );
    await expect(inferText(messages)).resolves.toMatchObject({
      ok: false,
      code: 'malformed_response',
    });
  });

  it('drops invalid usage instead of fabricating or trusting cost data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () =>
        response({
          choices: [{ message: { content: 'ok' } }],
          usage: { prompt_tokens: 1, completion_tokens: -1, total_tokens: 2, billed_cost: 99 },
        })
      )
    );
    await expect(inferText(messages)).resolves.toMatchObject({ ok: true, usage: null });
  });

  it('bounds response body size', async () => {
    const oversized = JSON.stringify({
      choices: [{ message: { content: 'x'.repeat(513 * 1024) } }],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response(oversized))
    );
    await expect(inferText(messages)).resolves.toMatchObject({
      ok: false,
      code: 'malformed_response',
    });
  });

  it('times out a nonresponsive fetch within the overall deadline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => new Promise(() => undefined))
    );
    const pending = inferText(messages);
    await vi.advanceTimersByTimeAsync(TEXT_INFERENCE_DEADLINE_MS);
    await expect(pending).resolves.toMatchObject({ ok: false, code: 'timeout', retryable: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('times out while reading a stalled response body', async () => {
    vi.useFakeTimers();
    const stalledBody = new ReadableStream<Uint8Array>({
      pull: () => new Promise(() => undefined),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response(stalledBody))
    );
    const pending = inferText(messages);
    await vi.advanceTimersByTimeAsync(TEXT_INFERENCE_DEADLINE_MS);
    await expect(pending).resolves.toMatchObject({ ok: false, code: 'timeout' });
    expect(vi.getTimerCount()).toBe(0);
  });
});
