// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const state = vi.hoisted(() => ({
  ready: false,
  receipt: null as string | null,
  save: vi.fn(),
  submit: vi.fn(),
  mutate: vi.fn(),
  query: vi.fn(),
  demo: true,
  account: 'clerk-owner',
  navigate: vi.fn(),
  replace: vi.fn(),
  queueReverse: false,
  policy: {
    policyVersion: 'policy-1',
    requiredScopes: ['collection_storage'],
    summaryText: 'Current policy',
  },
  access: { status: 'ready', languages: ['sw'], taskTypes: ['phrase_translation'], canWrite: true },
}));
vi.mock('../src/hooks/useChangaDraft', () => ({
  useChangaDraft: () => ({
    answer: '',
    setAnswer: vi.fn(),
    ready: state.ready,
    dirty: false,
    saving: false,
    submitting: false,
    error: null,
    setError: vi.fn(),
    receipt: state.receipt,
    consent: {
      policyVersion: 'policy-1',
      requiredScopes: ['collection_storage'],
      summaryText: 'Current policy',
    },
    consentReset: 1,
    saveLatest: state.save,
    submit: state.submit,
    reload: vi.fn(),
    savedAt: undefined,
  }),
}));
vi.mock('convex/react', () => ({
  useMutation: () => state.mutate,
  useQuery: state.query,
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { id: state.account }, isLoaded: true }),
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: state.navigate, goBack: vi.fn() }),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/add-contribution',
  useRouter: () => ({ replace: state.replace }),
}));
vi.mock('../src/components/ui/button', () => ({
  Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
}));
vi.mock('../src/components/ui/card', () => ({
  Card: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div {...props}>{children}</div>
  ),
}));
vi.mock('../src/components/ui/textarea', () => ({
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
}));
vi.mock('../src/components/ui/label', () => ({
  Label: ({ children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
    <label {...props}>{children}</label>
  ),
}));
vi.mock('next/link', () => ({
  default: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a {...props}>{children}</a>
  ),
}));
import TaskContributionScreen from '../src/components/changa/TaskContributionScreen';
import AddContributionPage from '../src/app/dashboard/add-contribution/page';
import { rememberPermissions } from '../src/lib/changaConsentPreference';

let container: HTMLDivElement;
let root: Root;
const originalConvexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const task = {
  _id: 'task-1' as never,
  taskType: 'phrase_translation' as const,
  languageCode: 'sw',
  promptSourceText: 'Hello',
};
function render() {
  act(() =>
    root.render(
      <TaskContributionScreen
        task={task}
        accountId="clerk-owner"
        canWrite
        onComplete={vi.fn()}
        onNext={vi.fn()}
      />
    )
  );
}
beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  state.ready = false;
  state.receipt = null;
  state.demo = true;
  state.queueReverse = false;
  state.policy = {
    policyVersion: 'policy-1',
    requiredScopes: ['collection_storage'],
    summaryText: 'Current policy',
  };
  state.account = 'clerk-owner';
  state.query.mockImplementation(() => state.policy);
  state.save.mockReset().mockResolvedValue({});
  state.submit.mockReset().mockResolvedValue('submission-1');
  state.mutate.mockReset().mockResolvedValue({ claimId: 'claim-1' });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
  if (originalConvexUrl === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
  else process.env.NEXT_PUBLIC_CONVEX_URL = originalConvexUrl;
});

