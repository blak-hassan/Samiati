import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ demo: false }));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('../src/demo/DemoBilling', () => ({
  default: ({ checkout }: { checkout?: boolean }) =>
    React.createElement('div', null, checkout ? 'Simulated checkout' : 'Demo billing'),
}));

import CheckoutPage from '../src/app/checkout/page';
import BillingPage from '../src/app/settings/billing/page';
import { GET as paymentReturn } from '../src/app/api/paystack/callback/route';
import { NextRequest } from 'next/server';

describe('checkout availability', () => {
  it('offers safe navigation and no purchase form on the real checkout route', () => {
    const markup = renderToStaticMarkup(React.createElement(CheckoutPage));
    expect(markup).toContain('Checkout is not available');
    expect(markup).toContain('Billing and checkout are unavailable in this beta');
    expect(markup).toContain('href="/pricing"');
    expect(markup).toContain('Email billing support');
    expect(markup).not.toContain('Complete Your Purchase');
    expect(markup).not.toContain('<form');
    expect(markup).not.toContain('Payments secured by Paystack');
  });

  it('opens billing help without loading an account or offering an upgrade', () => {
    const markup = renderToStaticMarkup(React.createElement(BillingPage));
    expect(markup).toContain('Billing help');
    expect(markup).toContain('href="/dashboard/settings/all"');
    expect(markup).toContain('href="/pricing?from=billing"');
    expect(markup).toContain('does not confirm its status');
    expect(markup).not.toContain('Current Plan');
  });

  it('keeps simulated checkout and billing explicitly in demo mode', () => {
    state.demo = true;
    try {
      expect(renderToStaticMarkup(React.createElement(CheckoutPage))).toContain('Simulated checkout');
      expect(renderToStaticMarkup(React.createElement(BillingPage))).toContain('Demo billing');
    } finally {
      state.demo = false;
    }
  });

  it.each(['', '?reference=test_ref', '?reference=live_example&trxref=another'])(
    'never carries a return query into a confirmation (%s)',
    async (query) => {
      const response = await paymentReturn(
        new NextRequest(`https://samiati.com/api/paystack/callback${query}`)
      );
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe('https://samiati.com/checkout');
    }
  );
});
