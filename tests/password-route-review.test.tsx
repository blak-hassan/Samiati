// @vitest-environment jsdom
import React, { act, createElement, Suspense, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Screen } from '../src/types';

const state = vi.hoisted(() => ({ demo: true }));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('@clerk/nextjs', () => ({
  useClerk: () => {
    throw new Error('Provider SDK must not mount in password handoffs');
  },
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: vi.fn() }),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

import AuthPasswordPage from '../src/app/auth/[slug]/page';
import PasswordChangedPage from '../src/app/dashboard/password-changed/page';
import ChangePasswordScreen from '../src/components/screens/ChangePasswordScreen';
import ResetPasswordFlow from '../src/components/screens/ResetPasswordFlow';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

class RouteBoundary extends React.Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  render() {
    return this.state.error ? <p>{this.state.error}</p> : this.props.children;
  }
}

let container: HTMLDivElement;
let root: Root;
async function mountAuthSlug(slug: string) {
  const params = Promise.resolve({ slug });
  await act(async () => {
    root.render(
      <RouteBoundary key={slug}>
        <Suspense fallback={<p>Loading</p>}>
          <AuthPasswordPage params={params} />
        </Suspense>
      </RouteBoundary>
    );
  });
  return container;
}

describe('truthful legacy password routes', () => {
  beforeEach(() => {
    state.demo = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it.each([
    ['forgot-password', Screen.FORGOT_PASSWORD],
    ['reset-link-sent', Screen.RESET_LINK_SENT],
    ['set-new-password', Screen.SET_NEW_PASSWORD],
    ['password-changed', Screen.PASSWORD_CHANGED],
  ])('keeps the %s auth slug recognized without fabricating completion', async (slug) => {
    const page = await mountAuthSlug(slug);
    const html = page.innerHTML;
    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('Link Sent!');
    expect(html).not.toContain('Password Changed!');
  });

  it.each(['unsupported', 'constructor', 'toString', '__proto__'])(
    'returns not found for unsupported auth slug %s',
    async (slug) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const page = await mountAuthSlug(slug);
      expect(page.textContent).toBe('NOT_FOUND');
      expect(page.querySelector('a')).toBeNull();
    }
  );

  it('renders the direct password-changed URL without asserting success', () => {
    const html = renderToStaticMarkup(createElement(PasswordChangedPage));
    expect(html).toContain('Password change not verified');
    expect(html).toContain('href="/forgot-password"');
    expect(html).not.toContain('updated successfully');
  });

  it('hands the change-password screen to account recovery without collecting credentials', () => {
    const html = renderToStaticMarkup(
      createElement(ChangePasswordScreen, { navigate: vi.fn(), goBack: vi.fn() })
    );
    expect(html).toContain('href="/forgot-password"');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('Save Password');
  });

  it('uses provider-free demo and live recovery handoffs', () => {
    state.demo = true;
    const demo = renderToStaticMarkup(
      createElement(ResetPasswordFlow, { screen: Screen.FORGOT_PASSWORD, navigate: vi.fn() })
    );
    expect(demo).toContain('href="/dashboard"');
    expect(demo).toContain('Local simulation');
    expect(demo).toContain('No real password');

    state.demo = false;
    const live = renderToStaticMarkup(
      createElement(ResetPasswordFlow, { screen: Screen.FORGOT_PASSWORD, navigate: vi.fn() })
    );
    expect(live).toContain('href="/forgot-password"');
    expect(live).toContain('choose Forgot password');
    expect(live).not.toContain('<input');
  });
});
