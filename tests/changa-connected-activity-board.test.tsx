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
      case 'changa/activity:getMyRecentAcceptedProgress':
        return {
          complete: true,
          dates: args.languageCode === 'sw' ? [{ at: Date.now(), count: 2 }] : [],
        };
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
  const button = [...document.body.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label
  );
  expect(button, label).toBeDefined();
  act(() => button?.click());
}
function typeInto(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function chooseLanguage(query: string, name: string) {
  press('Add language');
  press('Choose an African language');
  const search = document.querySelector<HTMLInputElement>(
    'input[aria-label="Search African languages"]'
  );
  expect(search).not.toBeNull();
  typeInto(search!, query);
  const result = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((it) =>
    it.textContent?.includes(name)
  );
  expect(result, name).toBeDefined();
  act(() => result!.click());
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SAMIATI_CHANGA_PEER_ACTIVITY', '1');
  vi.stubEnv('NEXT_PUBLIC_SAMIATI_CHANGA_CONNECTED_REMINDERS', '1');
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
  vi.unstubAllEnvs();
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
  chooseLanguage('Gikuyu', 'Kikuyu');
  press('Add and continue');
  expect(updateLanguage).toHaveBeenLastCalledWith('ki');
  press('Make my first contribution');
  expect(state.push).toHaveBeenLastCalledWith('/dashboard/changa?language=ki');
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

it('offers practice instead of activating an unsupported catalog language or granting review rights', () => {
  render();
  chooseLanguage('Yoruba', 'Yoruba');
  const role = document.querySelector<HTMLInputElement>(
    'input[name="connected-changa-role"][value="reviewer"]'
  )!;
  act(() => role.click());
  press('Save and continue');
  expect(document.body.textContent).toContain('Live tasks and requests are not open yet');
  press('Try my first practice review');
  expect(document.body.textContent).toContain('Does the sample keep the same meaning?');
  press('Needs a fix');
  expect(document.body.textContent).toContain('so this needs a fix.');
  expect(updateLanguage).toHaveBeenLastCalledWith('sw');
  expect(state.push).not.toHaveBeenCalled();
});

it('selects a catalog match with the keyboard without submitting the enrollment', () => {
  render();
  press('Add language');
  press('Choose an African language');
  const input = document.querySelector<HTMLInputElement>(
    'input[aria-label="Search African languages"]'
  )!;
  typeInto(input, 'Kikuyu');
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
  expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(document.querySelector('button[aria-label="African language: Kikuyu"]')).not.toBeNull();
  expect(updateLanguage).toHaveBeenLastCalledWith('sw');
  expect(state.push).not.toHaveBeenCalled();
});

it('does not show private-only or superseded records as heatmap activity', () => {
  expect(boardEvents(rows, 'ki').map((item) => [item.id, item.status])).toEqual([
    ['draft', 'Draft'],
  ]);
  const [noTimestamp] = boardEvents([makeRow('older', 'sw', 'validated')], 'sw');
  expect(noTimestamp.at).toBeUndefined();
});

it('keeps the personal calendar and language picker when staged sharing and reminders are off', () => {
  vi.stubEnv('NEXT_PUBLIC_SAMIATI_CHANGA_PEER_ACTIVITY', '0');
  vi.stubEnv('NEXT_PUBLIC_SAMIATI_CHANGA_CONNECTED_REMINDERS', '0');
  vi.stubEnv('NEXT_PUBLIC_SAMIATI_CHANGA_LANGUAGE_REQUESTS', '0');
  render();
  const calendar = host.querySelector('[aria-label="Changa progress"]');
  expect(calendar?.textContent).toContain('2 accepted');
  expect(boardEvents(rows, 'sw').some((event) => event.status === 'Accepted')).toBe(false);
  expect(host.textContent).not.toMatch(/reminder/i);
  press('Everyday Kiswahili');
  expect(state.peer).not.toHaveBeenCalled();
  expect(host.textContent).toContain('Open challenge tasks');
  chooseLanguage('Yoruba', 'Yoruba');
  press('Save and continue');
  expect(document.body.textContent).toContain('Live tasks and requests are not open yet');
});
