import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inferText, isTextInferenceConfigured, OPENAI_INFERENCE_ENDPOINT } from '../convex/lib/textInference';

beforeEach(() => {
  vi.stubEnv('SAMIATI_TEXT_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'private-test-key');
  vi.stubEnv('SAMIATI_OPENAI_MODEL', '');
  vi.stubEnv('SAMIATI_CHAT_MODEL', 'owner/existing-hf-model');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const messages = [{ role: 'user' as const, content: 'Explain this story in Kiswahili' }];

describe('OpenAI server transport', () => {
  it('uses only the OpenAI credential and endpoint with bounded output and storage disabled', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: ' Jibu ' } }],
      usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
    }), { headers: { 'x-request-id': 'req-openai' } }));
    vi.stubGlobal('fetch', fetchMock);
    expect(isTextInferenceConfigured()).toBe(true);
    expect(await inferText(messages, { maxTokens: 100, temperature: 0.4 })).toMatchObject({
      ok: true, content: 'Jibu', provider: 'openai', model: 'gpt-4.1-mini', requestId: 'req-openai',
      usage: { total_tokens: 7 },
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(OPENAI_INFERENCE_ENDPOINT);
    expect(init.redirect).toBe('error');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer private-test-key' });
    expect(JSON.parse(String(init.body))).toEqual({
      model: 'gpt-4.1-mini', messages, max_completion_tokens: 100, temperature: 0.4, store: false,
    });
  });

  it.each(['gpt-5', 'https://attacker.invalid', 'owner/model'])('rejects unsupported model %s before dispatch', async model => {
    vi.stubEnv('SAMIATI_OPENAI_MODEL', model);
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(isTextInferenceConfigured()).toBe(false);
    expect(await inferText(messages)).toMatchObject({ ok: false, code: 'invalid_request' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not fall back to Hugging Face when OpenAI configuration is missing', async () => {
    vi.stubEnv('OPENAI_API_KEY', ''); vi.stubEnv('HUGGINGFACE_API_KEY', 'other-secret');
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(isTextInferenceConfigured()).toBe(false);
    expect(await inferText(messages)).toMatchObject({ ok: false, code: 'missing_config' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([401, 429, 500])('keeps upstream error bodies private for status %s', async status => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('private-test-key upstream detail', { status })));
    const result = await inferText(messages);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain('private-test-key');
  });

  it('fails closed on an unknown provider', async () => {
    vi.stubEnv('SAMIATI_TEXT_PROVIDER', 'other');
    expect(isTextInferenceConfigured()).toBe(false);
    expect(await inferText(messages)).toMatchObject({ ok: false, code: 'missing_config' });
  });
});
