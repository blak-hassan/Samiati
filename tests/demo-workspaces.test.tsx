// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DASHBOARD_ROUTE_POLICY } from '../src/lib/betaRoutes';
import DemoDashboard, { NATIVE_DEMO_DASHBOARD_PATHS } from '../src/demo/DemoDashboard';
import { DEMO_ECOSYSTEM_PATHS } from '../src/demo/ecosystem/DemoEcosystemRoute';
import { readDemoEcosystem, resetDemoEcosystem } from '../src/demo/ecosystem/store';
import FeedPage from '../src/app/dashboard/feed/page';
import ComingSoonPage from '../src/app/dashboard/coming-soon/page';
import DemoToolbar from '../src/demo/DemoToolbar';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const state = vi.hoisted(() => ({
  pathname: '/dashboard/settings',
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
vi.mock('../src/components/screens/SettingsAppearanceScreen', () => ({
  default: () => (
    <main>
      <h1>Appearance</h1>
    </main>
  ),
}));
vi.mock('../src/app/dashboard/settings/languages/page', () => ({
  default: () => (
    <main>
      <h1>Languages</h1>
    </main>
  ),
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
  state.pathname = '/dashboard/settings';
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
function ForbiddenChild(): never {
  throw new Error('Connected child mounted');
}
async function visit(path: string) {
  await act(async () =>
    root.render(
      <DemoDashboard pathname={path}>
        <ForbiddenChild />
      </DemoDashboard>
    )
  );
}
function button(label: string) {
  const node = [...host.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === label
  );
  if (!node) throw new Error(`Missing button: ${label}`);
  return node;
}
async function input(value: string, selector = 'input') {
  const node = host.querySelector(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('complete offline dashboard coverage', () => {
  it('explicitly accounts for every existing route and alias', () => {
    expect([...NATIVE_DEMO_DASHBOARD_PATHS, ...DEMO_ECOSYSTEM_PATHS].toSorted()).toEqual(
      Object.keys(DASHBOARD_ROUTE_POLICY).toSorted()
    );
  });
  it.each(DEMO_ECOSYSTEM_PATHS)(
    'renders populated %s before connected hooks mount',
    async (path) => {
      await visit(path);
      expect(host.querySelector('main')).not.toBeNull();
      expect(host.querySelector('h1')?.textContent?.length).toBeGreaterThan(0);
      expect(host.textContent!.length).toBeGreaterThan(5);
      expect(host.textContent).not.toContain('This page is unavailable');
    }
  );
  it('still rejects an unknown route without mounting its child', async () => {
    await visit('/dashboard/unknown-page');
    expect(host.textContent).toContain('This page is unavailable');
  });
  it.each([
    ['/dashboard/feed', FeedPage],
    ['/dashboard/coming-soon', ComingSoonPage],
  ] as const)('keeps %s text-only through the demo route wrapper', async (path, Page) => {
    state.pathname = path;
    await act(async () =>
      root.render(
        <>
          <DemoToolbar />
          <DemoDashboard pathname={path}>
            <Page />
          </DemoDashboard>
        </>
      )
    );
    expect(host.textContent).toBe('Wakenya mnaoenda kupiga makelele Kwa mtandao, mnadai yenu');
    expect(host.querySelector('button, a, form, input, textarea')).toBeNull();
  });
  it('keeps the demo toolbar available on other workspaces', async () => {
    state.pathname = '/dashboard/communities';
    await act(async () => root.render(<DemoToolbar />));
    expect(host.querySelector('[aria-label="Demo testing controls"]')).not.toBeNull();
    expect(host.textContent).toContain('Demo account');
    expect(button('Reset')).toBeDefined();
  });
});

describe('local demo journeys', () => {
  it('toggles a like, saves a post, and renders its conversation', async () => {
    await visit('/dashboard/post-thread');
    const original = readDemoEcosystem().posts[0];
    const like = [...host.querySelectorAll('button')].find((node) =>
      node.textContent?.includes(`${original.likes} likes`)
    )!;
    await act(async () => like.click());
    expect(readDemoEcosystem().posts[0].likes).toBe(original.likes + 1);
    await visit('/dashboard/compose-post');
    await input('A new local story');
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    );
    await visit('/dashboard/post-thread');
    expect(host.textContent).toContain('A new local story');
    expect(JSON.parse(localStorage.getItem('samiati:demo:ecosystem:v1')!).posts[0].text).toContain(
      'A new local story'
    );
  });
  it('sends a local message and persists the reviewed contribution status', async () => {
    await visit('/dashboard/direct-message');
    await input('A local test message');
    await act(async () => button('Send message').click());
    expect(host.textContent).toContain('A local test message');
    expect(readDemoEcosystem().threads[0].unread).toBe(0);
    await visit('/dashboard/review-entry');
    await input('Clear wording for the sample.', 'input[aria-label="Reviewer note"]');
    await act(async () => button('Accept').click());
    await act(async () => button('Submit review').click());
    expect(
      (host.querySelector('input[aria-label="Reviewer note"]') as HTMLInputElement).value
    ).toBe('');
    expect(readDemoEcosystem().contributions[0]).toMatchObject({
      status: 'Approved',
      reviews: expect.arrayContaining(['Amina Njeri: Clear wording for the sample.']),
    });
    await visit('/dashboard/changa-activity');
    expect(host.textContent).toContain('Clear wording for the sample.');
  });

  it('keeps Changa navigation and renders single-challenge details in demo mode', async () => {
    const target = readDemoEcosystem().challenges[1] ?? readDemoEcosystem().challenges[0];
    state.params = new URLSearchParams(`id=${target.id}`);
    await visit('/dashboard/challenge-details');
    expect(host.querySelector('nav[aria-label="Changa sections"]')).not.toBeNull();
    expect(host.querySelector('h1')?.textContent).toBe(target.title);
    expect(host.textContent).toContain('All challenges');
    expect(host.textContent).toContain('Public contributors');
  });

  it('creates a challenge via template or custom title, type, goal, timeline, and adds contributors in Step 2', async () => {
    await visit('/dashboard/add-challenge');
    const titleSelect = host.querySelector<HTMLSelectElement>('select[aria-label="Challenge title"]')!;
    expect(titleSelect).not.toBeNull();
    expect(titleSelect.textContent).toContain('Nairobi Sheng Slang Pack');
    expect(titleSelect.textContent).toContain('Custom challenge title');

    // Switch to custom title
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
        titleSelect,
        '__custom__'
      );
      titleSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const customInput = host.querySelector<HTMLInputElement>(
      'input[placeholder*="Coastal Swahili"]'
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        customInput,
        'Kisumu Lakeside Expressions'
      );
      customInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      host.querySelector('form')!.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });

    // Step 2: Add contributors immediately after creating the challenge
    expect(host.textContent).toContain('Step 2 of 2 · Add Contributors');
    expect(host.textContent).toContain('Kisumu Lakeside Expressions');
    expect(host.textContent).toContain('WhatsApp');
    const addBtn = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Add as Contributor')
    )!;
    await act(async () => addBtn.click());

    const created = readDemoEcosystem().challenges.find(
      (c) => c.title === 'Kisumu Lakeside Expressions'
    );
    expect(created).toBeDefined();
    expect(created?.contributors?.length).toBeGreaterThanOrEqual(2);
  });

  it('closes the submit-entry -> review-approve loop on demo challenges and supports search/sort', async () => {
    const target = readDemoEcosystem().challenges[0];
    const startAccepted = target.acceptedCount ?? 0;
    const startInReview = target.inReviewCount ?? 0;

    // Submit an entry linked to the first challenge
    state.params = new URLSearchParams(`id=${target.id}`);
    await visit('/dashboard/submit-entry');
    await act(async () => {
      host.querySelector('form')!.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true })
      );
    });
    const afterSubmit = readDemoEcosystem().challenges.find((c) => c.id === target.id)!;
    expect(afterSubmit.inReviewCount).toBe(startInReview + 1);
    const createdEntry = readDemoEcosystem().contributions[0];
    expect(createdEntry.challengeId).toBe(target.id);

    // Approve that entry in review -> increments challenge acceptedCount & leaderboard
    state.params = new URLSearchParams(`id=${createdEntry.id}`);
    await visit('/dashboard/review-entry');
    await act(async () => button('Accept').click());
    await act(async () => button('Submit review').click());
    const afterApprove = readDemoEcosystem().challenges.find((c) => c.id === target.id)!;
    expect(afterApprove.acceptedCount).toBe(startAccepted + 1);
    expect(afterApprove.inReviewCount).toBe(startInReview);

    // Search filters the challenges list
    state.params = new URLSearchParams();
    await visit('/dashboard/challenges');
    const search = host.querySelector<HTMLInputElement>('input[aria-label="Search challenges"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        search,
        'Sheng'
      );
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(host.textContent).toContain('Nairobi Sheng Slang Pack');
    expect(host.textContent).not.toContain('Everyday Market & Shopping Phrases');
  });
  it('can join and leave a sample community without a backend', async () => {
    await visit('/dashboard/communities');
    const before = readDemoEcosystem().communities.find((community) => !community.joined)!;
    await act(async () => button('Join community').click());
    expect(
      readDemoEcosystem().communities.find((community) => community.id === before.id)
    ).toMatchObject({ joined: true, members: before.members + 1 });
  });
  it('simulates a call without accessing camera or microphone', async () => {
    const media = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: media },
    });
    await visit('/dashboard/video-call');
    await act(async () => button('Start simulated call').click());
    expect(host.textContent).toContain('Demo call connected locally');
    await act(async () => button('End simulated call').click());
    expect(host.textContent).toContain('Ready to simulate a call');
    expect(media).not.toHaveBeenCalled();
  });
});
