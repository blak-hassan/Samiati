import * as Sentry from '@sentry/nextjs';
import { initializeObservability } from './src/lib/observabilityPrivacy';

initializeObservability(
  {
    nodeEnv: process.env.NODE_ENV,
    appMode: process.env.NEXT_PUBLIC_APP_MODE,
    enabled: process.env.SAMIATI_ENABLE_OBSERVABILITY,
    dsn: process.env.SENTRY_DSN,
  },
  Sentry
);
