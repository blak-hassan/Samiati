// @vitest-environment jsdom
import React, { StrictMode } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useManagedGeneration } from '../src/hooks/useManagedGeneration';
import type { GenerationProjection } from '../src/lib/generationClient';

const mocks = vi.hoisted(() => ({
  auth: { isAuthenticated: true, isLoading: false },
  demo: false,
  action: vi.fn(),
  query: vi.fn(),
  queryState: {
    capabilities: {
      enabled: true,
      languages: [
        { code: 'sw', name: 'Swahili' },
        { code: 'en', name: 'English' },
      ],
    },
    latest: null as unknown,
    requests: new Map<string, unknown>(),
  },
}));

vi.mock('convex/react', () => ({
  useConvexAuth: () => mocks.auth,
  useAction: () => mocks.action,
  useQuery: (reference: string, args: unknown) => mocks.query(reference, args),
}));
vi.mock('convex/server', () => ({
  anyApi: {
    generation: { start: 'generation.start' },
    generationState: {
      getCapabilities: 'generationState.getCapabilities',
      getLatestRequest: 'generationState.getLatestRequest',
      getRequest: 'generationState.getRequest',
    },
  },
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return mocks.demo;
  },
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function projection(
  status: GenerationProjection['status'] = 'queued',
  conversationId = 'conversation-a'
): GenerationProjection {
  return {
    requestId: 'request-a',
    conversationId,
    status,
    createdAt: 100,
    languageCode: 'sw',
    userMessage: {
      id: 'u_request-a',
      text: 'Nieleze historia hii',
      timestamp: 100,
      sender: 'user',
      targetLanguage: 'sw',
    },
    ...(status === 'succeeded'
      ? {
          assistantMessage: {
            id: 'a_request-a',
            text: 'Jibu la seva',
            timestamp: 101,
            sender: 'ai' as const,
            targetLanguage: 'sw',
          },
        }
      : {}),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

function Probe({
  accountId,
  conversationId,
  onStarted,
}: {
  accountId: string;
  conversationId?: string;
  onStarted: (id: string) => void;
}) {
  const managed = useManagedGeneration({
    accountId,
    draftId: 'draft-stable',
    conversationId,
    enabled: true,
    onConversationStarted: onStarted,
  });
  return (
    <section>
      <p data-testid="ready">{String(managed.ready)}</p>
      <p data-testid="request">{managed.request?.status ?? 'none'}</p>
      <p data-testid="answer">{managed.request?.assistantMessage?.text ?? ''}</p>
      <p data-testid="unresolved">{String(managed.unresolved)}</p>
      <button
        onClick={() =>
          void managed.send({ query: 'Nieleze historia hii', languageCode: 'sw' }).catch(() => {})
        }
      >
        Send
      </button>
      <button onClick={() => void managed.recover()}>Check status</button>
      <button onClick={managed.confirmUnresolved}>Confirm history reviewed</button>
      <button onClick={() => void managed.retryTransport().catch(() => {})}>
        Retry same request
      </button>
    </section>
  );
}

let container: HTMLDivElement;
let root: Root;

async function render(accountId = 'clerk-a', conversationId?: string, strict = false) {
  const probe = <Probe accountId={accountId} conversationId={conversationId} onStarted={started} />;
  await act(async () => root.render(strict ? <StrictMode>{probe}</StrictMode> : probe));
}

const started = vi.fn();

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
  mocks.auth = { isAuthenticated: true, isLoading: false };
  mocks.demo = false;
  mocks.query.mockImplementation((reference: string, args: unknown) => {
    if (args === 'skip') return undefined;
    if (reference === 'generationState.getCapabilities') return mocks.queryState.capabilities;
    if (reference === 'generationState.getLatestRequest') return mocks.queryState.latest;
    if (reference === 'generationState.getRequest') {
      const requestId = (args as { requestId?: string })?.requestId;
      return requestId ? mocks.queryState.requests.get(requestId) : undefined;
    }
    return undefined;
  });
  mocks.action.mockImplementation((input: { requestId: string; conversationId?: string }) =>
    Promise.resolve({
      ...projection(),
      requestId: input.requestId,
      conversationId: input.conversationId ?? 'conversation-a',
    })
  );
  mocks.queryState = {
    capabilities: {
      enabled: true,
      languages: [
        { code: 'sw', name: 'Swahili' },
        { code: 'en', name: 'English' },
      ],
    },
    latest: null,
    requests: new Map(),
  };
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllEnvs();
});

describe('managed generation UI lifecycle', () => {
  it('submits once in Strict Mode with the exact account, draft, language and server conversation ID', async () => {
    await render('clerk-a', undefined, true);
    await act(async () => {
      container.querySelector('button')?.click();
      await Promise.resolve();
    });
    expect(mocks.action).toHaveBeenCalledOnce();
    expect(mocks.action).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedClerkId: 'clerk-a',
        draftId: 'draft-stable',
        query: 'Nieleze historia hii',
        languageCode: 'sw',
      })
    );
    expect(started).toHaveBeenCalledWith('conversation-a');
    expect(container.querySelector('[data-testid="request"]')?.textContent).toBe('queued');
  });

  it('keeps pending and successful projections tied to server IDs without fabricating an answer', async () => {
    await render('clerk-a', 'conversation-a');
    await act(async () => {
      container.querySelector('button')?.click();
      await Promise.resolve();
    });
    expect(container.querySelector('[data-testid="answer"]')?.textContent).toBe('');
    const done = projection('succeeded');
    const requestId = mocks.action.mock.calls[0][0].requestId as string;
    mocks.queryState.requests.set(requestId, { ...done, requestId });
    await render('clerk-a', 'conversation-a');
    expect(container.querySelector('[data-testid="answer"]')?.textContent).toBe('Jibu la seva');
    expect(container.textContent).toContain('succeeded');
    await act(async () => {
      container.querySelector('button')?.click();
      await Promise.resolve();
    });
    expect(mocks.action).toHaveBeenCalledTimes(2);
    const firstArgs = mocks.action.mock.calls[0][0];
    const secondArgs = mocks.action.mock.calls[1][0];
    expect(secondArgs).toMatchObject({
      conversationId: 'conversation-a',
      draftId: 'draft-stable',
    });
    expect(secondArgs.requestId).not.toBe(firstArgs.requestId);
  });

  it('does not publish a delayed start from an account that has changed', async () => {
    const delayed = deferred<GenerationProjection>();
    mocks.action.mockReturnValue(delayed.promise);
    await render('clerk-a');
    await act(async () => container.querySelector('button')?.click());
    await render('clerk-b');
    await act(async () => delayed.resolve(projection()));
    expect(started).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="request"]')?.textContent).toBe('none');
  });

  it('skips every protected query while auth is loading and remains unavailable with no languages', async () => {
    mocks.auth = { isAuthenticated: false, isLoading: true };
    mocks.queryState.capabilities = { enabled: false, languages: [] };
    await render();
    expect(container.querySelector('[data-testid="ready"]')?.textContent).toBe('false');
    expect(mocks.query.mock.calls.every(([, args]) => args === 'skip')).toBe(true);
    expect(container.querySelector('[data-testid="request"]')?.textContent).toBe('none');
  });

  it('skips generation queries in demo mode even if the component is accidentally mounted', async () => {
    mocks.demo = true;
    await render();
    expect(container.querySelector('[data-testid="ready"]')?.textContent).toBe('false');
    expect(mocks.query.mock.calls.every(([, args]) => args === 'skip')).toBe(true);
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it('reopens an owned pending request through getLatest without starting another request', async () => {
    mocks.queryState.latest = projection('running');
    await render('clerk-a', 'conversation-a');
    expect(container.querySelector('[data-testid="request"]')?.textContent).toBe('running');
    expect(mocks.action).not.toHaveBeenCalled();
    await act(async () => container.querySelectorAll('button')[1]?.click());
    expect(mocks.action).not.toHaveBeenCalled();
  });

  it('does not silently create a new key after an unconfirmed start, then permits an explicit new turn', async () => {
    mocks.action
      .mockRejectedValueOnce(new Error('connection closed'))
      .mockImplementation((input: { requestId: string; conversationId?: string }) =>
        Promise.resolve({
          ...projection(),
          requestId: input.requestId,
          conversationId: input.conversationId ?? 'conversation-a',
        })
      );
    await render();
    await act(async () => {
      container.querySelectorAll('button')[0]?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.querySelector('[data-testid="unresolved"]')?.textContent).toBe('true');
    await act(async () => container.querySelectorAll('button')[0]?.click());
    expect(mocks.action).toHaveBeenCalledOnce();
    await act(async () => container.querySelectorAll('button')[2]?.click());
    await act(async () => {
      container.querySelectorAll('button')[0]?.click();
      await Promise.resolve();
    });
    expect(mocks.action).toHaveBeenCalledTimes(2);
    expect(mocks.action.mock.calls[1][0].requestId).not.toBe(
      mocks.action.mock.calls[0][0].requestId
    );
  });

  it('reuses the original payload and request key for an explicit transport replay', async () => {
    mocks.action
      .mockRejectedValueOnce(new Error('connection closed'))
      .mockImplementation((input: { requestId: string; conversationId?: string }) =>
        Promise.resolve({
          ...projection(),
          requestId: input.requestId,
          conversationId: input.conversationId ?? 'conversation-a',
        })
      );
    await render();
    await act(async () => {
      container.querySelectorAll('button')[0]?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      container.querySelectorAll('button')[3]?.click();
      await Promise.resolve();
    });
    expect(mocks.action).toHaveBeenCalledTimes(2);
    expect(mocks.action.mock.calls[1][0]).toEqual(mocks.action.mock.calls[0][0]);
    expect(container.querySelector('[data-testid="unresolved"]')?.textContent).toBe('false');
  });
});
