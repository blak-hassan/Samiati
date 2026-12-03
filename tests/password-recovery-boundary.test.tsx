import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const state = vi.hoisted(() => ({ demo: true }));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('@clerk/nextjs', () => ({
  useClerk: () => {
    throw new Error('No provider in offline rendering');
  },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
import PasswordRecovery from '../src/app/forgot-password/page';

describe('password recovery provider boundary', () => {
  it('renders a local recovery simulation without mounting account hooks or collecting passwords', () => {
    state.demo = true;
    const html = renderToStaticMarkup(createElement(PasswordRecovery));
    expect(html).toContain('Try account recovery');
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('type="email"');
    expect(html).not.toContain('type="password"');
    expect(html).not.toContain('reset link has been sent');
  });
  it('routes live recovery to the existing account sign-in flow without claiming delivery', () => {
    state.demo = false;
    const html = renderToStaticMarkup(createElement(PasswordRecovery));
    expect(html).toContain('href="/sign-in"');
    expect(html).toContain('Forgot password');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('reset link has been sent');
  });
});
