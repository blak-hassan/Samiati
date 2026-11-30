// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROPOSED_PLANS } from '../src/lib/pricing';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mocks = vi.hoisted(() => ({
  demo: true,
  userId: 'waitlist-test-owner' as string | null,
  useQuery: vi.fn<(...args: unknown[]) => unknown>(() => null),
  join: vi.fn(async () => ({ position: 4 })),
  useMutation: vi.fn(() => mocks.join),
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return mocks.demo;
  },
}));
vi.mock('convex/react', () => ({
  useQuery: mocks.useQuery,
  useMutation: mocks.useMutation,
  useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
}));
vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ userId: mocks.userId, isLoaded: true }) }));

import WaitlistHero from '../src/components/waitlist/WaitlistHero';
import WaitlistPage from '../src/app/waitlist/page';

let container: HTMLDivElement;
let root: Root;
const originalConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }),
  });
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    value: (callback: FrameRequestCallback) => {
      callback(performance.now());
      return 1;
    },
  });
  Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  mocks.demo = true;
  mocks.userId = 'waitlist-test-owner';
  mocks.useQuery.mockClear();
  mocks.useQuery.mockImplementation((_reference: unknown, args?: unknown) => {
    if (args === 'skip') return undefined;
    if (args && typeof args === 'object')
      return { joined: false, position: null, requiresSignIn: false };
    return { count: 0, registrationEnabled: true, requiresSignIn: true };
  });
  mocks.useMutation.mockClear();
  mocks.useMutation.mockImplementation(() => mocks.join);
  mocks.join.mockReset().mockResolvedValue({ position: 4 });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (originalConvexUrl === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
  else process.env.NEXT_PUBLIC_CONVEX_URL = originalConvexUrl;
  vi.clearAllMocks();
});

describe('public waitlist route', () => {
  it('renders a public canonical destination with demo notice and no fake count', () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://ambient.example.invalid';
    mocks.demo = true;
    mocks.useQuery.mockImplementation(() => {
      throw new Error('Waitlist query hook must not mount in explicit demo mode');
    });
    mocks.useMutation.mockImplementation(() => {
      throw new Error('Waitlist mutation hook must not mount in explicit demo mode');
    });
    act(() => root.render(<WaitlistPage />));
    expect(container.textContent).toContain('Register your interest');
    expect(container.textContent).toContain('No registration has been submitted');
    expect(container.textContent).not.toContain('registrations');
    expect(container.querySelector('a[href="/dashboard"]')).not.toBeNull();
    expect(mocks.useQuery).not.toHaveBeenCalled();
    expect(mocks.useMutation).not.toHaveBeenCalled();
  });

  it('uses the same honest preview when no backend is configured', () => {
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    mocks.demo = false;
    mocks.useQuery.mockImplementation(() => {
      throw new Error('Waitlist query hook must not mount without a provider');
    });
    mocks.useMutation.mockImplementation(() => {
      throw new Error('Waitlist mutation hook must not mount without a provider');
    });
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).toContain('No registration has been submitted');
    expect(mocks.useQuery).not.toHaveBeenCalled();
    expect(mocks.useMutation).not.toHaveBeenCalled();
  });

  it('shows only mocked real success and failure responses without contacting a backend', async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.example.invalid';
    mocks.demo = false;
    mocks.useQuery
      .mockReturnValueOnce({ count: 12, registrationEnabled: true, requiresSignIn: true })
      .mockReturnValueOnce({ joined: false, requiresSignIn: false });
    mocks.join.mockResolvedValueOnce({ position: 13 });
    act(() => root.render(<WaitlistHero />));
    await vi.waitFor(() => expect(container.textContent).toContain('12'));
    const joinButton = container.querySelector('button');
    expect(joinButton?.textContent).toContain('Register account interest');
    await act(async () => joinButton?.click());
    expect(mocks.join).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Your account is registered');

    act(() => root.unmount());
    root = createRoot(container);
    mocks.useQuery.mockImplementation((_reference: unknown, args?: unknown) => {
      if (args === 'skip') return undefined;
      if (args && typeof args === 'object') return { joined: false, requiresSignIn: false };
      return { count: 0, registrationEnabled: true, requiresSignIn: true };
    });
    mocks.join.mockClear();
    mocks.join.mockRejectedValueOnce(new Error('mock failure'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => root.render(<WaitlistHero />));
    await act(async () => container.querySelector('button')?.click());
    expect(container.textContent).toContain('Could not register your account');
    expect(mocks.join).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  it('routes generated pricing CTAs and the public proxy allowlist to /waitlist', () => {
    const updatePlans = PROPOSED_PLANS.filter((plan) => plan.cta === 'Register interest');
    expect(updatePlans.length).toBeGreaterThan(0);
    expect(updatePlans.every((plan) => plan.href === '/waitlist')).toBe(true);
    const proxy = readFileSync(resolve(process.cwd(), 'src/proxy.ts'), 'utf8');
    expect(proxy).toMatch(/['"]\/waitlist['"]/);
  });
});
