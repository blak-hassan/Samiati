// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SETTINGS_SECTIONS,
  VISIBLE_SETTINGS_SECTIONS,
  searchSettingsCatalog,
} from '../src/lib/settings';
import { FREE_BETA_PLAN_BENEFITS, resolveSettingsBackTarget } from '../src/lib/pricing';
import { FEEDBACK_PORTAL_PATH } from '../src/lib/productFeedback';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const navMocks = vi.hoisted(() => ({
  pathname: '/dashboard/settings/all',
  push: vi.fn(),
  back: vi.fn(),
}));

vi.mock('../src/lib/appMode', () => ({ isDemoMode: true }));
vi.mock('next/navigation', () => ({
  usePathname: () => navMocks.pathname,
  useRouter: () => ({ push: navMocks.push, back: navMocks.back, prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('convex/react', () => {
  const forbidden = () => {
    throw new Error('Convex hook must not mount in demo/offline settings screens');
  };
  return { useAction: forbidden, useQuery: forbidden, useMutation: forbidden };
});

import SettingsShell from '../src/components/settings/SettingsShell';
import SettingsScreen from '../src/components/screens/SettingsScreen';
import SettingsPrivacyScreen from '../src/components/screens/SettingsPrivacyScreen';
import SettingsHelpScreen from '../src/components/screens/SettingsHelpScreen';
import SettingsAccountScreen from '../src/components/screens/SettingsAccountScreen';
import LegalDocument from '../src/components/legal/LegalDocument';
import { privacyPolicy } from '../src/components/legal/legal-content';
import DemoBilling from '../src/demo/DemoBilling';
import PricingPage from '../src/app/pricing/page';

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  navMocks.pathname = '/dashboard/settings/all';
  window.history.replaceState({}, '', '/dashboard/settings/all');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('unified settings navigation, search, and back links', () => {
  it('defaults SettingsShell back arrow straight to chat instead of an intermediate settings card', async () => {
    await act(async () => {
      root.render(
        <SettingsShell title="Account" activeSection="account">
          <p>Body</p>
        </SettingsShell>
      );
    });

    const backLink = host.querySelector<HTMLAnchorElement>('a[aria-label="Back to chat"]');
    expect(backLink?.getAttribute('href')).toBe('/dashboard');
    expect(host.querySelector('input[aria-label="Search settings"]')).not.toBeNull();
    const mobileRail = host.querySelector('nav[aria-label="Settings sections"]')?.parentElement;
    expect(mobileRail?.classList.contains('flex')).toBe(true);
    expect(mobileRail?.classList.contains('hidden')).toBe(false);
    expect(mobileRail?.querySelector('a[href="/dashboard/settings/appearance"]')).not.toBeNull();
  });

  it('points all Feedback entries in settings sections and search to the /feedback portal', () => {
    const feedbackSection = VISIBLE_SETTINGS_SECTIONS.find((section) => section.id === 'feedback');
    expect(feedbackSection?.path).toBe(FEEDBACK_PORTAL_PATH);
    expect(SETTINGS_SECTIONS[0]?.id).toBe('overview');
    expect(SETTINGS_SECTIONS[0]?.path).toBe('/dashboard/settings/all');

    const feedbackResults = searchSettingsCatalog('feedback');
    expect(feedbackResults[0]?.path).toBe(FEEDBACK_PORTAL_PATH);

    expect(searchSettingsCatalog('2fa').map((entry) => entry.id)).toContain('account.twoFactor');
    expect(searchSettingsCatalog('password').map((entry) => entry.id)).toContain(
      'account.password'
    );
    expect(searchSettingsCatalog('billing').map((entry) => entry.id)).toContain('section.billing');
    expect(searchSettingsCatalog('muted').map((entry) => entry.id)).toContain(
      'moderation.mutedWords'
    );
    expect(searchSettingsCatalog('blocked').map((entry) => entry.id)).toContain(
      'moderation.blockedUsers'
    );
    expect(searchSettingsCatalog('voice data consent')).toEqual([]);
  });

  it('renders All settings inside the SettingsShell rail with /feedback and billing links', async () => {
    await act(async () => {
      root.render(
        <SettingsScreen
          navigate={vi.fn()}
          onSignOut={vi.fn()}
          user={{ name: 'Amina Njeri', handle: '@amina', avatar: '', isGuest: false }}
        />
      );
    });

    expect(host.querySelector('nav[aria-label="Settings sections"]')).not.toBeNull();
    expect(host.querySelector('a[aria-label="Back to chat"]')?.getAttribute('href')).toBe(
      '/dashboard'
    );
    expect(host.querySelector('a#section\\.feedback')?.getAttribute('href')).toBe('/feedback');
    expect(host.querySelector('a[href="/pricing?from=all"]')).not.toBeNull();
    expect(host.querySelector('a[href="/settings/billing?from=all"]')).not.toBeNull();
    expect(host.querySelector('a[href="/dashboard/terms-of-service"]')).not.toBeNull();
  });

  it('keeps LegalDocument tabs inside /dashboard/* when rendered with goBack so the back arrow persists', async () => {
    await act(async () => {
      root.render(<LegalDocument document={privacyPolicy} goBack={vi.fn()} />);
    });

    expect(host.querySelector('button[aria-label="Go back"]')).not.toBeNull();
    expect(
      host.querySelector('nav[aria-label="Legal documents"] a[href="/dashboard/terms-of-service"]')
    ).not.toBeNull();
    expect(
      host.querySelector('nav[aria-label="Legal documents"] a[href="/terms-of-service"]')
    ).toBeNull();
  });

  it('surfaces Blocked & Muted management links in Privacy & Safety and mounts Help offline without Convex', async () => {
    await act(async () => {
      root.render(
        <SettingsPrivacyScreen
          privacy={{
            profileVisible: false,
            showChanga: false,
            voiceDataAllowed: false,
            culturalDataAllowed: false,
          }}
          onChange={vi.fn()}
        />
      );
    });

    expect(host.querySelector('a[href="/dashboard/settings/blocked"]')).not.toBeNull();
    expect(host.querySelector('a[href="/dashboard/settings/muted"]')).not.toBeNull();

    await act(async () => {
      root.render(<SettingsHelpScreen />);
    });

    expect(host.querySelector('a[href="/feedback"]')).not.toBeNull();
    expect(host.textContent).toContain('Frequently asked questions');
  });

  it('renders plan/billing controls and inline notice on SettingsAccountScreen', async () => {
    await act(async () => {
      root.render(
        <SettingsAccountScreen
          user={{ name: 'Amina Njeri', handle: '@amina', avatar: '', isGuest: false }}
          email="amina@example.test"
          twoFactorEnabled={false}
          onManageAccount={vi.fn()}
          onChangePassword={vi.fn()}
          planLabel="Pro (demo)"
          plansHref="/pricing?from=account"
          billingHref="/settings/billing?from=account"
          notice="Managed by Clerk in live mode."
        />
      );
    });

    expect(host.querySelector('a[href="/pricing?from=account"]')).not.toBeNull();
    expect(host.querySelector('a[href="/settings/billing?from=account"]')).not.toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Managed by Clerk in live mode.'
    );
  });
});

describe('billing and explore plan alignment', () => {
  it('shows all updated Free beta / Explore benefits on DemoBilling and updates usage per selected plan', async () => {
    window.history.replaceState({}, '', '/settings/billing?from=account');
    await act(async () => {
      root.render(<DemoBilling />);
    });

    expect(host.querySelector('a[href="/dashboard/settings/account"]')?.textContent).toContain(
      'Back to account'
    );
    expect(host.querySelector('a[href="/pricing?from=billing"]')).not.toBeNull();

    for (const benefit of FREE_BETA_PLAN_BENEFITS) {
      expect(host.textContent).toContain(benefit);
    }

    // Default demo plan is Pro -> 72 of 300
    expect(host.textContent).toContain('72 of 300 sample messages used');

    const switchFree = [...host.querySelectorAll('button')].find(
      (btn) => btn.textContent?.trim() === 'Switch to Free'
    )!;
    await act(async () => switchFree.click());
    expect(host.textContent).toContain('42 of 100 sample messages used');

    const switchTeam = [...host.querySelectorAll('button')].find(
      (btn) => btn.textContent?.trim() === 'Switch to Team'
    )!;
    await act(async () => switchTeam.click());
    expect(host.textContent).toContain('180 of 1,000 sample messages used');
  });

  it('resolves contextual back targets on /pricing for all settings entry points', async () => {
    expect(resolveSettingsBackTarget('all')).toEqual({
      href: '/dashboard/settings/all',
      label: 'Back to all settings',
    });
    expect(resolveSettingsBackTarget('account')).toEqual({
      href: '/dashboard/settings/account',
      label: 'Back to account',
    });
    expect(resolveSettingsBackTarget('billing')).toEqual({
      href: '/settings/billing',
      label: 'Back to billing',
    });

    const markup = renderToStaticMarkup(
      await PricingPage({ searchParams: Promise.resolve({ from: 'all' }) })
    );
    expect(markup).toMatch(
      /aria-label="Back to all settings"[^>]*href="\/dashboard\/settings\/all"/
    );
  });
});
