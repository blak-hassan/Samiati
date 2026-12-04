// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getFunctionName } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MaktabaLibrary from '../src/components/changa/MaktabaLibrary';
import { MAKTABA_RESOURCES } from '../src/lib/maktabaResources';
import { resetDemoEcosystem, updateDemoEcosystem } from '../src/demo/ecosystem/store';
import { validateSignInReturnUrl } from '../src/lib/signInReturnUrl';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const session = vi.hoisted(() => ({
  demo: true,
  authenticated: false,
  datasetReleaseEnabled: true,
  query: vi.fn(),
  loadMore: vi.fn(),
  releases: [] as unknown[],
  records: [] as unknown[],
  status: 'Exhausted',
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return session.demo;
  },
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/maktaba' }));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: session.authenticated, isLoading: false }),
  useQuery: (query: Parameters<typeof getFunctionName>[0], args?: unknown) => {
    if (args === 'skip') return undefined;
    const name = getFunctionName(query);
    if (name.endsWith('getLibraryAvailability')) {
      return { datasetReleaseEnabled: session.datasetReleaseEnabled };
    }
    return undefined;
  },
  usePaginatedQuery: (query: Parameters<typeof getFunctionName>[0], args?: unknown) => {
    if (args === 'skip') {
      return { results: [], status: 'Exhausted', loadMore: session.loadMore };
    }
    const name = getFunctionName(query);
    session.query(name);
    return {
      results: name.endsWith('listDatasetReleases') ? session.releases : session.records,
      status: session.status,
      loadMore: session.loadMore,
    };
  },
}));

let host: HTMLDivElement;
let root: Root;
const originalConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

