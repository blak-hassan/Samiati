import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createObservabilityOptions,
  initializeObservability,
  isObservabilityEnabled,
  sanitizeErrorEvent,
} from '../src/lib/observabilityPrivacy';

const fakeSentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureRequestError: vi.fn(),
  captureException: vi.fn(),
  globalHandlersIntegration: vi.fn(() => ({ name: 'GlobalHandlers' })),
}));

vi.mock('@sentry/nextjs', () => fakeSentry);

const enabledEnvironment = {
  nodeEnv: 'production',
  appMode: 'live',
  enabled: 'true',
  dsn: 'https://public@example.invalid/1',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
});

describe('error monitoring opt-in', () => {
  it.each([
    ['development', 'live', 'true', 'dsn'],
    ['production', 'demo', 'true', 'dsn'],
    ['production', 'live', 'false', 'dsn'],
    ['production', 'live', 'true', ''],
    ['production', undefined, 'true', 'dsn'],
    ['production', 'live', undefined, 'dsn'],
  ])('rejects non-live or incomplete config %#', (nodeEnv, appMode, enabled, dsn) => {
    expect(isObservabilityEnabled({ nodeEnv, appMode, enabled, dsn })).toBe(false);
  });

  it('initializes only for explicit production live opt-in and installs privacy policy', () => {
    const init = vi.fn();
    const sdk = { init };

    expect(initializeObservability({ ...enabledEnvironment, appMode: 'demo' }, sdk)).toBe(false);
    expect(initializeObservability({ ...enabledEnvironment, dsn: undefined }, sdk)).toBe(false);
    expect(init).not.toHaveBeenCalled();

    expect(initializeObservability(enabledEnvironment, sdk)).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    const options = init.mock.calls[0][0];
    expect(options).toMatchObject({
      dsn: enabledEnvironment.dsn,
      enabled: true,
      defaultIntegrations: false,
      integrations: [],
      tracePropagationTargets: [],
      tracesSampleRate: 0,
      traceLifecycle: 'static',
      enableOpenTelemetrySetup: false,
      sendClientReports: false,
      profileSessionSampleRate: 0,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        stackFrameVariables: false,
        frameContextLines: 0,
        databaseQueryData: false,
        queues: false,
        graphQL: { document: false, variables: false },
        genAI: { inputs: false, outputs: false },
        mcp: { inputs: false, outputs: false },
      },
    });
    expect(options).not.toHaveProperty('sendDefaultPii');
    expect(options).not.toHaveProperty('enableLogs');
    expect(options).not.toHaveProperty('enableMetrics');
    expect(options.beforeSend).toBe(sanitizeErrorEvent);
    expect(options.beforeBreadcrumb({ message: 'breadcrumb-private-sentinel' })).toBeNull();
    expect(options.beforeSend({ message: 'raw-message' })).toBeNull();
  });

  it('fails closed if SDK initialization throws', () => {
    expect(
      initializeObservability(enabledEnvironment, {
        init: () => {
          throw new Error('provider-secret-sentinel');
        },
      })
    ).toBe(false);
  });

  it('keeps SDK event payload strictly disabled unless opted in', () => {
    const options = createObservabilityOptions(enabledEnvironment.dsn);
    expect(options.tracesSampleRate).toBe(0);
    expect(
      options.tracesSampler?.({
        parentSampled: true,
        name: 'test',
        attributes: {},
        inheritOrSampleWith: () => 1,
      })
    ).toBe(0);
    expect(options.profileSessionSampleRate).toBe(0);
    expect(options.replaysSessionSampleRate).toBe(0);
    expect(options.replaysOnErrorSampleRate).toBe(0);
    expect('enableLogs' in options).toBe(false);
    expect('enableMetrics' in options).toBe(false);
  });
});

