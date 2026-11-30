// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mocks = vi.hoisted(() => ({
  demo: false,
  userId: 'account-a' as string | null,
  clerkLoaded: true,
  convexLoading: false,
  convexAuthenticated: true,
  count: { count: 3, registrationEnabled: true, requiresSignIn: true } as unknown,
  status: { joined: false, position: null, requiresSignIn: false } as unknown,
  join: vi.fn(async () => ({ position: 4 })),
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return mocks.demo;
  },
}));
vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ userId: mocks.userId, isLoaded: mocks.clerkLoaded }),
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({
    isLoading: mocks.convexLoading,
    isAuthenticated: mocks.convexAuthenticated,
  }),
  useQuery: vi.fn((_ref: unknown, args?: unknown) =>
    args === 'skip' ? undefined : args && typeof args === 'object' ? mocks.status : mocks.count
  ),
  useMutation: () => mocks.join,
}));

import WaitlistHero from '../src/components/waitlist/WaitlistHero';
import { useQuery } from 'convex/react';

let root: Root;
let container: HTMLDivElement;
const originalConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

beforeEach(() => {
  process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.example.invalid';
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  mocks.demo = false;
  mocks.userId = 'account-a';
  mocks.clerkLoaded = true;
  mocks.convexLoading = false;
  mocks.convexAuthenticated = true;
  mocks.count = { count: 3, registrationEnabled: true, requiresSignIn: true };
  mocks.status = { joined: false, position: null, requiresSignIn: false };
  mocks.join.mockReset().mockResolvedValue({ position: 4 });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (originalConvexUrl === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
  else process.env.NEXT_PUBLIC_CONVEX_URL = originalConvexUrl;
  vi.clearAllMocks();
});

describe('waitlist admission UI lifecycle', () => {
  it('waits for Convex authentication before querying account status or offering intake', () => {
    mocks.convexLoading = true;
    mocks.convexAuthenticated = false;
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).toContain('Checking your account');
    expect(container.querySelector('button')).toBeNull();
    expect(vi.mocked(useQuery).mock.calls.some(([, args]) => args === 'skip')).toBe(true);
    expect(
      vi.mocked(useQuery).mock.calls.some(([, args]) => args && typeof args === 'object')
    ).toBe(false);
  });

  it('hides account success while authentication is unresolved', async () => {
    act(() => root.render(<WaitlistHero />));
    await act(async () => container.querySelector('button')?.click());
    expect(container.textContent).toContain('Your account is registered');
    mocks.clerkLoaded = false;
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).not.toContain('Your account is registered');
    expect(container.textContent).toContain('Checking your account');
  });

  it('does not offer intake while policy is loading or closed, and supports account sign-in', () => {
    mocks.count = undefined;
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).toContain('Checking waitlist availability');
    expect(container.querySelector('button')).toBeNull();

    mocks.count = { count: 3, registrationEnabled: false, requiresSignIn: true };
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).toContain('registration is currently closed');
    expect(container.querySelector('button')).toBeNull();

    mocks.count = { count: 3, registrationEnabled: true, requiresSignIn: true };
    mocks.userId = null;
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).toContain('Sign in with a full account');
    expect(container.querySelector('a[href="/sign-in"]')).not.toBeNull();
    expect(container.querySelector('button')).toBeNull();
    expect(mocks.join).not.toHaveBeenCalled();
  });

  it('keeps a guest account out of intake', () => {
    mocks.status = { joined: false, position: null, requiresSignIn: true };
    act(() => root.render(<WaitlistHero />));
    expect(container.textContent).toContain('A verified full account is required');
    expect(container.querySelector('button')).toBeNull();
    expect(mocks.join).not.toHaveBeenCalled();
  });

  it('asserts the owner and suppresses stale completion across A-B-A switches', async () => {
    let resolveJoin!: (value: { position: number }) => void;
    mocks.join.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveJoin = resolve;
        })
    );
    act(() => root.render(<WaitlistHero />));
    await act(async () => container.querySelector('button')?.click());
    expect(mocks.join).toHaveBeenCalledWith({ expectedClerkId: 'account-a' });

    mocks.userId = 'account-b';
    act(() => root.render(<WaitlistHero />));
    mocks.userId = 'account-a';
    act(() => root.render(<WaitlistHero />));
    await act(async () => {
      resolveJoin({ position: 99 });
    });
    expect(container.textContent).not.toContain('Your account is registered');
    expect(container.textContent).not.toContain('#99');

    mocks.join.mockResolvedValueOnce({ position: 5 });
    await act(async () => container.querySelector('button')?.click());
    expect(container.textContent).toContain('Your account is registered');
    expect(container.textContent).toContain('#5');
  });
});
