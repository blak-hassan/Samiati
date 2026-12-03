// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { resetAllDemoData } from '../src/demo/reset';
import { signInDemo, signOutDemo, useDemoIdentity } from '../src/demo/identity';
import DemoBilling from '../src/demo/DemoBilling';
import DemoAuthScreen from '../src/demo/DemoAuthScreen';
import DemoFeedbackBar from '../src/demo/DemoFeedbackBar';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mocks = vi.hoisted(() => ({ client: vi.fn(), push: vi.fn(), profile: vi.fn() }));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: true, clerkPublishableKey: '' }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('../src/app/MockProviders', () => ({ useUser: () => ({ setDemoProfile: mocks.profile }) }));
vi.mock('convex/react', () => ({ ConvexReactClient: mocks.client }));
vi.mock('convex/react-clerk', () => ({
  ConvexProviderWithClerk: () => {
    throw new Error('Live provider mounted in demo');
  },
}));
vi.mock('@clerk/nextjs', () => ({
  ClerkProvider: () => {
    throw new Error('Clerk mounted in demo');
  },
  useAuth: () => {
    throw new Error('Clerk read in demo');
  },
}));
vi.mock('../src/app/UserSync', () => ({
  UserSync: () => {
    throw new Error('Live user sync mounted in demo');
  },
}));
import ConvexClientProvider from '../src/app/ConvexClientProvider';

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  signInDemo();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
it('does not instantiate or mount a live backend client in demo', () => {
  expect(
    renderToStaticMarkup(
      <ConvexClientProvider>
        <span>Offline sample</span>
      </ConvexClientProvider>
    )
  ).toContain('Offline sample');
  expect(mocks.client).not.toHaveBeenCalled();
});
it('resets only owned fixture storage, retaining actual device and account keys', () => {
  localStorage.setItem('samiati:demo:chat:v1', 'test');
  localStorage.setItem('samiati_demo_profile', 'legacy sample');
  localStorage.setItem('samiati:settings:v1', 'real preferences');
  localStorage.setItem('real-account-cache', 'real data');
  resetAllDemoData(localStorage);
  expect(localStorage.getItem('samiati:demo:chat:v1')).toBeNull();
  expect(localStorage.getItem('samiati_demo_profile')).toBeNull();
  expect(localStorage.getItem('samiati:settings:v1')).toBe('real preferences');
  expect(localStorage.getItem('real-account-cache')).toBe('real data');
});
it('signs in locally and preserves the opaque post-auth destination', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  function Identity() {
    const identity = useDemoIdentity();
    return <output>{identity.signedIn ? 'signed in' : 'guest'}</output>;
  }
  await act(async () => {
    signOutDemo();
    root.render(
      <>
        <Identity />
        <DemoAuthScreen returnUrl="/dashboard?handoff_id=opaque-token" />
      </>
    );
  });
  expect(host.querySelector('output')?.textContent).toBe('guest');
  await act(async () =>
    host
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  );
  expect(host.querySelector('output')?.textContent).toBe('signed in');
  expect(mocks.push).toHaveBeenCalledWith('/dashboard?handoff_id=opaque-token');
  expect(fetch).not.toHaveBeenCalled();
});
it('switches a demo plan and records only a local demo receipt', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await act(async () => root.render(<DemoBilling checkout />));
  const button = (text: string) =>
    [...host.querySelectorAll('button')].find((node) => node.textContent === text)!;
  await act(async () => button('Switch to Team').click());
  expect(host.textContent).toContain('No payment was taken');
  expect(JSON.parse(localStorage.getItem('samiati:demo:billing:v1')!)).toMatchObject({
    plan: 'Team',
    invoices: expect.arrayContaining([expect.objectContaining({ status: 'Simulated paid' })]),
  });
  expect(fetch).not.toHaveBeenCalled();
});
it('stores answer feedback locally without a backend provider', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await act(async () =>
    root.render(<DemoFeedbackBar contextType="search" messageId="demo-message" />)
  );
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[aria-label="Helpful demo answer"]')?.click()
  );
  expect(host.textContent).toContain('Saved locally');
  expect(JSON.parse(localStorage.getItem('samiati:demo:feedback:v1')!)[0]).toMatchObject({
    messageId: 'demo-message',
    vote: 'up',
  });
  expect(fetch).not.toHaveBeenCalled();
});
