import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';
import { validateDeploymentEnvironment } from './config/deployment.mjs';
import { buildSecurityHeaders } from './config/securityHeaders.mjs';

if (process.env.NODE_ENV === 'production') {
  const preflight = validateDeploymentEnvironment(process.env, { productionBuild: true });
  if (!preflight.valid) {
    throw new Error(
      `Web deployment preflight failed:\n${preflight.diagnostics.map((item) => `- ${item}`).join('\n')}`
    );
  }
}

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.100.5'],
  // Security headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: buildSecurityHeaders(process.env),
      },
    ];
  },
  // Image optimization security — restricted to known domains
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'api.dicebear.com',
      },
      {
        protocol: 'https',
        hostname: 'www.google.com',
      },
      {
        protocol: 'https',
        hostname: '*.vercel.app',
      },
      {
        protocol: 'https',
        hostname: 'img.clerk.accounts.dev',
      },
    ],
  },
};

const allowSentryBuildPublish =
  process.env.NODE_ENV === 'production' &&
  process.env.NEXT_PUBLIC_APP_MODE === 'live' &&
  process.env.SAMIATI_ENABLE_SOURCE_MAP_UPLOAD === 'true';

export default withSentryConfig(nextConfig, {
  silent: true,
  telemetry: false,
  sourcemaps: { disable: !allowSentryBuildPublish },
  release: { create: allowSentryBuildPublish, finalize: allowSentryBuildPublish },
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
});
