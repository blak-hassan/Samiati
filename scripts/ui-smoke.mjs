import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS = 30_000;
const MAX_BODY_BYTES = 256 * 1024;

/** @typedef {{ path: string, redirectPaths: readonly string[] }} SmokeRoute */
/** @typedef {{ path: string, status: number | null, ok: boolean, reason: string }} SmokeResult */
/** @typedef {(input: URL, options?: RequestInit) => Promise<Response>} SmokeFetch */

// Deliberately public routes only. The first two routes have the documented
// app redirect to the signed-in dashboard; this check does not follow it.
export const SMOKE_ROUTES = Object.freeze([
  Object.freeze({ path: '/', redirectPaths: ['/dashboard'] }),
  Object.freeze({ path: '/onboarding', redirectPaths: ['/dashboard'] }),
  Object.freeze({ path: '/languages', redirectPaths: [] }),
  Object.freeze({ path: '/waitlist', redirectPaths: [] }),
]);

const RUNTIME_ERROR_MARKERS = [
  'data-next-error-message',
  'id="__next_error__"',
  "id='__next_error__'",
];

export function validateOrigin(value) {
  if (typeof value !== 'string' || value.length === 0 || value !== value.trim()) {
    throw new TypeError('invalid-origin');
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError('invalid-origin');
  }

  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname !== '/' && parsed.pathname !== '')
  ) {
    throw new TypeError('invalid-origin');
  }

  return parsed.origin;
}

function hasRuntimeErrorMarker(html) {
  return RUNTIME_ERROR_MARKERS.some((marker) => html.includes(marker));
}

async function readBodyPrefix(response, limit = MAX_BODY_BYTES) {
  if (!response.body) return '';

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (bytes < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = limit - bytes;
      const chunk = value.subarray(0, remaining);
      bytes += chunk.byteLength;
      text += decoder.decode(chunk, { stream: bytes < limit });
      if (chunk.byteLength < value.byteLength) break;
    }
    text += decoder.decode();
  } finally {
    if (bytes >= limit) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return text;
}

function classifyRedirect(response, route, origin) {
  if (![307, 308].includes(response.status)) return 'unexpected-status';
  const location = response.headers.get('location');
  if (!location) return 'missing-location';

  let destination;
  try {
    destination = new URL(location, origin);
  } catch {
    return 'invalid-redirect';
  }

  if (destination.username || destination.password) return 'invalid-redirect';
  if (destination.origin !== origin) return 'external-redirect';
  if (!route.redirectPaths.includes(destination.pathname)) return 'unexpected-redirect';
  return `redirect:${destination.pathname}`;
}

async function checkRoute(route, origin, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  timer.unref?.();

  try {
    const response = await fetchImpl(new URL(route.path, origin), {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { accept: 'text/html' },
    });

    if ([307, 308].includes(response.status)) {
      const reason = classifyRedirect(response, route, origin);
      return {
        path: route.path,
        status: response.status,
        ok: reason.startsWith('redirect:'),
        reason,
      };
    }
    if (response.status !== 200) {
      return { path: route.path, status: response.status, ok: false, reason: 'unexpected-status' };
    }

    const html = await readBodyPrefix(response);
    if (hasRuntimeErrorMarker(html)) {
      return { path: route.path, status: response.status, ok: false, reason: 'next-runtime-error' };
    }
    return { path: route.path, status: response.status, ok: true, reason: 'ok' };
  } catch {
    return {
      path: route.path,
      status: null,
      ok: false,
      reason: timedOut ? 'timeout' : 'network-error',
    };
  } finally {
    clearTimeout(timer);
    // Release unread redirect/error streams as well as completed requests.
    // Headers alone must not leave an open response keeping the CLI alive.
    controller.abort();
  }
}

/**
 * @param {{ origin?: string, fetchImpl?: SmokeFetch, timeoutMs?: number, routes?: readonly SmokeRoute[] }} [options]
 * @returns {Promise<SmokeResult[]>}
 */
export async function runSmokeCheck({
  origin: originValue,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  routes = SMOKE_ROUTES,
} = {}) {
  const origin = validateOrigin(originValue);
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch-unavailable');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new TypeError('invalid-timeout');
  }

  return Promise.all(routes.map((route) => checkRoute(route, origin, fetchImpl, timeoutMs)));
}

export function formatResults(results) {
  return results.map(({ path, status, ok, reason }) =>
    JSON.stringify({ path, status, result: ok ? 'pass' : 'fail', reason })
  );
}

function isMainModule() {
  return (
    Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
  );
}

async function main() {
  const originValue = process.argv[2];
  let results;
  try {
    results = await runSmokeCheck({ origin: originValue });
  } catch (error) {
    const reason =
      error instanceof TypeError && error.message === 'fetch-unavailable'
        ? 'fetch-unavailable'
        : error instanceof TypeError && error.message === 'invalid-timeout'
          ? 'invalid-timeout'
          : 'invalid-origin';
    console.log(JSON.stringify({ path: null, status: null, result: 'fail', reason }));
    process.exitCode = 1;
    return;
  }

  for (const line of formatResults(results)) console.log(line);
  if (results.some((result) => !result.ok)) process.exitCode = 1;
}

if (isMainModule()) await main();
