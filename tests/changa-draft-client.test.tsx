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
    </div>
  );
}
beforeEach(() => {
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
});
