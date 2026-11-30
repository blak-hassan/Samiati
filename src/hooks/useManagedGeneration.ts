'use client';

import { useAction, useConvexAuth, useQuery } from 'convex/react';
import { anyApi } from 'convex/server';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isDemoMode } from '../lib/appMode';
import {
  generationId,
  parseGenerationCapabilities,
  parseGenerationProjection,
  parseGenerationStartResult,
  type GenerationCapabilities,
  type GenerationProjection,
  type StartGenerationInput,
} from '../lib/generationClient';

interface ManagedGenerationOptions {
  accountId: string;
  draftId: string;
  conversationId?: string;
  enabled: boolean;
  onConversationStarted?: (conversationId: string) => void;
}

function parseForView(
  value: unknown,
  conversationId: string | undefined,
  requestId: string | undefined
): GenerationProjection | null {
  if (value === undefined || value === null) return null;
  try {
    const projection = parseGenerationProjection(value);
    if (projection.conversationId !== conversationId && projection.requestId !== requestId) {
      return null;
    }
    return projection;
  } catch {
    return null;
  }
}

export function useManagedGeneration({
  accountId,
  draftId,
  conversationId,
  enabled,
  onConversationStarted,
}: ManagedGenerationOptions) {
  const auth = useConvexAuth();
  const ready = Boolean(
    enabled &&
    !isDemoMode &&
    process.env.NEXT_PUBLIC_CONVEX_URL &&
    accountId &&
    auth.isAuthenticated &&
    !auth.isLoading
  );
  const [requestKey, setRequestKey] = useState<{
    accountId: string;
    draftId: string;
    id: string;
  } | null>(null);
  const [localProjection, setLocalProjection] = useState<{
    accountId: string;
    draftId: string;
    projection: GenerationProjection;
  } | null>(null);
  const [unconfirmedStart, setUnconfirmedStart] = useState<{
    accountId: string;
    draftId: string;
    requestId: string;
  } | null>(null);
  const originalPayload = useRef<StartGenerationInput | null>(null);
  const inFlight = useRef<{
    accountId: string;
    draftId: string;
    promise: Promise<GenerationProjection>;
  } | null>(null);
  const current = useRef({ accountId, ready, conversationId, draftId });
  useEffect(() => {
    current.current = { accountId, ready, conversationId, draftId };
    return () => {
      current.current = { accountId, ready: false, conversationId, draftId };
    };
  }, [accountId, conversationId, draftId, ready]);
  const start = useAction(anyApi.generation.start);
  const capabilitiesResult = useQuery(anyApi.generationState.getCapabilities, ready ? {} : 'skip');
  const latestResult = useQuery(
    anyApi.generationState.getLatestRequest,
    ready &&
      conversationId &&
      (requestKey?.accountId !== accountId || requestKey?.draftId !== draftId)
      ? { expectedClerkId: accountId, conversationId }
      : 'skip'
  );
  const requestResult = useQuery(
    anyApi.generationState.getRequest,
    ready && requestKey?.accountId === accountId && requestKey.draftId === draftId
      ? { expectedClerkId: accountId, requestId: requestKey.id }
      : 'skip'
  );

  const request = ready
    ? (parseForView(requestResult, conversationId, requestKey?.id) ??
      (localProjection?.accountId === accountId && localProjection.draftId === draftId
        ? localProjection.projection
        : null) ??
      parseForView(latestResult, conversationId, undefined))
    : null;
  const unresolved = Boolean(
    ready &&
    unconfirmedStart?.accountId === accountId &&
    unconfirmedStart.draftId === draftId &&
    !request
  );
  let capabilities: GenerationCapabilities | null = null;
  if (ready && capabilitiesResult !== undefined && capabilitiesResult !== null) {
    try {
      capabilities = parseGenerationCapabilities(capabilitiesResult);
    } catch {
      capabilities = null;
    }
  }
  const enabledLanguageCodes = useMemo(
    () => new Set(capabilities?.languages.map(({ code }) => code) ?? []),
    [capabilities]
  );
  const busy = request?.status === 'queued' || request?.status === 'running';

  const send = useCallback(
    async (input: { query: string; languageCode: string; document?: string }) => {
      const identity = current.current;
      if (!identity.ready || !identity.accountId) throw new Error('Account is not ready');
      if (
        inFlight.current?.accountId === identity.accountId &&
        inFlight.current.draftId === identity.draftId
      )
        return inFlight.current.promise;
      if (
        unconfirmedStart?.accountId === identity.accountId &&
        unconfirmedStart.draftId === identity.draftId
      ) {
        throw new Error('Check this conversation before sending another question');
      }
      if (busy) throw new Error('A response is already in progress');
      if (!enabledLanguageCodes.has(input.languageCode)) {
        throw new Error(
          'That text language is not currently available. Choose an available language.'
        );
      }
      const args: StartGenerationInput = {
        expectedClerkId: identity.accountId,
        requestId: generationId(),
        draftId: identity.draftId,
        ...(identity.conversationId ? { conversationId: identity.conversationId } : {}),
        query: input.query.trim(),
        languageCode: input.languageCode,
        ...(input.document === undefined ? {} : { document: input.document }),
      };
      originalPayload.current = args;
      setRequestKey({
        accountId: identity.accountId,
        draftId: identity.draftId,
        id: args.requestId,
      });
      const work = (async () => {
        try {
          const result = parseGenerationStartResult(await start(args), args);
          const latest = current.current;
          if (
            latest.accountId !== identity.accountId ||
            latest.draftId !== identity.draftId ||
            !latest.ready
          )
            return result;
          setLocalProjection({
            accountId: identity.accountId,
            draftId: identity.draftId,
            projection: result,
          });
          setUnconfirmedStart(null);
          onConversationStarted?.(result.conversationId);
          return result;
        } catch (error) {
          const latest = current.current;
          if (latest.accountId === identity.accountId && latest.draftId === identity.draftId) {
            setUnconfirmedStart({
              accountId: identity.accountId,
              draftId: identity.draftId,
              requestId: args.requestId,
            });
          }
          throw error;
        }
      })();
      inFlight.current = {
        accountId: identity.accountId,
        draftId: identity.draftId,
        promise: work,
      };
      try {
        return await work;
      } finally {
        if (inFlight.current?.promise === work) inFlight.current = null;
      }
    },
    [busy, enabledLanguageCodes, onConversationStarted, start, unconfirmedStart]
  );

  const recover = useCallback(async () => {
    const identity = current.current;
    if (!identity.ready) return null;
    // A recovery check only reads the existing durable request. It never starts a new request.
    const existing =
      parseForView(requestResult, identity.conversationId, requestKey?.id) ??
      parseForView(latestResult, identity.conversationId, undefined);
    if (existing) {
      setLocalProjection({
        accountId: identity.accountId,
        draftId: identity.draftId,
        projection: existing,
      });
      setRequestKey({
        accountId: identity.accountId,
        draftId: identity.draftId,
        id: existing.requestId,
      });
      setUnconfirmedStart(null);
    }
    return existing;
  }, [latestResult, requestKey?.id, requestResult]);

  const confirmUnresolved = useCallback(() => {
    setUnconfirmedStart(null);
  }, []);

  const retryTransport = useCallback(async () => {
    const identity = current.current;
    const args = originalPayload.current;
    if (
      !identity.ready ||
      !args ||
      args.expectedClerkId !== identity.accountId ||
      args.draftId !== identity.draftId
    ) {
      throw new Error('There is no request to check again');
    }
    const result = parseGenerationStartResult(await start(args), args);
    if (
      current.current.accountId === identity.accountId &&
      current.current.draftId === identity.draftId &&
      current.current.ready
    ) {
      setLocalProjection({
        accountId: identity.accountId,
        draftId: identity.draftId,
        projection: result,
      });
      setUnconfirmedStart(null);
      onConversationStarted?.(result.conversationId);
    }
    return result;
  }, [onConversationStarted, start]);

  const resetLocalRequest = useCallback(() => {
    setLocalProjection(null);
    originalPayload.current = null;
    setRequestKey(null);
    setUnconfirmedStart(null);
  }, []);

  return {
    ready,
    capabilities,
    enabledLanguageCodes,
    request,
    busy,
    unresolved,
    send,
    recover,
    retryTransport,
    confirmUnresolved,
    resetLocalRequest,
    canSubmit: ready && Boolean(capabilities?.enabled && capabilities.languages.length),
    isLoadingCapabilities: ready && capabilitiesResult === undefined,
  };
}
