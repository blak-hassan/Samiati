export type GenerationStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'unknown';

export interface GenerationMessageProjection {
  id: string;
  text: string;
  timestamp: number;
  sender: 'user' | 'ai';
  targetLanguage: string;
}

export interface GenerationProjection {
  requestId: string;
  conversationId: string;
  status: GenerationStatus;
  createdAt: number;
  languageCode: string;
  userMessage: GenerationMessageProjection;
  streamingText?: string;
  assistantMessage?: GenerationMessageProjection;
  errorCode?: string;
  errorMessage?: string;
}

export interface GenerationCapabilities {
  enabled: boolean;
  languages: Array<{ code: string; name: string }>;
}

export interface StartGenerationInput {
  expectedClerkId: string;
  requestId: string;
  draftId: string;
  conversationId?: string;
  query: string;
  languageCode: string;
  document?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseMessage(value: unknown, expectedSender: 'user' | 'ai'): GenerationMessageProjection {
  if (!isRecord(value)) throw new Error('Malformed generation message');
  if (
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.text !== 'string' ||
    !Number.isFinite(value.timestamp) ||
    value.sender !== expectedSender ||
    typeof value.targetLanguage !== 'string' ||
    !value.targetLanguage
  ) {
    throw new Error('Malformed generation message');
  }
  return {
    id: value.id,
    text: value.text,
    timestamp: value.timestamp as number,
    sender: expectedSender,
    targetLanguage: value.targetLanguage,
  };
}

export function parseGenerationProjection(value: unknown): GenerationProjection {
  if (!isRecord(value)) throw new Error('Malformed generation status');
  const statuses: GenerationStatus[] = ['queued', 'running', 'succeeded', 'failed', 'unknown'];
  if (
    typeof value.requestId !== 'string' ||
    !value.requestId ||
    typeof value.conversationId !== 'string' ||
    !value.conversationId ||
    typeof value.status !== 'string' ||
    !statuses.includes(value.status as GenerationStatus) ||
    !Number.isFinite(value.createdAt) ||
    typeof value.languageCode !== 'string' ||
    !value.languageCode
  ) {
    throw new Error('Malformed generation status');
  }
  const status = value.status as GenerationStatus;
  const userMessage = parseMessage(value.userMessage, 'user');
  const assistantMessage =
    value.assistantMessage === undefined ? undefined : parseMessage(value.assistantMessage, 'ai');
  if (status === 'succeeded' && !assistantMessage) throw new Error('Missing completed answer');
  if (status !== 'succeeded' && assistantMessage) throw new Error('Unexpected generated answer');
  return {
    requestId: value.requestId,
    conversationId: value.conversationId,
    status,
    createdAt: value.createdAt as number,
    languageCode: value.languageCode,
    userMessage,
    ...(status === 'running' &&
    typeof value.streamingText === 'string' &&
    value.streamingText.length > 0
      ? { streamingText: value.streamingText }
      : {}),
    ...(assistantMessage ? { assistantMessage } : {}),
    ...(typeof value.errorCode === 'string' ? { errorCode: value.errorCode } : {}),
    ...(typeof value.errorMessage === 'string' ? { errorMessage: value.errorMessage } : {}),
  };
}

export function parseGenerationStartResult(
  value: unknown,
  input: StartGenerationInput
): GenerationProjection {
  const projection = parseGenerationProjection(value);
  if (
    projection.requestId !== input.requestId ||
    projection.languageCode !== input.languageCode ||
    projection.userMessage.text !== input.query.trim() ||
    (input.conversationId !== undefined && projection.conversationId !== input.conversationId)
  ) {
    throw new Error('Generation start returned a mismatched request');
  }
  return projection;
}

export function parseGenerationCapabilities(value: unknown): GenerationCapabilities {
  if (!isRecord(value) || typeof value.enabled !== 'boolean' || !Array.isArray(value.languages)) {
    throw new Error('Malformed text language capabilities');
  }
  const seen = new Set<string>();
  const languages = value.languages.flatMap((language) => {
    if (
      !isRecord(language) ||
      typeof language.code !== 'string' ||
      !language.code.trim() ||
      typeof language.name !== 'string' ||
      !language.name.trim() ||
      seen.has(language.code)
    ) {
      return [];
    }
    seen.add(language.code);
    return [{ code: language.code, name: language.name }];
  });
  return { enabled: value.enabled, languages };
}

export function generationId(): string {
  return globalThis.crypto.randomUUID();
}
