// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SettingsDataScreen from '../src/components/screens/SettingsDataScreen';
import type { Page } from '../src/lib/conversationExport';

type RowProps = {
  id?: string;
  title: string;
  description?: React.ReactNode;
  control?: React.ReactNode;
  onClick?: () => void;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
vi.mock('../src/components/ui/switch', () => ({ Switch: () => null }));
vi.mock('../src/components/settings/SettingsSection', () => ({
  default: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
}));
vi.mock('../src/components/settings/SettingsRow', () => ({
  default: ({ id, title, description, control, onClick }: RowProps) =>
    onClick ? (
      <button id={id} onClick={onClick}>
        <span>{title}</span>
        <span>{description}</span>
        {control}
      </button>
    ) : (
      <div id={id}>
        {title}
        {description}
        {control}
      </div>
    ),
}));

let root: Root | undefined;
let host: HTMLDivElement | undefined;
async function mount(props: React.ComponentProps<typeof SettingsDataScreen>) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<SettingsDataScreen {...props} />));
  return host;
}
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
  vi.restoreAllMocks();
});
const conv = { _id: 'c', title: 'Title', date: '2026', isPinned: false, lastActive: 1 };
const pg = (items: unknown[], isDone = true, continueCursor = 'done'): Page<unknown> => ({
  page: items,
  isDone,
  continueCursor,
});

