// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountPreferencesPanel from '../src/components/settings/AccountPreferencesPanel';
import { Screen } from '../src/types';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  navigate: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));

describe('the compact account preferences panel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderPanel = async () => {
    await act(async () => {
      root.render(
        <AccountPreferencesPanel
          name="black hassan"
          email="hasb8882@gmail.com"
          navigate={mocks.navigate}
          onSignOut={mocks.signOut}
        />
      );
    });
  };

  const button = (label: string) =>
    Array.from(container.querySelectorAll('button')).find((node) =>
      node.textContent?.includes(label)
    );

  it('shows the reference layout without the old profile selector', async () => {
    await renderPanel();

    expect(container.textContent).toContain('black hassan');
    expect(container.textContent).toContain('hasb8882@gmail.com');
    expect(container.textContent).toContain('View plans');
    expect(container.textContent).toContain('Usage limits');
    expect(container.textContent).toContain('Incognito mode');
    expect(container.querySelector('main#main-content h1')?.textContent).toBe('Settings');
    expect(container.textContent).toContain('Usage summary unavailable');
    expect(container.textContent).not.toContain('100% left');
    expect(container.textContent).not.toContain('Resets in');
    expect(container.querySelector('a[href="/pricing?from=settings"]')).not.toBeNull();
    expect(container.textContent).not.toContain('Default');
    expect(container.textContent).not.toContain('New profile');
  });

  it('wires profile, preferences and sign out actions', async () => {
    await renderPanel();

    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Back to chat"]')?.click()
    );
    expect(mocks.navigate).toHaveBeenCalledWith(Screen.HOME_CHAT);

    await act(async () => button('Edit')?.click());
    expect(mocks.navigate).toHaveBeenCalledWith(Screen.EDIT_PROFILE);

    await act(async () => button('Incognito mode')?.click());
    expect(button('Incognito mode')?.disabled).toBe(true);
    expect(mocks.navigate).not.toHaveBeenCalledWith(Screen.GUEST_PROFILE);

    await act(async () => button('Appearance')?.click());
    expect(mocks.navigate).toHaveBeenCalledWith(Screen.SETTINGS_APPEARANCE);

    await act(async () => button('Chat settings')?.click());
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/settings/all');

    await act(async () => button('Feedback')?.click());
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/settings/feedback');

    await act(async () => button('Sign out')?.click());
    expect(document.body.textContent).toContain('Sign out of Samiati?');
  });
});
