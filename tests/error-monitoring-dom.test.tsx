// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GlobalError from '../src/app/global-error';

const sdk = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock('@sentry/nextjs', () => sdk);

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root;
beforeEach(() => {
  root = createRoot(document);
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'live');
  vi.stubEnv('NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY', 'true');
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://fake@example.invalid/1');
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe('global error recovery', () => {
  it('captures after mounting and invokes Next retry without exposing the error', async () => {
    const error = new Error('private-question-sentinel');
    const retry = vi.fn();
    expect(sdk.captureException).not.toHaveBeenCalled();
    await act(async () => root.render(<GlobalError error={error} retry={retry} />));
    expect(sdk.captureException).toHaveBeenCalledExactlyOnceWith(error);
    expect(document.body.textContent).not.toContain('private-question-sentinel');
    await act(async () => document.querySelector('button')!.click());
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders unknown thrown values and stays silent in demo with ambient keys', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_MODE', 'demo');
    await act(async () => root.render(<GlobalError error={null} retry={vi.fn()} />));
    expect(document.body.textContent).toContain('Try again');
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it('keeps recovery usable when reporting throws', async () => {
    sdk.captureException.mockImplementationOnce(() => {
      throw new Error('private-reporting-failure');
    });
    const retry = vi.fn();
    await act(async () => root.render(<GlobalError error="unknown error" retry={retry} />));
    await act(async () => document.querySelector('button')!.click());
    expect(retry).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toContain('private-reporting-failure');
  });
});
