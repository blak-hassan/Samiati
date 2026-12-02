// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { MockProviders } from '../src/app/MockProviders';
import ManageLanguagesPage from '../src/app/dashboard/settings/languages/page';

vi.mock('@/lib/appMode', () => ({ isDemoMode: true }));
vi.mock('@/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }),
}));
vi.mock('next/dynamic', async () => ({
  default: () => React.lazy(() => import('../src/components/screens/ManageLanguagesScreen')),
}));
vi.mock('convex/react', () => {
  const unexpected = () => {
    throw new Error('The demo language editor must work without Convex.');
  };
  return { useConvexAuth: unexpected, useMutation: unexpected, useQuery: unexpected };
});

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

it('adds a demo profile language and saves it to demo-only browser storage', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <MockProviders>
          <React.Suspense fallback={null}>
            <ManageLanguagesPage />
          </React.Suspense>
        </MockProviders>
      )
    );
    const picker = await vi.waitFor(() => {
      const select = host.querySelector<HTMLSelectElement>('select[aria-label="Add a language"]');
      expect(select).not.toBeNull();
      return select!;
    });
    const name = picker.options[1].value;
    await act(async () => {
      picker.value = name;
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const button = (label: string) =>
      Array.from(host.querySelectorAll('button')).find(
        (item) => item.textContent?.trim() === label
      )!;
    await act(async () => button('Add').click());
    await act(async () => button('Save Languages').click());
    expect(host.textContent).toContain('Your demo languages have been updated.');
    const saved = JSON.parse(localStorage.getItem('samiati_demo_profile_languages') ?? '[]');
    expect(saved).toEqual(expect.arrayContaining([expect.objectContaining({ name })]));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
  }
});
