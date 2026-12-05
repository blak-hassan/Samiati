// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChangaPermissionPreference from '@/components/settings/ChangaPermissionPreference';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mocked = vi.hoisted(() => ({
  useConvexAuth: vi.fn(),
  useQuery: vi.fn(),
  setRemember: vi.fn(),
}));
vi.mock('@/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('convex/react', () => ({
  useConvexAuth: mocked.useConvexAuth,
  useQuery: mocked.useQuery,
  useMutation: () => mocked.setRemember,
}));

let host: HTMLDivElement;
let root: Root;

function control() {
  return host.querySelector<HTMLButtonElement>('[role="switch"]')!;
}
async function render() {
  await act(async () => root.render(<ChangaPermissionPreference />));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.test');
  mocked.useConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false });
  mocked.useQuery.mockReturnValue({ status: 'ready', remember: true, remembered: false });
  mocked.setRemember.mockResolvedValue({ remember: false });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
});

describe('Changa account permission preference', () => {
  it('shows the default from the account without granting permission, and persists when turned off', async () => {
    await render();
    expect(control().getAttribute('aria-checked')).toBe('true');
    expect(host.textContent).toContain('only after you agree');
    expect(mocked.setRemember).not.toHaveBeenCalled();

    await act(async () => {
      control().click();
    });
    expect(mocked.setRemember).toHaveBeenCalledExactlyOnceWith({ remember: false });

    mocked.useQuery.mockReturnValue({ status: 'ready', remember: false, remembered: false });
    await render();
    expect(control().getAttribute('aria-checked')).toBe('false');
    expect(host.textContent).toContain('with each contribution');
  });

  it('does not query preferences for a guest or mount Convex hooks in offline mode', async () => {
    mocked.useConvexAuth.mockReturnValue({ isAuthenticated: false, isLoading: false });
    await render();
    expect(mocked.useQuery).toHaveBeenLastCalledWith(expect.anything(), 'skip');
    expect(control().disabled).toBe(true);

    mocked.useConvexAuth.mockClear();
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
    await render();
    expect(mocked.useConvexAuth).not.toHaveBeenCalled();
    expect(control().disabled).toBe(true);
  });

  it('shows a save error without displaying an unconfirmed value', async () => {
    mocked.setRemember.mockRejectedValue(new Error('Not saved'));
    await render();
    await act(async () => {
      control().click();
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Could not save');
    expect(control().getAttribute('aria-checked')).toBe('true');
  });
});