describe('conversation export Settings DOM lifecycle', () => {
  it('permanently invalidates a pending export when same-account authentication loses readiness', async () => {
    let resolve!: (value: Page<unknown>) => void;
    const pending = new Promise<Page<unknown>>((r) => {
      resolve = r;
    });
    const listConversations = vi.fn(async () => pending);
    const listMessages = vi.fn(async () => pg([]));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stale-auth');
    const props = { exportIdentity: 'account', exportReady: true, listConversations, listMessages };
    const screen = await mount(props);
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    await act(async () =>
      root!.render(<SettingsDataScreen exportIdentity="account" exportReady={false} />)
    );
    await act(async () => resolve(pg([conv])));
    expect(create).not.toHaveBeenCalled();
    expect(listMessages).not.toHaveBeenCalled();
    await act(async () => root!.render(<SettingsDataScreen {...props} />));
    expect(screen.querySelector('[id="data.conversationExport"]')?.textContent).toContain(
      'Export text'
    );
    expect(screen.querySelector('[id="data.conversationExport"]')?.textContent).not.toContain(
      'Cancel'
    );
  });

  it('acknowledges cancel immediately and frees the lane before the sent query resolves', async () => {
    let resolve!: (value: Page<unknown>) => void;
    const pending = new Promise<Page<unknown>>((r) => {
      resolve = r;
    });
    const listConversations = vi.fn(async () => pending);
    const listMessages = vi.fn(async () => pg([]));
    const basicExport = vi.fn(async () => ({ complete: false }));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cancel-lane');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: true,
      listConversations,
      listMessages,
      exportAccountData: basicExport,
    });
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    expect(screen.textContent).toContain('Export cancelled. No download was created.');
    expect(screen.querySelector('[id="data.conversationExport"]')?.textContent).not.toContain(
      'Cancel'
    );
    await act(async () => screen.querySelector<HTMLButtonElement>('[id="data.export"]')!.click());
    expect(basicExport).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    await act(async () => resolve(pg([conv])));
    expect(listMessages).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('requires explicit click and exports NDJSON with cleanup; keeps basic export separate', async () => {
    const listConversations = vi.fn(async () => pg([conv]));
    const listMessages = vi.fn(async () => pg([]));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:archive');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: true,
      listConversations,
      listMessages,
    });
    expect(listConversations).not.toHaveBeenCalled();
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    expect(listConversations).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:archive');
    expect(screen.textContent).toContain('Basic account-data export');
    expect(screen.textContent).toContain('Conversation text archive downloaded.');
  });

  it('cancels further paging and suppresses download after an in-flight request resolves', async () => {
    let resolve!: (value: Page<unknown>) => void;
    const pending = new Promise<Page<unknown>>((r) => {
      resolve = r;
    });
    const listConversations = vi.fn(() => pending);
    const listMessages = vi.fn(async () => pg([]));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cancelled');
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: true,
      listConversations,
      listMessages,
    });
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    await act(async () => resolve(pg([conv])));
    expect(create).not.toHaveBeenCalled();
    expect(listConversations).toHaveBeenCalledTimes(1);
    expect(listMessages).not.toHaveBeenCalled();
  });

  it('revokes the object URL when anchor clicking fails', async () => {
    const listConversations = vi.fn(async () => pg([conv]));
    const listMessages = vi.fn(async () => pg([]));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:failed-click');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('browser detail');
    });
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: true,
      listConversations,
      listMessages,
    });
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    expect(revoke).toHaveBeenCalledWith('blob:failed-click');
    expect(screen.textContent).toContain(
      'Could not prepare the conversation export. No download was created.'
    );
  });

  it('warns when unsupported legacy senders are omitted', async () => {
    const listConversations = vi.fn(async () => pg([conv]));
    const listMessages = vi.fn(async () =>
      pg([{ _id: 'm', conversationId: 'c', sender: 'legacy', text: 'omitted', timestamp: 1 }])
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:partial');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: true,
      listConversations,
      listMessages,
    });
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    expect(screen.textContent).toContain('Partial archive: unsupported sender values omitted');
    expect(screen.textContent).toContain('1 unsupported messages omitted');
  });

  it('does not continue or download across A-B-A identity changes or unmount', async () => {
    let resolve!: (value: Page<unknown>) => void;
    const pending = new Promise<Page<unknown>>((r) => {
      resolve = r;
    });
    const listConversations = vi.fn(() => pending);
    const listMessages = vi.fn(async () => pg([]));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stale');
    const screen = await mount({
      exportIdentity: 'a',
      exportReady: true,
      listConversations,
      listMessages,
    });
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    await act(async () =>
      root!.render(
        <SettingsDataScreen
          exportIdentity="b"
          exportReady
          listConversations={listConversations}
          listMessages={listMessages}
        />
      )
    );
    await act(async () =>
      root!.render(
        <SettingsDataScreen
          exportIdentity="a"
          exportReady
          listConversations={listConversations}
          listMessages={listMessages}
        />
      )
    );
    await act(async () => resolve(pg([conv])));
    expect(create).not.toHaveBeenCalled();
    expect(listMessages).not.toHaveBeenCalled();
  });

  it('does not continue or download after the Settings screen unmounts', async () => {
    let resolve!: (value: Page<unknown>) => void;
    const pending = new Promise<Page<unknown>>((r) => {
      resolve = r;
    });
    const listConversations = vi.fn(() => pending);
    const listMessages = vi.fn(async () => pg([]));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:unmounted');
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: true,
      listConversations,
      listMessages,
    });
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    await act(async () => root!.unmount());
    root = undefined;
    await act(async () => resolve(pg([conv])));
    expect(create).not.toHaveBeenCalled();
    expect(listMessages).not.toHaveBeenCalled();
  });

  it('keeps disconnected and auth-not-ready screens from calling transport; errors are generic', async () => {
    const listConversations = vi.fn(async () => pg([conv]));
    const listMessages = vi.fn(async () => pg([]));
    const screen = await mount({
      exportIdentity: 'account',
      exportReady: false,
      listConversations,
      listMessages,
    });
    expect(screen.querySelector('[id="data.conversationExport"]')?.tagName).not.toBe('BUTTON');
    expect(listConversations).not.toHaveBeenCalled();
    await act(async () =>
      root!.render(
        <SettingsDataScreen
          exportIdentity="account"
          exportReady
          listConversations={async () => {
            throw new Error('private backend body');
          }}
          listMessages={listMessages}
        />
      )
    );
    await act(async () =>
      screen.querySelector<HTMLButtonElement>('[id="data.conversationExport"]')!.click()
    );
    expect(screen.textContent).toContain(
      'Could not prepare the conversation export. No download was created.'
    );
    expect(screen.textContent).not.toContain('private backend body');
  });
});
