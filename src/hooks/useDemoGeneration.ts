'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../components/chat/LanguageSelector';
import { generationId, type GenerationProjection } from '../lib/generationClient';
import { PRODUCT_LANGUAGES } from '../lib/productLanguages';
import { demoAnswer } from '@/demo/chat/store';

const DEMO_LANGUAGES: Language[] = PRODUCT_LANGUAGES.filter(
  (language) => language.text === 'configured'
).map(({ code, name, nllbCode }) => ({ code, name, nllbCode: nllbCode ?? code }));

/**
 * Local stand-in for the managed generation service. Demo mode intentionally
 * skips Clerk and Convex, so the chat composer needs a controller that can
 * walk through the same queued → running → succeeded projection lifecycle.
 * Answers are clearly labelled as local so they are never mistaken for real
 * model output.
 */
export function useDemoGeneration() {
  const [request, setRequest] = useState<GenerationProjection | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current = [];
    },
    []
  );

  const send = useCallback(
    async ({
      query,
      languageCode,
      document,
    }: {
      query: string;
      languageCode: string;
      document?: string;
    }) => {
      const trimmed = query.trim();
      const requestId = generationId();
      const conversationId = `demo_${generationId()}`;
      const createdAt = Date.now();
      const userMessage = {
        id: `demo_user_${requestId}`,
        text: trimmed,
        timestamp: createdAt,
        sender: 'user' as const,
        targetLanguage: languageCode,
      };

      setRequest({
        requestId,
        conversationId,
        status: 'queued',
        createdAt,
        languageCode,
        userMessage,
      });

      return new Promise<GenerationProjection>((resolve) => {
        timers.current.push(
          window.setTimeout(() => {
            setRequest((current) =>
              current?.requestId === requestId ? { ...current, status: 'running' } : current
            );
          }, 250)
        );
        timers.current.push(
          window.setTimeout(() => {
            const completed: GenerationProjection = {
              requestId,
              conversationId,
              status: 'succeeded',
              createdAt,
              languageCode,
              userMessage,
              assistantMessage: {
                id: `demo_ai_${requestId}`,
                text: demoAnswer(trimmed, languageCode, document),
                timestamp: Date.now(),
                sender: 'ai',
                targetLanguage: languageCode,
              },
            };
            setRequest(completed);
            resolve(completed);
          }, 900)
        );
      });
    },
    []
  );

  return {
    ready: true,
    canSubmit: true,
    capabilitiesReady: true,
    languages: DEMO_LANGUAGES,
    request,
    busy: request?.status === 'queued' || request?.status === 'running',
    unresolved: false,
    send,
    recover: async () => request,
    confirmUnresolved: () => {},
    reset: () => {
      // A pending demo turn must settle before it can be replaced.
      if (request?.status === 'queued' || request?.status === 'running') return;
      setRequest(null);
    },
  };
}
