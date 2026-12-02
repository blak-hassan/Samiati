// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import UpgradePlans from '../src/components/pricing/UpgradePlans';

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
    Array.from(host.querySelectorAll('button')).find(
      (node) => node.textContent?.trim() === label
    );

  const expectBusinessPage = () => {
    expect(host.textContent).toContain('Business plans');
    expect(host.textContent).toContain(
      'Team plans are still being prepared. Talk to us about early access.'
    );
    expect(host.textContent).toContain('Email billing support');
    expect(host.textContent).not.toContain('Frontier intelligence');
  };

  it('has no audience toggle at the top', async () => {
    await renderPlans();

    expect(host.querySelector('[role="tablist"]')).toBeNull();
    expect(host.textContent).not.toContain('Personal');
    expect(host.textContent).toContain('Ksh500');
    expect(host.textContent).toContain('Ksh2000');
  });

  it('switches the Pro price with the Ksh options', async () => {
    await renderPlans();

    expect(host.textContent).toContain('Ksh 500');
    await act(async () => button('Ksh2000')?.click());
    expect(host.textContent).toContain('Ksh 2,000');
    expect(host.querySelector('a[href="/settings/billing"]')).not.toBeNull();
  });

  it('opens the business page from the Business option and returns', async () => {
    await renderPlans();

    await act(async () => button('Business')?.click());
    expectBusinessPage();

    await act(async () => button('Back to plans')?.click());
    expect(host.textContent).toContain('Start exploring');
    expect(host.textContent).toContain('Frontier intelligence');
    expect(host.textContent).toContain('Ksh 500');
  });
});
