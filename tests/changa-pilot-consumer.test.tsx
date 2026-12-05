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
  completedCampaigns: 'changa/campaigns:listCompletedCampaigns',
  contributors: 'changa/campaigns:listChallengeContributors',
  proposals: 'changa/campaigns:listCampaignProposals',
  progress: 'changa/campaigns:getCampaignProgress',
  outcome: 'changa/campaigns:getCampaignOutcome',
  inviteStats: 'changa/invites:getChallengeInviteStats',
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
    expect(container.textContent).toContain('Contributing inEnglish');
    expect(container.querySelector('select')).toBeNull();
    act(() => button('Change')?.click());
    expect(container.querySelector('select')?.value).toBe('en');
    act(() => {
      const select = container.querySelector('select')!;
      select.value = 'sw';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.textContent).toContain('Contributing inKiswahili');
    mocks.user = { id: 'another-account' };
    renderHome();
    expect(container.textContent).toContain('Contributing inKiswahili');
    mocks.user = { id: 'pilot-user' };
    renderHome();
    expect(container.textContent).toContain('Contributing inKiswahili');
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
    expect(button('Find more tasks')).toBeDefined();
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
    expect(button('View my activity')).toBeUndefined();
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
      expect(button('Retry saved task')).toBeDefined();
    }
  );

  it('keeps malformed or closed campaign links from opening the task query', () => {
    mocks.search = '?campaignId=unavailable';
    renderHome();
    expect(activeArgs(names.progress)).toHaveLength(0);
    expect(activeArgs(names.tasks)).toHaveLength(0);
    expect(container.textContent).toContain('This challenge is unavailable');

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

  it('labels accepted progress, live pipeline, invite drawer, and allocation state', () => {
    answers[names.progress] = {
      ...liveProgress,
      inReviewCount: 2,
      liveReservationCount: 3,
      remainingGoalSlots: 6,
    };
    renderCampaigns();
    expect(container.textContent).toContain('2 / 10 accepted (20%)');
    expect(container.textContent).toContain('4 / 10 submitted');
    expect(container.textContent).toContain('2 awaiting review');
    expect(container.textContent).toContain('3 active now');
    expect(container.textContent).not.toContain('987');
    act(() => button('Join challenge')?.click());
    expect(mocks.navigate).toHaveBeenCalledWith(Screen.CHANGA, {
      campaignId: listedCampaign._id,
      language: 'sw',
    });

    act(() => button('Invite')?.click());
    expect(container.textContent).toContain('WhatsApp');
    expect(container.textContent).toContain('Copy invite link');

    answers[names.progress] = {
      ...liveProgress,
      allocationOpen: false,
      allocationReason: 'goal_reached',
    };
    renderCampaigns();
    expect(container.textContent).toContain('All available places are reserved');
    expect(button('Join challenge')).toBeUndefined();
  });

  it('supports title preset dropdown + custom title, challenge type, goal, timeline, and post-submit invite', async () => {
    mocks.search = '?language=en';
    renderCampaigns();
    act(() => button('Propose a challenge')?.click());
    const selects = Array.from(container.querySelectorAll('select'));
    expect(selects.map((element) => element.value)).toEqual(['__custom__', '', 'en', 'en']);

    // Selecting a template auto-fills type, description, goal, and timeline
    act(() => {
      const titleSelect = selects[0]!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
        titleSelect,
        'market-bargaining'
      );
      titleSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.querySelector('textarea')?.value).toContain('market');
    expect(container.querySelector<HTMLInputElement>('input[type=number]')?.value).toBe('50');

    // Switching back to Custom reveals the custom title input
    act(() => {
      const titleSelect = container.querySelector<HTMLSelectElement>(
        'select[aria-label="Challenge title template"]'
      )!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(
        titleSelect,
        '__custom__'
      );
      titleSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => {
      setField(container.querySelector<HTMLInputElement>('input:not([type])')!, 'Market replies');
      setField(container.querySelector('textarea')!, 'Short English translations.');
      setField(container.querySelector<HTMLInputElement>('input[type=number]')!, '1001');
      // Toggle phrase_translation off and lexicon_entry on
      const checkboxes = Array.from(
        container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')
      );
      for (const box of checkboxes) {
        if (box.checked) box.click();
      }
      checkboxes[0]!.click();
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
      suggestedDurationDays: 7,
    });
    expect(container.textContent).toContain('Challenge proposal submitted for review');
    expect(container.textContent).toContain('Invite via WhatsApp');
    act(() => button('Propose a challenge')?.click());
    mocks.user = { id: 'other-account' };
    renderCampaigns();
    expect(container.querySelector('form')).toBeNull();
    expect(activeArgs(names.campaigns).at(-1)).toMatchObject({ expectedClerkId: 'other-account' });
  });

  it('supports single-challenge overview with public contributors, completed tab, and direct proposal deep links', () => {
    answers[names.contributors] = {
      totalContributors: 2,
      myRank: 1,
      contributors: [
        {
          rank: 1,
          userId: 'u1',
          name: 'Amina',
          handle: 'amina',
          avatar: '',
          acceptedCount: 5,
          submittedCount: 6,
          isCurrentUser: true,
        },
      ],
    };
    mocks.search = '?campaignId=campaign-swahili';
    renderCampaigns();
    expect(container.textContent).toContain('Everyday Kiswahili');
    expect(container.textContent).toContain('Public contributors');
    expect(container.textContent).toContain('Amina');
    expect(container.textContent).toContain('5 accepted');
    expect(button('← All challenges')).toBeDefined();
    act(() => button('← All challenges')?.click());
    expect(button('View overview')).toBeDefined();

    answers[names.completedCampaigns] = [
      {
        ...listedCampaign,
        _id: 'campaign-done',
        title: 'Finished Sheng Sprint',
        status: 'completed',
      },
    ];
    answers[names.outcome] = {
      acceptedCount: 10,
      contributionCount: 12,
      goalCount: 10,
      awaitingReview: 0,
      myAcceptedCount: 3,
      publishedReleaseId: 'rel-1',
    };
    act(() => button('Completed')?.click());
    expect(container.textContent).toContain('Finished Sheng Sprint');
    expect(container.textContent).toContain('View dataset in Maktaba');

    mocks.search = '?propose=1';
    mocks.user = { id: 'propose-account' };
    renderCampaigns();
    expect(container.querySelector('form')).not.toBeNull();
    expect(container.textContent).toContain('Propose a challenge');
  });

  it('lets managers approve or adapt pending challenge proposals inline with notes', async () => {
    answers[names.access] = { ...ready, canManage: true };
    answers[names.proposals] = [
      {
        _id: 'proposal-1',
        title: 'Coastal proverbs',
        description: 'Collect coastal Kiswahili proverbs.',
        languageCode: 'sw',
        goalCount: 50,
        status: 'pending',
      },
    ];
    renderCampaigns();
    expect(container.textContent).toContain('Coastal proverbs');
    const note = container.querySelector<HTMLTextAreaElement>(
      'textarea[placeholder="Add context for the proposer…"]'
    )!;
    act(() => setField(note, 'Great focus for Q1'));
    await act(async () => button('Approve')?.click());
    expect(mocks.propose).toHaveBeenCalledWith({
      expectedClerkId: 'pilot-user',
      proposalId: 'proposal-1',
      decision: 'approved',
      reviewNote: 'Great focus for Q1',
    });
    expect(container.textContent).toContain('Proposal marked as approved');
    expect(container.textContent).toContain('Open draft in Admin');
  });
});
