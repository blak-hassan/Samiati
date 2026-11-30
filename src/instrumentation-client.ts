import * as Sentry from '@sentry/nextjs';
import { initializeObservability } from './lib/observabilityPrivacy';

initializeObservability(
  {
    nodeEnv: process.env.NODE_ENV,
    appMode: process.env.NEXT_PUBLIC_APP_MODE,
    enabled: process.env.NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY,
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  },
  Sentry,
  () => [Sentry.globalHandlersIntegration({ onerror: true, onunhandledrejection: true })]
);
