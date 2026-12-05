// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Id } from '../convex/_generated/dataModel';
import { getFunctionName } from 'convex/server';

const state = vi.hoisted(() => ({ push: vi.fn(), path: '', peer: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: state.push }),
  useSearchParams: () => new URLSearchParams(state.path),
}));
vi.mock('convex/react', () => ({
  useQuery: (
    reference: Parameters<typeof getFunctionName>[0],
    args: 'skip' | { languageCode: string }
  ) => {
    if (args === 'skip') return undefined;
    switch (getFunctionName(reference)) {
      case 'changa/tasks:getPilotAccess':
        return { status: 'ready', languages: ['sw', 'ki'], canWrite: true };
      case 'changa/campaigns:listActiveCampaigns':
        return [
          {
            _id: args.languageCode + '-challenge',
            title: args.languageCode === 'sw' ? 'Everyday Kiswahili' : 'Everyday Kikuyu',
            languageCode: args.languageCode,
          },
        ];
      case 'changa/languageRequests:mine':
        return { enabled: false, requests: [] };
      default:
        throw new Error('Unexpected query');
    }
  },
  useMutation: () => vi.fn(),
}));
vi.mock('../src/components/changa/ConnectedCampaignPeers', () => ({
  ConnectedCampaignPeers: (props: unknown) => {
    state.peer(props);
    return <div>Connected peers panel</div>;
  },
}));

import ConnectedActivityWorkspace, {
  boardEvents,
} from '../src/components/changa/ConnectedActivityWorkspace';

let host: HTMLElement;
let root: Root;
const updateLanguage = vi.fn();
const id = (value: string) => value as Id<'changaSubmissions'>;
const makeRow = (_id: string, languageCode: string, status: string, submittedAt?: number) => ({
  _id: id(_id),
  languageCode,
  status,
  taskId: 'task-a' as Id<'changaTasks'>,
  submittedAt,
  updatedAt: Date.now(),
});
const rows = [
  makeRow('fix', 'sw', 'needs_fix', Date.now()),
  makeRow('draft', 'ki', 'draft'),
  makeRow('withdrawn', 'ki', 'withdrawn', Date.now()),
  { ...makeRow('old', 'ki', 'validated', Date.now()), correctionSuccessorId: id('replacement') },
];

function render(accountId = 'account-a') {
  act(() =>
    root.render(
      <ConnectedActivityWorkspace
        key={accountId}
        accountId={accountId}
        rows={rows}
        loading={false}
        hasMore={false}
        onLanguage={updateLanguage}
      />
    )
  );
}
function press(label: string) {
  const button = [...host.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label
  );
  expect(button, label).toBeDefined();
  act(() => button?.click());
}
function choose(select: HTMLSelectElement, value: string) {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  state.path = '';
  state.push.mockClear();
  state.peer.mockClear();
  updateLanguage.mockClear();
  host = document.createElement('main');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it('connects a requested fix, saved language, draft, reminder card and same-language challenge inside My Activity', () => {
  render();
  expect(updateLanguage).toHaveBeenLastCalledWith('sw');
  press('Make a requested fix');
  expect(state.push).toHaveBeenLastCalledWith(
    '/dashboard/add-contribution?correctionSubmissionId=fix'
  );
  press('Everyday Kiswahili');
  expect(state.peer).toHaveBeenLastCalledWith({
    campaignId: 'sw-challenge',
    accountId: 'account-a',
  });
  const [, add] = [...host.querySelectorAll('select')];
  choose(add, 'ki');
  press('Add language');
  expect(updateLanguage).toHaveBeenLastCalledWith('ki');
  expect(host.textContent).not.toContain('Connected peers panel');
  expect(host.textContent).toMatch(/reminder/i);
  press('Resume your draft');
  expect(state.push).toHaveBeenLastCalledWith('/dashboard/add-contribution?taskId=task-a');
  press('Everyday Kikuyu');
  expect(state.peer).toHaveBeenLastCalledWith({
    campaignId: 'ki-challenge',
    accountId: 'account-a',
  });
  act(() => root.unmount());
  root = createRoot(host);
  render();
  expect((host.querySelector('select') as HTMLSelectElement).value).toBe('ki');
  render('account-b');
  expect((host.querySelector('select') as HTMLSelectElement).value).toBe('sw');
});

it('does not show private-only or superseded records as heatmap activity', () => {
  expect(boardEvents(rows, 'ki').map((item) => [item.id, item.status])).toEqual([
    ['draft', 'Draft'],
  ]);
  const [noTimestamp] = boardEvents([makeRow('older', 'sw', 'validated')], 'sw');
  expect(noTimestamp.at).toBeUndefined();
});
