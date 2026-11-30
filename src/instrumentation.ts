import type { Instrumentation } from 'next';
import { isObservabilityEnabled } from './lib/observabilityPrivacy';

function serverObservabilityIsEnabled(): boolean {
  return isObservabilityEnabled({
    nodeEnv: process.env.NODE_ENV,
    appMode: process.env.NEXT_PUBLIC_APP_MODE,
    enabled: process.env.SAMIATI_ENABLE_OBSERVABILITY,
    dsn: process.env.SENTRY_DSN,
  });
}

export async function register(): Promise<void> {
  if (!serverObservabilityIsEnabled()) return;

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
    return;
  }

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (!serverObservabilityIsEnabled()) return;

  try {
    const Sentry = await import('@sentry/nextjs');
    Sentry.captureRequestError(
      error,
      { path: request.path, method: request.method, headers: request.headers },
      {
        routerKind: context.routerKind,
        routePath: context.routePath,
        routeType: context.routeType,
      }
    );
  } catch {
    // Monitoring errors must not change Next.js request error handling.
  }
};
