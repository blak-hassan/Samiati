// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const m = vi.hoisted(() => ({
  query: vi.fn(),
  mutation: vi.fn(),
  auth: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  withdraw: vi.fn(),
  context: undefined as unknown,
}));
vi.mock('convex/react', () => ({
  useQuery: m.query,
  useMutation: m.mutation,
  useConvexAuth: m.auth,
}));
import { correctionRefs } from '../src/lib/changaCorrectionApi';
import { useChangaCorrection } from '../src/hooks/useChangaCorrection';
import { useQuery } from 'convex/react';
let root: Root, container: HTMLDivElement;
function Probe({ account = 'acct-a' }: { account?: string }) {
  const context = useQuery(correctionRefs.context, {
    submissionId: 'sub-a' as never,
    expectedClerkId: account,
  });
  const c = useChangaCorrection(account, 'sub-a', context);
  return (
    <div>
      <textarea
        aria-label="answer"
        value={c.form.targetText}
        onChange={(e) => c.setField('targetText', e.target.value)}
      />
      <textarea
        aria-label="context"
        value={c.form.contextNote ?? ''}
        onChange={(e) => c.setField('contextNote', e.target.value)}
      />
      <button onClick={() => void c.save().catch(() => {})}>save</button>
      <button onClick={() => void c.submit().catch(() => {})}>submit</button>
      <button onClick={() => void c.withdraw()}>withdraw</button>
      <label>
        Collection{' '}
        <input
          type="checkbox"
          aria-label="collection"
          checked={c.consent.collection}
          onChange={(e) => c.setConsent((old) => ({ ...old, collection: e.target.checked }))}
        />
      </label>
      <label>
        Training{' '}
        <input
          type="checkbox"
          aria-label="training"
          checked={c.consent.training}
          onChange={(e) => c.setConsent((old) => ({ ...old, training: e.target.checked }))}
        />
      </label>
      <label>
        Research{' '}
        <input
          type="checkbox"
          aria-label="research"
          checked={c.consent.research}
          onChange={(e) => c.setConsent((old) => ({ ...old, research: e.target.checked }))}
        />
      </label>
      <span>{c.matching ? 'ready' : (c.context?.status ?? 'loading')}</span>
      <span>{c.stale ? 'stale' : ''}</span>
      <span>{c.dirty ? 'dirty' : 'clean'}</span>
      <span role="alert">{c.error}</span>
      <span>{c.receipt ?? ''}</span>
    </div>
  );
}
let data = {
  sourceSubmissionId: 'sub-a',
  currentSubmissionId: 'sub-a',
  rootSubmissionId: 'sub-a',
  task: {
    taskId: 'task-a',
    taskType: 'lexicon_entry',
    languageCode: 'sheng',
    sourceText: 'source',
  },
  source: { revision: 1, reviewRound: 0, status: 'needs_fix', targetText: 'old' },
  draft: {
    draftVersion: 2,
    sourceRevision: 1,
    sourceReviewRound: 0,
    targetText: 'draft',
    contextNote: 'saved context',
    gloss: 'g',
    partOfSpeech: 'noun',
    updatedAt: 1,
  },
  needsFixExplanation: {
    decisionReasons: ['clarify'],
    voteComments: [],
    automatedPeerNeedsFixMayHaveNoDecisionReason: false,
  },
};
const originalData = data;
beforeEach(() => {
  data = originalData;
  m.context = {
    status: 'ready',
    currentSubmissionId: 'sub-a',
    taskId: 'task-a',
    revision: 1,
    reviewRound: 0,
    policy: { policyVersion: 'p1', summaryText: 'terms', requiredScopes: ['collection_storage'] },
  };
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  m.auth.mockReturnValue({ isAuthenticated: true, isLoading: false });
  m.query.mockImplementation((r: unknown) =>
    r === correctionRefs.read ? data : r === correctionRefs.context ? m.context : undefined
  );
  m.save.mockReset().mockResolvedValue({ draftVersion: 3, updatedAt: 9 });
  m.submit.mockReset().mockResolvedValue({ submissionId: 'child' });
  m.withdraw.mockReset().mockResolvedValue('sub-a');
  m.mutation.mockImplementation((r: unknown) =>
    r === correctionRefs.save ? m.save : r === correctionRefs.submit ? m.submit : m.withdraw
  );
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});
describe('correction hook against actual DOM', () => {
  it('hydrates the full matching draft and sends the actual account plus full snapshot', async () => {
    act(() => root.render(<Probe />));
    expect((container.querySelector('[aria-label="context"]') as HTMLTextAreaElement).value).toBe(
      'saved context'
    );
    act(() => {
      const field = container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field,
        'new full target'
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('button')?.click();
      await Promise.resolve();
    });
    expect(m.save).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedClerkId: 'acct-a',
        parentSubmissionId: 'sub-a',
        expectedDraftVersion: 2,
        targetText: 'new full target',
        contextNote: 'saved context',
        gloss: 'g',
        partOfSpeech: 'noun',
      })
    );
  });
  it('preserves private draft and permits lineage withdrawal while readiness is denied', async () => {
    m.query.mockImplementation((r: unknown) =>
      r === correctionRefs.read
        ? data
        : r === correctionRefs.context
          ? { status: 'blocked', currentSubmissionId: 'sub-a', reason: 'intake_closed' }
          : undefined
    );
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('blocked');
    await act(async () => {
      container.querySelectorAll('button')[2].click();
      await Promise.resolve();
    });
    expect(m.withdraw).toHaveBeenCalledWith({ submissionId: 'sub-a', expectedClerkId: 'acct-a' });
    expect(m.save).not.toHaveBeenCalled();
  });
  it('captures exact save args and retries an uncertain save with the same version and key', async () => {
    m.save
      .mockReset()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue({ draftVersion: 3, updatedAt: 10 });
    act(() => root.render(<Probe />));
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    expect(m.save.mock.calls[1][0]).toEqual(m.save.mock.calls[0][0]);
  });

  it('submits only the latest acknowledged full snapshot after autosave', async () => {
    act(() => root.render(<Probe />));
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    act(() => {
      const field = container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field,
        'latest text'
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(m.save).toHaveBeenCalledWith(
      expect.objectContaining({
        targetText: 'latest text',
        contextNote: 'saved context',
        gloss: 'g',
        partOfSpeech: 'noun',
        expectedDraftVersion: 2,
      })
    );
    expect(m.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedDraftVersion: 3,
        consent: expect.objectContaining({ isGranted: true, grantedAt: expect.any(Number) }),
      })
    );
  });

  it('keeps edited notes and dirty state after a stale-version conflict without showing provider text', async () => {
    m.save.mockReset().mockRejectedValueOnce(new Error('private CAS conflict response'));
    act(() => root.render(<Probe />));
    const value = 'Retain this correction';
    act(() => {
      const field = container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field,
        value
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    expect((container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement).value).toBe(
      value
    );
    expect(container.textContent).toContain('dirty');
    expect(container.textContent).not.toContain('private CAS conflict response');
  });

  it('keeps an uncertain save retry exact even after readiness disappears', async () => {
    m.save
      .mockReset()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue({ draftVersion: 3, updatedAt: 10 });
    act(() => root.render(<Probe />));
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    const captured = m.save.mock.calls[0][0];
    m.context = undefined;
    act(() => root.render(<Probe />));
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    expect(m.save.mock.calls[1][0]).toEqual(captured);
  });

  it('retries uncertain submit with the identical consent timestamp, version, and key', async () => {
    m.submit
      .mockReset()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue({ submissionId: 'child' });
    act(() => root.render(<Probe />));
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    const captured = m.submit.mock.calls[0][0];
    expect(captured).toMatchObject({
      expectedDraftVersion: 2,
      expectedClerkId: 'acct-a',
      consent: { isGranted: true, allowPublicAttribution: false, grantedAt: expect.any(Number) },
    });
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    expect(m.submit.mock.calls[1][0]).toEqual(captured);
    expect(container.textContent).toContain('child');
  });

  it('suppresses a delayed result across an A-B-A account switch', async () => {
    let finish!: (value: { submissionId: string }) => void;
    m.submit.mockReset().mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => root.render(<Probe account="acct-a" />));
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    act(() => root.render(<Probe account="acct-b" />));
    act(() => root.render(<Probe account="acct-a" />));
    await act(async () => {
      finish({ submissionId: 'stale-child' });
      await Promise.resolve();
    });
    expect(container.textContent).not.toContain('stale-child');
  });

  it('invalidates an in-flight submit on auth loss and permits only its exact uncertain retry', async () => {
    let finish!: (value: { submissionId: string }) => void;
    m.submit.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => root.render(<Probe />));
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    const captured = m.submit.mock.calls[0][0];
    m.auth.mockReturnValue({ isAuthenticated: false, isLoading: false });
    act(() => root.render(<Probe />));
    m.auth.mockReturnValue({ isAuthenticated: true, isLoading: false });
    act(() => root.render(<Probe />));
    await act(async () => {
      finish({ submissionId: 'stale-auth-child' });
      await Promise.resolve();
    });
    expect(container.textContent).not.toContain('stale-auth-child');
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    expect(m.submit.mock.calls[1][0]).toEqual(captured);
    expect(container.textContent).toContain('child');
  });

  it('keeps the actual hook safe under Strict Mode effect replay', async () => {
    act(() =>
      root.render(
        <React.StrictMode>
          <Probe />
        </React.StrictMode>
      )
    );
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    expect(m.submit).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('child');
  });

  it('fails writes closed when owner and readiness snapshots do not match', async () => {
    m.context = { ...(m.context as object), revision: 2 };
    act(() => root.render(<Probe />));
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    expect(m.save).not.toHaveBeenCalled();
    await act(async () => {
      container.querySelectorAll('button')[2].click();
      await Promise.resolve();
    });
    expect(m.withdraw).toHaveBeenCalledOnce();
  });

  it('preserves idle text in an explicit blocked recovery when source revision changes', () => {
    act(() => root.render(<Probe />));
    const answer = container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        answer,
        'keep this private note'
      );
      answer.dispatchEvent(new Event('input', { bubbles: true }));
      answer.dispatchEvent(new Event('change', { bubbles: true }));
    });
    data = { ...originalData, source: { ...originalData.source, revision: 2 } };
    m.context = { ...(m.context as object), revision: 2 };
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('stale');
    expect((container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement).value).toBe(
      'keep this private note'
    );
    expect(m.save).not.toHaveBeenCalled();
  });

  it('resets consent for same-version definition edits and a P1-P2-P1 round trip', () => {
    act(() => root.render(<Probe />));
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    expect((container.querySelector('[aria-label="collection"]') as HTMLInputElement).checked).toBe(
      true
    );
    m.context = {
      ...(m.context as object),
      policy: {
        policyVersion: 'p1',
        summaryText: 'edited terms',
        requiredScopes: ['collection_storage', 'research'],
      },
    };
    act(() => root.render(<Probe />));
    expect((container.querySelector('[aria-label="collection"]') as HTMLInputElement).checked).toBe(
      false
    );
    expect((container.querySelector('[aria-label="research"]') as HTMLInputElement).checked).toBe(
      false
    );
    m.context = {
      ...(m.context as object),
      policy: {
        policyVersion: 'p2',
        summaryText: 'terms two',
        requiredScopes: ['collection_storage'],
      },
    };
    act(() => root.render(<Probe />));
    m.context = {
      ...(m.context as object),
      policy: {
        policyVersion: 'p1',
        summaryText: 'edited terms',
        requiredScopes: ['collection_storage', 'research'],
      },
    };
    act(() => root.render(<Probe />));
    expect((container.querySelector('[aria-label="collection"]') as HTMLInputElement).checked).toBe(
      false
    );
    expect((container.querySelector('[aria-label="research"]') as HTMLInputElement).checked).toBe(
      false
    );
  });

  it('blocks a saved draft from hydrating into a different review round', () => {
    data = { ...originalData, source: { ...originalData.source, reviewRound: 1 } };
    m.context = { ...(m.context as object), reviewRound: 1 };
    act(() => root.render(<Probe />));
    expect(container.textContent).toContain('stale');
    expect((container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement).value).toBe(
      ''
    );
    expect(m.save).not.toHaveBeenCalled();
  });

  it('serializes double save clicks and preserves oversized pasted text without truncation', async () => {
    let finish!: (value: { draftVersion: number; updatedAt: number }) => void;
    m.save.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => root.render(<Probe />));
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    expect(m.save).toHaveBeenCalledOnce();
    await act(async () => finish({ draftVersion: 3, updatedAt: 11 }));
    const huge = 'x'.repeat(6000);
    act(() => {
      const field = container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field,
        huge
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(
      (container.querySelector('[aria-label="answer"]') as HTMLTextAreaElement).value
    ).toHaveLength(6000);
  });

  it('keeps a submit frame alive when its own reactive successor arrives before acknowledgement', async () => {
    let finish!: (value: { submissionId: string }) => void;
    m.submit.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => root.render(<Probe />));
    act(() => (container.querySelector('[aria-label="collection"]') as HTMLInputElement).click());
    await act(async () => {
      container.querySelectorAll('button')[1].click();
      await Promise.resolve();
    });
    data = {
      ...originalData,
      currentSubmissionId: 'child',
      source: { ...originalData.source, revision: 2, status: 'submitted' },
    };
    m.context = { ...(m.context as object), currentSubmissionId: 'child', revision: 2 };
    act(() => root.render(<Probe />));
    await act(async () => {
      finish({ submissionId: 'child' });
      await Promise.resolve();
    });
    expect(container.textContent).toContain('child');
  });

  it('invalidates source-round A-B-A delayed save completions while retaining recovery state', async () => {
    let finish!: (value: { draftVersion: number; updatedAt: number }) => void;
    m.save.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => root.render(<Probe />));
    await act(async () => {
      container.querySelectorAll('button')[0].click();
      await Promise.resolve();
    });
    data = { ...originalData, source: { ...originalData.source, reviewRound: 1 } };
    m.context = { ...(m.context as object), reviewRound: 1 };
    act(() => root.render(<Probe />));
    data = originalData;
    m.context = { ...(m.context as object), reviewRound: 0 };
    act(() => root.render(<Probe />));
    await act(async () => {
      finish({ draftVersion: 3, updatedAt: 12 });
      await Promise.resolve();
    });
    expect(container.textContent).toContain('stale');
    expect(m.save).toHaveBeenCalledOnce();
  });
});
