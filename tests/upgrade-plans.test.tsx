// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import UpgradePlans from '../src/components/pricing/UpgradePlans';
import { BILLING_SUPPORT_HREF } from '../src/lib/pricing';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('the upgrade plans', () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const renderPlans = async () => {
    await act(async () => root.render(<UpgradePlans />));
  };

  const button = (label: string) =>
    Array.from(host.querySelectorAll('button')).find((node) => node.textContent?.trim() === label);

  const planEnquiry = () => {
    const link = Array.from(host.querySelectorAll('a')).find((node) =>
      node.textContent?.startsWith('Ask about')
    );
    expect(link).toBeDefined();
    return new URL(link!.href);
  };

  it('offers exploration and account interest without claiming a purchased plan', async () => {
    await renderPlans();

    expect(host.querySelector('a[href="/languages"]')).not.toBeNull();
    expect(host.querySelector('a[href="/waitlist"]')).not.toBeNull();
    expect(host.textContent).toContain('Paid plans and checkout are not available');
    expect(host.textContent).not.toContain('Your current plan');
    expect(host.textContent).not.toContain('Our most powerful models and agents');
    expect(host.querySelector('a[href="/settings/billing"]')).toBeNull();
    expect(host.querySelector(`a[href="${BILLING_SUPPORT_HREF}"]`)).not.toBeNull();
  });

  it('carries the selected proposed price into an enquiry rather than checkout', async () => {
    await renderPlans();

    expect(planEnquiry().searchParams.get('subject')).toContain('Ksh 500');
    await act(async () => button('Ksh 2,000')!.click());
    expect(button('Ksh 2,000')?.getAttribute('aria-pressed')).toBe('true');
    expect(button('Ksh 500')?.getAttribute('aria-pressed')).toBe('false');
    expect(planEnquiry().protocol).toBe('mailto:');
    expect(planEnquiry().pathname).toBe(new URL(BILLING_SUPPORT_HREF).pathname);
    expect(planEnquiry().searchParams.get('subject')).toContain('Ksh 2,000');
    expect(host.textContent).toContain('not available to buy');
  });

  it('supports a team enquiry and switching back without losing exploration links', async () => {
    await renderPlans();

    await act(async () => button('Business')!.click());
    expect(host.textContent).toContain('Business plans');
    expect(host.textContent).toContain('Pricing to be confirmed');
    expect(planEnquiry().searchParams.get('subject')).toBe('Samiati business plan enquiry');
    expect(host.querySelector('a[href="/languages"]')).not.toBeNull();
    expect(host.querySelector('a[href="/waitlist"]')).not.toBeNull();

    await act(async () => button('Ksh 500')!.click());
    expect(planEnquiry().searchParams.get('subject')).toContain('Ksh 500');
    expect(host.textContent).not.toContain('Pricing to be confirmed');
  });
});