describe('error event privacy allowlist', () => {
  it('drops identifiers, raw error text, request data, breadcrumbs, contexts and stack locals', () => {
    const sentinels = [
      'message-private-sentinel',
      'exception-private-sentinel',
      'query-private-sentinel',
      'credential-private-sentinel',
      'header-private-sentinel',
      'cookie-private-sentinel',
      'user-private-sentinel',
      'email-private-sentinel@example.test',
      'extra-private-sentinel',
      'context-private-sentinel',
      'breadcrumb-private-sentinel',
      'stackvar-private-sentinel',
      'source-context-private-sentinel',
    ];
    const event = {
      event_id: 'abcdef0123456789',
      timestamp: 123,
      level: 'error',
      message: sentinels[0],
      user: { id: sentinels[6], email: sentinels[7], ip_address: '203.0.113.9' },
      request: {
        url: `https://user:${sentinels[4]}@example.test/private?token=${sentinels[2]}#${sentinels[3]}`,
        headers: { authorization: sentinels[4], cookie: sentinels[5] },
        cookies: sentinels[5],
        data: sentinels[2],
      },
      breadcrumbs: [{ message: sentinels[10], data: { secret: sentinels[10] } }],
      extra: { prompt: sentinels[8] },
      contexts: { runtime: { private: sentinels[9] } },
      exception: {
        values: [
          {
            type: 'TypeError',
            value: sentinels[1],
            stacktrace: {
              frames: [
                {
                  filename: 'src/lib/observabilityPrivacy.ts',
                  function: sentinels[11],
                  vars: { prompt: sentinels[11] },
                  pre_context: [sentinels[12]],
                  post_context: [sentinels[12]],
                  lineno: 41,
                  colno: 2,
                },
                { filename: `https://example.test/private/${sentinels[2]}?q=${sentinels[3]}` },
                { filename: 'webpack-internal:////(app-pages-browser)/./src/app/[slug]/page.tsx' },
              ],
            },
          },
        ],
      },
      unknownPrivateField: sentinels[8],
    } as never;

    const sanitized = sanitizeErrorEvent(event);
    expect(sanitized).toEqual({
      event_id: 'abcdef0123456789',
      timestamp: 123,
      level: 'error',
      platform: 'javascript',
      exception: {
        values: [
          {
            type: 'TypeError',
            stacktrace: {
              frames: [{ filename: 'src/lib/observabilityPrivacy.ts', lineno: 41, colno: 2 }],
            },
          },
        ],
      },
    });

    const serialized = JSON.stringify(sanitized);
    for (const sentinel of sentinels) expect(serialized).not.toContain(sentinel);
    expect(serialized).not.toContain('203.0.113.9');
  });

  it('uses generic type and omits unsafe or dynamic source locations', () => {
    const sanitized = sanitizeErrorEvent({
      exception: {
        values: [
          {
            type: 'Prompt: private text',
            value: 'raw exception message',
            stacktrace: {
              frames: [
                { filename: 'src/app/dashboard/[private-id]/page.tsx', lineno: 2 },
                { filename: 'https://site.test/user/private-id?secret=yes', lineno: 3 },
              ],
            },
          },
        ],
      },
    } as never);

    expect(sanitized?.exception?.values).toEqual([{ type: 'Error' }]);
    expect(JSON.stringify(sanitized)).not.toContain('private');
    expect(JSON.stringify(sanitized)).not.toContain('raw exception message');
  });

  it('drops malformed events and message-only events instead of returning raw payloads', () => {
    expect(sanitizeErrorEvent({ message: 'raw text' } as never)).toBeNull();
    expect(sanitizeErrorEvent(null as never)).toBeNull();
  });

  it('normalizes only known bundled source schemes, excluding URL paths disguised as source', () => {
    const sanitized = sanitizeErrorEvent({
      exception: {
        values: [
          {
            type: 'TypeError',
            stacktrace: {
              frames: [
                { filename: 'https://site.test/./src/private-sentinel.ts' },
                { filename: 'custom:////./src/private-sentinel.ts' },
                {
                  filename:
                    'webpack-internal:///(app-pages-browser)/./src/app/global-error.tsx?private-query',
                },
              ],
            },
          },
        ],
      },
    } as never);
    expect(sanitized?.exception?.values?.[0]?.stacktrace?.frames).toEqual([
      { filename: 'src/app/global-error.tsx' },
    ]);
    expect(JSON.stringify(sanitized)).not.toContain('private');
  });
});

