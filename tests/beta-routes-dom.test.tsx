// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMutation } from 'convex/react';
import { api } from '../convex/_generated/api';
import { DASHBOARD_ROUTE_POLICY, getDashboardRouteDecision } from '../src/lib/betaRoutes';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const pathname = vi.hoisted(() => ({ current: '/dashboard' }));
const layoutMocks = vi.hoisted(() => ({
  accountSettingsSync: vi.fn(),
  authGuard: vi.fn(),
  changaPreview: false,
  changaPilot: false,
}));
vi.mock('../src/lib/changaPilotUi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/changaPilotUi')>()),
  get isLocalChangaPilotUi() {
    return layoutMocks.changaPilot;
  },
}));
vi.mock('../src/lib/appMode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/appMode')>()),
  get isDemoMode() {
    return process.env.NEXT_PUBLIC_APP_MODE === 'demo';
  },
}));
vi.mock('../config/betaScope', async (importOriginal) => {
  const scope = await importOriginal<typeof import('../config/betaScope')>();
  return {
    ...scope,
    get isLocalChangaPreview() {
      return layoutMocks.changaPreview;
    },
    isBetaSurfaceDeferred: (surface: Parameters<typeof scope.isBetaSurfaceDeferred>[0]) =>
      !(surface === 'changa' && layoutMocks.changaPreview) && scope.isBetaSurfaceDeferred(surface),
  };
});
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../src/components/auth/AuthGuard', () => ({
  AuthGuard: ({ children }: { children: React.ReactNode }) => {
    layoutMocks.authGuard();
    return children;
  },
}));
vi.mock('../src/demo/DemoDashboard', () => ({
  default: () => <div data-testid="demo-workspace">Local demo workspace</div>,
}));
vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="demo-workspace">Local demo workspace</div>,
}));
vi.mock('../src/components/settings/AccountSettingsSync', () => ({
  default: () => {
    layoutMocks.accountSettingsSync();
    throw new Error('Account settings hooks must not mount on a deferred route');
  },
}));
// The assertion concerns mounting real Convex hooks; the legacy styled notice
// is separately checked by TypeScript and the production build.
vi.mock('../src/components/shared/ServiceUnavailable', () => ({
  ServiceUnavailable: () => (
    <div data-testid="disconnected-account">Account service unavailable</div>
  ),
}));
vi.mock('../src/components/CheckoutForm', () => ({
  CheckoutForm: () => {
    throw new Error('CheckoutForm must stay unmounted while billing is deferred');
  },
}));
vi.mock('../src/components/SubscriptionManager', () => ({
  SubscriptionManager: () => {
    throw new Error('SubscriptionManager must stay unmounted while billing is deferred');
  },
}));
vi.mock('../src/components/PricingCard', () => ({
  PricingCard: () => {
    throw new Error('PricingCard must stay unmounted while billing is deferred');
  },
}));

import { DashboardAvailability } from '../src/components/shared/DashboardAvailability';
import { BillingAvailability } from '../src/components/shared/BetaFeatureUnavailable';
import DashboardLayout from '../src/app/dashboard/layout';
import CheckoutPage from '../src/app/checkout/page';
import BillingPage from '../src/app/settings/billing/page';

const originalConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const originalAppMode = process.env.NEXT_PUBLIC_APP_MODE;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (originalConvexUrl === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
  else process.env.NEXT_PUBLIC_CONVEX_URL = originalConvexUrl;
  if (originalAppMode === undefined) delete process.env.NEXT_PUBLIC_APP_MODE;
  else process.env.NEXT_PUBLIC_APP_MODE = originalAppMode;
  layoutMocks.changaPreview = false;
  layoutMocks.changaPilot = false;
  vi.clearAllMocks();
});

function mountDashboard(path: string, throwIfMounted = false) {
  pathname.current = path.split('?')[0];
  const childMount = vi.fn(() => {
    if (throwIfMounted) throw new Error(`Deferred child mounted: ${path}`);
  });
  function RouteChild() {
    childMount();
    return <div data-testid="route-child">route child</div>;
  }
  act(() =>
    root.render(
      <DashboardAvailability>
        <RouteChild />
      </DashboardAvailability>
    )
  );
  return { childMount, text: container.textContent ?? '' };
}