describe('Changa contribution editor DOM', () => {
  it('blocks edits until hydration, keeps consent fresh, exposes text-only UI, and labels receipts truthfully', async () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    getItem.mockImplementation((key) => {
      if (key.startsWith('changa_draft_')) throw new Error('legacy draft must not be read');
      return null;
    });
    render();
    expect((container.querySelector('#changa-answer') as HTMLTextAreaElement).disabled).toBe(true);
    state.ready = true;
    render();
    expect((container.querySelector('#changa-answer') as HTMLTextAreaElement).disabled).toBe(false);
    expect(container.textContent).not.toMatch(/record|audio|code-switch/i);
    expect(container.textContent).toContain('Write the answer in Kiswahili.');
    expect(container.querySelector('details summary')?.textContent).toBe('See an example');
    const checkboxes = [
      ...container.querySelectorAll('input[type="checkbox"]'),
    ] as HTMLInputElement[];
    expect(checkboxes.length).toBe(4);
    expect(checkboxes.slice(0, 3).every((input) => !input.checked)).toBe(true);
    expect(checkboxes[3].checked).toBe(false);
    expect(container.textContent).toContain('Remember these choices');
    expect(getItem.mock.calls.some(([key]) => key.startsWith('changa_draft_'))).toBe(false);
    getItem.mockRestore();
    state.receipt = 'submission-1';
    render();
    expect(container.textContent).toContain('Contribution received');
    expect(container.textContent).toContain('was submitted to Changa');
    expect(container.textContent).toContain('does not mean it passed review');
    expect(container.textContent).not.toContain('accepted');
  });

  it('shows only private-review permission for the closed text pilot', () => {
    state.ready = true;
    state.query.mockReturnValue({ ...state.policy, privateReviewOnly: true });
    render();
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(1);
    expect(container.textContent).toContain('let authorized reviewers read it');
    expect(container.textContent).not.toMatch(
      /internal language-model training|Allow research use/
    );
  });

  it('asks first, hides the box only with saved permission, and asks again when remembering is off', () => {
    state.ready = true;
    const privatePolicy = { ...state.policy, privateReviewOnly: true, rememberPrivateReview: true };
    state.query.mockReturnValue({ ...privatePolicy, rememberedPrivateReview: false });
    render();
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(
      false
    );
    state.query.mockReturnValue({ ...privatePolicy, rememberedPrivateReview: true });
    render();
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    expect(
      container.querySelector(
        'a[href="/dashboard/settings/privacy#privacy.changaRemember"], a[href="/dashboard/settings/privacy"]'
      )
    ).not.toBeNull();
    state.query.mockReturnValue({
      ...privatePolicy,
      rememberPrivateReview: false,
      rememberedPrivateReview: false,
    });
    render();
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(
      false
    );
  });

  it('keeps demo mode offline even when a Convex URL exists and does not mount protected hooks', async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.invalid';
    state.demo = true;
    state.query.mockImplementation(() => {
      throw new Error('protected query must not mount');
    });
    await act(async () => {
      root.render(
        <AddContributionPage searchParams={Promise.resolve({ taskId: 'task-requested' })} />
      );
    });
    expect(container.textContent).toContain('No contribution was saved');
    expect(state.query).not.toHaveBeenCalled();
  });

  it('keeps disconnected mode offline without mounting protected queries', async () => {
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    state.demo = false;
    await act(async () => {
      root.render(
        <AddContributionPage searchParams={Promise.resolve({ taskId: 'task-requested' })} />
      );
    });
    expect(container.textContent).toContain('No contribution was saved');
    expect(state.query).not.toHaveBeenCalled();
  });

  it('stops at the generic unavailable projection for a denied account', async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.invalid';
    state.demo = false;
    state.query.mockReturnValue({ status: 'unavailable' });
    await act(async () => {
      root.render(
        <AddContributionPage searchParams={Promise.resolve({ taskId: 'task-requested' })} />
      );
    });
    expect(container.textContent).toContain('Changa is unavailable');
    expect(state.query.mock.calls.filter(([, args]) => args !== 'skip')).toHaveLength(1);
  });

  it('resolves an explicitly requested task directly and captures the actual Clerk subject', async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.invalid';
    state.demo = false;
    const task = {
      _id: 'task-requested',
      taskType: 'phrase_translation',
      languageCode: 'sw',
      status: 'closed',
      promptSourceText: 'Hello',
    };
    state.query.mockImplementation((ref: FunctionReference<'query'>, args: unknown) => {
      if (args === 'skip') return undefined;
      const name = getFunctionName(ref);
      if (name === 'changa/tasks:getCollectionCapacity')
        return { canStartNew: true, status: 'open', message: null };
      if (name === 'changa/tasks:getMyUnfinishedTask') return null;
      if (name === 'changa/tasks:listAvailableTasksPage')
        return { page: [], isDone: true, continueCursor: '' };
      if (name === 'changa/tasks:getPilotAccess')
        return {
          status: 'ready',
          languages: ['sw'],
          taskTypes: ['phrase_translation'],
          canWrite: true,
        };
      if (name === 'changa/tasks:getTask') return task;
      if (name === 'changa/submissions:getTaskConsent') return state.policy;
      return undefined;
    });
    await act(async () => {
      root.render(
        <AddContributionPage searchParams={Promise.resolve({ taskId: 'task-requested' })} />
      );
    });
    expect(container.textContent).toContain('Hello');
    expect(
      state.query.mock.calls.some(
        ([, args]) =>
          JSON.stringify(args) ===
          JSON.stringify({ taskId: 'task-requested', expectedClerkId: 'clerk-owner' })
      )
    ).toBe(true);
    expect(
      state.query.mock.calls.some(
        ([, args]) => args && typeof args === 'object' && 'paginationOpts' in args
      )
    ).toBe(true);
  });

  it('keeps the initially offered task selected when the reactive queue reorders', async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.invalid';
    state.demo = false;
    const taskA = {
      _id: 'task-a',
      taskType: 'phrase_translation',
      languageCode: 'sw',
      promptSourceText: 'A prompt',
    };
    const taskB = {
      _id: 'task-b',
      taskType: 'phrase_translation',
      languageCode: 'sw',
      promptSourceText: 'B prompt',
    };
    state.query.mockImplementation((ref: FunctionReference<'query'>, args: unknown) => {
      if (args === 'skip') return undefined;
      const name = getFunctionName(ref);
      if (name === 'changa/tasks:listAvailableTasksPage')
        return {
          page: state.queueReverse ? [taskB, taskA] : [taskA, taskB],
          isDone: true,
          continueCursor: '',
        };
      if (name === 'changa/tasks:getCollectionCapacity')
        return { canStartNew: true, status: 'open', message: null };
      if (name === 'changa/tasks:getMyUnfinishedTask') return null;
      if (name === 'changa/submissions:getTaskConsent') return state.policy;
      return state.access;
    });
    await act(async () => {
      root.render(<AddContributionPage searchParams={Promise.resolve({})} />);
    });
    expect(container.textContent).toContain('A prompt');
    state.queueReverse = true;
    await act(async () => {
      root.render(<AddContributionPage searchParams={Promise.resolve({})} />);
    });
    expect(container.textContent).toContain('A prompt');
    expect(container.textContent).not.toContain('B prompt');
  });

  it('resets permission choices when the current policy version changes', async () => {
    state.ready = true;
    render();
    const collection = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(collection.checked).toBe(false);
    await act(async () => {
      collection.click();
    });
    expect((container.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBe(
      true
    );
    state.policy = {
      policyVersion: 'policy-2',
      requiredScopes: ['collection_storage'],
      summaryText: 'Updated policy',
    };
    render();
    expect((container.querySelector('input[type="checkbox"]') as HTMLInputElement).checked).toBe(
      false
    );
  });

  it('restores a remembered permission choice only while its policy is current', async () => {
    rememberPermissions(
      'clerk-owner',
      { policyVersion: 'policy-1', requiredScopes: ['collection_storage'] },
      { version: 'policy-1', collect: true, training: true, research: false }
    );
    state.ready = true;
    render();
    const boxes = [...container.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
    expect(boxes.slice(0, 3).map((input) => input.checked)).toEqual([true, true, false]);
    expect(boxes[3].checked).toBe(true);
    expect(container.textContent).toContain('Remember these choices');

    state.policy = {
      policyVersion: 'policy-2',
      requiredScopes: ['collection_storage'],
      summaryText: 'Updated policy',
    };
    render();
    expect(
      [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].every(
        (input) => !input.checked
      )
    ).toBe(true);
  });

  it('keeps the text editor and private save available when the policy query fails', async () => {
    state.ready = true;
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.query.mockImplementation(() => {
      throw new Error('policy transport failed');
    });
    render();
    expect(container.querySelector('#changa-answer')).not.toBeNull();
    expect(container.textContent).toContain('policy could not be loaded');
    expect(container.textContent).toContain('Save private draft');
    expect(
      (
        container.querySelector(
          'button[aria-label="Submit contribution"]'
        ) as HTMLButtonElement | null
      )?.disabled ?? true
    ).toBe(true);
    consoleError.mockRestore();
  });
});
