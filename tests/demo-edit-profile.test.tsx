// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { MockProviders } from '../src/app/MockProviders';
import EditProfilePage from '../src/app/dashboard/edit-profile/page';

vi.mock('@/lib/appMode', () => ({ isDemoMode: true }));
vi.mock('@/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }),
}));
vi.mock('convex/react', () => {
  const unexpected = () => {
    throw new Error('Demo edit profile must work without Convex.');
  };
  return { useQuery: unexpected, useMutation: unexpected };
});

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

it('opens the editor in demo mode and saves profile fields locally', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <MockProviders>
          <EditProfilePage />
        </MockProviders>
      )
    );

    expect(host.textContent).toContain('Edit Profile');
    expect(host.textContent).not.toContain('Your profile is unavailable.');

    const nameInput = host.querySelector<HTMLInputElement>('#profile-name');
    expect(nameInput).not.toBeNull();
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setValue.call(nameInput!, 'Samiati Editor');
      nameInput!.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const save = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Save Changes'
    );
    expect(save).not.toBeNull();
    await act(async () => save!.click());

    expect(host.textContent).toContain('Your profile has been updated.');
    const saved = JSON.parse(localStorage.getItem('samiati_demo_profile') ?? '{}');
    expect(saved).toEqual(expect.objectContaining({ name: 'Samiati Editor' }));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
  }
});
