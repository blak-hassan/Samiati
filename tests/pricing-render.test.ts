import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
import PricingPage from '../src/app/pricing/page';

describe('the upgrade page', () => {
  it('makes beta availability clear and offers enquiries for proposed prices', async () => {
    const markup = renderToStaticMarkup(await PricingPage({ searchParams: Promise.resolve({}) }));

    expect(markup).toContain('aria-label="Back to chat"');
    expect(markup).toContain('Business');
    expect(markup).toContain('Free');
    expect(markup).toContain('Live text chat for invited accounts');
    expect(markup).toContain('Ksh 500');
    expect(markup).toContain('Ksh 2,000');
    expect(markup).toContain('<h1');
    expect(markup).toContain('Paid plans and checkout are not available');
    expect(markup).toContain('Proposed monthly price');
    expect(markup).toContain('Ask about this plan');
    expect(markup).not.toContain('Upgrade to Pro');
    expect(markup).not.toContain('href="/settings/billing"');
    expect(markup).not.toContain('Advanced capabilities');
    expect(markup).not.toContain('$20');
    expect(markup).not.toContain('Explorer');
    expect(markup).not.toContain('Learner');
    expect(markup).not.toContain('Fluent');
    expect(markup).not.toContain('Compare plans');
    expect(markup).not.toContain('Plan audience');
  });

  it('returns people who opened plans from Settings to Settings', async () => {
    const markup = renderToStaticMarkup(
      await PricingPage({ searchParams: Promise.resolve({ from: 'settings' }) })
    );

    expect(markup).toMatch(/<a[^>]*aria-label="Back to settings"[^>]*href="\/dashboard\/settings"/);
  });
});
