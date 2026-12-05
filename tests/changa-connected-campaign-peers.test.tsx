/** @vitest-environment jsdom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { getFunctionName } from 'convex/server';
import { afterEach, expect, it, vi } from 'vitest';
import type { Id } from '../convex/_generated/dataModel';
import { ConnectedCampaignPeers } from '../src/components/changa/ConnectedCampaignPeers';

const fixture = vi.hoisted(() => ({
  state: {
    status: 'ready',
    joined: true,
    sharing: false,
    sharingAllowed: true,
    peers: [],
    days: [],
  },
  mutate: vi.fn(),
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: true }),
  useQuery: () => fixture.state,
  useMutation: (ref: Parameters<typeof getFunctionName>[0]) => (input: unknown) => {
    fixture.mutate(getFunctionName(ref), input);
    return Promise.resolve({});
  },
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
afterEach(() => vi.clearAllMocks());

it('requires a separate sharing confirmation and scopes mutations to the known campaign and account', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const render = (accountId: string) =>
    act(() =>
      root.render(
        <ConnectedCampaignPeers
          campaignId={'campaign-one' as Id<'changaCampaigns'>}
          accountId={accountId}
        />
      )
    );
  const click = async (label: string) => {
    const button = Array.from(host.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === label
    );
    if (!button) throw new Error('Missing ' + label);
    await act(async () => button.click());
  };
  try {
    render('account-a');
    expect(host.textContent).toContain('Your activity is private');
    await click('Share daily counts');
    expect(host.textContent).toContain('Nothing you submitted before agreeing will appear');
    expect(fixture.mutate).not.toHaveBeenCalled();
    await click('Cancel');
    expect(fixture.mutate).not.toHaveBeenCalled();
    await click('Share daily counts');

    render('account-b');
    expect(host.textContent).not.toContain('Confirm sharing');
    await click('Share daily counts');
    await click('Confirm sharing');
    expect(fixture.mutate).toHaveBeenLastCalledWith('changa/campaignPeers:setSharing', {
      campaignId: 'campaign-one',
      expectedClerkId: 'account-b',
      sharing: true,
    });
    await click('Leave challenge');
    expect(fixture.mutate).toHaveBeenLastCalledWith('changa/campaignPeers:setJoined', {
      campaignId: 'campaign-one',
      expectedClerkId: 'account-b',
      joined: false,
    });
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
