// Publisher photo hosts used by the live Discover feed (Capital FM now uses
// capitalfm.africa). Allow them for images only.
export const DISCOVER_IMAGE_SOURCES = [
  'https://www.kbc.co.ke',
  'https://kbc.co.ke',
  'https://capitalfm.africa',
  'https://www.capitalfm.africa',
  'https://cdn.standardmedia.co.ke',
  'https://d1qw3p19ag2ajj.cloudfront.net',
  'https://africanarguments.org',
  'https://techcabal.com',
  'https://brittlepaper.com',
  'https://nation.africa',
  'https://www.nation.africa',
];

const BASE_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://js.sentry-cdn.com https://browser.sentry-cdn.com https://challenges.cloudflare.com https://*.clerk.accounts.dev https://*.clerk.dev",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://*.convex.cloud https://*.googleusercontent.com https://api.dicebear.com https://www.google.com https://*.vercel.app https://img.clerk.com https://*.clerk.accounts.dev https://*.clerk.dev",
  "font-src 'self' https://fonts.gstatic.com",
  "connect-src 'self' https://*.convex.cloud https://*.sentry.io https://*.googleapis.com https://*.clerk.accounts.dev https://*.clerk.dev",
  "media-src 'self' blob:",
  "frame-src 'self' https://challenges.cloudflare.com https://*.clerk.accounts.dev https://*.clerk.dev",
  "frame-ancestors 'none'",
];

function parseConfiguredOrigin(environment, name) {
  const raw = environment[name];
  if (raw === undefined || raw === '') return null;
  const originMatch = typeof raw === 'string' ? raw.match(/^https?:\/\/([^/?#]+)\/?$/i) : null;
  const rawAuthority = originMatch?.[1] ?? '';
  if (
    typeof raw !== 'string' ||
    raw !== raw.trim() ||
    /[\u0000-\u0020\u007f;]/.test(raw) ||
    rawAuthority.includes('@') ||
    !originMatch
  ) {
    throw new Error(`Invalid ${name}; expected an HTTPS origin.`);
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Invalid ${name}; expected an HTTPS origin.`);
  }
  const developmentLoopback =
    name === 'NEXT_PUBLIC_CONVEX_URL' &&
    environment.NODE_ENV === 'development' &&
    url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !developmentLoopback) ||
    !url.hostname ||
    !/^(?:[A-Za-z0-9._-]+|\[[0-9A-Fa-f:.]+\])$/.test(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.origin === 'null'
  ) {
    throw new Error(`Invalid ${name}; expected an HTTPS origin.`);
  }
  return url;
}

/** @param {Record<string, string | undefined>} environment */
export function buildSecurityHeaders(environment) {
  const convex = parseConfiguredOrigin(environment, 'NEXT_PUBLIC_CONVEX_URL');
  const clerk = parseConfiguredOrigin(environment, 'CLERK_ISSUER_URL');
  const development = environment.NODE_ENV === 'development';
  const directives = new Map(
    BASE_DIRECTIVES.map((directive) => {
      const [name, ...sources] = directive.split(' ');
      return [name, sources];
    })
  );
  directives.get('img-src')?.push(...DISCOVER_IMAGE_SOURCES);

  if (convex) {
    directives.get('connect-src')?.push(convex.origin);
    directives
      .get('connect-src')
      ?.push(`${convex.protocol === 'https:' ? 'wss:' : 'ws:'}//${convex.host}`);
  }
  if (clerk) {
    for (const name of ['script-src', 'connect-src', 'img-src', 'frame-src']) {
      directives.get(name)?.push(clerk.origin);
    }
  }
  if (development) {
    directives
      .get('connect-src')
      ?.push('http://127.0.0.1:*', 'http://localhost:*', 'ws://127.0.0.1:*', 'ws://localhost:*');
  }

  const contentSecurityPolicy = [...directives]
    .map(([name, sources]) => `${name} ${[...new Set(sources)].join(' ')}`)
    .join('; ');

  return [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Content-Security-Policy', value: contentSecurityPolicy },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
  ];
}
