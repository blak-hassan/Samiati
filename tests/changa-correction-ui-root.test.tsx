// @vitest-environment jsdom
import React, { act, Component, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FunctionReturnType } from 'convex/server';
import type { Id } from '../convex/_generated/dataModel';
import type { CorrectionRead, WriteContext } from '../src/lib/changaCorrectionApi';

type HistoryItem = FunctionReturnType<
  typeof import('../src/lib/changaCorrectionApi').correctionRefs.history
>['page'][number];
const m = vi.hoisted(() => ({
  account: 'clerk-a' as string | null,
  authenticated: true,
  loaded: true,
  demo: false,
  read: undefined as CorrectionRead | undefined,
  context: undefined as WriteContext | undefined,
  contextFailure: false,
  historyFailure: false,
  items: [] as HistoryItem[],
  user: vi.fn(),
  auth: vi.fn(),
  query: vi.fn(),
  paginated: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  withdraw: vi.fn(),
  push: vi.fn(),
}));
vi.mock('@clerk/nextjs', () => ({ useUser: m.user }));
vi.mock('convex/react', () => ({
  useQuery: m.query,
  useConvexAuth: m.auth,
  usePaginatedQuery: m.paginated,
  useMutation: (ref: unknown) =>
    ref === correctionRefs.save ? m.save : ref === correctionRefs.submit ? m.submit : m.withdraw,
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/changa-activity',
  useRouter: () => ({ push: m.push }),
}));
vi.mock('@/lib/appMode', () => ({
  get isDemoMode() {
    return m.demo;
  },
}));
import { correctionRefs } from '../src/lib/changaCorrectionApi';
import CorrectionContributionScreen from '../src/components/changa/CorrectionContributionScreen';
import MyChangaActivity from '../src/components/changa/MyChangaActivity';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
class OuterBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <div>Outer query failure</div> : this.props.children;
  }
}
let root: Root, host: HTMLDivElement;
const id = (value: string) => value as Id<'changaSubmissions'>;
function renderEditor() {
  act(() =>
    root.render(
      <OuterBoundary>
        <CorrectionContributionScreen submissionId="parent-a" />
      </OuterBoundary>
    )
  );
}
function renderActivity() {
  act(() =>
    root.render(
      <OuterBoundary>
        <MyChangaActivity navigate={vi.fn()} goBack={vi.fn()} />
      </OuterBoundary>
    )
  );
}
function button(text: string) {
  return [...host.querySelectorAll('button')].find((el) => el.textContent?.includes(text))!;
}
function answer() {
  return host.querySelector('textarea') as HTMLTextAreaElement;
}
function setAnswer(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      answer(),
      text
    );
    answer().dispatchEvent(new Event('input', { bubbles: true }));
    answer().dispatchEvent(new Event('change', { bubbles: true }));
  });
}
function checkboxes() {
  return [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
}
function acceptDisplayedConsent() {
  act(() => {
    for (const box of checkboxes()) if (!box.checked && !box.disabled) box.click();
  });
}
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://fixture.invalid');
  m.account = 'clerk-a';
  m.authenticated = true;
  m.loaded = true;
  m.demo = false;
  m.contextFailure = false;
  m.historyFailure = false;
  m.items = [];
  m.read = {
    sourceSubmissionId: id('parent-a'),
    currentSubmissionId: id('parent-a'),
    rootSubmissionId: id('parent-a'),
    task: {
      taskId: 'task-a' as Id<'changaTasks'>,
      taskType: 'phrase_translation',
      languageCode: 'sw',
      sourceText: 'A greeting',
    },
    source: { revision: 1, reviewRound: 0, status: 'needs_fix', targetText: 'Original answer' },
    draft: {
      draftVersion: 1,
      sourceRevision: 1,
      sourceReviewRound: 0,
      targetText: 'Saved correction',
      contextNote: 'Private context',
      gloss: 'greeting',
      partOfSpeech: 'noun',
      updatedAt: 1,
    },
    needsFixExplanation: {
      decisionReasons: ['Please correct the wording'],
      voteComments: [],
      automatedPeerNeedsFixMayHaveNoDecisionReason: false,
    },
  };
  m.context = {
    status: 'ready',
    currentSubmissionId: id('parent-a'),
    taskId: 'task-a' as Id<'changaTasks'>,
    revision: 1,
    reviewRound: 0,
    policy: {
      policyVersion: 'policy-1',
      requiredScopes: ['collection_storage'],
      summaryText: 'Current collection terms',
    },
  };
  m.user
    .mockReset()
    .mockImplementation(() => ({ isLoaded: m.loaded, user: m.account ? { id: m.account } : null }));
  m.auth
    .mockReset()
    .mockImplementation(() => ({ isAuthenticated: m.authenticated, isLoading: false }));
  m.query.mockReset().mockImplementation((ref: unknown, args: unknown) => {
    if (args === 'skip') return undefined;
    if (ref === correctionRefs.read) return m.read;
    if (ref === correctionRefs.context) {
      if (m.contextFailure) throw new Error('synthetic-context-outage');
      return m.context;
    }
    return undefined;
  });
  m.paginated.mockReset().mockImplementation(() => {
    if (m.historyFailure) throw new Error('synthetic-history-outage');
    return { results: m.items, status: 'Exhausted', loadMore: vi.fn() };
  });
  m.save.mockReset().mockResolvedValue({ draftVersion: 2, updatedAt: 2 });
  m.submit.mockReset().mockResolvedValue({ submissionId: id('successor-a') });
  m.withdraw.mockReset().mockResolvedValue(id('parent-a'));
  m.push.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('root correction UI acceptance regressions', () => {
  it('hides an existing receipt when Convex authentication becomes unavailable', async () => {
    renderEditor();
    acceptDisplayedConsent();
    await act(async () => button('Submit correction').click());
    expect(host.textContent).toContain('Correction received');
    m.authenticated = false;
    renderEditor();
    expect(host.textContent).not.toContain('successor-a');
    expect(host.textContent).not.toContain('Correction received');
  });
  it.each(['auth', 'readiness'])(
    'retains a frozen exact save after in-flight %s interruption',
    async (interruption) => {
      let finish!: (value: { draftVersion: number; updatedAt: number }) => void;
      m.save.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        })
      );
      renderEditor();
      setAnswer('Keep this captured save');
      await act(async () => button('Save draft').click());
      const captured = m.save.mock.calls[0][0];
      const ready = m.context;
      if (interruption === 'auth') m.authenticated = false;
      else
        m.context = {
          status: 'blocked',
          currentSubmissionId: id('parent-a'),
          reason: 'intake_closed',
        };
      renderEditor();
      m.authenticated = true;
      m.context = ready;
      renderEditor();
      expect(answer().disabled).toBe(true);
      await act(async () => finish({ draftVersion: 2, updatedAt: 2 }));
      expect(answer().disabled).toBe(true);
      await act(async () => button('Retry save').click());
      expect(m.save.mock.calls[1][0]).toEqual(captured);
      expect(answer().value).toBe('Keep this captured save');
      expect(answer().disabled).toBe(false);
    }
  );

  it('rechecks the latest readiness coordinates before chaining submit after autosave', async () => {
    let finish!: (value: { draftVersion: number; updatedAt: number }) => void;
    m.save.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    renderEditor();
    acceptDisplayedConsent();
    setAnswer('Snapshot for revision one');
    await act(async () => button('Submit correction').click());
    m.context = {
      ...m.context!,
      status: 'ready',
      currentSubmissionId: id('parent-a'),
      taskId: 'task-a' as Id<'changaTasks'>,
      revision: 2,
      reviewRound: 0,
      policy: {
        policyVersion: 'policy-1',
        requiredScopes: ['collection_storage'],
        summaryText: 'Current collection terms',
      },
    };
    renderEditor();
    await act(async () => finish({ draftVersion: 2, updatedAt: 2 }));
    expect(m.submit).not.toHaveBeenCalled();
  });

  it.each(['acknowledged', 'uncertain'])(
    'keeps withdrawal %s feedback independent from readiness',
    async (outcome) => {
      let finish!: () => void;
      m.withdraw.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          finish = () =>
            outcome === 'acknowledged'
              ? resolve(id('parent-a'))
              : reject(new Error('synthetic-timeout'));
        })
      );
      renderEditor();
      await act(async () => button('Withdraw contribution').click());
      const confirmButton = [...document.querySelectorAll('button')].find((el) =>
        el.textContent?.includes('Confirm withdrawal')
      )!;
      expect(confirmButton).toBeDefined();
      await act(async () => confirmButton.click());
      m.context = {
        status: 'blocked',
        currentSubmissionId: id('parent-a'),
        reason: 'intake_closed',
      };
      renderEditor();
      await act(async () => {
        finish();
        await Promise.resolve();
      });
      expect(host.textContent).toMatch(
        outcome === 'acknowledged'
          ? /withdrawal request received/i
          : /withdrawal.*(?:could not|not.*confirm)|(?:could not|couldn.t).*withdrawal/i
      );
      if (outcome === 'uncertain')
        expect(host.textContent).not.toContain('Your contribution is unchanged');
    }
  );

  it('requires fresh explicit collection consent before submitting', () => {
    renderEditor();
    expect(button('Submit correction').disabled).toBe(true);
    const collection = checkboxes().find((box) =>
      /collection|storage|agree/i.test(box.closest('label')?.textContent ?? '')
    );
    expect(collection).toBeDefined();
    expect(collection?.checked).toBe(false);
  });

  it('allows optional training consent to be selected and submits that choice', async () => {
    renderEditor();
    const training = checkboxes().find((box) =>
      /training/i.test(box.closest('label')?.textContent ?? '')
    )!;
    act(() => training.click());
    expect(training.checked).toBe(true);
    acceptDisplayedConsent();
    await act(async () => button('Submit correction').click());
    expect(m.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        consent: expect.objectContaining({ isGranted: true, allowTraining: true }),
      })
    );
  });

  it('does not preselect a policy-required research consent checkbox', () => {
    m.context = {
      ...m.context!,
      status: 'ready',
      currentSubmissionId: id('parent-a'),
      taskId: 'task-a' as Id<'changaTasks'>,
      revision: 1,
      reviewRound: 0,
      policy: { policyVersion: 'policy-1', requiredScopes: ['collection_storage', 'research'] },
    };
    renderEditor();
    expect(checkboxes().every((box) => !box.checked)).toBe(true);
    expect(button('Submit correction').disabled).toBe(true);
  });

  it.each(['unmount', 'auth-loss'])(
    'does not send a queued submission after autosave is invalidated by %s',
    async (how) => {
      let finish!: (value: { draftVersion: number; updatedAt: number }) => void;
      m.save.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        })
      );
      renderEditor();
      acceptDisplayedConsent();
      setAnswer('Changed before submitting');
      await act(async () => button('Submit correction').click());
      expect(m.save).toHaveBeenCalledOnce();
      if (how === 'unmount') act(() => root.render(<div>Left the correction view</div>));
      else {
        m.authenticated = false;
        renderEditor();
      }
      await act(async () => finish({ draftVersion: 2, updatedAt: 2 }));
      expect(m.submit).not.toHaveBeenCalled();
    }
  );

  it('freezes an uncertain submit snapshot and retries exactly the same arguments', async () => {
    m.submit.mockRejectedValueOnce(new Error('synthetic-timeout'));
    renderEditor();
    acceptDisplayedConsent();
    await act(async () => button('Submit correction').click());
    const captured = m.submit.mock.calls[0][0];
    expect(answer().disabled).toBe(true);
    expect(checkboxes().every((box) => box.disabled)).toBe(true);
    await act(async () => button('Retry submission').click());
    expect(m.submit.mock.calls[1][0]).toEqual(captured);
  });

  it('retains an acknowledged receipt if the owner read disappears before acknowledgement', async () => {
    let finish!: (value: { submissionId: Id<'changaSubmissions'> }) => void;
    m.submit.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    renderEditor();
    acceptDisplayedConsent();
    await act(async () => button('Submit correction').click());
    m.read = undefined;
    renderEditor();
    await act(async () => finish({ submissionId: id('successor-a') }));
    expect(host.textContent).toContain('Correction received');
  });

  it('keeps local text and withdrawal visible when only readiness fails', () => {
    renderEditor();
    setAnswer('Unsaved private correction');
    m.contextFailure = true;
    renderEditor();
    expect(answer()?.value).toBe('Unsaved private correction');
    expect(button('Withdraw contribution').disabled).toBe(false);
    expect(button('Save draft').disabled).toBe(true);
    expect(host.textContent).not.toContain('synthetic-context-outage');
  });

  it('does not display raw backend failure text in the editor', async () => {
    m.save.mockRejectedValueOnce(new Error('private_provider_body_sentinel'));
    renderEditor();
    setAnswer('Keep this text');
    await act(async () => button('Save draft').click());
    expect(answer().value).toBe('Keep this text');
    expect(host.textContent).not.toContain('private_provider_body_sentinel');
  });

  it('shows canonical withdrawn status after refreshing an ancestor URL', () => {
    m.read = {
      ...m.read!,
      currentSubmissionId: id('successor-a'),
      source: { ...m.read!.source, status: 'withdrawn', revision: 2 },
      draft: null,
    };
    m.context = {
      status: 'blocked',
      currentSubmissionId: id('successor-a'),
      reason: 'source_unavailable',
    };
    renderEditor();
    expect(host.textContent).toMatch(/withdrawn/i);
    expect(answer()?.disabled ?? true).toBe(true);
  });
});

describe('root private activity acceptance regressions', () => {
  it('keeps demo with a configured URL outside protected account and paging hooks', () => {
    m.demo = true;
    renderActivity();
    expect(m.user).not.toHaveBeenCalled();
    expect(m.auth).not.toHaveBeenCalled();
    expect(m.paginated).not.toHaveBeenCalled();
  });

  it('handles activity query errors locally without an application-wide failure', () => {
    m.historyFailure = true;
    renderActivity();
    expect(host.textContent).not.toContain('Outer query failure');
    expect(host.textContent).not.toContain('synthetic-history-outage');
    expect(host.textContent).toMatch(/retry|reload|try again/i);
  });

  it('preserves withdrawn status alongside a replacement link', () => {
    m.items = [
      {
        _id: id('parent-a'),
        taskId: 'task-a' as Id<'changaTasks'>,
        submissionType: 'phrase_translation',
        languageCode: 'sw',
        status: 'withdrawn',
        revision: 1,
        reviewRound: 0,
        updatedAt: 1,
        correctionSuccessorId: id('successor-a'),
      },
    ];
    renderActivity();
    expect(host.textContent).toMatch(/withdrawn/i);
  });
});
