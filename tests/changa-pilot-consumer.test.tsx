// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChangaHome from '../src/components/changa/ChangaHome';
import ChangaCampaigns from '../src/components/changa/ChangaCampaigns';
import { Screen } from '../src/types';
import { rememberChangaLanguage } from '../src/lib/changaLanguagePreference';
import { writeChangaDraftRecovery } from '../src/lib/changaDraftRecovery';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  propose: vi.fn(),
  navigate: vi.fn(),
  telemetry: vi.fn(),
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
  usePathname: () => '/dashboard/changa',
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: mocks.navigate }),
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('../src/hooks/useChangaPilotTelemetry', () => ({
  useChangaPilotTelemetry: () => mocks.telemetry,
}));
vi.mock('../src/components/changa/TaskContributionScreen', () => ({
  default: ({
    task,
    onContinue,
    onNext,
    onChooseTask,
  }: {
    task: { promptSourceText: string };
    onContinue: () => void;
    onNext: () => void;
    onChooseTask: () => void;
  }) => (
    <div>
      <p>{task.promptSourceText}</p>
      <textarea aria-label="Your answer" />
      <button onClick={onContinue}>One more</button>
      <button onClick={onNext}>Skip this task</button>
      <button onClick={onChooseTask}>Choose another task</button>
    </div>
  ),
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const names = {
  access: 'changa/tasks:getPilotAccess',
  campaigns: 'changa/campaigns:listActiveCampaigns',
  progress: 'changa/campaigns:getCampaignProgress',
  tasks: 'changa/tasks:listAvailableTasksPage',
  unfinished: 'changa/tasks:getMyUnfinishedTask',
  capacity: 'changa/tasks:getCollectionCapacity',
  task: 'changa/tasks:getTask',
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
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.invalid');
  mocks.user = { id: 'pilot-user' };
  mocks.authenticated = true;
  mocks.search = '';
  mocks.propose.mockResolvedValue('proposal');
  answers = {
    [names.access]: ready,
    [names.campaigns]: [listedCampaign],
    [names.progress]: liveProgress,
    [names.tasks]: { page: [], continueCursor: '', isDone: true },
    [names.unfinished]: null,
    [names.capacity]: { canStartNew: true, canResume: true, status: 'open', message: null },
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
  act(() => root.render(<ChangaCampaigns navigate={mocks.navigate} goBack={() => undefined} />));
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
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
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
    answers[names.tasks] = {
      page: [
        {
          _id: 'task-phrase',
          campaignId: listedCampaign._id,
          languageCode: 'sw',
          taskType: 'phrase_translation',
          promptSourceText: 'See you tomorrow.',
        },
      ],
      continueCursor: '',
      isDone: true,
    };
    renderHome();
    expect(activeArgs(names.tasks).at(-1)).toMatchObject({
      expectedClerkId: 'pilot-user',
      languageCode: 'sw',
      campaignId: listedCampaign._id,
    });
    expect(container.querySelector('textarea[aria-label="Your answer"]')).not.toBeNull();
    expect(container.textContent).toContain('See you tomorrow.');
    expect(container.textContent).not.toContain('helping train');
    expect(button('Open task')).toBeUndefined();
    expect(container.querySelector('a[href="/dashboard/changa-admin"]')).toBeNull();
    answers[names.access] = { ...ready, canManage: true };
    renderHome();
    expect(container.querySelector('a[href="/dashboard/changa-admin"]')).not.toBeNull();
  });

  it('restores only this account’s permitted language and remembers explicit switches', () => {
    rememberChangaLanguage('pilot-user', 'en');
    renderHome();
    expect(container.querySelector('select')?.value).toBe('en');
    act(() => {
      const select = container.querySelector('select')!;
      select.value = 'sw';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.querySelector('select')?.value).toBe('sw');
    mocks.user = { id: 'another-account' };
    renderHome();
    expect(container.querySelector('select')?.value).toBe('sw');
    mocks.user = { id: 'pilot-user' };
    renderHome();
    expect(container.querySelector('select')?.value).toBe('sw');
  });

  it('continues directly, preserves the current editor across queue changes, and pages past empty batches', () => {
    const first = {
      _id: 'task-a',
      languageCode: 'sw',
      taskType: 'phrase_translation',
      promptSourceText: 'First prompt',
    };
    const next = {
      _id: 'task-b',
      languageCode: 'sw',
      taskType: 'phrase_translation',
      promptSourceText: 'Next prompt',
    };
    answers[names.tasks] = { page: [first], isDone: false, continueCursor: 'page-two' };
    renderHome();
    answers[names.tasks] = { page: [next], isDone: true, continueCursor: '' };
    renderHome();
    expect(container.textContent).toContain('First prompt');
    act(() => button('One more')?.click());
    expect(container.textContent).toContain('Next prompt');
    expect(activeArgs(names.tasks).at(-1)).toMatchObject({ excludeTaskIds: ['task-a'] });
    answers[names.tasks] = { page: [], isDone: false, continueCursor: 'page-two' };
    act(() => button('Skip this task')?.click());
    expect(button('Find more tasks')).not.toBeUndefined();
    act(() => button('Find more tasks')?.click());
    expect(activeArgs(names.tasks).at(-1)).toMatchObject({
      paginationOpts: { cursor: 'page-two', numItems: 6 },
    });
  });

  it('resumes owned saved work while review backpressure prevents new tasks', () => {
    answers[names.capacity] = {
      canStartNew: false,
      canResume: true,
      status: 'review_backlog',
      message: 'We’re reviewing contributions in this language.',
    };
    answers[names.unfinished] = {
      _id: 'saved-task',
      languageCode: 'sw',
      taskType: 'phrase_translation',
      promptSourceText: 'Saved prompt',
    };
    renderHome();
    expect(container.textContent).toContain('Saved prompt');
    expect(container.textContent).toContain('Continue your unfinished task');
    expect(container.textContent).toContain('reviewing contributions');
    act(() => button('Skip this task')?.click());
    expect(container.querySelector('textarea')).toBeNull();
    expect(button('View my activity')).not.toBeUndefined();
  });

  it('reopens this account’s unsynced task before a changed recommendation', () => {
    writeChangaDraftRecovery('pilot-user', 'local-task', {
      targetText: 'My unsent phrase',
      baseTargetText: '',
      draftVersion: 0,
      updatedAt: Date.now(),
    });
    answers[names.task] = {
      _id: 'local-task',
      languageCode: 'sw',
      taskType: 'phrase_translation',
      status: 'open',
      promptSourceText: 'Original local prompt',
    };
    answers[names.tasks] = {
      page: [
        {
          _id: 'new-task',
          languageCode: 'sw',
          taskType: 'phrase_translation',
          promptSourceText: 'New recommendation',
        },
      ],
      isDone: true,
      continueCursor: '',
    };
    renderHome();
    expect(container.textContent).toContain('Original local prompt');
    expect(container.textContent).not.toContain('New recommendation');
    expect(activeArgs(names.task).at(-1)).toEqual({
      expectedClerkId: 'pilot-user',
      taskId: 'local-task',
    });
  });

  it.each([null, 'closed', 'expired'] as const)(
    'preserves access to local text if its old task is %s',
    (unavailable) => {
      writeChangaDraftRecovery('pilot-user', 'missing-task', {
        targetText: 'Keep my unsent words',
        baseTargetText: '',
        draftVersion: 0,
        updatedAt: Date.now(),
      });
      answers[names.task] = unavailable
        ? {
            _id: 'missing-task',
            languageCode: 'sw',
            taskType: 'phrase_translation',
            status: unavailable === 'expired' ? 'open' : unavailable,
            expiresAt: unavailable === 'expired' ? Date.now() - 1 : undefined,
          }
        : null;
      answers[names.tasks] = {
        page: [
          {
            _id: 'new-task',
            languageCode: 'sw',
            taskType: 'phrase_translation',
            promptSourceText: 'Available prompt',
          },
        ],
        isDone: true,
        continueCursor: '',
      };
      renderHome();
      expect(container.textContent).toContain('Keep my unsent words');
      expect(container.textContent).toContain('could not be reopened');
      expect(container.textContent).toContain('Available prompt');
      expect(button('Retry saved task')).not.toBeUndefined();
    }
  );

  it('keeps malformed or closed campaign links from opening the task query', () => {
    mocks.search = '?campaignId=unavailable';
    renderHome();
    expect(activeArgs(names.progress)).toHaveLength(0);
    expect(activeArgs(names.tasks)).toHaveLength(0);
    expect(container.textContent).toContain('This campaign is unavailable');

    mocks.search = '?campaignId=campaign-swahili';
    answers[names.progress] = {
      ...liveProgress,
      allocationOpen: false,
      allocationReason: 'goal_reached',
    };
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

    answers[names.progress] = {
      ...liveProgress,
      allocationOpen: false,
      allocationReason: 'goal_reached',
    };
    renderCampaigns();
    expect(container.textContent).toContain('All available places are reserved');
    expect(button('Browse campaign tasks')).toBeUndefined();
  });

  it('submits only selected text types, validates the goal, and clears forms on account switch', async () => {
    mocks.search = '?language=en';
    renderCampaigns();
    act(() => button('Propose a campaign')?.click());
    expect(
      Array.from(container.querySelectorAll('select')).map((element) => element.value)
    ).toEqual(['en', 'en']);
    act(() => {
      setField(container.querySelector<HTMLInputElement>('input:not([type])')!, 'Market replies');
      setField(container.querySelector('textarea')!, 'Short English translations.');
      setField(container.querySelector<HTMLInputElement>('input[type=number]')!, '1001');
      container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    });
    expect(button('Submit proposal')?.disabled).toBe(true);
    act(() => setField(container.querySelector<HTMLInputElement>('input[type=number]')!, '12'));
    await act(async () => {
      button('Submit proposal')?.click();
    });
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
