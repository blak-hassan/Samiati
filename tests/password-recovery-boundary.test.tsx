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
import PasswordRecovery from '../src/app/forgot-password/page';

describe('password recovery provider boundary', () => {
  it('renders a truthful demo state without mounting account hooks or collecting email', () => {
    state.demo = true;
    const html = renderToStaticMarkup(createElement(PasswordRecovery));
    expect(html).toContain('Password recovery is unavailable in this preview');
    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain('<input');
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
