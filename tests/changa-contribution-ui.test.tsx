// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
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
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: state.replace }) }));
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
    const checkboxes = [
      ...container.querySelectorAll('input[type="checkbox"]'),
    ] as HTMLInputElement[];
    expect(checkboxes.length).toBe(3);
    expect(checkboxes.every((input) => !input.checked)).toBe(true);
    expect(getItem.mock.calls.some(([key]) => key.startsWith('changa_draft_'))).toBe(false);
    state.receipt = 'submission-1';
    render();
    expect(container.textContent).toContain('Contribution received');
    expect(container.textContent).toContain('does not mean it passed review');
    expect(container.textContent).not.toContain('accepted');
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
    state.query.mockImplementation((_ref: unknown, args: unknown) => {
      if (args && typeof args === 'object' && 'expectedClerkId' in args && !('taskId' in args))
        return {
          status: 'ready',
          languages: ['sw'],
          taskTypes: ['phrase_translation'],
          canWrite: true,
        };
      if (args && typeof args === 'object' && 'taskId' in args) return task;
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
    expect(state.query.mock.calls.some(([, args]) => args === 'skip')).toBe(true);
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
    state.query.mockImplementation((_ref: unknown, args: unknown) => {
      if (args && typeof args === 'object' && 'limit' in args)
        return state.queueReverse ? [taskB, taskA] : [taskA, taskB];
      if (args && typeof args === 'object' && 'taskId' in args) return state.policy;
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
