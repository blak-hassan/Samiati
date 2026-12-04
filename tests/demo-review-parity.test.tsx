// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DemoDashboard from '../src/demo/DemoDashboard';
import { readDemoEcosystem, resetDemoEcosystem } from '../src/demo/ecosystem/store';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const state = vi.hoisted(() => ({
  pathname: '/dashboard/validate',
  params: new URLSearchParams(),
  profile: vi.fn(),
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: true }));
vi.mock('next/navigation', () => ({
  usePathname: () => state.pathname,
  useSearchParams: () => state.params,
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));
vi.mock('../src/app/MockProviders', () => ({
  useUser: () => ({
    isSignedIn: true,
    user: { fullName: 'Amina Njeri', primaryEmailAddress: { emailAddress: 'amina@example.test' } },
    demoProfile: {
      name: 'Amina Njeri',
      bio: 'A fictional storyteller',
      location: 'Nairobi',
      culturalBackground: 'Kiswahili',
    },
    setDemoProfile: state.profile,
  }),
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }),
}));
vi.mock('convex/react', () => {
  const forbidden = () => {
    throw new Error('Live backend hook mounted in demo workspace');
  };
  return { useQuery: forbidden, useMutation: forbidden, useConvexAuth: forbidden };
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  resetDemoEcosystem();
  state.pathname = '/dashboard/validate';
  state.params = new URLSearchParams();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});
