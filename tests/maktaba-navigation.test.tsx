// @vitest-environment jsdom
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChangaSectionNav } from '../src/components/changa/ChangaSectionNav';
import { getDashboardRouteDecision } from '../src/lib/betaRoutes';
import { NATIVE_DEMO_DASHBOARD_PATHS } from '../src/demo/routes';

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/maktaba' }));

function renderNavigation(pathname?: string) {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ChangaSectionNav pathname={pathname} />);
  return host;
}

describe('Maktaba navigation', () => {
  it('places Maktaba immediately after Challenges and marks the current page', () => {
    const host = renderNavigation();
    const links = [...host.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual([
      'Changa',
      'Review',
      'Challenges',
      'Maktaba',
    ]);
    expect(links.at(-1)?.getAttribute('href')).toBe('/dashboard/maktaba');
    expect(host.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe('Maktaba');
  });

  it.each([
    ['/dashboard/challenge-details', 'Challenges'],
    ['/dashboard/challenges/', 'Challenges'],
    ['/dashboard/changa-validate', 'Review'],
    ['/dashboard/curation', 'Review'],
    ['/dashboard/changa-activity', 'Changa'],
  ])('keeps the appropriate section selected on %s', (pathname, label) => {
    expect(renderNavigation(pathname).querySelector('[aria-current="page"]')?.textContent).toBe(
      label
    );
  });

  it('allows the resource catalogue route and preserves its native demo page', () => {
    expect(getDashboardRouteDecision('/dashboard/maktaba')).toEqual({ kind: 'core' });
    expect(NATIVE_DEMO_DASHBOARD_PATHS).toContain('/dashboard/maktaba');
  });
});
