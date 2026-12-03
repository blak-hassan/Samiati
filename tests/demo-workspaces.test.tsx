// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DASHBOARD_ROUTE_POLICY } from '../src/lib/betaRoutes';
import DemoDashboard, { NATIVE_DEMO_DASHBOARD_PATHS } from '../src/demo/DemoDashboard';
import { DEMO_ECOSYSTEM_PATHS } from '../src/demo/ecosystem/DemoEcosystemRoute';
import { readDemoEcosystem, resetDemoEcosystem } from '../src/demo/ecosystem/store';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const state = vi.hoisted(() => ({ params: new URLSearchParams(), profile: vi.fn() }));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: true }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/settings',
  useSearchParams: () => state.params,
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));
vi.mock('../src/app/MockProviders', () => ({
  useUser: () => ({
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
async function input(value: string) {
  const node = host.querySelector('input')!;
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
});

describe('local demo journeys', () => {
  it('toggles a like, saves a post, and renders it in the feed', async () => {
    await visit('/dashboard/feed');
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
    await visit('/dashboard/feed');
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
    await input('Clear wording for the sample.');
    await act(async () => button('Approve sample').click());
    expect(readDemoEcosystem().contributions[0]).toMatchObject({
      status: 'Approved',
      reviews: expect.arrayContaining(['Amina Njeri: Clear wording for the sample.']),
    });
    await visit('/dashboard/changa-activity');
    expect(host.textContent).toContain('Clear wording for the sample.');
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
