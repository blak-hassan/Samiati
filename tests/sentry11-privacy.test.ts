import { BrowserClient, defaultStackParser } from '@sentry/browser';
import { Scope, logger, metrics, startSpan, withScope, type Envelope } from '@sentry/core';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createObservabilityOptions } from '../src/lib/observabilityPrivacy';

const TEST_DSN = 'https://public@example.invalid/1';

async function withIsolatedClient(
  run: (client: BrowserClient, envelopes: Envelope[]) => Promise<void>
) {
  const envelopes: Envelope[] = [];
  const originalFetch = globalThis.fetch;
  let attemptedNetwork = false;
  globalThis.fetch = (() => {
    attemptedNetwork = true;
    throw new Error('Network disabled in SDK privacy regression');
  }) as typeof fetch;
  const { defaultIntegrations, tunnel, ...options } = createObservabilityOptions(TEST_DSN);
  expect(defaultIntegrations).toBe(false);
  expect(tunnel).toBeUndefined();
  let client: BrowserClient | undefined;
  try {
    client = new BrowserClient({
      ...options,
      stackParser: defaultStackParser,
      integrations: [],
      transport: () => ({
        send: (envelope) => {
          envelopes.push(envelope);
          return Promise.resolve({ statusCode: 200 });
        },
        flush: () => Promise.resolve(true),
      }),
    });
    client.init();
    await run(client, envelopes);
    expect(attemptedNetwork).toBe(false);
  } finally {
    try {
      await client?.close(2_000);
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
}

describe('installed Sentry 11 client privacy boundary', () => {
  it('keeps the actual Next Node wrapper error-only despite an ambient tracing rate', () => {
    const policyUrl = pathToFileURL(resolve('src/lib/observabilityPrivacy.ts')).href;
    const script = `
      import * as Sentry from '@sentry/nextjs';
      import { createObservabilityOptions } from ${JSON.stringify(policyUrl)};
      const envelopes = [];
      let networkAttempts = 0;
      globalThis.fetch = () => { networkAttempts++; throw new Error('Network disabled'); };
      const client = Sentry.init({
        ...createObservabilityOptions('https://public@example.invalid/1'),
        transport: () => ({
          send: envelope => { envelopes.push(envelope); return Promise.resolve({statusCode:200}); },
          flush: () => Promise.resolve(true),
        }),
      });
      let recording = false;
      Sentry.startSpan({ name:'node-trace-private-sentinel', op:'test' }, span => { recording = span.isRecording(); });
      Sentry.logger.info('node-log-private-sentinel');
      Sentry.metrics.count('node-metric-private-sentinel', 1);
      Sentry.captureEvent({ type:'transaction', transaction:'node-transaction-private-sentinel', start_timestamp:1, timestamp:2 });
      await client.flush(2000);
      const options = client.getOptions();
      console.log(JSON.stringify({
        rate: options.tracesSampleRate,
        samplerRate: options.tracesSampler?.({parentSampled:true,name:'test',attributes:{},inheritOrSampleWith:()=>1}),
        openTelemetrySetup: options.enableOpenTelemetrySetup,
        recording,
        items: envelopes.flatMap(([,items]) => items.map(([header]) => header.type)),
        networkAttempts,
      }));
      await client.close(2000);
    `;
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      timeout: 15_000,
      maxBuffer: 64 * 1024,
      env: { ...process.env, NODE_ENV: 'test', SENTRY_TRACES_SAMPLE_RATE: '1' },
    });
    expect(child.error).toBeUndefined();
    expect(child.status, child.stderr).toBe(0);
    expect(JSON.parse(child.stdout.trim())).toEqual({
      rate: 0,
      samplerRate: 0,
      openTelemetrySetup: false,
      recording: false,
      items: [],
      networkAttempts: 0,
    });
  }, 20_000); // The isolated Next SDK boot has its own 15-second process limit.

  it('drops explicit SDK logs, metrics and legacy transactions without auxiliary reports', async () => {
    await withIsolatedClient(async (client, envelopes) => {
      const scope = new Scope();
      scope.setClient(client);
      logger.info('log-private-sentinel', { prompt: 'log-attribute-private-sentinel' }, { scope });
      metrics.count('metric-private-sentinel', 1, {
        scope,
        attributes: { prompt: 'metric-attribute-private-sentinel' },
      });
      client.captureEvent(
        {
          type: 'transaction',
          transaction: 'transaction-private-sentinel',
          start_timestamp: 1,
          timestamp: 2,
          contexts: { trace: { trace_id: 'a'.repeat(32), span_id: 'b'.repeat(16) } },
        },
        undefined,
        scope
      );
      expect(await client.flush(2_000)).toBe(true);
      expect(envelopes.flatMap(([, items]) => items.map(([header]) => header.type))).toEqual([]);
    });
  });

  it('refuses a sampled incoming trace even when its parent requests sampling', async () => {
    await withIsolatedClient(async (client, envelopes) => {
      const scope = new Scope();
      scope.setClient(client);
      scope.setPropagationContext({
        ...scope.getPropagationContext(),
        sampled: true,
        traceId: 'a'.repeat(32),
        parentSpanId: 'b'.repeat(16),
      });
      let recording: boolean | undefined;
      withScope(scope, () =>
        startSpan({ name: 'trace-private-sentinel', op: 'test' }, (span) => {
          recording = span.isRecording();
        })
      );
      expect(await client.flush(2_000)).toBe(true);
      expect(recording).toBe(false);
      expect(envelopes.flatMap(([, items]) => items.map(([header]) => header.type))).toEqual([]);
    });
  });

  it('sends only the allowlisted error envelope through an isolated in-memory transport', async () => {
    const envelopes: Envelope[] = [];
    const networkAttempts: string[] = [];
    const { defaultIntegrations, tunnel, ...clientOptions } = createObservabilityOptions(TEST_DSN);
    expect(defaultIntegrations).toBe(false);
    expect(tunnel).toBeUndefined();
    const client = new BrowserClient({
      ...clientOptions,
      stackParser: defaultStackParser,
      integrations: [],
      transport: () => ({
        send(envelope) {
          envelopes.push(envelope);
          return Promise.resolve({ statusCode: 200 });
        },
        flush: () => Promise.resolve(true),
      }),
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL) => {
      networkAttempts.push(String(input));
      throw new Error('Sentry privacy test attempted network access');
    }) as typeof fetch;

    try {
      client.init();

      const resolvedCollection = client.getDataCollectionOptions();
      expect(resolvedCollection).toMatchObject({
        userInfo: false,
        cookies: false,
        httpHeaders: { request: false, response: false },
        httpBodies: [],
        urlQueryParams: false,
        databaseQueryData: false,
        queues: false,
        graphQL: { document: false, variables: false },
        genAI: { inputs: false, outputs: false },
        mcp: { inputs: false, outputs: false },
        stackFrameVariables: false,
        frameContextLines: 0,
      });
      expect(client.getOptions()).toMatchObject({
        integrations: [],
        tracePropagationTargets: [],
        tracesSampleRate: 0,
        traceLifecycle: 'static',
        enableOpenTelemetrySetup: false,
        sendClientReports: false,
        profileSessionSampleRate: 0,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
      });
      expect(client.getOptions()).not.toHaveProperty('sendDefaultPii');
      expect(client.getOptions()).not.toHaveProperty('enableLogs');
      expect(client.getOptions()).not.toHaveProperty('enableMetrics');
      expect(
        client.getOptions().tracesSampler?.({
          parentSampled: true,
          name: 'test',
          attributes: {},
          inheritOrSampleWith: () => 1,
        })
      ).toBe(0);

      const scope = new Scope()
        .addAttachment({
          filename: 'scope-private-sentinel.txt',
          data: 'scope-bytes-private-sentinel',
        })
        .setUser({
          id: 'user-private-sentinel',
          email: 'email-private-sentinel@example.test',
          ip_address: '203.0.113.19',
        })
        .setTag('private-tag', 'tag-private-sentinel')
        .setExtra('prompt', 'extra-private-sentinel')
        .setContext('private', { value: 'context-private-sentinel' })
        .addBreadcrumb({
          message: 'breadcrumb-private-sentinel',
          data: { key: 'crumb-private-sentinel' },
        })
        .addEventProcessor((event) => ({
          ...event,
          request: {
            url: 'https://example.test/private?token=query-private-sentinel',
            headers: {
              authorization: 'header-private-sentinel',
              cookie: 'cookie-private-sentinel',
            },
            cookies: { session: 'cookie-private-sentinel' },
            data: 'body-private-sentinel',
          },
        }));

      client.captureException(
        new Error('error-private-sentinel'),
        {
          attachments: [
            { filename: 'hint-private-sentinel.txt', data: 'hint-bytes-private-sentinel' },
          ],
        },
        scope
      );
      expect(await client.flush(2_000)).toBe(true);

      expect(networkAttempts).toEqual([]);
      expect(envelopes).toHaveLength(1);
      const eventItems = envelopes[0][1].filter(([header]) => header.type === 'event');
      expect(eventItems).toHaveLength(1);
      const event = eventItems[0][1] as Record<string, unknown>;
      expect(event).toMatchObject({
        platform: 'javascript',
        exception: { values: [{ type: 'Error' }] },
      });
      expect(event).not.toHaveProperty('request');
      expect(event).not.toHaveProperty('user');
      expect(event).not.toHaveProperty('tags');
      expect(event).not.toHaveProperty('extra');
      expect(event).not.toHaveProperty('contexts.private');
      expect(event).not.toHaveProperty('breadcrumbs');
      expect(event).not.toHaveProperty('spans');

      const envelopeText = JSON.stringify(envelopes, (_key, value) =>
        value instanceof Uint8Array ? new TextDecoder().decode(value) : value
      );
      for (const sentinel of [
        'error-private-sentinel',
        'user-private-sentinel',
        'email-private-sentinel',
        '203.0.113.19',
        'tag-private-sentinel',
        'extra-private-sentinel',
        'context-private-sentinel',
        'breadcrumb-private-sentinel',
        'crumb-private-sentinel',
        'query-private-sentinel',
        'header-private-sentinel',
        'cookie-private-sentinel',
        'body-private-sentinel',
        'scope-private-sentinel',
        'scope-bytes-private-sentinel',
        'hint-private-sentinel',
        'hint-bytes-private-sentinel',
      ]) {
        expect(envelopeText).not.toContain(sentinel);
      }
      expect(envelopes.flatMap(([, items]) => items.map(([header]) => header.type))).toEqual([
        'event',
      ]);
    } finally {
      try {
        await client.close(2_000);
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
  });
});
