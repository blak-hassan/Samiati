'use client';

import { useEffect } from 'react';
import { isObservabilityEnabled } from '../lib/observabilityPrivacy';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const enabled = isObservabilityEnabled({
      nodeEnv: process.env.NODE_ENV,
      appMode: process.env.NEXT_PUBLIC_APP_MODE,
      enabled: process.env.NEXT_PUBLIC_SAMIATI_ENABLE_OBSERVABILITY,
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    });
    if (!enabled) return;
    let active = true;
    void import('@sentry/nextjs')
      .then((Sentry) => {
        if (!active) return;
        try {
          Sentry.captureException(error);
        } catch {
          // Reporting must never break the recovery screen.
        }
      })
      .catch(() => {
        // Reporting must never break the recovery screen.
      });
    return () => {
      active = false;
    };
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--background, #2b1e19)',
          color: 'var(--foreground, #faf9f6)',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
        }}
      >
        <main
          id="main-content"
          style={{
            width: 'min(100% - 32px, 32rem)',
            boxSizing: 'border-box',
            padding: 24,
            border: '1px solid var(--border, #654f42)',
            borderRadius: 18,
            background: 'var(--card, #42342b)',
          }}
        >
          <h1
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: 36,
              fontWeight: 400,
              margin: '0 0 12px',
            }}
          >
            Something went wrong
          </h1>
          <p
            style={{
              color: 'var(--muted-foreground, #d6c4b6)',
              margin: 0,
              lineHeight: 1.6,
              fontSize: 14,
            }}
          >
            The app hit an unexpected error while loading. Reload the page or try again.
          </p>
          <button
            type="button"
            onClick={retry}
            style={{
              marginTop: 24,
              background: 'var(--primary, #a94f1d)',
              color: 'var(--primary-foreground, #ffffff)',
              fontWeight: 600,
              fontSize: 14,
              border: 'none',
              borderRadius: 12,
              minHeight: 44,
              padding: '8px 16px',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
