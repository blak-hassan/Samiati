// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSearch from '@/components/settings/SettingsSearch';
import AccountPage from '@/app/dashboard/settings/account/page';
import { validateSignInReturnUrl } from '@/lib/signInReturnUrl';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mocks = vi.hoisted(() => ({
  pathname: '/dashboard/settings/privacy',
  push: vi.fn(),
  isLoaded: true,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push, prefetch: vi.fn() }),
}));
vi.mock('@/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('@/hooks/useAppUser', () => ({
  useAppUser: () => ({
    user: null,
    email: null,
    isLoaded: mocks.isLoaded,
    twoFactorEnabled: false,
  }),
}));
vi.mock('@clerk/nextjs', () => ({ useClerk: () => ({ signOut: vi.fn() }) }));
vi.mock('@/app/MockProviders', () => ({ useClerk: vi.fn() }));
vi.mock('@/demo/billing', () => ({ useDemoBilling: () => ({ plan: 'Free' }) }));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.push.mockClear();
  mocks.pathname = '/dashboard/settings/privacy';
  mocks.isLoaded = true;
  window.history.replaceState({}, '', mocks.pathname);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function setSearch(input: HTMLInputElement, query: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, query);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Settings navigation and account access', () => {
  it('focuses same-page search results and tolerates a malformed URL hash', async () => {
    window.history.replaceState({}, '', mocks.pathname + '#%FF');
    await act(async () =>
      root.render(
        <SettingsShell title="Privacy & Safety" activeSection="privacy" hideRail>
          <SettingsSearch />
          <div id="privacy.profileVisible">Visible profile setting</div>
        </SettingsShell>
      )
    );
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!;
    const target = document.getElementById('privacy.profileVisible')!;
    expect(target.classList.contains('ring-2')).toBe(false);
    await act(async () => {
      search.focus();
      setSearch(search, 'public profile');
    });
    expect(host.textContent).toContain('Public profile');
    await act(async () => {
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(mocks.push).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#privacy.profileVisible');
    expect(document.activeElement).toBe(target);
    expect(target.classList.contains('ring-2')).toBe(true);
  });

  it('does not show sign-out or security actions while identity is loading or signed out', async () => {
    mocks.pathname = '/dashboard/settings/account';
    window.history.replaceState({}, '', mocks.pathname);
    mocks.isLoaded = false;
    await act(async () => root.render(<AccountPage />));
    expect(host.textContent).toContain('Loading your account');
    expect(host.textContent).not.toContain('Sign out');

    mocks.isLoaded = true;
    await act(async () => root.render(<AccountPage />));
    expect(host.textContent).toContain('Sign in to manage your account');
    expect(host.textContent).not.toContain('Sign out');
    expect(host.querySelector('a[href="/dashboard/edit-profile"]')).toBeNull();
    const signIn = host.querySelector<HTMLAnchorElement>('a[href^="/sign-in?"]')!;
    const returnTo = new URL(signIn.href).searchParams.get('redirect_url');
    expect(returnTo).toBe('/dashboard/settings/account');
    expect(validateSignInReturnUrl(returnTo)).toBe(returnTo);
    expect(validateSignInReturnUrl(returnTo + '?next=//example.test')).toBe('/dashboard');
  });
});
