import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RegisteredAction } from 'convex/server';
import type { ActionCtx } from '../convex/_generated/server';
import type { Id } from '../convex/_generated/dataModel';
import { isCapabilityEnabled } from '../convex/lib/capabilities';
import { transcribeAudio, transcribeAudioInternal } from '../convex/asr';
import { synthesizeSpeech } from '../convex/tts';
import { processSmsSearch } from '../convex/sms';
import { initializePayment, initializeTransaction } from '../convex/payments/paystack';

type HandlerArgs = Record<string, unknown>;
function getHandler<Args extends HandlerArgs, Result>(
  registered: RegisteredAction<'public' | 'internal', Args, Result>
) {
  return (registered as unknown as { _handler: (ctx: ActionCtx, args: Args) => Result })._handler;
}

const ENV_KEYS = [
  'SAMIATI_ENABLE_VOICE',
  'SAMIATI_ENABLE_TEXT_AI',
  'SAMIATI_ENABLE_LEGACY_AI',
  'SAMIATI_ENABLE_SMS',
  'SAMIATI_ENABLE_BILLING',
  'SAMIATI_ENABLE_CHANGA_WORKER',
  'SAMIATI_ENABLE_DISCOVER_WORKERS',
] as const;
const savedEnv = new Map<string, string | undefined>();

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv.set(key, process.env[key]);
    delete process.env[key];
  }
});
afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function actionContext(authenticated = true) {
  const ctx = {
    auth: {
      getUserIdentity: vi.fn(async () => (authenticated ? { subject: 'clerk-user' } : null)),
    },
    runMutation: vi.fn(async () => ({ allowed: true })),
    runQuery: vi.fn(async () => ({ userId: 'user-id', plan: 'learner' })),
    runAction: vi.fn(async () => ({
      authorizationUrl: 'https://paystack.test',
      reference: 'ref',
      accessCode: 'access',
    })),
  };
  return ctx as unknown as ActionCtx & typeof ctx;
}

describe('server capability flags', () => {
  it('enables only for the exact string true', () => {
    const flags = [
      ['voice', 'SAMIATI_ENABLE_VOICE'],
      ['sms', 'SAMIATI_ENABLE_SMS'],
      ['billing', 'SAMIATI_ENABLE_BILLING'],
      ['changaWorker', 'SAMIATI_ENABLE_CHANGA_WORKER'],
      ['discoverWorkers', 'SAMIATI_ENABLE_DISCOVER_WORKERS'],
    ] as const;
    for (const [capability, envKey] of flags) {
      for (const value of [undefined, '', 'TRUE', 'True', '1', ' true', 'true ', 'false']) {
        if (value === undefined) delete process.env[envKey];
        else process.env[envKey] = value;
        expect(isCapabilityEnabled(capability)).toBe(false);
      }
      process.env[envKey] = 'true';
      expect(isCapabilityEnabled(capability)).toBe(true);
    }
  });

  it('keeps feature flags independent', () => {
    process.env.SAMIATI_ENABLE_VOICE = 'true';
    process.env.SAMIATI_ENABLE_LEGACY_AI = 'true';
    expect(isCapabilityEnabled('voice')).toBe(true);
    for (const feature of ['sms', 'billing', 'changaWorker', 'discoverWorkers'] as const) {
      expect(isCapabilityEnabled(feature)).toBe(false);
    }
  });
});

describe('disabled public provider actions', () => {
  it('denies ASR before quota or provider work, including the internal worker action', async () => {
    const ctx = actionContext();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(getHandler(transcribeAudio)(ctx, { audioBase64: 'YQ==' })).rejects.toThrow(
      'Feature unavailable'
    );
    await expect(getHandler(transcribeAudioInternal)(ctx, { audioBase64: 'YQ==' })).rejects.toThrow(
      'Feature unavailable'
    );
    expect(ctx.runMutation).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('denies TTS before quota or provider work', async () => {
    const ctx = actionContext();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(getHandler(synthesizeSpeech)(ctx, { text: 'hello' })).rejects.toThrow(
      'Feature unavailable'
    );
    expect(ctx.runMutation).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('denies SMS before secret checks, quota, or downstream calls', async () => {
    const ctx = actionContext();
    await expect(
      getHandler(processSmsSearch)(ctx, {
        secret: 'anything',
        phoneNumber: '+254700000000',
        query: 'hello',
      })
    ).rejects.toThrow('Feature unavailable');
    expect(ctx.runMutation).not.toHaveBeenCalled();
    expect(ctx.runAction).not.toHaveBeenCalled();
  });

  it('denies checkout before ownership lookup or Paystack fetch', async () => {
    const ctx = actionContext();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const args = {
      subscriptionId: 'subscription-id' as Id<'subscriptions'>,
      email: 'user@example.test',
      currency: 'KES',
    };
    await expect(getHandler(initializePayment)(ctx, args)).rejects.toThrow('Feature unavailable');
    await expect(
      getHandler(initializeTransaction)(ctx, {
        ...args,
        userId: 'user-id' as Id<'users'>,
        amountCents: 500,
      })
    ).rejects.toThrow('Feature unavailable');
    expect(ctx.runQuery).not.toHaveBeenCalled();
    expect(ctx.runAction).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('enabled provider actions retain authorization', () => {
  it('requires an authenticated caller for enabled voice actions before quota', async () => {
    process.env.SAMIATI_ENABLE_VOICE = 'true';
    process.env.SAMIATI_ENABLE_LEGACY_AI = 'true';
    const ctx = actionContext(false);
    await expect(getHandler(transcribeAudio)(ctx, { audioBase64: 'YQ==' })).rejects.toThrow(
      'Unauthorized'
    );
    await expect(getHandler(synthesizeSpeech)(ctx, { text: 'hello' })).rejects.toThrow(
      'Unauthorized'
    );
    expect(ctx.runMutation).not.toHaveBeenCalled();
  });

  it('requires the configured SMS secret when enabled', async () => {
    process.env.SAMIATI_ENABLE_SMS = 'true';
    vi.stubEnv('SMS_WEBHOOK_SECRET', 'test-secret');
    const ctx = actionContext();
    await expect(
      getHandler(processSmsSearch)(ctx, {
        secret: 'wrong',
        phoneNumber: '+254700000000',
        query: 'hello',
      })
    ).rejects.toThrow('Unauthorized');
    expect(ctx.runMutation).not.toHaveBeenCalled();
  });

  it('requires authentication for enabled checkout', async () => {
    process.env.SAMIATI_ENABLE_BILLING = 'true';
    const ctx = actionContext(false);
    await expect(
      getHandler(initializePayment)(ctx, {
        subscriptionId: 'subscription-id' as Id<'subscriptions'>,
        email: 'user@example.test',
        currency: 'KES',
      })
    ).rejects.toThrow('Unauthorized');
    expect(ctx.runQuery).not.toHaveBeenCalled();
    expect(ctx.runAction).not.toHaveBeenCalled();
  });
});
