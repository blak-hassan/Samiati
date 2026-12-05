// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getFunctionName } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MaktabaLibrary from '../src/components/changa/MaktabaLibrary';
import { MAKTABA_RESOURCES } from '../src/lib/maktabaResources';
import { DemoChallengeDetailsView } from '../src/demo/ecosystem/DemoChallengesViews';
import {
  resetDemoEcosystem,
  updateDemoEcosystem,
  useDemoEcosystem,
} from '../src/demo/ecosystem/store';
import { validateSignInReturnUrl } from '../src/lib/signInReturnUrl';
import { readMaktabaLocation } from '../src/lib/maktabaLocation';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const session = vi.hoisted(() => ({
  demo: true,
  authenticated: false,
  datasetReleaseEnabled: true,
  accountReady: true,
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
      return {
        datasetReleaseEnabled: session.datasetReleaseEnabled,
        accountReady: session.accountReady,
      };
    }
    return undefined;
  },
  usePaginatedQuery: (query: Parameters<typeof getFunctionName>[0], args?: unknown) => {
    if (args === 'skip') {
      return { results: [], status: 'Exhausted', loadMore: session.loadMore };
    }
    const name = getFunctionName(query);
    session.query(name, args);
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
const completedChallenge = 'Greetings & Respectful Responses';

beforeEach(() => {
  window.history.replaceState(null, '', '/dashboard/maktaba');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  resetDemoEcosystem();
  session.demo = true;
  session.authenticated = false;
  session.datasetReleaseEnabled = true;
  session.accountReady = true;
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
  const location = readMaktabaLocation(new URLSearchParams(window.location.search));
  await act(async () => root.render(<MaktabaLibrary initialLocation={location} />));
}
async function click(label: string) {
  const button = [...document.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label
  );
  expect(button, `Button ${label}`).toBeTruthy();
  await act(async () => button!.click());
}
function completedChallengeTrigger() {
  const button = [...host.querySelectorAll('button')].find(
    (item) => item.getAttribute('aria-label') === `View records in ${completedChallenge}`
  );
  expect(button).toBeDefined();
  return button!;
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
    expect(validateSignInReturnUrl('/dashboard/maktaba?dataset=a&dataset=b')).toBe('/dashboard');
    expect(
      validateSignInReturnUrl(
        '/dashboard/maktaba?category=datasets&language=Kiswahili&dataset=release-17&q=words'
      )
    ).toBe('/dashboard/maktaba?category=datasets&q=words&language=Kiswahili&dataset=release-17');
  });
  it('renders cultural resources and the published demo challenge without connected queries', async () => {
    await render();
    expect(host.querySelector('h1')?.textContent).toBe('Maktaba');
    expect(host.textContent).toContain(completedChallenge);
    expect(host.textContent).not.toContain('English community collection');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(MAKTABA_RESOURCES.length);
    for (const link of host.querySelectorAll('a[target="_blank"]')) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
      expect(link.getAttribute('rel')).toContain('noopener');
    }
    expect(session.query).not.toHaveBeenCalled();
  });

  it('combines category, search and language filters, then clears them', async () => {
    await render();
    const type = host.querySelector<HTMLSelectElement>('#maktaba-type')!;
    await act(async () => {
      type.value = 'books';
      type.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(2);
    expect(host.querySelector('#maktaba-datasets-heading')).toBeNull();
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

  it('shows only published challenge records and removes them when approval is withdrawn', async () => {
    await render();
    await act(async () =>
      updateDemoEcosystem((data) => {
        data.contributions[0].status = 'Approved';
        data.challenges[0].publishedToMaktaba = true;
        data.contributions[0].challengeId = data.challenges[0].id;
        data.contributions[3].challengeId = 'demo-challenge-4';
        data.contributions[3].status = 'Approved';
      })
    );
    expect(host.textContent).not.toContain('Everyday Market & Shopping Phrases');
    const open = completedChallengeTrigger();
    await act(async () => open.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Habari za asubuhi?');
    expect(dialog.textContent).not.toContain('Haraka haraka haina baraka');
    expect(dialog.textContent).not.toContain('A memory of home');
    expect(dialog.textContent).not.toContain('Welcome, neighbour');
    await act(async () =>
      updateDemoEcosystem((data) => {
        for (const item of data.contributions) {
          if (item.id.startsWith('demo-greetings-')) item.status = 'Under Review';
        }
      })
    );
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('unavailable');
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain(
      'Habari za asubuhi?'
    );
    expect(host.textContent).not.toContain(completedChallenge);
  });

  it('rejects old standalone links and hides completed challenges until published', async () => {
    window.history.replaceState(null, '', '/dashboard/maktaba?dataset=English');
    await render();
    await act(async () =>
      updateDemoEcosystem((data) => {
        const challenge = data.challenges[0];
        challenge.status = 'completed';
        challenge.publishedToMaktaba = false;
        data.contributions[0].status = 'Approved';
        data.contributions[0].challengeId = challenge.id;
      })
    );
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('unavailable');
    expect(host.textContent).not.toContain('Everyday Market & Shopping Phrases');
  });

  it('lets demo managers complete a challenge, then publish and open its dataset', async () => {
    function ChallengeDetails() {
      const { challenges, contributions } = useDemoEcosystem();
      return (
        <DemoChallengeDetailsView
          challenge={challenges[0]}
          contributions={contributions}
          onChange={updateDemoEcosystem}
        />
      );
    }
    updateDemoEcosystem((data) => {
      data.contributions[0].status = 'Approved';
      data.contributions[0].challengeId = data.challenges[0].id;
    });
    await act(async () => root.render(<ChallengeDetails />));
    expect(host.textContent).not.toContain('Publish to Maktaba');
    await click('Mark complete');
    expect(host.querySelector('a[href*="maktaba"]')).toBeNull();
    await click('Publish to Maktaba');
    const href = host.querySelector('a[href*="maktaba"]')?.getAttribute('href');
    expect(href).toBe('/dashboard/maktaba?category=datasets&dataset=demo-challenge-1');
    window.history.replaceState(null, '', href!);
    await render();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Haraka haraka haina baraka');
    expect(dialog?.textContent).not.toContain('A memory of home');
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
    window.history.replaceState(
      null,
      '',
      '/dashboard/maktaba?category=datasets&q=words&language=English&dataset=release-17'
    );
    await render();
    expect(host.textContent).toContain('Sign in to browse community datasets');
    const signIn = new URL(host.querySelector<HTMLAnchorElement>('a[href^="/sign-in"]')!.href);
    expect(signIn.searchParams.get('redirect_url')).toBe(
      '/dashboard/maktaba?category=datasets&q=words&language=English&dataset=release-17'
    );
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
        challengeTitle: 'Getting to know your neighbours',
        version: 'v1',
        languageScope: ['sw'],
        createdAt: 0,
      },
      {
        _id: 'release-1',
        name: 'Language collection',
        challengeTitle: 'Getting to know your neighbours',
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
    session.releases = [];
    await search('no matching dataset');
    expect(session.query).toHaveBeenCalledWith('changa/library:listDatasetReleases', {
      search: 'no matching dataset',
    });
    expect(host.textContent).toContain('No matches on the pages checked so far');
    await click('Continue search');
    expect(session.loadMore).toHaveBeenCalledWith(12);
    session.status = 'Exhausted';
    await render();
    expect(host.textContent).toContain('No published datasets match these filters');
    expect(host.textContent).not.toContain('Continue search');
  });

  it('distinguishes disabled dataset releases from an empty catalog', async () => {
    session.demo = false;
    session.datasetReleaseEnabled = false;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.convex.cloud';
    await render();
    expect(host.textContent).toContain('not enabled in this environment yet');
    expect(host.querySelector('a[href^="/sign-in"]')).toBeNull();
    expect(session.query).not.toHaveBeenCalled();
  });

  it('opens a linked dataset before any catalog card has loaded', async () => {
    session.demo = false;
    session.authenticated = true;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.convex.cloud';
    window.history.replaceState(null, '', '/dashboard/maktaba?dataset=release-17');
    session.records = [
      {
        _id: 'example-1',
        languageCode: 'sw',
        exampleType: 'parallel_text',
        targetText: 'Habari',
        license: 'cc-by-4.0',
        release: {
          _id: 'release-17',
          name: 'Linked collection',
          challengeTitle: 'Greetings Sprint',
          version: '2.1',
          languageScope: ['sw'],
        },
      },
    ];
    await render();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Linked collection');
    expect(dialog.textContent).toContain('Habari');
    expect(dialog.textContent).toContain('Version 2.1');
    expect(dialog.textContent).toContain('1 loaded matching record');
    expect(dialog.textContent).toContain('cc-by-4.0');
    expect(session.query).toHaveBeenCalledWith('changa/library:listDatasetExamples', {
      releaseId: 'release-17',
      includeReleaseSummary: true,
    });
  });

  it('distinguishes incomplete account setup while keeping publisher links usable', async () => {
    session.demo = false;
    session.authenticated = true;
    session.accountReady = false;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://example.convex.cloud';
    await render();
    expect(host.textContent).toContain('Finish setting up your Samiati account');
    expect(host.querySelectorAll('a[target="_blank"]')).toHaveLength(MAKTABA_RESOURCES.length);
    expect(session.query).not.toHaveBeenCalled();
  });

  it('filters datasets by language, syncs shareable URL params, and restores dialog focus on close', async () => {
    await render();
    const language = host.querySelector<HTMLSelectElement>('#maktaba-language')!;
    await act(async () => {
      language.value = 'Kiswahili';
      language.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(window.location.search).toContain('language=Kiswahili');
    expect(host.textContent).toContain(completedChallenge);

    const trigger = completedChallengeTrigger();
    trigger.focus();
    await act(async () => trigger.click());
    expect(window.location.search).toContain('dataset=demo-challenge-4');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    const closeButton = document.querySelector<HTMLButtonElement>(
      '[role="dialog"] [data-slot="dialog-close"]'
    );
    expect(closeButton).not.toBeNull();
    await act(async () => {
      const popped = new Promise<void>((resolve) =>
        window.addEventListener('popstate', () => resolve(), { once: true })
      );
      closeButton!.click();
      await popped;
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    // Radix restores focus asynchronously after its dialog focus scope unmounts.
    await act(async () => {
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    });
    expect(window.location.search).not.toContain('dataset=');
  });

  it('uses browser Back to dismiss an opened dataset and Forward to reopen it', async () => {
    window.history.replaceState(
      null,
      '',
      '/dashboard/maktaba?category=datasets&language=Kiswahili'
    );
    await render();
    await act(async () => completedChallengeTrigger().click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    const navigateHistory = async (direction: 'back' | 'forward') =>
      act(async () => {
        const popped = new Promise<void>((resolve) =>
          window.addEventListener('popstate', () => resolve(), { once: true })
        );
        window.history[direction]();
        await popped;
      });
    await navigateHistory('back');
    expect(window.location.pathname).toBe('/dashboard/maktaba');
    expect(window.location.search).toBe('?category=datasets&language=Kiswahili');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await navigateHistory('forward');
    expect(window.location.search).toContain('dataset=demo-challenge-4');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('dismisses a pasted dataset link without navigating away from Maktaba', async () => {
    window.history.replaceState(
      null,
      '',
      '/dashboard/maktaba?category=datasets&dataset=demo-challenge-4'
    );
    await render();
    const back = vi.spyOn(window.history, 'back');
    try {
      const closeButton = document.querySelector<HTMLButtonElement>(
        '[role="dialog"] [data-slot="dialog-close"]'
      );
      expect(closeButton).not.toBeNull();
      await act(async () => closeButton!.click());
      expect(back).not.toHaveBeenCalled();
      expect(window.location.pathname).toBe('/dashboard/maktaba');
      expect(window.location.search).toBe('?category=datasets');
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      back.mockRestore();
    }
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
    const trigger = completedChallengeTrigger();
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
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining(`Challenge: ${completedChallenge}`)
    );
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('dataset=demo-challenge-4'));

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
