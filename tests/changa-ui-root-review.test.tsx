// @vitest-environment jsdom
import React, { Component, act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const state = vi.hoisted(() => ({
  account: 'account-a',
  policy: { policyVersion: 'p1', requiredScopes: ['collection_storage'] },
  draft: null as Record<string, unknown> | null | undefined,
  queue: [] as Record<string, unknown>[],
  historyTooLarge: false,
  deniedTask: false,
  claim: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  skip: vi.fn(),
  navigate: vi.fn(),
  replace: vi.fn(),
  telemetry: vi.fn(),
}));
vi.mock('../convex/_generated/api', () => ({
  api: {
    changa: {
      tasks: {
        getPilotAccess: 'access',
        getTask: 'task',
        listAvailableTasks: 'queue',
        listAvailableTasksPage: 'queuePage',
        getCollectionCapacity: 'capacity',
        getMyUnfinishedTask: 'unfinished',
        claimTask: 'claim',
        skipTask: 'skip',
        getActiveTaskClaim: 'active',
      },
      submissions: {
        getMyTaskDraft: 'draft',
        getTaskConsent: 'policy',
        listUserSubmissions: 'history',
        getMyTaskReceipt: 'receipt',
        saveTaskDraft: 'save',
        submitSubmission: 'submit',
      },
    },
  },
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
  useMutation: (ref: string) =>
    ({ claim: state.claim, save: state.save, submit: state.submit, skip: state.skip })[
      ref as 'claim'
    ],
  useQuery: (ref: string, args?: unknown) => {
    if (args === 'skip') return undefined;
    if (ref === 'access')
      return {
        status: 'ready',
        languages: ['sw'],
        taskTypes: ['phrase_translation'],
        canWrite: true,
      };
    if (ref === 'task') {
      if (state.deniedTask) throw new Error('Task access denied');
      return state.queue[0] ?? null;
    }
    if (ref === 'queue') return state.queue;
    if (ref === 'queuePage') return { page: state.queue, continueCursor: '', isDone: true };
    if (ref === 'capacity') return { canStartNew: true, status: 'open', message: null };
    if (ref === 'unfinished') return null;
    if (ref === 'draft') {
      if (state.draft === undefined) return undefined;
      const requested = args as { taskId?: string };
      return state.draft && state.draft.taskId === requested?.taskId ? state.draft : null;
    }
    if (ref === 'receipt') return null;
    if (ref === 'active')
      return state.draft?.claimId ? { _id: state.draft.claimId, status: 'active' } : null;
    if (ref === 'policy') return state.policy;
    if (ref === 'history') {
      if (state.historyTooLarge) throw new Error('Submission history exceeds the supported limit');
      return [];
    }
    return undefined;
  },
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { id: state.account }, isLoaded: true }),
}));
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));
vi.mock('../src/hooks/useChangaPilotTelemetry', () => ({
  useChangaPilotTelemetry: () => state.telemetry,
  getChangaTelemetrySession: () => undefined,
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: state.navigate, goBack: vi.fn() }),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/validate',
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
  Label: (props: React.LabelHTMLAttributes<HTMLLabelElement>) => <label {...props} />,
}));
vi.mock('next/link', () => ({
  default: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} />,
}));
import Screen from '../src/components/changa/TaskContributionScreen';
import Page from '../src/app/dashboard/add-contribution/page';
import { readRememberedPermissions } from '../src/lib/changaConsentPreference';

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>UNHANDLED WORKSPACE ERROR</p> : this.props.children;
  }
}
const task = {
  _id: 'task-a' as never,
  taskType: 'phrase_translation' as const,
  languageCode: 'sw',
  promptSourceText: 'Hello',
};
let root: Root;
let container: HTMLDivElement;
let params: Promise<{ taskId?: string }>;
let canWrite: boolean;
const buttons = () => [...container.querySelectorAll('button')];
const button = (name: string) => buttons().find((node) => node.textContent?.includes(name))!;
const answer = () => container.querySelector('textarea') as HTMLTextAreaElement | null;
async function renderScreen() {
  await act(async () => {
    root.render(
      <Boundary>
        <Screen
          key={`${state.account}:task-a`}
          task={task}
          accountId={state.account}
          canWrite={canWrite}
          onComplete={state.navigate}
          onNext={state.navigate}
        />
      </Boundary>
    );
  });
}
async function renderPage() {
  await act(async () => {
    root.render(
      <Boundary>
        <Page searchParams={params} />
      </Boundary>
    );
  });
}
function type(value: string) {
  act(() => {
    const node = answer()!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://offline-test.invalid');
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  state.account = 'account-a';
  state.policy = { policyVersion: 'p1', requiredScopes: ['collection_storage'] };
  state.draft = null;
  state.queue = [task];
  state.historyTooLarge = false;
  state.deniedTask = false;
  state.claim.mockReset().mockResolvedValue({ claimId: 'claim-a' });
  state.save
    .mockReset()
    .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
  state.submit.mockReset().mockResolvedValue('submission-a');
  state.skip.mockReset().mockResolvedValue('claim-a');
  state.navigate.mockReset();
  state.replace.mockReset();
  canWrite = true;
  params = Promise.resolve({});
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('independent real Changa screen and hook review', () => {
  it.each(['training', 'research'])(
    'allows explicit required %s permission and submits through the real hook',
    async (scope) => {
      state.policy.requiredScopes = ['collection_storage', scope];
      await renderScreen();
      type('my actual answer');
      act(() => {
        container
          .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
          .forEach((node) => node.click());
      });
      expect(button('Submit contribution').disabled).toBe(false);
      await act(async () => {
        button('Submit contribution').click();
      });
      expect(state.submit).toHaveBeenCalledOnce();
      expect(state.submit.mock.calls[0][0].consent).toMatchObject({
        isGranted: true,
        [scope === 'training' ? 'allowTraining' : 'allowResearch']: true,
      });
    }
  );

  it('invalidates checked permissions across a policy version round trip', async () => {
    await renderScreen();
    act(() =>
      container
        .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
        .forEach((node) => node.click())
    );
    state.policy = { ...state.policy, policyVersion: 'p2' };
    await renderScreen();
    state.policy = { ...state.policy, policyVersion: 'p1' };
    await renderScreen();
    expect(
      [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].every(
        (node) => !node.checked
      )
    ).toBe(true);
  });

  it('remembers the permissions used for a successful submission', async () => {
    await renderScreen();
    type('remembered answer');
    const boxes = [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    act(() => {
      boxes[0].click();
      boxes[1].click();
      boxes[3].click();
    });
    await act(async () => {
      button('Submit contribution').click();
    });
    expect(state.submit).toHaveBeenCalledOnce();
    expect(state.submit.mock.calls[0][0].consent).toMatchObject({ allowTraining: true });
    expect(
      readRememberedPermissions('account-a', {
        policyVersion: 'p1',
        requiredScopes: ['collection_storage'],
      })
    ).toEqual({
      version: 'p1',
      collect: true,
      training: true,
      research: false,
    });
  });

  it('continues directly to another task from the receipt without a picker', async () => {
    const otherTask = { ...task, _id: 'task-b', promptSourceText: 'Second quick prompt' };
    state.queue = [task, otherTask];
    await renderPage();
    type('a reviewed answer');
    act(() => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
    await act(async () => {
      button('Submit contribution').click();
    });
    expect(container.textContent).toContain('Contribution received');
    expect(container.textContent).toContain('One more · about 15 seconds');
    await act(async () => {
      button('One more · about 15 seconds').click();
    });
    expect(container.textContent).toContain('Second quick prompt');
    expect(container.textContent).not.toContain('Choose another task');
  });

  it('retains the active editor and unsaved text when its reactive queue entry disappears', async () => {
    await renderPage();
    type('unsaved private text');
    expect(answer()?.value).toBe('unsaved private text');
    state.queue = [];
    await renderPage();
    expect(answer()?.value).toBe('unsaved private text');
  });

  it('does not make task hydration depend on unrelated global submission history', async () => {
    state.historyTooLarge = true;
    await renderScreen();
    expect(answer()).not.toBeNull();
    expect(answer()?.disabled).toBe(false);
    expect(container.textContent).not.toContain('UNHANDLED');
  });

  it('offers explicit recovery for the actual backend changed-elsewhere CAS error', async () => {
    state.save.mockRejectedValue(new Error('Draft changed elsewhere; reload before saving'));
    await renderScreen();
    type('retained local conflict text');
    await act(async () => {
      button('Save private draft').click();
    });
    expect(answer()?.value).toBe('retained local conflict text');
    expect(button('Refresh and compare drafts')).toBeDefined();
  });

  it('labels newer edits unsaved after an acknowledged private save', async () => {
    await renderScreen();
    type('saved answer');
    await act(async () => {
      button('Save private draft').click();
    });
    expect(container.textContent).toContain('Private draft saved');
    type('newer unsaved answer');
    expect(container.textContent).not.toContain('Private draft saved');
  });

  it('keeps explicit cleanup of an existing claim available after intake closes', async () => {
    state.draft = {
      submissionId: 'submission-a',
      taskId: 'task-a',
      claimId: 'claim-a',
      targetText: 'retained draft',
      draftVersion: 1,
    };
    canWrite = false;
    await renderScreen();
    expect(button('Skip this task').disabled).toBe(false);
    await act(async () => {
      button('Skip this task').click();
    });
    expect(state.claim).not.toHaveBeenCalled();
    expect(state.skip).toHaveBeenCalledWith(
      expect.objectContaining({ claimId: 'claim-a', expectedClerkId: 'account-a' })
    );
  });

  it('shows a controlled unavailable state for a denied direct task query', async () => {
    params = Promise.resolve({ taskId: 'invalid-or-denied' });
    state.deniedTask = true;
    await renderPage();
    expect(container.textContent).not.toContain('UNHANDLED WORKSPACE ERROR');
    expect(container.textContent).toMatch(/task.*unavailable|workspace.*unavailable/i);
  });

  it('preserves oversized input for an explicit length error rather than truncating it', async () => {
    await renderScreen();
    expect(answer()?.maxLength).toBe(-1);
    type('x'.repeat(6000));
    expect(answer()?.value.length).toBe(6000);
    expect(button('Submit contribution').disabled).toBe(true);
  });

  it('waits for delayed hydration, restores only text and metadata, and preserves local edits through refreshes', async () => {
    state.draft = undefined;
    await renderScreen();
    expect(answer()?.disabled).toBe(true);
    expect(
      [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].every(
        (node) => node.disabled
      )
    ).toBe(true);
    state.draft = {
      submissionId: 'submission-a',
      taskId: 'task-a',
      claimId: 'claim-a',
      targetText: 'server answer',
      contextNote: 'context',
      gloss: 'gloss',
      partOfSpeech: 'noun',
      draftVersion: 3,
    };
    await renderScreen();
    expect(answer()?.value).toBe('server answer');
    expect(
      [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].every(
        (node) => !node.checked
      )
    ).toBe(true);
    type('my newer edit');
    state.draft = { ...state.draft, targetText: 'another device answer', draftVersion: 4 };
    await renderScreen();
    expect(answer()?.value).toBe('my newer edit');
    await act(async () => button('Save private draft').click());
    expect(state.save).toHaveBeenCalledWith(
      expect.objectContaining({
        targetText: 'my newer edit',
        contextNote: 'context',
        gloss: 'gloss',
        partOfSpeech: 'noun',
        expectedDraftVersion: 3,
      })
    );
  });

  it('retries an uncertain save with the same logical snapshot and key', async () => {
    state.save.mockRejectedValueOnce(new Error('network timeout'));
    await renderScreen();
    type('retained retry answer');
    await act(async () => button('Save private draft').click());
    expect(answer()?.value).toBe('retained retry answer');
    await act(async () => button('Save private draft').click());
    expect(state.save).toHaveBeenCalledTimes(2);
    expect(state.save.mock.calls[1][0]).toEqual(state.save.mock.calls[0][0]);
    expect(container.textContent).toContain('Private draft saved');
  });

  it('stops a submit after policy changes during its pending save and allows a fresh current-policy submission', async () => {
    let finish!: (value: { submissionId: string; draftVersion: number; savedAt: number }) => void;
    state.save.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    await renderScreen();
    type('current answer');
    act(() => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
    await act(async () => {
      button('Submit contribution').click();
    });
    expect(state.submit).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLInputElement>('input[type=checkbox]')?.disabled).toBe(true);
    state.policy = { ...state.policy, policyVersion: 'p2' };
    await renderScreen();
    await act(async () => {
      finish({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    });
    expect(state.submit).not.toHaveBeenCalled();
    expect(answer()?.value).toBe('current answer');
    expect(container.querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(false);
    act(() => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
    await act(async () => {
      button('Submit contribution').click();
    });
    expect(state.submit).toHaveBeenCalledOnce();
    expect(state.submit.mock.calls[0][0]).toMatchObject({
      consentPolicyVersion: 'p2',
      expectedDraftVersion: 1,
    });
  });

  it.each(['claim', 'save', 'submit'] as const)(
    'suppresses stale %s completions across A→B→A',
    async (stage) => {
      let finish!: (value: unknown) => void;
      state[stage].mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        })
      );
      await renderPage();
      type('account A old view');
      if (stage === 'submit')
        act(() => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
      await act(async () => {
        button(stage === 'submit' ? 'Submit contribution' : 'Save private draft').click();
      });
      expect(state[stage]).toHaveBeenCalledOnce();
      state.account = 'account-b';
      await renderPage();
      expect(answer()?.value).toBe('');
      state.account = 'account-a';
      await renderPage();
      const discardRecovery = buttons().find((node) =>
        node.textContent?.includes('Use saved draft')
      );
      if (discardRecovery) await act(async () => discardRecovery.click());
      type('account A new view');
      await act(async () => {
        finish(
          stage === 'claim'
            ? { claimId: 'old-claim' }
            : stage === 'save'
              ? { submissionId: 'old-submission', draftVersion: 1, savedAt: 1 }
              : 'old-submission'
        );
      });
      expect(answer()?.value).toBe('account A new view');
      expect(container.textContent).not.toContain('Contribution received');
      if (stage === 'claim') expect(state.save).not.toHaveBeenCalled();
      expect(state.navigate).not.toHaveBeenCalled();
    }
  );

  it('starts a separate editor when the requested task changes', async () => {
    params = Promise.resolve({ taskId: 'task-a' });
    await renderPage();
    type('first task only');
    state.queue = [{ ...task, _id: 'task-b', promptSourceText: 'Second task' }];
    params = Promise.resolve({ taskId: 'task-b' });
    await renderPage();
    expect(answer()?.value).toBe('');
    expect(container.textContent).toContain('Second task');
    type('second task only');
    await act(async () => button('Save private draft').click());
    expect(state.claim).toHaveBeenCalledWith({ taskId: 'task-b', expectedClerkId: 'account-a' });
    expect(state.save.mock.calls[0][0].targetText).toBe('second task only');
  });

  it('excludes the direct-link task when choosing another after cleanup', async () => {
    const otherTask = { ...task, _id: 'task-b', promptSourceText: 'Different task prompt' };
    params = Promise.resolve({ taskId: 'task-a' });
    state.queue = [task, otherTask];
    state.draft = {
      submissionId: 'submission-a',
      taskId: 'task-a',
      claimId: 'claim-a',
      targetText: 'retained text',
      draftVersion: 1,
    };
    await renderPage();
    await act(async () => button('Skip this task').click());
    // Skipping advances directly, without remounting the old task via its URL.
    expect(state.replace).not.toHaveBeenCalledWith('/dashboard/add-contribution');
    expect(container.textContent).toContain('Different task prompt');
    expect(answer()?.value).not.toBe('retained text');
    expect(state.replace.mock.calls.some(([url]) => String(url).includes('taskId=task-a'))).toBe(
      false
    );
  });
});