describe('dashboard route availability mount boundary', () => {
  it.each([
    '/dashboard/edit-profile',
    '/dashboard/settings/languages',
    '/dashboard/edit-profile/',
    '/dashboard/settings/languages/',
  ])('keeps the connected editor unmounted without a provider: %s', (path) => {
    process.env.NEXT_PUBLIC_APP_MODE = 'live';
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    pathname.current = path;
    const childMount = vi.fn();
    function ConnectedEditor() {
      childMount();
      useMutation(api.users.mutations.updateProfile);
      return <div>Connected editor</div>;
    }
    act(() =>
      root.render(
        <DashboardAvailability>
          <ConnectedEditor />
        </DashboardAvailability>
      )
    );
    expect(childMount).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="disconnected-account"]')).not.toBeNull();
  });

  it('intercepts demo routes before connected children mount', () => {
    process.env.NEXT_PUBLIC_APP_MODE = 'demo';
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    const { childMount } = mountDashboard('/dashboard/settings/languages');
    expect(childMount).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Local demo workspace');
  });

  it('has a reviewed policy entry for every current dashboard page', () => {
    const routes = [
      '/dashboard',
      '/dashboard/add-challenge',
      '/dashboard/add-contribution',
      '/dashboard/all-achievements',
      '/dashboard/analytics',
      '/dashboard/challenge-created',
      '/dashboard/challenge-details',
      '/dashboard/challenge-winners',
      '/dashboard/challenges',
      '/dashboard/changa-activity',
      '/dashboard/changa-admin',
      '/dashboard/change-password',
      '/dashboard/coming-soon',
      '/dashboard/comments',
      '/dashboard/communities',
      '/dashboard/compose-post',
      '/dashboard/contact-info',
      '/dashboard/contributions',
      '/dashboard/curation',
      '/dashboard/direct-message',
      '/dashboard/discover',
      '/dashboard/edit-profile',
      '/dashboard/feed',
      '/dashboard/group-view',
      '/dashboard/guest-profile',
      '/dashboard/idea-submitted',
      '/dashboard/maktaba',
      '/dashboard/manage-entries',
      '/dashboard/messages',
      '/dashboard/moderation-application',
      '/dashboard/moderation-dashboard',
      '/dashboard/moderation-log',
      '/dashboard/new-community',
      '/dashboard/new-contact',
      '/dashboard/new-group',
      '/dashboard/notifications',
      '/dashboard/password-changed',
      '/dashboard/people-to-follow',
      '/dashboard/post-thread',
      '/dashboard/privacy-policy',
      '/dashboard/profile',
      '/dashboard/proverb-detail',
      '/dashboard/rada',
      '/dashboard/review-entry',
      '/dashboard/saved-conversations',
      '/dashboard/settings',
      '/dashboard/settings/all',
      '/dashboard/settings/account',
      '/dashboard/settings/appearance',
      '/dashboard/settings/blocked',
      '/dashboard/settings/data',
      '/dashboard/settings/feedback',
      '/dashboard/settings/help',
      '/dashboard/settings/languages',
      '/dashboard/settings/muted',
      '/dashboard/settings/notifications',
      '/dashboard/settings/privacy',
      '/dashboard/story-detail',
      '/dashboard/submit-entry',
      '/dashboard/suggest-challenge',
      '/dashboard/suggest-link',
      '/dashboard/terms-of-service',
      '/dashboard/validate',
      '/dashboard/video-call',
      '/dashboard/voice-call',
      '/dashboard/word-detail',
    ];
    expect(Object.keys(DASHBOARD_ROUTE_POLICY)).toEqual(expect.arrayContaining(routes));
    const dashboardDirectory = resolve(
      dirname(fileURLToPath(import.meta.url)),
      '../src/app/dashboard'
    );
    const actualRoutes = readdirSync(dashboardDirectory, { recursive: true })
      .map(String)
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes('['))
      .map((file) => file.replace(/\/?page\.tsx$/, ''))
      .map((route) => `/dashboard${route ? `/${route}` : ''}`);
    expect(routes.toSorted()).toEqual(actualRoutes.toSorted());
  });

  const routeEnvironments = [
    { mode: 'live', convexUrl: 'https://example.invalid' },
    { mode: 'demo', convexUrl: 'https://example.invalid' },
    { mode: 'live', convexUrl: undefined },
  ];
  const routeMatrix = Object.entries(DASHBOARD_ROUTE_POLICY).flatMap(([path, decision]) =>
    routeEnvironments.map((environment) => ({ path, decision, ...environment }))
  );

  it.each(routeMatrix)(
    'applies the full route policy in $mode with path $path',
    ({ path, decision, mode, convexUrl }) => {
      process.env.NEXT_PUBLIC_APP_MODE = mode;
      if (convexUrl) process.env.NEXT_PUBLIC_CONVEX_URL = convexUrl;
      else delete process.env.NEXT_PUBLIC_CONVEX_URL;
      const deferredRoute = decision.kind === 'deferred';
      const disconnectedEditor =
        !convexUrl &&
        (path === '/dashboard/edit-profile' || path === '/dashboard/settings/languages');
      const { childMount, text } = mountDashboard(path, deferredRoute || disconnectedEditor);
      expect(getDashboardRouteDecision(path)).toEqual(decision);
      if (mode === 'demo') {
        expect(childMount).not.toHaveBeenCalled();
        expect(container.textContent).toContain('Local demo workspace');
      } else if (deferredRoute) {
        expect(childMount).not.toHaveBeenCalled();
        expect(container.querySelector('[data-testid="route-child"]')).toBeNull();
        expect(text).toContain('Not available in this beta yet');
        expect(container.querySelector('a[href="/waitlist"]')).not.toBeNull();
      } else if (disconnectedEditor) {
        expect(childMount).not.toHaveBeenCalled();
        expect(container.querySelector('[data-testid="disconnected-account"]')).not.toBeNull();
      } else {
        expect(childMount).toHaveBeenCalledTimes(1);
        expect(container.querySelector('[data-testid="route-child"]')).not.toBeNull();
      }
    }
  );

  it.each(['/dashboard/unknown', '/dashboard/voice-call/extra', '/dashboard/settings/nope'])(
    'does not mount an unknown catch-all child: %s',
    (path) => {
      const { childMount, text } = mountDashboard(path, true);
      expect(getDashboardRouteDecision(path).kind).toBe('unknown');
      expect(childMount).not.toHaveBeenCalled();
      expect(text).toContain('This page is unavailable');
    }
  );

  it.each(['/dashboard/voice-call?user=%7Bbad', '/dashboard/video-call?user=%7Bbad'])(
    'gates a malformed call deep link before parsing child params: %s',
    (path) => {
      const { childMount, text } = mountDashboard(path, true);
      expect(getDashboardRouteDecision(path.split('?')[0]).kind).toBe('deferred');
      expect(childMount).not.toHaveBeenCalled();
      expect(text).toContain('Not available in this beta yet');
    }
  );

  it('keeps account settings synchronization inside the deferred route boundary', () => {
    pathname.current = '/dashboard/voice-call';
    act(() =>
      root.render(
        <DashboardLayout>
          <div>must not mount</div>
        </DashboardLayout>
      )
    );
    expect(layoutMocks.accountSettingsSync).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Not available in this beta yet');
  });

  it.each([
    ['/dashboard/changa', 'Changa'],
    ['/dashboard/changa-campaigns', 'Challenges'],
    ['/dashboard/validate', 'Community review'],
    ['/dashboard/changa-activity', 'My activity'],
    ['/dashboard/add-contribution', 'Changa'],
  ])('renders %s with sample data before auth even with a configured backend', (path, title) => {
    layoutMocks.changaPreview = true;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.invalid';
    pathname.current = path;
    function ConnectedPage(): never {
      throw new Error('Connected Changa page mounted in preview');
    }

    act(() =>
      root.render(
        <DashboardLayout>
          <ConnectedPage />
        </DashboardLayout>
      )
    );

    expect(layoutMocks.authGuard).not.toHaveBeenCalled();
    expect(layoutMocks.accountSettingsSync).not.toHaveBeenCalled();
    expect(container.querySelector('main h1')?.textContent).toBe(title);
    expect(container.textContent).toContain('Local preview');
  });

  it('keeps live curation deferred in the Changa preview', () => {
    layoutMocks.changaPreview = true;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.invalid';
    const { childMount, text } = mountDashboard('/dashboard/curation', true);
    expect(childMount).not.toHaveBeenCalled();
    expect(text).toContain('Not available in this beta yet');
  });
});

