export const CHAT_HANDOFF_QUERY_PARAM = 'handoff_id';
export const CHAT_HANDOFF_TTL_MS = 10 * 60 * 1000;
export const CHAT_HANDOFF_MAX_QUESTION_LENGTH = 5000;
// JSON can encode each input character as a six-character `\uXXXX` escape.
const MAX_SERIALIZED_RECORD_LENGTH = 6 * CHAT_HANDOFF_MAX_QUESTION_LENGTH + 256;
export const CHAT_HANDOFF_STORAGE_KEY = 'samiati:guest-chat-handoff';

export interface ChatHandoffStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface ChatHandoffRecord {
  token: string;
  createdAt: number;
  question: string;
}

export type CreateChatHandoffResult = { ok: true; returnUrl: string } | { ok: false };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function createChatHandoff(
  rawQuestion: string,
  options: {
    storage: ChatHandoffStorage;
    now?: number;
    createId?: () => string;
  }
): CreateChatHandoffResult {
  const question = rawQuestion.trim();
  if (!question) return { ok: true, returnUrl: '/dashboard' };
  if (question.length > CHAT_HANDOFF_MAX_QUESTION_LENGTH) return { ok: false };

  try {
    const token = (options.createId ?? (() => globalThis.crypto.randomUUID()))();
    if (!isUuid(token)) return { ok: false };
    const record: ChatHandoffRecord = {
      token,
      createdAt: options.now ?? Date.now(),
      question,
    };
    options.storage.setItem(CHAT_HANDOFF_STORAGE_KEY, JSON.stringify(record));
    const query = new URLSearchParams({ [CHAT_HANDOFF_QUERY_PARAM]: token });
    return { ok: true, returnUrl: `/dashboard?${query.toString()}` };
  } catch {
    return { ok: false };
  }
}

/** Consume the tab's sole record before validating it, so invalid/replayed data is never exposed. */
export function consumeChatHandoff(
  token: string | null,
  options: { storage: ChatHandoffStorage; now?: number }
): string | null {
  let raw: string | null;
  try {
    raw = options.storage.getItem(CHAT_HANDOFF_STORAGE_KEY);
    if (raw !== null) options.storage.removeItem(CHAT_HANDOFF_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!raw || raw.length > MAX_SERIALIZED_RECORD_LENGTH || !isUuid(token)) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Partial<ChatHandoffRecord>;
    if (
      !isUuid(record.token) ||
      record.token !== token ||
      typeof record.createdAt !== 'number' ||
      !Number.isFinite(record.createdAt) ||
      record.createdAt > (options.now ?? Date.now()) ||
      (options.now ?? Date.now()) - record.createdAt > CHAT_HANDOFF_TTL_MS ||
      typeof record.question !== 'string' ||
      record.question.length === 0 ||
      record.question.length > CHAT_HANDOFF_MAX_QUESTION_LENGTH ||
      record.question.trim() !== record.question
    )
      return null;
    return record.question;
  } catch {
    return null;
  }
}

/** Accept only the exact internal dashboard handoff URL shape produced by createChatHandoff. */
export function validateChatHandoffReturnUrl(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  try {
    const url = new URL(value, 'https://samiati.invalid');
    const ids = url.searchParams.getAll(CHAT_HANDOFF_QUERY_PARAM);
    if (
      url.origin !== 'https://samiati.invalid' ||
      url.pathname !== '/dashboard' ||
      url.hash ||
      [...url.searchParams.keys()].some((key) => key !== CHAT_HANDOFF_QUERY_PARAM) ||
      ids.length !== 1 ||
      !isUuid(ids[0])
    )
      return '/dashboard';
    return `/dashboard?${new URLSearchParams({ [CHAT_HANDOFF_QUERY_PARAM]: ids[0] }).toString()}`;
  } catch {
    return '/dashboard';
  }
}

export function browserSessionStorage(): ChatHandoffStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}
