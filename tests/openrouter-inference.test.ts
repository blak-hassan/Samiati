import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inferText, isTextInferenceConfigured, OPENROUTER_INFERENCE_ENDPOINT } from '../convex/lib/textInference';

const messages = [{ role: 'user' as const, content: 'Explain this story' }];
beforeEach(() => {
  vi.stubEnv('SAMIATI_TEXT_PROVIDER', 'openrouter');
  vi.stubEnv('OPENROUTER_API_KEY', 'private-router-key');
  vi.stubEnv('SAMIATI_OPENROUTER_MODEL', '');
  vi.stubEnv('SAMIATI_CHAT_MODEL', 'owner/hf-model');
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('OpenRouter free inference', () => {
  it.each(['', 'google/gemma-4-26b-a4b-it:free'])('dispatches free model %s with the isolated credential', async model => {
    vi.stubEnv('SAMIATI_OPENROUTER_MODEL', model);
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      choices: [{ message: { content: 'Answer' } }],
      usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
    })));
    vi.stubGlobal('fetch', fetchMock);
    expect(isTextInferenceConfigured()).toBe(true);
    expect(await inferText(messages, { maxTokens: 100, temperature: 0.4 })).toMatchObject({
      ok: true, provider: 'openrouter', model: model || 'openrouter/free', content: 'Answer',
      usage: { total_tokens: 7 },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(OPENROUTER_INFERENCE_ENDPOINT);
    expect(init?.redirect).toBe('error');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer private-router-key' });
    expect(JSON.parse(String(init?.body))).toEqual({
      model: model || 'openrouter/free', messages, max_tokens: 100, temperature: 0.4,
    });
  });

  it.each(['openrouter/auto', 'openai/gpt-4.1-mini', 'https://attacker.invalid', 'owner/model:free?paid=true'])('refuses paid or invalid route %s', async model => {
    vi.stubEnv('SAMIATI_OPENROUTER_MODEL', model);
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(isTextInferenceConfigured()).toBe(false);
    expect(await inferText(messages)).toMatchObject({ ok: false, code: 'invalid_request' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires the OpenRouter key without falling back to other credentials', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubEnv('OPENAI_API_KEY', 'unused-openai-key');
    vi.stubEnv('HUGGINGFACE_API_KEY', 'unused-hf-key');
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(isTextInferenceConfigured()).toBe(false);
    expect(await inferText(messages)).toMatchObject({ ok: false, code: 'missing_config' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a safe rate limit error without retries or paid fallback', async () => {
    const fetchMock = vi.fn(async () => new Response('private-router-key upstream detail', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await inferText(messages);
    expect(result).toMatchObject({ ok: false, code: 'rate_limited' });
    expect(JSON.stringify(result)).not.toContain('private-router-key');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