beforeEach(() => {
  window.history.replaceState(null, '', '/dashboard/maktaba');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  resetDemoEcosystem();
  session.demo = true;
  session.authenticated = false;
  session.datasetReleaseEnabled = true;
  session.status = 'Exhausted';
  session.releases = [];
  session.records = [];
  session.query.mockClear();
  session.loadMore.mockClear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  localStorage.clear();
  if (originalConvexUrl === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
  else process.env.NEXT_PUBLIC_CONVEX_URL = originalConvexUrl;
});

async function render() {
  await act(async () => root.render(<MaktabaLibrary />));
}
async function click(label: string) {
  const button = [...document.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label
  );
  expect(button, `Button ${label}`).toBeTruthy();
  await act(async () => button!.click());
}
async function search(value: string) {
  const input = host.querySelector<HTMLInputElement>('#maktaba-search')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Maktaba library', () => {
  it('preserves the library sign-in destination and rejects lookalike external paths', () => {
    expect(validateSignInReturnUrl('/dashboard/maktaba')).toBe('/dashboard/maktaba');
    expect(validateSignInReturnUrl('//example.com/dashboard/maktaba')).toBe('/dashboard');
    expect(validateSignInReturnUrl('/dashboard/maktaba?redirect=https://example.com')).toBe(
      '/dashboard'
    );
  });
  it('renders verified collections and the approved demo dataset without connected queries', async () => {
    await render();
    expect(host.querySelector('h1')?.textContent).toBe('Maktaba.');
    expect(host.textContent).toContain('English community collection');
    expect(host.textContent).not.toContain('Kiswahili community collection');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(MAKTABA_RESOURCES.length);
    for (const link of host.querySelectorAll('a[target="_blank"]')) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
      expect(link.getAttribute('rel')).toContain('noopener');
    }
    expect(session.query).not.toHaveBeenCalled();
  });

  it('combines category, search and language filters, then clears them', async () => {
    await render();
    await click('Books');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(2);
    expect(host.textContent).not.toContain('Community datasets');
    await search('dash');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(1);
    const language = host.querySelector<HTMLSelectElement>('#maktaba-language')!;
    await act(async () => {
      language.value = 'French';
      language.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(host.textContent).toContain('No cultural resources match these filters');
    await click('Clear filters');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(MAKTABA_RESOURCES.length);
    expect(host.textContent).toContain('Community datasets');
  });

  it('shows approved records, reacts to review approval, and removes records when approval changes', async () => {
    await render();
    await act(async () =>
      updateDemoEcosystem((data) => {
        data.contributions[0].status = 'Approved';
      })
    );
    expect(host.textContent).toContain('Kiswahili community collection');
    const open = host.querySelector<HTMLButtonElement>(
      '[aria-label="View records in Kiswahili community collection"]'
    )!;
    await act(async () => open.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Haraka haraka haina baraka');
    expect(dialog.textContent).not.toContain('Garden vocabulary');
    await act(async () =>
      updateDemoEcosystem((data) => {
        data.contributions[0].status = 'Under Review';
      })
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(host.textContent).not.toContain('Kiswahili community collection');
  });

  it('keeps resources usable without a connected service', async () => {
    session.demo = false;
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    await render();
    expect(host.textContent).toContain('Community datasets need a connection');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(MAKTABA_RESOURCES.length);
    expect(session.query).not.toHaveBeenCalled();
  });

  it('asks signed-out readers to sign in for datasets without fetching private data', async () => {
    session.demo = false;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.convex.cloud';
    await render();
    expect(host.textContent).toContain('Sign in to browse community datasets');
    expect(host.querySelector('a[href^="/sign-in"]')?.getAttribute('href')).toContain('maktaba');
    expect(session.query).not.toHaveBeenCalled();
  });

  it('merges duplicate release summaries and keeps pagination available after an empty filtered page', async () => {
    session.demo = false;
    session.authenticated = true;
    session.status = 'CanLoadMore';
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.convex.cloud';
    session.releases = [
      {
        _id: 'release-1',
        name: 'Language collection',
        version: 'v1',
        languageScope: ['sw'],
        createdAt: 0,
      },
      {
        _id: 'release-1',
        name: 'Language collection',
        version: 'v1',
        languageScope: ['luo'],
        createdAt: 0,
      },
    ];
    await render();
    expect(
      host.querySelectorAll('[aria-label="View records in Language collection"]')
    ).toHaveLength(1);
    expect(host.textContent).toContain('Kiswahili · Dholuo');
    await search('no matching dataset');
    expect(host.textContent).toContain('No loaded datasets match your search');
    expect(host.textContent).toContain('Search more releases');
    await click('Load more datasets');
    expect(session.loadMore).toHaveBeenCalledWith(12);
    session.releases = [];
    await render();
    expect(host.textContent).toContain('Load more datasets');
  });

  it('distinguishes disabled dataset releases from an empty catalog', async () => {
    session.demo = false;
    session.authenticated = true;
    session.datasetReleaseEnabled = false;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.convex.cloud';
    await render();
    expect(host.textContent).toContain('not enabled in this environment yet');
    expect(session.query).not.toHaveBeenCalled();
  });

  it('filters datasets by language, syncs shareable URL params, and restores dialog focus on close', async () => {
    await render();
    const language = host.querySelector<HTMLSelectElement>('#maktaba-language')!;
    await act(async () => {
      language.value = 'English';
      language.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(window.location.search).toContain('language=English');
    expect(host.textContent).toContain('English community collection');

    const trigger = host.querySelector<HTMLButtonElement>(
      '[aria-label="View records in English community collection"]'
    )!;
    trigger.focus();
    await act(async () => trigger.click());
    expect(window.location.search).toContain('dataset=English');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    const closeButton = document.querySelector<HTMLButtonElement>(
      '[role="dialog"] [data-slot="dialog-close"]'
    );
    expect(closeButton).not.toBeNull();
    await act(async () => closeButton!.click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(window.location.search).not.toContain('dataset=');
  });

  it('filters records inside DatasetDialog, copies citations, and exports JSONL', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const createObjectURL = vi.fn().mockReturnValue('blob:maktaba-test');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await render();
    const trigger = host.querySelector<HTMLButtonElement>(
      '[aria-label="View records in English community collection"]'
    )!;
    await act(async () => trigger.click());

    const dialog = document.querySelector('[role="dialog"]')!;
    const filterInput = dialog.querySelector<HTMLInputElement>(
      'input[aria-label="Filter loaded records"]'
    )!;
    expect(filterInput).not.toBeNull();

    const copyBtn = [...dialog.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Copy citation')
    )!;
    await act(async () => copyBtn.click());
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('English community collection'));

    const exportBtn = [...dialog.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Download JSONL')
    )!;
    await act(async () => exportBtn.click());
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:maktaba-test');

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        filterInput,
        'no-matching-record-xyz'
      );
      filterInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(dialog.textContent).toContain('No loaded records match your filter');
    anchorClick.mockRestore();
  });
});
