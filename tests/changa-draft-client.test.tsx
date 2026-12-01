// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  mutation: vi.fn(),
  draftRef: 'draft-query',
  listRef: 'list-query',
  receiptRef: 'receipt-query',
  claimRef: 'claim-mutation',
  activeRef: 'active-query',
  saveRef: 'save-mutation',
  submitRef: 'submit-mutation',
  save: vi.fn(),
  claim: vi.fn(),
  submit: vi.fn(),
}));
vi.mock('convex/react', () => ({ useQuery: mocks.query, useMutation: mocks.mutation }));
vi.mock('../src/hooks/useChangaPilotTelemetry', () => ({
  getChangaTelemetrySession: () => 'private-session',
}));
vi.mock('../convex/_generated/api', () => ({
  api: {
    changa: {
      submissions: {
        getMyTaskDraft: mocks.draftRef,
        listUserSubmissions: mocks.listRef,
        getMyTaskReceipt: mocks.receiptRef,
        saveTaskDraft: mocks.saveRef,
        submitSubmission: mocks.submitRef,
      },
      tasks: { claimTask: mocks.claimRef, getActiveTaskClaim: mocks.activeRef },
    },
  },
}));
import { useChangaDraft } from '../src/hooks/useChangaDraft';
import { readChangaDraftRecovery } from '../src/lib/changaDraftRecovery';

