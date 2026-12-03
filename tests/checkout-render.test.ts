import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({ plan: null as string | null }));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () =>
    new URLSearchParams(navigation.plan === null ? {} : { plan: navigation.plan }),
}));
vi.mock('../src/components/CheckoutForm', () => ({
  CheckoutForm: ({ plan }: { plan: string }) => React.createElement('div', { 'data-plan': plan }),
}));

import CheckoutPage from '../src/app/checkout/page';

describe('checkout availability', () => {
  it.each([
    null,
    '',
    'organization',
    'invalid',
    '__proto__',
    'toString',
    'free',
    'learner',
    'fluent',
  ])('keeps the purchase form unmounted for the URL plan %s', (requested) => {
    navigation.plan = requested;
    const markup = renderToStaticMarkup(React.createElement(CheckoutPage));
    expect(markup).toContain('Billing and checkout are unavailable in this beta');
    expect(markup).toContain('Email billing support');
    expect(markup).not.toContain('Complete Your Purchase');
    expect(markup).not.toContain('data-plan=');
  });
});
