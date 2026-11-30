import { describe, expect, it } from 'vitest';
import { validateDeploymentEnvironment } from '../config/deployment.mjs';
import { resolveDemoMode, shouldAttachClerkMiddleware } from '../src/lib/appMode';

const validLiveEnvironment = {
  NEXT_PUBLIC_APP_MODE: 'live',
  NEXT_PUBLIC_CONVEX_URL: 'https://example.convex.cloud',
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_fake-publishable',
  CLERK_SECRET_KEY: 'sk_test_fake-secret',
  CLERK_ISSUER_URL: 'https://example.clerk.accounts.dev',
  NEXT_PUBLIC_APP_URL: 'https://app.example.test',
};

describe('web deployment preflight', () => {
  it('accepts explicit production demo mode without live credentials', () => {
    expect(validateDeploymentEnvironment({ NEXT_PUBLIC_APP_MODE: 'demo' })).toEqual({
      valid: true,
      diagnostics: [],
    });
  });

  it('accepts live mode with matching test keys and valid HTTPS configuration', () => {
    expect(validateDeploymentEnvironment(validLiveEnvironment)).toEqual({
      valid: true,
      diagnostics: [],
    });
  });

  it('names every missing live setting without inventing defaults', () => {
    const result = validateDeploymentEnvironment({ NEXT_PUBLIC_APP_MODE: 'live' });
    const diagnostics = result.diagnostics.join('\n');
    expect(result.valid).toBe(false);
    for (const name of [
      'NEXT_PUBLIC_CONVEX_URL',
      'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
      'CLERK_SECRET_KEY',
      'CLERK_ISSUER_URL',
      'NEXT_PUBLIC_APP_URL',
    ]) {
      expect(diagnostics).toContain(name);
    }
  });

  it.each([
    [{}, 'NEXT_PUBLIC_APP_MODE'],
    [{ NEXT_PUBLIC_APP_MODE: 'staging' }, 'NEXT_PUBLIC_APP_MODE'],
    [{ NEXT_PUBLIC_APP_MODE: 'live' }, 'NEXT_PUBLIC_CONVEX_URL'],
    [{ ...validLiveEnvironment, CLERK_SECRET_KEY: 'sk_live_fake-secret' }, 'matching key classes'],
    [
      { ...validLiveEnvironment, NEXT_PUBLIC_CONVEX_URL: 'http://example.convex.cloud' },
      'NEXT_PUBLIC_CONVEX_URL',
    ],
    [
      { ...validLiveEnvironment, CLERK_ISSUER_URL: 'https://user:pass@example.clerk.dev' },
      'CLERK_ISSUER_URL',
    ],
    [
      { ...validLiveEnvironment, NEXT_PUBLIC_APP_URL: 'https://app.example.test/path' },
      'NEXT_PUBLIC_APP_URL',
    ],
    [
      { ...validLiveEnvironment, NEXT_PUBLIC_APP_URL: 'https://app.example.test/?' },
      'NEXT_PUBLIC_APP_URL',
    ],
  ])('rejects invalid configuration %#', (environment, expectedDiagnostic) => {
    const result = validateDeploymentEnvironment(environment);
    expect(result.valid).toBe(false);
    expect(result.diagnostics.join('\n')).toContain(expectedDiagnostic);
  });

  it.each(['NEXT_PUBLIC_GEMINI_API_KEY', 'NEXT_PUBLIC_HUGGINGFACE_API_KEY'])(
    'rejects public inference secret %s without echoing its value',
    (name) => {
      const marker = 'fake-secret-marker-do-not-print';
      const result = validateDeploymentEnvironment({
        NEXT_PUBLIC_APP_MODE: 'demo',
        [name]: marker,
      });
      expect(result.valid).toBe(false);
      expect(result.diagnostics.join('\n')).toContain(name);
      expect(result.diagnostics.join('\n')).not.toContain(marker);
    }
  );

  it('never includes invalid URL values in diagnostics', () => {
    const marker = 'https://user:private-marker@example.test/path';
    const result = validateDeploymentEnvironment({
      ...validLiveEnvironment,
      NEXT_PUBLIC_APP_URL: marker,
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics.join('\n')).not.toContain(marker);
    expect(result.diagnostics.join('\n')).toContain('NEXT_PUBLIC_APP_URL');
  });

  it.each([
    'NEXT_PUBLIC_CONVEX_URL',
    'CLERK_ISSUER_URL',
    'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
    'CLERK_SECRET_KEY',
  ] as const)('rejects surrounding whitespace that the runtime would receive for %s', (name) => {
    const result = validateDeploymentEnvironment({
      ...validLiveEnvironment,
      [name]: ` ${validLiveEnvironment[name]} `,
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics.join('\n')).toContain(
      `${name} must not contain surrounding whitespace`
    );
    expect(result.diagnostics.join('\n')).not.toContain(validLiveEnvironment[name]);
  });

  it('keeps explicit mode authoritative and local auto-detection usable', () => {
    expect(
      resolveDemoMode({ appMode: 'demo', convexUrl: 'https://x', clerkPublishableKey: 'pk_live_x' })
    ).toBe(true);
    expect(resolveDemoMode({ appMode: 'live', nodeEnv: 'production' })).toBe(false);
    expect(resolveDemoMode({ nodeEnv: 'production' })).toBe(false);
    expect(resolveDemoMode({ nodeEnv: 'development' })).toBe(true);
    expect(
      resolveDemoMode({
        nodeEnv: 'development',
        convexUrl: 'https://x',
        clerkPublishableKey: 'pk_test_x',
      })
    ).toBe(false);
  });

  it('does not attach Clerk middleware for explicit demo with ambient credentials', () => {
    expect(
      shouldAttachClerkMiddleware({
        appMode: 'demo',
        clerkSecretKey: 'sk_live_fake',
        clerkPublishableKey: 'pk_live_fake',
      })
    ).toBe(false);
    expect(
      shouldAttachClerkMiddleware({
        appMode: 'live',
        clerkSecretKey: 'sk_test_fake',
        clerkPublishableKey: 'pk_test_fake',
      })
    ).toBe(true);
  });
});
