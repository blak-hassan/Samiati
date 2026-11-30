// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SettingsDataScreen from '../src/components/screens/SettingsDataScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const useConvexSpy = vi.fn(() => {
  throw new Error('Convex provider must not be required by this screen');
});

vi.mock('convex/react', () => ({ useConvex: () => useConvexSpy() }));
vi.mock('../src/hooks/useSettings', () => ({
  useSettings: () => ({
    settings: { dataSaver: false, highQualityUploads: false, autoDownloadMedia: false },
    updateSetting: vi.fn(),
    resetSetting: vi.fn(),
    resetAll: vi.fn(),
    isChanged: () => false,
  }),
}));
vi.mock('../src/components/settings/RestoreDefaultsButton', () => ({
  default: () => null,
  useChangedLabels: () => [],
}));
vi.mock('../src/components/settings/SettingsShell', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('../src/components/ui/switch', () => ({
  Switch: () => <input type="checkbox" readOnly />,
}));
vi.mock('../src/components/settings/SettingsRow', () => ({
  default: ({
    id,
    title,
    description,
    control,
    onClick,
  }: {
    id?: string;
    title: string;
    description?: string;
    control?: React.ReactNode;
    onClick?: () => void;
  }) =>
    onClick ? (
      <button id={id} type="button" onClick={onClick}>
        <span>{title}</span>
        <span>{description}</span>
        {control}
      </button>
    ) : (
      <div id={id}>
        <span>{title}</span>
        <span>{description}</span>
        {control}
      </div>
    ),
}));
vi.mock('../src/components/settings/SettingsSection', () => ({
  default: ({
    children,
    title,
    description,
  }: {
    children: React.ReactNode;
    title: string;
    description?: string;
  }) => (
    <section>
      <h2>{title}</h2>
      {description}
      {children}
    </section>
  ),
}));

let root: Root | undefined;
let container: HTMLDivElement | undefined;

async function mount(props: React.ComponentProps<typeof SettingsDataScreen>) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(<SettingsDataScreen {...props} />));
  return container;
}

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  useConvexSpy.mockClear();
  vi.restoreAllMocks();
});

describe('account data settings DOM behavior', () => {
  it('mounts for guests and demo users without touching a Convex provider', async () => {
    const screen = await mount({ onManageAccount: vi.fn() });

    expect(screen.textContent).toContain('Sign in to export');
    expect(screen.textContent).toContain('Manage sign-in account');
    expect(useConvexSpy).not.toHaveBeenCalled();
  });

  it('does not download a result after the initiating account changes', async () => {
    let resolveExport!: (value: unknown) => void;
    const pending = new Promise<unknown>((resolve) => {
      resolveExport = resolve;
    });
    const exportAccountData = vi.fn(() => pending);
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stale');
    const screen = await mount({ exportIdentity: 'clerk-account-a', exportAccountData });
    const exportButton = screen.querySelector<HTMLButtonElement>('[id="data.export"]');
    expect(exportButton).not.toBeNull();

    await act(async () => exportButton!.click());
    expect(exportAccountData).toHaveBeenCalledWith('clerk-account-a');

    await act(async () => {
      root!.render(
        <SettingsDataScreen
          exportIdentity="clerk-account-b"
          exportAccountData={exportAccountData}
        />
      );
    });
    await act(async () => resolveExport({ private: 'account-a' }));

    expect(createObjectURL).not.toHaveBeenCalled();
    expect(screen.textContent).not.toContain('account-a');
    expect(screen.querySelector('[id="data.export"]')?.textContent).not.toContain('Preparing');
    expect(useConvexSpy).not.toHaveBeenCalled();
  });

  it('does not download a pending result after unmount', async () => {
    let resolveExport!: (value: unknown) => void;
    const pending = new Promise<unknown>((resolve) => {
      resolveExport = resolve;
    });
    const exportAccountData = vi.fn(() => pending);
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:unmounted');
    const screen = await mount({ exportIdentity: 'clerk-account', exportAccountData });

    await act(async () => screen.querySelector<HTMLButtonElement>('[id="data.export"]')!.click());
    await act(async () => root!.unmount());
    root = undefined;
    await act(async () => resolveExport({ private: 'unmounted-account' }));

    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('does not revive a pending export when the user switches away and back', async () => {
    let resolveExport!: (value: unknown) => void;
    const pending = new Promise<unknown>((resolve) => {
      resolveExport = resolve;
    });
    const exportAccountData = vi.fn(() => pending);
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:old-session');
    const screen = await mount({ exportIdentity: 'clerk-a', exportAccountData });
    await act(async () => screen.querySelector<HTMLButtonElement>('[id="data.export"]')!.click());
    await act(async () =>
      root!.render(
        <SettingsDataScreen exportIdentity="clerk-b" exportAccountData={exportAccountData} />
      )
    );
    await act(async () =>
      root!.render(
        <SettingsDataScreen exportIdentity="clerk-a" exportAccountData={exportAccountData} />
      )
    );
    await act(async () => resolveExport({ private: 'earlier-session' }));
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(screen.textContent).not.toContain('earlier-session');
  });

  it('shows a generic error rather than provider details', async () => {
    const exportAccountData = vi.fn().mockRejectedValue(new Error('private provider response'));
    const screen = await mount({ exportIdentity: 'clerk-account', exportAccountData });

    await act(async () => screen.querySelector<HTMLButtonElement>('[id="data.export"]')!.click());

    expect(screen.textContent).toContain('Could not prepare the export. Please try again.');
    expect(screen.textContent).not.toContain('private provider response');
  });

  it('ignores duplicate concurrent export clicks', async () => {
    let resolveExport!: (value: unknown) => void;
    const pending = new Promise<unknown>((resolve) => {
      resolveExport = resolve;
    });
    const exportAccountData = vi.fn(() => pending);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const screen = await mount({ exportIdentity: 'clerk-account', exportAccountData });
    const exportButton = screen.querySelector<HTMLButtonElement>('[id="data.export"]')!;

    await act(async () => {
      exportButton.click();
      exportButton.click();
    });
    expect(exportAccountData).toHaveBeenCalledTimes(1);
    await act(async () => resolveExport({ complete: false }));
  });
});
