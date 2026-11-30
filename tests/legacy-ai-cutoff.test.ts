import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { transcribeAudio, transcribeAudioInternal } from '../convex/asr';
import { sendMessage as sendChatMessage } from '../convex/chat';
import { processSmsSearch } from '../convex/sms';
import { search, searchInternal, sendMessage as sendSunflowerMessage } from '../convex/sunflower';
import { translateText } from '../convex/translate';
import { synthesizeSpeech } from '../convex/tts';
import { isCapabilityEnabled } from '../convex/lib/capabilities';

type Ctx = {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
  runMutation: ReturnType<typeof vi.fn>;
  runAction: ReturnType<typeof vi.fn>;
};
type ActionLike = { _handler: (ctx: Ctx, args: Record<string, unknown>) => Promise<unknown> };
const handler = (action: unknown) => (action as ActionLike)._handler;

function context(authenticated = true): Ctx {
  return {
    auth: {
      getUserIdentity: vi.fn(async () => (authenticated ? { subject: 'legacy-user' } : null)),
    },
    runMutation: vi.fn(async () => ({ allowed: true, message: null })),
    runAction: vi.fn(async () => ({ answer: 'downstream answer', followUps: [] })),
  };
}

beforeEach(() => {
  vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'true');
  vi.stubEnv('SAMIATI_ENABLE_LEGACY_AI', 'true');
  vi.stubEnv('SAMIATI_ENABLE_VOICE', 'true');
  vi.stubEnv('SAMIATI_ENABLE_SMS', 'true');
  vi.stubEnv('SMS_WEBHOOK_SECRET', 'sms-test-secret');
  vi.stubEnv('HUGGINGFACE_API_KEY', 'test-provider-credential');
  vi.stubEnv('SAMIATI_AI_ALLOWED_CLERK_IDS', 'legacy-user');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('legacy AI cutoff', () => {
  it('defaults legacyAi off and only enables exact true in legacy-only mode', () => {
    vi.stubEnv('SAMIATI_ENABLE_TEXT_AI', 'false');
    for (const value of [undefined, '', 'TRUE', '1', ' true', 'true ', 'false']) {
      if (value === undefined) delete process.env.SAMIATI_ENABLE_LEGACY_AI;
      else process.env.SAMIATI_ENABLE_LEGACY_AI = value;
      expect(isCapabilityEnabled('legacyAi')).toBe(false);
    }
    process.env.SAMIATI_ENABLE_LEGACY_AI = 'true';
    expect(isCapabilityEnabled('legacyAi')).toBe(true);
    process.env.SAMIATI_ENABLE_TEXT_AI = 'true';
    expect(isCapabilityEnabled('legacyAi')).toBe(false);
  });

  it('rejects old text, translation, voice, ASR, SMS and internal search before quota/provider calls in managed mode', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('unexpected', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const cases: Array<[unknown, Record<string, unknown>, boolean]> = [
      [sendChatMessage, { messages: [{ role: 'user', content: 'hi' }] }, true],
      [sendSunflowerMessage, { userMessage: 'hi', conversationHistory: [] }, true],
      [search, { query: 'hi', language: 'English' }, true],
      [translateText, { text: 'hi', targetLanguage: 'sw' }, true],
      [transcribeAudio, { audioBase64: 'YQ==' }, true],
      [transcribeAudioInternal, { audioBase64: 'YQ==' }, false],
      [
        processSmsSearch,
        { secret: 'sms-test-secret', phoneNumber: '+254700000000', query: 'hi' },
        false,
      ],
      [searchInternal, { query: 'hi', language: 'English' }, false],
      [synthesizeSpeech, { text: 'hi' }, true],
    ];
    for (const [action, args, authenticated] of cases) {
      const ctx = context(authenticated);
      await expect(handler(action)(ctx, args)).rejects.toThrow('Feature unavailable: legacyAi');
      expect(ctx.runMutation).not.toHaveBeenCalled();
      expect(ctx.runAction).not.toHaveBeenCalled();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps authentication and separate voice/SMS feature guards ahead of legacy dispatch', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const unauthenticated = context(false);
    await expect(
      handler(sendChatMessage)(unauthenticated, { messages: [{ role: 'user', content: 'hi' }] })
    ).rejects.toThrow('Unauthorized');
    await expect(
      handler(translateText)(unauthenticated, { text: 'hi', targetLanguage: 'sw' })
    ).rejects.toThrow('Unauthorized');
    expect(unauthenticated.runMutation).not.toHaveBeenCalled();
    process.env.SAMIATI_ENABLE_VOICE = 'false';
    await expect(handler(transcribeAudio)(context(), { audioBase64: 'YQ==' })).rejects.toThrow(
      'Feature unavailable: voice'
    );
    process.env.SAMIATI_ENABLE_SMS = 'false';
    await expect(
      handler(processSmsSearch)(context(), {
        secret: 'sms-test-secret',
        phoneNumber: '+254700000000',
        query: 'hi',
      })
    ).rejects.toThrow('Feature unavailable: sms');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