async function visit(path: string) {
  await act(async () =>
    root.render(<DemoDashboard pathname={path}>{null}</DemoDashboard>)
  );
}
function button(label: string) {
  const node = [...host.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === label
  );
  if (!node) throw new Error(`Missing button: ${label}`);
  return node as HTMLButtonElement;
}
function findButton(fragment: string) {
  return [...host.querySelectorAll('button')].find((node) =>
    node.textContent?.includes(fragment)
  );
}
async function input(value: string, selector: string) {
  const node = host.querySelector(selector) as HTMLInputElement;
  if (!node) throw new Error(`Missing input: ${selector}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function selectLanguage(value: string) {
  const node = host.querySelector('#demo-review-language') as HTMLSelectElement | null;
  if (!node) throw new Error('Missing review language menu');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
function languageOptions() {
  const menu = host.querySelector('#demo-review-language');
  if (!menu) throw new Error('Missing review language menu');
  return [...menu.querySelectorAll('option')].map((option) => option.textContent ?? '');
}

describe('demo review parity with the live review workspace', () => {
  it('shows language queues in a dropdown with reviewer session progress', async () => {
    await visit('/dashboard/validate');
    const labels = languageOptions();
    expect(labels).toContain('All languages (2)');
    expect(labels).toContain('Kiswahili (2)');
    expect(labels).toContain('English (0)');
    expect(labels).toContain('Kikuyu (0)');
    // The old pill row is gone: no per-language buttons clutter the page.
    expect(findButton('Kiswahili (2)')).toBeUndefined();
    expect(findButton('All languages (2)')).toBeUndefined();
    expect(host.textContent).toContain('Review session: 4/10 reviewed');
    expect(host.textContent).toContain('Active Reviewer');
    expect(host.textContent).toContain('75% agreement');
  });

  it('drops the Add contribution and Activity buttons from the review page', async () => {
    const linkWithText = (label: string) =>
      [...host.querySelectorAll('a')].find((node) => node.textContent?.trim() === label);
    await visit('/dashboard/validate');
    expect(host.textContent).toContain('Review workspace');
    expect(linkWithText('Start a task')).toBeUndefined();
    expect(linkWithText('My activity')).toBeUndefined();

    // Non-review Changa pages keep their shortcuts.
    await visit('/dashboard/changa');
    expect(linkWithText('Start another task')).toBeDefined();
    expect(linkWithText('My activity')).toBeDefined();
  });

  it('stars a language so it stays pinned at the top of the menu across visits', async () => {
    await visit('/dashboard/validate');
    expect(button('☆ Star this language').disabled).toBe(true);
    await selectLanguage('English');
    await act(async () => button('☆ Star this language').click());
    expect(JSON.parse(localStorage.getItem('samiati:review:starred-languages:v1')!)).toEqual([
      'English',
    ]);
    expect(button('★ Starred')).toBeDefined();
    const groups = [...host.querySelectorAll('#demo-review-language optgroup')].map((group) =>
      group.getAttribute('label')
    );
    expect(groups[0]).toBe('★ Starred');

    // Leaving and returning to the review page remounts the menu; the star must survive.
    await visit('/dashboard/challenges');
    await visit('/dashboard/validate');
    const starredGroup = [...host.querySelectorAll('#demo-review-language optgroup')].find(
      (group) => group.getAttribute('label') === '★ Starred'
    );
    expect(
      [...(starredGroup?.querySelectorAll('option') ?? [])].some((option) =>
        option.textContent?.includes('English')
      )
    ).toBe(true);

    // Unstarring removes it from the pinned group again.
    await selectLanguage('English');
    await act(async () => button('★ Starred').click());
    expect(JSON.parse(localStorage.getItem('samiati:review:starred-languages:v1')!)).toEqual([]);
    expect(
      host.querySelector('#demo-review-language optgroup[label="★ Starred"]')
    ).toBeNull();
  });

  it('opens a contributor draft in the contribution form with both formats available', async () => {
    await visit('/dashboard/changa');
    const draft = [...host.querySelectorAll('a')].find((node) => node.textContent?.trim() === 'Garden vocabulary');
    expect(draft?.getAttribute('href')).toBe('/dashboard/add-contribution?entry=demo-entry-3');
    state.params = new URLSearchParams('entry=demo-entry-3');
    await visit('/dashboard/add-contribution');
    expect(host.textContent).toContain('Text + audio');
    expect(host.textContent).toContain('Contribution language');
    expect(host.textContent).not.toContain('Choose a verdict');
    expect(host.querySelector('textarea')?.value).toContain('Seedling');
  });

  it('renders the six peer verdicts and gates submit behind issue feedback', async () => {
    await visit('/dashboard/review-entry');
    for (const label of [
      'Accept',
      'Needs a small fix',
      'Inaccurate',
      'Wrong language',
      'Duplicate',
      'Unsafe content',
    ])
      expect(button(label)).toBeDefined();
    await act(async () => button('Inaccurate').click());
    expect(button('Meaning mismatch')).toBeDefined();
    expect(button('Submit review').disabled).toBe(true);
    await act(async () => button('Meaning mismatch').click());
    expect(button('Submit review').disabled).toBe(false);
    await act(async () => button('Submit review').click());
    expect(readDemoEcosystem().contributions[0]).toMatchObject({
      status: 'Rejected',
      lastVerdict: 'reject',
      issueCodes: ['meaning_mismatch'],
    });
    await visit('/dashboard/moderation-log');
    expect(host.textContent).toContain('Haraka haraka haina baraka');
    expect(host.textContent).toContain('Rejected');
  });

  it('treats a suggested correction as optional, never as a substitute for feedback', async () => {
    await visit('/dashboard/review-entry');
    await act(async () => button('Needs a small fix').click());
    await input('Try “hara kwa taratibu” instead.', 'input[aria-label="Suggested correction"]');
    expect(button('Submit review').disabled).toBe(true);
    await input('The wording needs a small spelling fix.', 'input[aria-label="Reviewer note"]');
    expect(button('Submit review').disabled).toBe(false);
    await act(async () => button('Submit review').click());
    expect(readDemoEcosystem().contributions[0]).toMatchObject({
      status: 'Needs Revision',
      suggestedFix: 'Try “hara kwa taratibu” instead.',
    });
  });

  it('escalates into the moderator triage queue and resolves into the audit log', async () => {
    await visit('/dashboard/review-entry');
    await act(async () => button('Escalate to moderator').click());
    expect(readDemoEcosystem().contributions[0].escalated).toBe(true);
    expect(readDemoEcosystem().auditLog[0]).toMatchObject({ decision: 'escalated' });
    expect(button('Already escalated').disabled).toBe(true);

    await visit('/dashboard/moderation-dashboard');
    expect(host.textContent).toContain('Haraka haraka haina baraka');
    expect(host.textContent).toContain('1 entry is waiting for a moderator decision.');
    await act(async () => button('Verified accurate').click());
    expect(readDemoEcosystem().contributions[0]).toMatchObject({
      status: 'Approved',
      escalated: false,
    });
    expect(readDemoEcosystem().auditLog[0]).toMatchObject({ decision: 'accepted' });

    await visit('/dashboard/moderation-log');
    expect(host.textContent).toContain('Verified accurate');
    expect(host.textContent).toContain('Accepted');
    expect(host.textContent).toContain('Escalated');
  });

  it('filters the review queue by language without touching other queues', async () => {
    await visit('/dashboard/validate');
    await selectLanguage('English');
    expect(host.textContent).toContain('No sample contributions match this filter right now.');
    await selectLanguage('Kiswahili');
    expect(host.textContent).toContain('Haraka haraka haina baraka');
    expect(host.textContent).toContain('Welcome, neighbour');
    expect(host.textContent).not.toContain('A memory of home');
  });
});