let container: HTMLDivElement;
let root: Root;
function Probe({ account = 'account-a', task = 'task-a' }: { account?: string; task?: string }) {
  const draft = useChangaDraft(account, task as never, {
    policyVersion: 'current',
    requiredScopes: ['collection_storage'],
  });
  return (
    <div>
      <textarea
        aria-label="answer"
        value={draft.answer}
        onChange={(event) => draft.setAnswer(event.target.value)}
      />
      <button onClick={() => draft.setAnswer('private answer')}>edit</button>
      <button onClick={() => void draft.saveLatest().catch(() => undefined)}>save</button>
      <button
        onClick={() =>
          void draft.submit({ allowTraining: false, allowResearch: false }).catch(() => undefined)
        }
      >
        submit
      </button>
      <span>{draft.ready ? 'ready' : 'loading'}</span>
      <button onClick={() => draft.setAnswer('newer answer')}>edit newer</button>
      {draft.recovery && (
        <>
          <p>Recovered: {draft.recovery.targetText}</p>
          <button onClick={() => draft.resolveRecovery('local')}>keep recovered</button>
          <button onClick={() => draft.resolveRecovery('server')}>use server</button>
        </>
      )}
      <span>{draft.offline ? 'offline' : 'online'}</span>
      <span>{draft.receipt ?? ''}</span>
      <button onClick={draft.clearLocalRecovery}>discard local</button>
    </div>
  );
}
beforeEach(() => {
  window.sessionStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  mocks.query.mockImplementation((ref: string) =>
    ref === mocks.draftRef
      ? null
      : ref === mocks.receiptRef || ref === mocks.activeRef
        ? null
        : ref === mocks.listRef
          ? []
          : undefined
  );
  mocks.claim.mockResolvedValue({ claimId: 'claim-a' });
  mocks.submit.mockReset().mockResolvedValue('submission-a');
  mocks.save
    .mockReset()
    .mockRejectedValueOnce(new Error('network timeout'))
    .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
  mocks.mutation.mockImplementation((ref: string) =>
    ref === mocks.claimRef ? mocks.claim : ref === mocks.saveRef ? mocks.save : mocks.submit
  );
});
afterEach(() => {
  vi.useRealTimers();
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe('durable Changa draft client', () => {
  it('waits for owner hydration and retries the same snapshot with the same key and captured subject', async () => {
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('ready');
    act(() => {
      container.querySelectorAll('button')[0].click();
    });
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.claim).toHaveBeenCalledWith({ taskId: 'task-a', expectedClerkId: 'account-a' });
    const first = mocks.save.mock.calls[0][0];
    const second = mocks.save.mock.calls[1][0];
    expect(first.expectedClerkId).toBe('account-a');
    expect(second.requestKey).toBe(first.requestKey);
    expect(second.targetText).toBe('private answer');
  });

  it('suppresses a claim continuation after the account changes', async () => {
    let releaseClaim!: (value: { claimId: string }) => void;
    mocks.claim.mockReturnValueOnce(
      new Promise((resolve) => {
        releaseClaim = resolve;
      })
    );
    act(() => root.render(<Probe account="account-a" />));
    act(() => {
      container.querySelectorAll('button')[0].click();
    });
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    expect(mocks.claim).toHaveBeenCalledTimes(1);
    act(() => root.render(<Probe account="account-b" />));
    await act(async () => {
      releaseClaim({ claimId: 'claim-a' });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('serializes double submit clicks and waits for the latest snapshot save', async () => {
    let finishSave!: (value: {
      submissionId: string;
      draftVersion: number;
      savedAt: number;
    }) => void;
    mocks.save.mockReset().mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      })
    );
    act(() => root.render(<Probe />));
    act(() => {
      container.querySelectorAll('button')[0].click();
    });
    await act(async () => {
      container.querySelectorAll('button')[2].click();
      container.querySelectorAll('button')[2].click();
      await Promise.resolve();
    });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.submit).not.toHaveBeenCalled();
    await act(async () => {
      finishSave({ submissionId: 'submission-a', draftVersion: 1, savedAt: 3 });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.submit).toHaveBeenCalledTimes(1);
    expect(mocks.submit.mock.calls[0][0]).toMatchObject({
      submissionId: 'submission-a',
      expectedDraftVersion: 1,
      expectedClerkId: 'account-a',
      consentPolicyVersion: 'current',
    });
  });

  it('does not submit text changed during the pending acknowledgement and safely retries its latest snapshot', async () => {
    let finish!: (value: { submissionId: string; draftVersion: number; savedAt: number }) => void;
    mocks.save
      .mockReset()
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        })
      )
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 2, savedAt: 4 });
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      container.querySelectorAll('button')[2].click();
    });
    act(() => container.querySelectorAll('button')[3].click());
    await act(async () => {
      finish({ submissionId: 'submission-a', draftVersion: 1, savedAt: 3 });
    });
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(container.querySelector('textarea')?.value).toBe('newer answer');
    await act(async () => {
      container.querySelectorAll('button')[2].click();
    });
    expect(mocks.submit).toHaveBeenCalledOnce();
    expect(mocks.save.mock.calls[1][0]).toMatchObject({
      targetText: 'newer answer',
      expectedDraftVersion: 1,
    });
    expect(mocks.submit.mock.calls[0][0]).toMatchObject({
      targetText: 'newer answer',
      expectedDraftVersion: 2,
    });
  });

  it('hydrates and saves once through Strict Mode effect replay', async () => {
    mocks.save
      .mockReset()
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    act(() =>
      root.render(
        <React.StrictMode>
          <Probe />
        </React.StrictMode>
      )
    );
    expect(container.textContent).toContain('ready');
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
    });
    expect(mocks.claim).toHaveBeenCalledOnce();
    expect(mocks.save).toHaveBeenCalledOnce();
  });

  it('automatically saves only the latest text after the idle window', async () => {
    vi.useFakeTimers();
    mocks.save
      .mockReset()
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('ready');
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(mocks.save).not.toHaveBeenCalled();
    act(() => container.querySelectorAll('button')[3].click());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      targetText: 'newer answer',
      expectedClerkId: 'account-a',
    });
  });

  it('recovers offline edits after reload, waits for a choice, and reconnects without submitting', async () => {
    vi.useFakeTimers();
    mocks.save
      .mockReset()
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    act(() => root.render(<Probe />));
    act(() => window.dispatchEvent(new Event('offline')));
    act(() => container.querySelectorAll('button')[0].click());
    expect(readChangaDraftRecovery('account-a', 'task-a')?.targetText).toBe('private answer');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mocks.save).not.toHaveBeenCalled();
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('Recovered: private answer');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mocks.save).not.toHaveBeenCalled();
    act(() =>
      [...container.querySelectorAll('button')]
        .find((b) => b.textContent === 'keep recovered')!
        .click()
    );
    act(() => window.dispatchEvent(new Event('online')));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1300);
    });
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
  });

  it('preserves newer text across reload while an older save is awaiting acknowledgement', async () => {
    vi.useFakeTimers();
    mocks.save.mockReset().mockReturnValueOnce(new Promise(() => {}));
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
    });
    const firstKey = mocks.save.mock.calls[0][0].requestKey;
    act(() => container.querySelectorAll('button')[3].click());
    expect(readChangaDraftRecovery('account-a', 'task-a')?.targetText).toBe('newer answer');
    act(() => root.unmount());
    mocks.query.mockImplementation((ref: string) =>
      ref === mocks.draftRef
        ? {
            submissionId: 'submission-a',
            taskId: 'task-a',
            claimId: 'claim-a',
            targetText: 'private answer',
            draftVersion: 1,
          }
        : null
    );
    mocks.save.mockResolvedValue({ submissionId: 'submission-a', draftVersion: 2, savedAt: 3 });
    root = createRoot(container);
    act(() => root.render(<Probe />));
    expect(container.querySelector('textarea')?.value).toBe('private answer');
    expect(container.textContent).toContain('Recovered: newer answer');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mocks.save).toHaveBeenCalledOnce();
    act(() =>
      [...container.querySelectorAll('button')]
        .find((b) => b.textContent === 'keep recovered')!
        .click()
    );
    await act(async () => {
      container.querySelectorAll('button')[1].click();
    });
    expect(mocks.save.mock.calls[1][0]).toMatchObject({
      targetText: 'newer answer',
      expectedDraftVersion: 1,
    });
    expect(mocks.save.mock.calls[1][0].requestKey).not.toBe(firstKey);
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
  });

  it('reuses the captured save key after an uncertain save and reload', async () => {
    mocks.save
      .mockReset()
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
    });
    const firstKey = mocks.save.mock.calls[0][0].requestKey;
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<Probe />));
    act(() =>
      [...container.querySelectorAll('button')]
        .find((b) => b.textContent === 'keep recovered')!
        .click()
    );
    await act(async () => {
      container.querySelectorAll('button')[1].click();
    });
    expect(mocks.save.mock.calls[1][0].requestKey).toBe(firstKey);
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it('allows explicitly discarding recovered text without overwriting a newer server draft', async () => {
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    act(() => root.unmount());
    mocks.query.mockImplementation((ref: string) =>
      ref === mocks.draftRef
        ? {
            submissionId: 'submission-a',
            taskId: 'task-a',
            claimId: 'claim-a',
            targetText: 'new draft from another tab',
            draftVersion: 4,
          }
        : null
    );
    root = createRoot(container);
    act(() => root.render(<Probe />));
    act(() =>
      [...container.querySelectorAll('button')].find((b) => b.textContent === 'use server')!.click()
    );
    expect(container.querySelector('textarea')?.value).toBe('new draft from another tab');
    expect(mocks.save).not.toHaveBeenCalled();
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
  });

  it('does not expose or save another account or task recovery copy', async () => {
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    act(() => root.render(<Probe account="account-b" />));
    expect(container.querySelector('textarea')?.value).toBe('');
    expect(container.textContent).not.toContain('private answer');
    expect(readChangaDraftRecovery('account-a', 'task-a')?.targetText).toBe('private answer');
    act(() => root.render(<Probe account="account-a" task="task-b" />));
    expect(container.querySelector('textarea')?.value).toBe('');
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('clears recovery on explicit discard and a confirmed submit', async () => {
    mocks.save
      .mockReset()
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    act(() =>
      [...container.querySelectorAll('button')]
        .find((b) => b.textContent === 'discard local')!
        .click()
    );
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
    act(() => container.querySelectorAll('button')[3].click());
    await act(async () => {
      container.querySelectorAll('button')[2].click();
    });
    expect(mocks.submit).toHaveBeenCalledOnce();
    expect(mocks.submit.mock.calls[0][0].pilotSessionId).toBe('private-session');
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
    await act(async () => {
      container.querySelectorAll('button')[2].click();
    });
    expect(mocks.submit).toHaveBeenCalledOnce();
  });

  it('retains a submit retry key across refresh and never resubmits on reconnect', async () => {
    mocks.save
      .mockReset()
      .mockResolvedValue({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    mocks.submit
      .mockReset()
      .mockRejectedValueOnce(new Error('lost acknowledgement'))
      .mockResolvedValue('submission-a');
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      container.querySelectorAll('button')[2].click();
    });
    const firstKey = mocks.submit.mock.calls[0][0].submitRequestKey;
    expect(readChangaDraftRecovery('account-a', 'task-a')?.submitRetry?.key).toBe(firstKey);
    act(() => root.unmount());
    mocks.query.mockImplementation((ref: string) =>
      ref === mocks.draftRef
        ? {
            submissionId: 'submission-a',
            taskId: 'task-a',
            claimId: 'claim-a',
            targetText: 'private answer',
            draftVersion: 1,
          }
        : null
    );
    root = createRoot(container);
    act(() => root.render(<Probe />));
    expect(container.textContent).not.toContain('Recovered:');
    act(() => window.dispatchEvent(new Event('online')));
    expect(mocks.submit).toHaveBeenCalledOnce();
    await act(async () => {
      container.querySelectorAll('button')[2].click();
    });
    expect(mocks.submit).toHaveBeenCalledTimes(2);
    expect(mocks.submit.mock.calls[1][0].submitRequestKey).toBe(firstKey);
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
  });

  it('does not let a late save clear newer edits and acknowledges an authoritative receipt', async () => {
    let finish!: (value: { submissionId: string; draftVersion: number; savedAt: number }) => void;
    mocks.save.mockReset().mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => root.render(<Probe />));
    act(() => container.querySelectorAll('button')[0].click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
    });
    act(() => container.querySelectorAll('button')[3].click());
    await act(async () => {
      finish({ submissionId: 'submission-a', draftVersion: 1, savedAt: 2 });
    });
    expect(readChangaDraftRecovery('account-a', 'task-a')).toMatchObject({
      targetText: 'newer answer',
      baseTargetText: 'private answer',
      draftVersion: 1,
    });
    mocks.query.mockImplementation((ref: string) =>
      ref === mocks.receiptRef ? { submissionId: 'submission-a' } : null
    );
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('submission-a');
    expect(readChangaDraftRecovery('account-a', 'task-a')).toBeNull();
    expect(mocks.submit).not.toHaveBeenCalled();
  });
});
