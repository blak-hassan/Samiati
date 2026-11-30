import { describe, expect, it } from 'vitest';
import {
  CHAT_HANDOFF_STORAGE_KEY,
  CHAT_HANDOFF_TTL_MS,
  consumeChatHandoff,
  createChatHandoff,
  validateChatHandoffReturnUrl,
  type ChatHandoffStorage,
} from '../src/lib/chatHandoff';

const TOKEN = 'b12a1f07-1f8a-4da0-a001-000000000001';
const NOW = 1_800_000_000_000;

function memoryStorage(): ChatHandoffStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe('private tab handoff', () => {
  it('stores a bounded question once and returns only an opaque internal token', () => {
    const storage = memoryStorage();
    const result = createChatHandoff('  private question  ', {
      storage,
      now: NOW,
      createId: () => TOKEN,
    });
    expect(result).toEqual({
      ok: true,
      returnUrl: `/dashboard?handoff_id=${TOKEN}`,
    });
    expect(result.ok && result.returnUrl).not.toContain('private question');
    expect(storage.values.size).toBe(1);
    expect(storage.values.get(CHAT_HANDOFF_STORAGE_KEY)).toContain('private question');
    expect(consumeChatHandoff(TOKEN, { storage, now: NOW })).toBe('private question');
    expect(storage.values.has(CHAT_HANDOFF_STORAGE_KEY)).toBe(false);
    expect(consumeChatHandoff(TOKEN, { storage, now: NOW })).toBeNull();
  });

  it('does not store empty, overlong, full-storage, or blocked-storage drafts', () => {
    const storage = memoryStorage();
    expect(createChatHandoff('  ', { storage, createId: () => TOKEN })).toEqual({
      ok: true,
      returnUrl: '/dashboard',
    });
    expect(storage.values.size).toBe(0);
    expect(createChatHandoff('q'.repeat(5001), { storage, createId: () => TOKEN }).ok).toBe(false);
    expect(storage.values.size).toBe(0);
    const full: ChatHandoffStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('storage unavailable');
      },
      removeItem: () => {},
    };
    expect(createChatHandoff('private', { storage: full, createId: () => TOKEN }).ok).toBe(false);
  });

  it.each([
    ['expired', { token: TOKEN, createdAt: NOW - CHAT_HANDOFF_TTL_MS - 1, question: 'secret' }],
    ['future', { token: TOKEN, createdAt: NOW + 1, question: 'secret' }],
    ['oversized', { token: TOKEN, createdAt: NOW, question: 'q'.repeat(5001) }],
    ['untrimmed', { token: TOKEN, createdAt: NOW, question: ' secret ' }],
    ['tampered', { token: 'bad', createdAt: NOW, question: 'secret' }],
  ])('removes and rejects a %s or malformed record', (_label, record) => {
    const storage = memoryStorage();
    storage.values.set(CHAT_HANDOFF_STORAGE_KEY, JSON.stringify(record));
    expect(consumeChatHandoff(TOKEN, { storage, now: NOW })).toBeNull();
    expect(storage.values.has(CHAT_HANDOFF_STORAGE_KEY)).toBe(false);
  });

  it('rejects mismatched tokens and fails closed when storage reads or removal throw', () => {
    const storage = memoryStorage();
    storage.values.set(
      CHAT_HANDOFF_STORAGE_KEY,
      JSON.stringify({ token: TOKEN, createdAt: NOW, question: 'secret' })
    );
    expect(consumeChatHandoff('a12a1f07-1f8a-4da0-a001-000000000001', { storage, now: NOW })).toBe(
      null
    );
    const unavailable: ChatHandoffStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(consumeChatHandoff(TOKEN, { storage: unavailable, now: NOW })).toBeNull();
    expect(createChatHandoff('secret', { storage: unavailable, createId: () => TOKEN }).ok).toBe(
      false
    );
  });

  it('rejects an oversized serialized payload before JSON parsing', () => {
    const storage = memoryStorage();
    const oversized = `{"token":"${TOKEN}","createdAt":${NOW},"question":"${'x'.repeat(31000)}"}`;
    storage.values.set(CHAT_HANDOFF_STORAGE_KEY, oversized);
    expect(consumeChatHandoff(TOKEN, { storage, now: NOW })).toBeNull();
    expect(storage.values.has(CHAT_HANDOFF_STORAGE_KEY)).toBe(false);
  });

  it('accepts a maximum-length record even when JSON escapes its characters', () => {
    const storage = memoryStorage();
    const question = '\0'.repeat(5000);
    const created = createChatHandoff(question, {
      storage,
      now: NOW,
      createId: () => TOKEN,
    });
    expect(created.ok).toBe(true);
    expect(consumeChatHandoff(TOKEN, { storage, now: NOW })).toBe(question);
  });

  it('accepts only the exact opaque internal return URL', () => {
    expect(validateChatHandoffReturnUrl(`/dashboard?handoff_id=${TOKEN}`)).toBe(
      `/dashboard?handoff_id=${TOKEN}`
    );
    for (const candidate of [
      'https://attacker.example/dashboard?handoff_id=' + TOKEN,
      '//attacker.example/dashboard?handoff_id=' + TOKEN,
      '/dashboard?handoff_id=' + TOKEN + '&q=private',
      '/dashboard?handoff_id=' + TOKEN + '&handoff_id=' + TOKEN,
      '/dashboard?handoff_id=invalid',
      '/dashboardish?handoff_id=' + TOKEN,
      '/dashboard?handoff_id=' + TOKEN + '#outside',
    ])
      expect(validateChatHandoffReturnUrl(candidate)).toBe('/dashboard');
    expect(validateChatHandoffReturnUrl(null)).toBe('/dashboard');
  });
});
