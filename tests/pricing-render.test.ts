import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PricingPage from '../src/app/pricing/page';

describe('the upgrade page', () => {
  it('shows Free with benefits and the Ksh500 / Ksh2000 / Business options', async () => {
    const markup = renderToStaticMarkup(await PricingPage({ searchParams: Promise.resolve({}) }));

    expect(markup).toContain('aria-label="Back to chat"');
    expect(markup).toContain('Business');
    expect(markup).toContain('Free');
    expect(markup).toContain('Live text chat for invited accounts');
    expect(markup).toContain('Ksh500');
    expect(markup).toContain('Ksh2000');
    expect(markup).toContain('Upgrade to Pro');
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
