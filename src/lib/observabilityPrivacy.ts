import type { ErrorEvent, EventHint, Integration, Options } from '@sentry/core';

export type ObservabilityEnvironment = {
  nodeEnv?: string;
  appMode?: string;
  enabled?: string;
  dsn?: string;
};

export type ObservabilitySdk = {
  init: (options: ObservabilityOptions) => unknown;
};

export type ObservabilityOptions = Options & {
  enableOpenTelemetrySetup: false;
  profileSessionSampleRate: 0;
  replaysSessionSampleRate: 0;
  replaysOnErrorSampleRate: 0;
};

const SAFE_ERROR_TYPES = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'URIError',
  'EvalError',
  'AggregateError',
  'AbortError',
  'NetworkError',
]);

const SAFE_LEVELS = new Set(['fatal', 'error', 'warning', 'log', 'info', 'debug']);

export function isObservabilityEnabled(environment: ObservabilityEnvironment): boolean {
  return (
    environment.nodeEnv === 'production' &&
    environment.appMode === 'live' &&
    environment.enabled === 'true' &&
    typeof environment.dsn === 'string' &&
    environment.dsn.length > 0
  );
}

export function createObservabilityOptions(dsn: string): ObservabilityOptions {
  return {
    dsn,
    enabled: true,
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
    defaultIntegrations: false,
    integrations: [],
    tracePropagationTargets: [],
    // Rate blocks the Node env fallback; sampler vetoes inherited parent sampling.
    tracesSampleRate: 0,
    tracesSampler: () => 0,
    enableOpenTelemetrySetup: false,
    traceLifecycle: 'static',
    sendClientReports: false,
    profileSessionSampleRate: 0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeSend: sanitizeErrorEvent,
    beforeSendLog: () => null,
    beforeSendMetric: () => null,
    beforeSendTransaction: () => null,
    beforeBreadcrumb: () => null,
  };
}

export function initializeObservability(
  environment: ObservabilityEnvironment,
  sdk: ObservabilitySdk,
  errorIntegrations: () => Integration[] = () => []
): boolean {
  if (!isObservabilityEnabled(environment)) return false;
  try {
    sdk.init({
      ...createObservabilityOptions(environment.dsn!),
      integrations: errorIntegrations(),
    });
    return true;
  } catch {
    // A broken telemetry integration must never prevent application startup.
    return false;
  }
}

function safeSourceLocation(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1000) return null;

  let candidate = value;
  const bundledSource = candidate.match(
    /^webpack-internal:\/\/\/(?:\([A-Za-z0-9_/-]+\)\/)?\.\/(src\/[^?#]+)(?:[?#].*)?$/
  );
  if (bundledSource) candidate = bundledSource[1];

  if (
    !candidate.startsWith('src/') ||
    candidate.includes('..') ||
    candidate.includes('[') ||
    candidate.includes(']') ||
    !/^src\/[A-Za-z0-9_./-]+\.(?:[cm]?[jt]sx?)$/.test(candidate)
  ) {
    return null;
  }

  return candidate.slice(0, 180);
}

function safeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function sanitizeExceptionValues(event: ErrorEvent): ErrorEvent['exception'] | undefined {
  const values = event.exception?.values;
  if (!Array.isArray(values)) return undefined;

  const sanitized = values.slice(0, 5).map((exception) => {
    const type =
      typeof exception?.type === 'string' && SAFE_ERROR_TYPES.has(exception.type)
        ? exception.type
        : 'Error';
    const frames = exception?.stacktrace?.frames;
    const safeFrames = Array.isArray(frames)
      ? frames.slice(-30).flatMap((frame) => {
          const filename = safeSourceLocation(frame?.filename ?? frame?.abs_path);
          if (!filename) return [];

          const line = safeInteger(frame.lineno);
          const column = safeInteger(frame.colno);
          return [
            {
              filename,
              ...(line === undefined ? {} : { lineno: line }),
              ...(column === undefined ? {} : { colno: column }),
            },
          ];
        })
      : [];

    return {
      type,
      ...(safeFrames.length === 0 ? {} : { stacktrace: { frames: safeFrames } }),
    };
  });

  return sanitized.length > 0 ? { values: sanitized } : undefined;
}

/** Return a strict safe event envelope; SDK payloads and failure paths are never passed through. */
export function sanitizeErrorEvent(event: ErrorEvent, hint?: EventHint): ErrorEvent | null {
  try {
    // Attachments are appended after event processing and bypass the event allowlist.
    if (hint) hint.attachments = [];
    const exception = sanitizeExceptionValues(event);
    if (!exception) return null;

    return {
      type: undefined,
      ...(typeof event.event_id === 'string' && /^[a-f0-9]{16,64}$/i.test(event.event_id)
        ? { event_id: event.event_id }
        : {}),
      ...(typeof event.timestamp === 'number' && Number.isFinite(event.timestamp)
        ? { timestamp: event.timestamp }
        : {}),
      ...(typeof event.level === 'string' && SAFE_LEVELS.has(event.level)
        ? { level: event.level }
        : {}),
      platform: 'javascript',
      exception,
    };
  } catch {
    // If a provider event is malformed, drop it rather than risking an unredacted fallback.
    return null;
  }
}