describe('Next instrumentation hooks with a fake SDK', () => {
  it('does not initialize or capture in demo, development, or missing-config states', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'demo');
    vi.stubEnv('SAMIATI_ENABLE_OBSERVABILITY', 'true');
    vi.stubEnv('SENTRY_DSN', 'https://fake@example.invalid/1');

    const instrumentation = await import('../src/instrumentation');
    await instrumentation.register();
    await instrumentation.onRequestError?.(
      new Error('private'),
      { path: '/?secret=private', method: 'GET', headers: { cookie: 'private' } },
      {
        routerKind: 'App Router',
        routePath: '/page',
        routeType: 'render',
        revalidateReason: undefined,
      }
    );

    expect(fakeSentry.init).not.toHaveBeenCalled();
    expect(fakeSentry.captureRequestError).not.toHaveBeenCalled();
  });

  it('keeps browser telemetry disabled in demo mode even with ambient public keys', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'demo');
    vi.stubEnv('NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY', 'true');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://fake@example.invalid/1');

    await import('../src/instrumentation-client');
    expect(fakeSentry.init).not.toHaveBeenCalled();
    expect(fakeSentry.captureException).not.toHaveBeenCalled();
    expect(fakeSentry.globalHandlersIntegration).not.toHaveBeenCalled();
  });

  it('initializes browser telemetry only for explicit production live opt-in', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
    vi.stubEnv('NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY', 'true');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://fake@example.invalid/1');

    await import('../src/instrumentation-client');
    expect(fakeSentry.init).toHaveBeenCalledTimes(1);
    expect(fakeSentry.globalHandlersIntegration).toHaveBeenCalledWith({
      onerror: true,
      onunhandledrejection: true,
    });
    expect(fakeSentry.init.mock.calls[0][0].integrations).toEqual([{ name: 'GlobalHandlers' }]);
    const beforeSend = fakeSentry.init.mock.calls[0][0].beforeSend;
    expect(beforeSend?.({ message: 'raw-sdk-message' } as never)).toBeNull();
  });

  it('initializes for production live opt-in and routes request errors through the SDK hook', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
    vi.stubEnv('SAMIATI_ENABLE_OBSERVABILITY', 'true');
    vi.stubEnv('SENTRY_DSN', 'https://fake@example.invalid/1');
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');

    const instrumentation = await import('../src/instrumentation');
    await instrumentation.register();
    expect(fakeSentry.init).toHaveBeenCalledTimes(1);
    const beforeSend = fakeSentry.init.mock.calls[0][0].beforeSend;
    expect(beforeSend?.({ message: 'raw-sdk-message' } as never)).toBeNull();
    expect(
      beforeSend?.({
        exception: { values: [{ type: 'TypeError', value: 'raw error text' }] },
      } as never)
    ).toMatchObject({ type: undefined, exception: { values: [{ type: 'TypeError' }] } });

    const error = new Error('provider-private-sentinel');
    const request = {
      path: '/private?secret=private',
      method: 'POST',
      headers: { authorization: 'header-private' },
    };
    const context = {
      routerKind: 'App Router',
      routePath: '/app/[slug]',
      routeType: 'render',
      revalidateReason: undefined,
    } as const;
    await instrumentation.onRequestError?.(error, request, context);
    expect(fakeSentry.captureRequestError).toHaveBeenCalledWith(error, request, {
      routerKind: context.routerKind,
      routePath: context.routePath,
      routeType: context.routeType,
    });
  });
});
