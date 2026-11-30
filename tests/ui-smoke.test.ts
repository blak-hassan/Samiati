import { describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { formatResults, runSmokeCheck, validateOrigin } from '../scripts/ui-smoke.mjs';

const response = (status: number, body = '', headers?: HeadersInit) =>
  new Response(body, { status, headers });

describe('ui smoke runner', () => {
  it('accepts intentional root and onboarding dashboard redirects without following them', async () => {
    const fetchMock = vi.fn(async (input: URL, options?: RequestInit) => {
      expect(options?.redirect).toBe('manual');
      if (input.pathname === '/' || input.pathname === '/onboarding') {
        return response(307, '', { location: '/dashboard?private=do-not-print' });
      }
      return response(200, '<html>ready</html>');
    });

    const results = await runSmokeCheck({
      origin: 'https://staging.example',
      fetchImpl: fetchMock,
    });

    expect(results.every((result) => result.ok)).toBe(true);
    expect(results.slice(0, 2).map((result) => result.reason)).toEqual([
      'redirect:/dashboard',
      'redirect:/dashboard',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls.every(([, options]) => options?.redirect === 'manual')).toBe(true);
  });

  it('accepts a direct 200 for routes with an optional redirect', async () => {
    const results = await runSmokeCheck({
      origin: 'http://localhost:3100',
      fetchImpl: vi.fn(async () => response(200, '<html>ready</html>')),
      routes: [{ path: '/', redirectPaths: ['/dashboard'] }],
    });
    expect(results).toEqual([{ path: '/', status: 200, ok: true, reason: 'ok' }]);
  });

  it('fails an unapproved same-origin redirect and a foreign redirect safely', async () => {
    const route = { path: '/', redirectPaths: ['/dashboard'] };
    const sameOrigin = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [route],
      fetchImpl: vi.fn(async () => response(308, '', { location: '/sign-in?token=hidden' })),
    });
    const foreign = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [route],
      fetchImpl: vi.fn(async () =>
        response(307, '', { location: 'https://other.example/login?secret=x' })
      ),
    });

    expect(sameOrigin[0]).toMatchObject({ ok: false, reason: 'unexpected-redirect' });
    expect(foreign[0]).toMatchObject({ ok: false, reason: 'external-redirect' });
    expect(formatResults([...sameOrigin, ...foreign]).join('\n')).not.toMatch(
      /token=hidden|secret=x/
    );
  });

  it('rejects a credential-bearing redirect even when its origin and path match', async () => {
    const results = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [{ path: '/', redirectPaths: ['/dashboard'] }],
      fetchImpl: vi.fn(async () =>
        response(307, '', { location: 'https://private:sentinel@staging.example/dashboard' })
      ),
    });
    expect(results[0]).toMatchObject({ ok: false, reason: 'invalid-redirect' });
    expect(formatResults(results).join('\n')).not.toContain('sentinel');
  });

  it.each([200, 307, 503])('closes the transport lifecycle after HTTP %s', async (status) => {
    let signal: AbortSignal | null | undefined;
    const results = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [{ path: '/', redirectPaths: ['/dashboard'] }],
      fetchImpl: vi.fn(async (_url: URL, options?: RequestInit) => {
        signal = options?.signal;
        return response(status, '<html>ready</html>', { location: '/dashboard' });
      }),
    });
    expect(results).toHaveLength(1);
    expect(signal?.aborted).toBe(true);
  });

  it.each([false, true])(
    'runs the real CLI with mocked fetch and sets failure exit: %s',
    (fail) => {
      const filename = resolve('scripts/ui-smoke.mjs');
      const entry = pathToFileURL(filename).href;
      const script = `
      globalThis.fetch = async () => new Response(${JSON.stringify(fail ? 'private-body-sentinel' : '<html>ready</html>')}, { status: ${fail ? 503 : 200} });
      process.argv = [process.execPath, ${JSON.stringify(filename)}, 'https://staging.example'];
      await import(${JSON.stringify(entry)});
    `;
      const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
        encoding: 'utf8',
        timeout: 5000,
      });
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(fail ? 1 : 0);
      const rows = result.stdout
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((row) => row.result === (fail ? 'fail' : 'pass'))).toBe(true);
      expect(result.stdout + result.stderr).not.toContain('private-body-sentinel');
    }
  );

  it('fails non-200 statuses and Next runtime error HTML', async () => {
    const statuses = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [{ path: '/languages', redirectPaths: [] }],
      fetchImpl: vi.fn(async () => response(503, 'provider-secret-response')),
    });
    const runtime = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [{ path: '/waitlist', redirectPaths: [] }],
      fetchImpl: vi.fn(async () => response(200, '<html data-next-error-message="private error">')),
    });

    expect(statuses[0]).toMatchObject({ status: 503, ok: false, reason: 'unexpected-status' });
    expect(runtime[0]).toMatchObject({ status: 200, ok: false, reason: 'next-runtime-error' });
    expect(formatResults([...statuses, ...runtime]).join('\n')).not.toMatch(
      /provider-secret|private error/
    );
  });

  it('classifies network errors without printing thrown error text', async () => {
    const results = await runSmokeCheck({
      origin: 'https://staging.example',
      routes: [{ path: '/', redirectPaths: [] }],
      fetchImpl: vi.fn(async () => {
        throw new Error('authorization=sentinel-secret');
      }),
    });

    expect(results[0]).toMatchObject({ ok: false, reason: 'network-error' });
    expect(formatResults(results).join('\n')).not.toContain('sentinel-secret');
  });

  it('aborts a hung mocked request at the configured timeout', async () => {
    const fetchMock = vi.fn(
      (_input: URL, options?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          options?.signal?.addEventListener(
            'abort',
            () => reject(new Error('private timeout detail')),
            {
              once: true,
            }
          );
        })
    );

    const results = await runSmokeCheck({
      origin: 'https://staging.example',
      timeoutMs: 5,
      routes: [{ path: '/', redirectPaths: [] }],
      fetchImpl: fetchMock,
    });

    expect(results[0]).toMatchObject({ ok: false, reason: 'timeout', status: null });
    expect(formatResults(results).join('\n')).not.toContain('private timeout detail');
  });

  it.each([
    'https://user:pass@staging.example',
    'https://staging.example/path',
    'https://staging.example?token=secret',
    'https://staging.example#fragment',
    'ftp://staging.example',
    'https://staging.example;@attacker.example',
  ])('rejects an invalid origin without fetching: %s', async (origin) => {
    const fetchMock = vi.fn();
    await expect(runSmokeCheck({ origin, fetchImpl: fetchMock })).rejects.toThrow('invalid-origin');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects missing origin and invalid timeout before any fetch', async () => {
    const fetchMock = vi.fn();
    await expect(runSmokeCheck({ fetchImpl: fetchMock })).rejects.toThrow('invalid-origin');
    await expect(
      runSmokeCheck({ origin: 'https://staging.example', timeoutMs: 30_001, fetchImpl: fetchMock })
    ).rejects.toThrow('invalid-timeout');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('exports the origin validator and does not execute a request on module import', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(validateOrigin('https://staging.example/')).toBe('https://staging.example');
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