it('opens only connected pilot screens when explicitly selected', () => {
  layoutMocks.changaPilot = true;
  expect(getDashboardRouteDecision('/dashboard/changa-admin').kind).toBe('core');
  expect(getDashboardRouteDecision('/dashboard/changa').kind).toBe('core');
  expect(getDashboardRouteDecision('/dashboard/curation').kind).toBe('deferred');
  layoutMocks.changaPreview = true;
  expect(getDashboardRouteDecision('/dashboard/changa').kind).toBe('changa-preview');
  expect(getDashboardRouteDecision('/dashboard/changa-admin').kind).toBe('deferred');
});

describe('billing and checkout route gates', () => {
  it.each([
    ['live', 'https://example.invalid'],
    ['demo', 'https://example.invalid'],
    ['live', undefined],
  ])('does not mount billing children in %s mode', (mode, convexUrl) => {
    process.env.NEXT_PUBLIC_APP_MODE = mode;
    if (convexUrl) process.env.NEXT_PUBLIC_CONVEX_URL = convexUrl;
    else delete process.env.NEXT_PUBLIC_CONVEX_URL;
    const childMount = vi.fn();
    function BillingChild() {
      childMount();
      return <div data-testid="billing-child">billing child</div>;
    }
    act(() =>
      root.render(
        <BillingAvailability>
          <BillingChild />
        </BillingAvailability>
      )
    );
    expect(childMount).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="billing-child"]')).toBeNull();
    expect(container.querySelector('a[href="/pricing?from=settings"]')).not.toBeNull();
    expect(container.querySelector('a[href^="mailto:"]')?.textContent).toContain(
      'Email billing support'
    );
  });

  it('gates actual checkout and billing pages before their child hooks mount', () => {
    process.env.NEXT_PUBLIC_APP_MODE = 'live';
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.invalid';
    act(() => root.render(<CheckoutPage />));
    expect(container.textContent).toContain('Billing and checkout are unavailable in this beta');
    expect(container.textContent).not.toContain('Complete Your Purchase');

    act(() => root.render(<BillingPage />));
    expect(container.textContent).toContain('Billing help');
    expect(container.textContent).not.toContain('Billing & Subscription');
  });
});
