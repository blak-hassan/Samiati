// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChangaHome from '../src/components/changa/ChangaHome';
import ChangaCampaigns from '../src/components/changa/ChangaCampaigns';
import { Screen } from '../src/types';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  propose: vi.fn(),
  navigate: vi.fn(),
  user: { id: 'pilot-user' },
  authenticated: true,
  search: '',
}));

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: mocks.user, isLoaded: true }),
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: mocks.authenticated, isLoading: false }),
  useQuery: mocks.query,
  useMutation: () => mocks.propose,
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: mocks.navigate }),
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const names = {
  access: 'changa/tasks:getPilotAccess',
  campaigns: 'changa/campaigns:listActiveCampaigns',
  progress: 'changa/campaigns:getCampaignProgress',
  tasks: 'changa/tasks:listAvailableTasks',
  role: 'changa/reputation:getMyChangaRole',
  stats: 'changa/stats:getUserContributionStats',
};
const ready = {
  status: 'ready',
  languages: ['sw', 'en'],
  taskTypes: ['lexicon_entry', 'phrase_translation', 'sentence_translation'],
  canWrite: true,
  canManage: false,
};
const listedCampaign = {
  _id: 'campaign-swahili',
  title: 'Everyday Kiswahili',
  description: 'Translate common phrases.',
  languageCode: 'sw',
  currentCount: 987,
  goalCount: 10,
  taskTypes: ['phrase_translation'],
};
const liveProgress = {
  allocationOpen: true,
  allocationReason: 'open',
  acceptedCount: 2,
  goalContributionCount: 4,
  goalCount: 10,
};

let answers: Record<string, unknown>;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.invalid');
  mocks.user = { id: 'pilot-user' };
  mocks.authenticated = true;
  mocks.search = '';
  mocks.propose.mockResolvedValue('proposal');
  answers = {
    [names.access]: ready,
    [names.campaigns]: [listedCampaign],
    [names.progress]: liveProgress,
    [names.tasks]: [],
    [names.role]: null,
    [names.stats]: { contributionCount: 9, acceptedCount: 3 },
  };
  mocks.query.mockImplementation((reference: FunctionReference<'query'>, args: unknown) =>
    args === 'skip' ? undefined : answers[getFunctionName(reference)]
  );
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

function renderHome() {
  act(() => root.render(<ChangaHome />));
}

function renderCampaigns() {
  act(() =>
    root.render(<ChangaCampaigns navigate={mocks.navigate} goBack={() => undefined} />)
  );
}

function activeArgs(name: string) {
  return mocks.query.mock.calls
    .filter(([reference, args]) => getFunctionName(reference) === name && args !== 'skip')
    .map(([, args]) => args);
}

function button(caption: string) {
  return Array.from(container.querySelectorAll('button')).find(
    (item) => item.textContent?.trim() === caption
  );
}

function setField(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('connected Changa consumer screens', () => {
  it('waits for auth and pilot access before mounting protected reads', () => {
    mocks.authenticated = false;
    renderHome();
    expect(mocks.query).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Sign in');

    mocks.authenticated = true;
    answers[names.access] = undefined;
    renderHome();
    expect(container.textContent).toContain('Checking pilot access');
    expect(activeArgs(names.tasks)).toHaveLength(0);

    answers[names.access] = { status: 'unavailable' };
    renderHome();
    expect(container.textContent).toContain('unavailable for this account');
    expect(activeArgs(names.tasks)).toHaveLength(0);
    expect(activeArgs(names.campaigns)).toHaveLength(0);
  });

  it('uses the permitted language, scoped task IDs, and account totals', () => {
    mocks.search = '?campaignId=campaign-swahili&language=sheng';
    answers[names.tasks] = [{
      _id: 'task-phrase',
      campaignId: listedCampaign._id,
      languageCode: 'sw',
      taskType: 'phrase_translation',
      promptSourceText: 'See you tomorrow.',
    }];
    renderHome();
    expect(activeArgs(names.tasks).at(-1)).toMatchObject({
      expectedClerkId: 'pilot-user',
      languageCode: 'sw',
      campaignId: listedCampaign._id,
    });
    expect(container.textContent).toContain('9 contributions · 3 accepted after review');
    expect(container.textContent).not.toContain('helping train');
    act(() => button('Open task')?.click());
    expect(mocks.navigate).toHaveBeenCalledWith(Screen.ADD_CONTRIBUTION, {
      taskId: 'task-phrase',
      language: 'sw',
    });
    expect(container.querySelector('a[href="/dashboard/changa-admin"]')).toBeNull();
    answers[names.access] = { ...ready, canManage: true };
    renderHome();
    expect(container.querySelector('a[href="/dashboard/changa-admin"]')).not.toBeNull();
  });

  it('keeps malformed or closed campaign links from opening the task query', () => {
    mocks.search = '?campaignId=unavailable';
    renderHome();
    expect(activeArgs(names.progress)).toHaveLength(0);
    expect(activeArgs(names.tasks)).toHaveLength(0);
    expect(container.textContent).toContain('This campaign is unavailable');

    mocks.search = '?campaignId=campaign-swahili';
    answers[names.progress] = { ...liveProgress, allocationOpen: false, allocationReason: 'goal_reached' };
    renderHome();
    expect(activeArgs(names.tasks)).toHaveLength(0);
    expect(container.textContent).toContain('cannot accept new contributions');
  });

  it('labels authoritative progress and uses allocation state rather than the cached count', () => {
    renderCampaigns();
    expect(container.textContent).toContain('4 / 10 toward the collection goal');
    expect(container.textContent).toContain('2 accepted after review');
    expect(container.textContent).not.toContain('987');
    act(() => button('Browse campaign tasks')?.click());
    expect(mocks.navigate).toHaveBeenCalledWith(Screen.CHANGA, {
      campaignId: listedCampaign._id,
      language: 'sw',
    });

    answers[names.progress] = { ...liveProgress, allocationOpen: false, allocationReason: 'goal_reached' };
    renderCampaigns();
    expect(container.textContent).toContain('All available places are reserved');
    expect(button('Browse campaign tasks')).toBeUndefined();
  });

  it('submits only selected text types, validates the goal, and clears forms on account switch', async () => {
    mocks.search = '?language=en';
    renderCampaigns();
    act(() => button('Propose a campaign')?.click());
    expect(Array.from(container.querySelectorAll('select')).map((element) => element.value)).toEqual(['en', 'en']);
    act(() => {
      setField(container.querySelector<HTMLInputElement>('input:not([type])')!, 'Market replies');
      setField(container.querySelector('textarea')!, 'Short English translations.');
      setField(container.querySelector<HTMLInputElement>('input[type=number]')!, '1001');
      container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    });
    expect(button('Submit proposal')?.disabled).toBe(true);
    act(() => setField(container.querySelector<HTMLInputElement>('input[type=number]')!, '12'));
    await act(async () => { button('Submit proposal')?.click(); });
    expect(mocks.propose).toHaveBeenCalledTimes(1);
    expect(mocks.propose).toHaveBeenCalledWith({
      expectedClerkId: 'pilot-user',
      title: 'Market replies',
      description: 'Short English translations.',
      languageCode: 'en',
      taskTypes: ['lexicon_entry'],
      goalCount: 12,
    });
    expect(container.textContent).toContain('Proposal submitted for review');
    act(() => button('Propose a campaign')?.click());
    mocks.user = { id: 'other-account' };
    renderCampaigns();
    expect(container.querySelector('form')).toBeNull();
    expect(activeArgs(names.campaigns).at(-1)).toMatchObject({ expectedClerkId: 'other-account' });
  });
});
