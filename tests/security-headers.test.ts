import { describe, expect, it } from 'vitest';
import { buildSecurityHeaders } from '../config/securityHeaders.mjs';

const fixture = {
  NODE_ENV: 'production',
  NEXT_PUBLIC_CONVEX_URL: 'https://staging.convex.example:8443',
  CLERK_ISSUER_URL: 'https://login.example.test',
};

function csp(environment: Record<string, string | undefined> = fixture) {
  const header = buildSecurityHeaders(environment).find(
    (candidate) => candidate.key === 'Content-Security-Policy'
  );
  if (!header) throw new Error('CSP header missing');
  return header.value;
}

function sources(policy: string, directive: string) {
  return (
    policy
      .split('; ')
      .find((part) => part.startsWith(`${directive} `))
      ?.slice(directive.length + 1)
      .split(' ') ?? []
  );
}

describe('configured connection security headers', () => {
  it('allows Discover publisher photos only in the image directive', () => {
    const policy = csp();
    for (const host of [
      'https://www.kbc.co.ke',
      'https://kbc.co.ke',
      'https://capitalfm.africa',
      'https://www.capitalfm.africa',
      'https://nation.africa',
      'https://www.nation.africa',
    ]) {
      expect(sources(policy, 'img-src')).toContain(host);
      for (const directive of ['script-src', 'connect-src', 'frame-src']) {
        expect(sources(policy, directive)).not.toContain(host);
      }
    }
    expect(sources(policy, 'img-src')).not.toContain('https:');
    expect(sources(policy, 'img-src')).not.toContain('*');
  });
  it.each(['127.0.0.1', 'localhost', '[::1]'])(
    'supports a configured local Convex origin in development: %s',
    (host) => {
      const connect = sources(
        csp({ NODE_ENV: 'development', NEXT_PUBLIC_CONVEX_URL: `http://${host}:3210` }),
        'connect-src'
      );
      expect(connect).toContain(`http://${host}:3210`);
      expect(connect).toContain(`ws://${host}:3210`);
      expect(() =>
        csp({ NODE_ENV: 'production', NEXT_PUBLIC_CONVEX_URL: `http://${host}:3210` })
      ).toThrow('NEXT_PUBLIC_CONVEX_URL');
    }
  );

  it.each(['https://clerk.example.test%3Bconnect-src', "https://clerk.example.test'"])(
    'rejects delimiters in a normalized configured hostname: %s',
    (origin) => {
      expect(() => csp({ NODE_ENV: 'production', CLERK_ISSUER_URL: origin })).toThrow(
        'CLERK_ISSUER_URL'
      );
    }
  );

  it('deduplicates an origin used by both configured services', () => {
    const connect = sources(
      csp({
        NODE_ENV: 'production',
        NEXT_PUBLIC_CONVEX_URL: 'https://same.example.test',
        CLERK_ISSUER_URL: 'https://same.example.test',
      }),
      'connect-src'
    );
    expect(connect.filter((origin) => origin === 'https://same.example.test')).toHaveLength(1);
  });
  it('allows the exact configured Convex HTTPS origin and matching WSS host and port', () => {
    const connect = sources(csp(), 'connect-src');
    expect(connect).toContain('https://staging.convex.example:8443');
    expect(connect).toContain('wss://staging.convex.example:8443');
    expect(connect).not.toContain('wss://staging.convex.example');
  });

  it('adds the exact custom Clerk issuer origin to the directives Clerk needs', () => {
    const policy = csp();
    for (const directive of ['script-src', 'connect-src', 'img-src', 'frame-src']) {
      expect(sources(policy, directive)).toContain('https://login.example.test');
    }
    expect(sources(policy, 'img-src')).toContain('https://img.clerk.com');
    expect(sources(policy, 'script-src')).toContain('https://challenges.cloudflare.com');
    expect(sources(policy, 'frame-src')).toContain('https://challenges.cloudflare.com');
  });

  it('does not put configured origins into unrelated directives', () => {
    const policy = csp();
    expect(sources(policy, 'style-src')).not.toContain('https://login.example.test');
    expect(sources(policy, 'font-src')).not.toContain('https://staging.convex.example:8443');
    expect(sources(policy, 'frame-ancestors')).not.toContain('https://login.example.test');
  });

  it('keeps configured origins exact and does not invent sibling wildcard hosts', () => {
    const policy = csp();
    expect(sources(policy, 'connect-src')).not.toContain('https://*.convex.example');
    expect(sources(policy, 'connect-src')).not.toContain('https://*.example.test');
  });

  it('allows loopback HTTP and WebSocket origins only in development', () => {
    const development = csp({ NODE_ENV: 'development' });
    const production = csp({ NODE_ENV: 'production' });
    for (const origin of [
      'http://127.0.0.1:*',
      'http://localhost:*',
      'ws://127.0.0.1:*',
      'ws://localhost:*',
    ]) {
      expect(sources(development, 'connect-src')).toContain(origin);
      expect(sources(production, 'connect-src')).not.toContain(origin);
    }
  });

  it('accepts standard configured HTTPS origins without copying raw syntax', () => {
    const policy = csp({
      NODE_ENV: 'production',
      NEXT_PUBLIC_CONVEX_URL: 'https://convex.example.test/',
      CLERK_ISSUER_URL: 'https://clerk.example.test/',
    });
    expect(sources(policy, 'connect-src')).toContain('https://convex.example.test');
    expect(sources(policy, 'connect-src')).toContain('wss://convex.example.test');
  });

  it.each([
    ['http://convex.example.test', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://user:pass@convex.example.test', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://@convex.example.test', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://convex.example.test/path', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://convex.example.test?query=1', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://convex.example.test#fragment', 'NEXT_PUBLIC_CONVEX_URL'],
    [' https://convex.example.test', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://convex.example.test ', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://convex.example.test; script-src *', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://*.convex.example.test', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://convex.example.test\nscript-src', 'NEXT_PUBLIC_CONVEX_URL'],
    ['https://clerk.example.test/path', 'CLERK_ISSUER_URL'],
    ['https://user:pass@clerk.example.test', 'CLERK_ISSUER_URL'],
    ['https://clerk.example.test; connect-src *', 'CLERK_ISSUER_URL'],
    ['https://clerk.example.test\t', 'CLERK_ISSUER_URL'],
  ])('fails closed for invalid %s without echoing the configured value', (value, name) => {
    const environment = {
      NODE_ENV: 'production',
      NEXT_PUBLIC_CONVEX_URL: 'https://convex.example.test',
      CLERK_ISSUER_URL: 'https://clerk.example.test',
      [name]: value,
    };
    let message = '';
    try {
      csp(environment);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain(name);
    expect(message).not.toContain(value);
  });

  it('fails closed for unsupported configured values instead of copying them', () => {
    expect(() => csp({ NEXT_PUBLIC_CONVEX_URL: 'javascript:alert(1)' })).toThrow(
      'NEXT_PUBLIC_CONVEX_URL'
    );
  });

  it('preserves existing security headers and baseline CSP directives', () => {
    const headers = buildSecurityHeaders({ NODE_ENV: 'production' });
    expect(headers).toEqual(
      expect.arrayContaining([
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
      ])
    );
    const policy = csp({ NODE_ENV: 'production' });
    for (const expected of [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "frame-ancestors 'none'",
      "media-src 'self' blob:",
    ]) {
      expect(policy).toContain(expected);
    }
  });
});
