import { describe, expect, it } from 'vitest';
import {
  CHAT_HANDOFF_STORAGE_KEY,
  CHAT_HANDOFF_TTL_MS,
  CHAT_HANDOFF_MAX_DOCUMENT_LENGTH,
  consumeChatHandoff,
  consumeChatHandoffData,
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
  it('carries a private document and selected language once without putting either in the URL', () => {
    const storage = memoryStorage();
    const data = {
      question: 'Why does this story matter?',
      document: 'Publisher excerpt and original source: https://example.org/private-story',
      languageCode: 'luo',
    };
    const created = createChatHandoff(data.question, {
      storage,
      now: NOW,
      createId: () => TOKEN,
      document: data.document,
      languageCode: data.languageCode,
    });
    expect(created).toEqual({ ok: true, returnUrl: `/dashboard?handoff_id=${TOKEN}` });
    expect(consumeChatHandoffData(TOKEN, { storage, now: NOW })).toEqual(data);
    expect(consumeChatHandoffData(TOKEN, { storage, now: NOW })).toBeNull();
    expect(storage.values.size).toBe(0);
  });

  it('accepts legacy records through the data consumer and metadata through the string wrapper', () => {
    const storage = memoryStorage();
    createChatHandoff('Legacy question', { storage, now: NOW, createId: () => TOKEN });
    expect(consumeChatHandoffData(TOKEN, { storage, now: NOW })).toEqual({
      question: 'Legacy question',
    });
    createChatHandoff('Compatible question', {
      storage,
      now: NOW,
      createId: () => TOKEN,
      document: 'Source excerpt',
      languageCode: 'sw',
    });
    expect(consumeChatHandoff(TOKEN, { storage, now: NOW })).toBe('Compatible question');
    expect(consumeChatHandoffData(TOKEN, { storage, now: NOW })).toBeNull();
  });

  it.each([
    { document: '' },
    { document: '   ' },
    { document: 'x'.repeat(CHAT_HANDOFF_MAX_DOCUMENT_LENGTH + 1) },
    { languageCode: 'sw en' },
    { languageCode: 'x'.repeat(36) },
  ])('rejects invalid creation metadata without storing a draft', (metadata) => {
    const storage = memoryStorage();
    expect(createChatHandoff('Question', { storage, ...metadata })).toEqual({ ok: false });
    expect(storage.values.size).toBe(0);
  });

  it.each([
    { document: 42 },
    { document: null },
    { document: 'x'.repeat(CHAT_HANDOFF_MAX_DOCUMENT_LENGTH + 1) },
    { languageCode: { code: 'sw' } },
    { languageCode: '../../outside' },
  ])('removes malformed stored metadata before rejecting it', (metadata) => {
    const storage = memoryStorage();
    storage.values.set(
      CHAT_HANDOFF_STORAGE_KEY,
      JSON.stringify({ token: TOKEN, createdAt: NOW, question: 'Question', ...metadata })
    );
    expect(consumeChatHandoffData(TOKEN, { storage, now: NOW })).toBeNull();
    expect(storage.values.size).toBe(0);
  });

  it('accepts the bounded maximum document even with maximum JSON escaping', () => {
    const storage = memoryStorage();
    const document = '\0'.repeat(CHAT_HANDOFF_MAX_DOCUMENT_LENGTH);
    const question = '\0'.repeat(5000);
    expect(
      createChatHandoff(question, { storage, now: NOW, createId: () => TOKEN, document }).ok
    ).toBe(true);
    expect(consumeChatHandoffData(TOKEN, { storage, now: NOW })).toEqual({ question, document });
  });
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
    const oversized = `{"token":"${TOKEN}","createdAt":${NOW},"question":"${'x'.repeat(100000)}"}`;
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
