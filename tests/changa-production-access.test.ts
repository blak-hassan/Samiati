// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Changa production route availability', () => {
  it('opens the connected pilot in production with an explicit opt-in', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_CHANGA_PILOT_UI', 'true');
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.invalid');
    vi.resetModules();

    const { isChangaPilotUi, isBetaSurfaceDeferred } = await import('../config/betaScope');
    const { isLocalChangaPilotUi } = await import('../src/lib/changaPilotUi');
    const { getDashboardRouteDecision } = await import('../src/lib/betaRoutes');

    expect(isChangaPilotUi).toBe(true);
    expect(isLocalChangaPilotUi).toBe(true);
    expect(isBetaSurfaceDeferred('changa')).toBe(false);
    for (const path of [
      '/dashboard/changa',
      '/dashboard/changa-campaigns',
      '/dashboard/changa-activity',
      '/dashboard/add-contribution',
      '/dashboard/validate',
      '/dashboard/changa-validate',
      '/dashboard/moderation-dashboard',
      '/dashboard/moderation-log',
      '/dashboard/review-entry',
      '/dashboard/changa-admin',
      '/dashboard/challenges',
    ]) {
      expect(getDashboardRouteDecision(path).kind, path).toBe('core');
    }
    for (const legacyPath of [
      '/dashboard/curation',
      '/dashboard/submit-entry',
      '/dashboard/manage-entries',
      '/dashboard/moderation-application',
      '/dashboard/add-challenge',
      '/dashboard/challenge-details',
    ]) {
      expect(getDashboardRouteDecision(legacyPath).kind, legacyPath).toBe('deferred');
    }
    expect(getDashboardRouteDecision('/dashboard/feed').kind).toBe('core');
    expect(getDashboardRouteDecision('/dashboard/video-call').kind).toBe('deferred');
  });

  it('keeps the connected pilot closed without the opt-in', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_CHANGA_PILOT_UI', 'false');
    vi.resetModules();

    const { isChangaPilotUi, isBetaSurfaceDeferred } = await import('../config/betaScope');
    const { getDashboardRouteDecision } = await import('../src/lib/betaRoutes');

    expect(isChangaPilotUi).toBe(false);
    expect(isBetaSurfaceDeferred('changa')).toBe(true);
    expect(getDashboardRouteDecision('/dashboard/changa').kind).toBe('deferred');
    expect(getDashboardRouteDecision('/dashboard/changa-admin').kind).toBe('deferred');
    expect(getDashboardRouteDecision('/dashboard/challenges').kind).toBe('deferred');
  });

  it('keeps the pilot closed when no backend URL is configured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_CHANGA_PILOT_UI', 'true');
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    vi.resetModules();

    const { isChangaPilotUi } = await import('../config/betaScope');
    const { getDashboardRouteDecision } = await import('../src/lib/betaRoutes');

    expect(isChangaPilotUi).toBe(false);
    expect(getDashboardRouteDecision('/dashboard/changa').kind).toBe('deferred');
  });

  it('keeps the sample-only preview development-only', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_CHANGA_PREVIEW', 'true');
    vi.resetModules();

    const { isLocalChangaPreview, isBetaSurfaceDeferred } = await import('../config/betaScope');
    const { getDashboardRouteDecision } = await import('../src/lib/betaRoutes');

    expect(isLocalChangaPreview).toBe(false);
    expect(isBetaSurfaceDeferred('changa')).toBe(true);
    expect(getDashboardRouteDecision('/dashboard/changa').kind).toBe('deferred');
  });
});
