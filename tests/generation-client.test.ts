import { describe, expect, it } from 'vitest';
import {
  parseGenerationCapabilities,
  parseGenerationProjection,
  parseGenerationStartResult,
} from '../src/lib/generationClient';

const queued = {
  requestId: 'request-1',
  conversationId: 'conversation-1',
  status: 'queued',
  createdAt: 10,
  languageCode: 'sw',
  userMessage: {
    id: 'u_request-1',
    text: 'Habari?',
    timestamp: 10,
    sender: 'user',
    targetLanguage: 'sw',
  },
};

describe('managed generation client projections', () => {
  it('validates pending states and keeps server message identities', () => {
    expect(parseGenerationProjection(queued)).toMatchObject({
      requestId: 'request-1',
      status: 'queued',
      userMessage: { id: 'u_request-1', targetLanguage: 'sw' },
    });
  });

  it('requires an authoritative assistant message only for success', () => {
    expect(() => parseGenerationProjection({ ...queued, status: 'succeeded' })).toThrow(
      'Missing completed answer'
    );
    expect(() =>
      parseGenerationProjection({
        ...queued,
        status: 'unknown',
        assistantMessage: {
          id: 'a_request-1',
          text: 'Not persisted',
          timestamp: 11,
          sender: 'ai',
          targetLanguage: 'sw',
        },
      })
    ).toThrow('Unexpected generated answer');
  });

  it('exposes streamingText only while status is running', () => {
    expect(
      parseGenerationProjection({ ...queued, status: 'running', streamingText: 'Jibu la...' })
    ).toMatchObject({ status: 'running', streamingText: 'Jibu la...' });
    expect(
      parseGenerationProjection({ ...queued, status: 'failed', streamingText: 'Leaked' })
    ).not.toHaveProperty('streamingText');
    expect(
      parseGenerationProjection({
        ...queued,
        status: 'succeeded',
        streamingText: 'Partial',
        assistantMessage: {
          id: 'a_request-1',
          text: 'Final answer',
          timestamp: 11,
          sender: 'ai',
          targetLanguage: 'sw',
        },
      })
    ).not.toHaveProperty('streamingText');
  });

  it('checks a start projection against the original logical request payload', () => {
    const input = {
      expectedClerkId: 'clerk-a',
      requestId: 'request-1',
      draftId: 'draft-1',
      query: 'Habari?',
      languageCode: 'sw',
    };
    expect(parseGenerationStartResult(queued, input).conversationId).toBe('conversation-1');
    expect(() => parseGenerationStartResult({ ...queued, requestId: 'other' }, input)).toThrow(
      'mismatched request'
    );
  });

  it('rejects malformed projections and ignores malformed/duplicate capability rows', () => {
    expect(() => parseGenerationProjection({ ...queued, conversationId: null })).toThrow(
      'Malformed generation status'
    );
    expect(
      parseGenerationCapabilities({
        enabled: true,
        languages: [
          { code: 'sw', name: 'Swahili' },
          { code: 'sw', name: 'Duplicate' },
          { code: '', name: 'Missing code' },
          { code: 'luo', name: 'Luo' },
        ],
      })
    ).toEqual({
      enabled: true,
      languages: [
        { code: 'sw', name: 'Swahili' },
        { code: 'luo', name: 'Luo' },
      ],
    });
    expect(parseGenerationCapabilities({ enabled: false, languages: [] })).toEqual({
      enabled: false,
      languages: [],
    });
  });
});
