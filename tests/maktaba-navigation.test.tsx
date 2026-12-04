// @vitest-environment jsdom
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ChangaSectionNav } from '../src/components/changa/ChangaSectionNav';
import { getDashboardRouteDecision } from '../src/lib/betaRoutes';
import { NATIVE_DEMO_DASHBOARD_PATHS } from '../src/demo/routes';

const navEnv = vi.hoisted(() => ({
  demo: true,
  pilot: false,
  preview: false,
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/maktaba' }));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return navEnv.demo;
  },
}));
vi.mock('../src/lib/changaPilotUi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/changaPilotUi')>()),
  get isLocalChangaPilotUi() {
    return navEnv.pilot;
  },
}));
vi.mock('../config/betaScope', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/betaScope')>()),
  get isLocalChangaPreview() {
    return navEnv.preview;
  },
}));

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

  it('routes pilot and preview navigation to Challenges on the canonical route', () => {
    navEnv.demo = false;
    navEnv.pilot = true;
    const host = renderNavigation('/dashboard/changa-campaigns');
    const links = [...host.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual([
      'Changa',
      'Review',
      'Challenges',
      'Maktaba',
    ]);
    expect(links[2]?.getAttribute('href')).toBe('/dashboard/changa-campaigns');
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe('Challenges');
    navEnv.pilot = false;
    navEnv.demo = true;
  });

  it('hides deferred tabs in default live beta so Maktaba readers never hit dead-end links', () => {
    navEnv.demo = false;
    navEnv.pilot = false;
    navEnv.preview = false;
    const host = renderNavigation('/dashboard/maktaba');
    const links = [...host.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual(['Maktaba']);
    expect(links[0]?.getAttribute('href')).toBe('/dashboard/maktaba');
    navEnv.demo = true;
  });
});
