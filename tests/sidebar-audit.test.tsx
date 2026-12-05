/** @vitest-environment jsdom */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ pathname: '/dashboard', demo: true }));
vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }));
vi.mock('next/link', () => ({
  default: (props: React.ComponentProps<'a'>) => <a {...props} />,
}));
vi.mock('@/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('@/components/feedback/QuickFeedbackTrigger', () => ({ default: () => null }));
vi.mock('@/components/ui/sheet', () => ({
  Sheet: () => null,
  SheetContent: () => null,
  SheetHeader: () => null,
  SheetTitle: () => null,
  SheetDescription: () => null,
}));

import { AppSidebar } from '../src/components/shared/AppSidebar';

beforeEach(() => {
  state.pathname = '/dashboard';
  state.demo = true;
});

function nav() {
  const root = document.createElement('div');
  root.innerHTML = renderToStaticMarkup(
    <AppSidebar open={false} onOpenChange={vi.fn()} onNavigate={vi.fn()} onNewSearch={vi.fn()} />
  );
  const element = root.querySelector('nav');
  if (!element) throw new Error('No navigation');
  return element;
}

it('opens the no-Samiati-login Changa workshop from the demo sidebar', () => {
  state.pathname = '/dashboard/changa';
  const menu = nav();
  expect(menu.querySelector('a[href="/dashboard/changa"]')?.getAttribute('aria-current')).toBe(
    'page'
  );
});

it('marks Rada as current, including its Discover alias, without changing live guest access', () => {
  state.pathname = '/dashboard/discover';
  state.demo = false;
  const menu = nav();
  expect(menu.querySelector('a[href="/dashboard/rada"]')?.getAttribute('aria-current')).toBe(
    'page'
  );
  expect(menu.querySelector('a[href="/dashboard/changa"]')).toBeNull();
  expect(
    [...menu.querySelectorAll('button')].some((button) => button.textContent?.includes('Changa'))
  ).toBe(true);
});
