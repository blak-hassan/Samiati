import { initializeObservability, isObservabilityEnabled } from './lib/observabilityPrivacy';

const observabilityEnvironment = {
  nodeEnv: process.env.NODE_ENV,
  appMode: process.env.NEXT_PUBLIC_APP_MODE,
  enabled: process.env.NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY,
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
};

if (isObservabilityEnabled(observabilityEnvironment)) {
  const Sentry = await import('@sentry/nextjs');
  initializeObservability(observabilityEnvironment, Sentry, () => [
    Sentry.globalHandlersIntegration({ onerror: true, onunhandledrejection: true }),
  ]);
}
