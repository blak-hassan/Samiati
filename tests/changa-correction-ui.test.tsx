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
  user: vi.fn(),
  mutate: vi.fn(),
}));
vi.mock('convex/react', () => ({
  useQuery: m.query,
  useMutation: () => m.mutate,
  useConvexAuth: m.auth,
}));
vi.mock('@clerk/nextjs', () => ({ useUser: m.user }));
vi.mock('@/lib/utils', () => ({ cn: (...v: string[]) => v.filter(Boolean).join(' ') }));
import { correctionRefs } from '../src/lib/changaCorrectionApi';
import CorrectionContributionScreen from '../src/components/changa/CorrectionContributionScreen';
let root: Root, container: HTMLDivElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  m.user.mockReturnValue({ isLoaded: true, user: { id: 'real-clerk-subject' } });
  m.auth.mockReturnValue({ isAuthenticated: true, isLoading: false });
  m.query.mockImplementation((r: unknown) =>
    r === correctionRefs.read
      ? {
          sourceSubmissionId: 'opaque-id',
          currentSubmissionId: 'opaque-id',
          rootSubmissionId: 'opaque-id',
          task: {
            taskId: 'task',
            taskType: 'lexicon_entry',
            languageCode: 'sheng',
            sourceText: 'source phrase',
          },
          source: { revision: 2, reviewRound: 1, status: 'needs_fix' },
          draft: null,
          needsFixExplanation: {
            decisionReasons: ['Review note'],
            voteComments: [],
            automatedPeerNeedsFixMayHaveNoDecisionReason: false,
          },
        }
      : r === correctionRefs.context
        ? {
            status: 'ready',
            currentSubmissionId: 'opaque-id',
            taskId: 'task',
            revision: 2,
            reviewRound: 1,
            policy: {
              policyVersion: 'policy-2',
              summaryText: 'Current collection terms',
              fullText: 'Full policy text',
              requiredScopes: ['collection_storage', 'research'],
            },
          }
        : undefined
  );
  m.mutate.mockResolvedValue({ draftVersion: 1, updatedAt: 1 });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});
describe('correction contributor screen', () => {
  it('renders real screen and hook, source feedback, full policy, and unchecked consent scopes', () => {
    act(() => root.render(<CorrectionContributionScreen submissionId="opaque-id" />));
    expect(container.textContent).toContain('source phrase');
    expect(container.textContent).toContain('Review note');
    expect(container.textContent).toContain('Full policy text');
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
    const boxes = [...container.querySelectorAll('input[type=checkbox]')] as HTMLInputElement[];
    expect(boxes[0].checked).toBe(false);
    expect(boxes[1].checked).toBe(false);
    expect(container.textContent).toContain('Revision 2, review round 1');
    act(() => boxes.forEach((box) => box.click()));
    expect(
      [...container.querySelectorAll('input[type=checkbox]')].every(
        (box) => (box as HTMLInputElement).checked
      )
    ).toBe(true);
  });
  it('does not render private correction data or start backend reads for a guest', () => {
    m.user.mockReturnValue({ isLoaded: true, user: { id: 'guest' } });
    m.auth.mockReturnValue({ isAuthenticated: false, isLoading: false });
    act(() => root.render(<CorrectionContributionScreen submissionId="opaque-id" />));
    expect(container.textContent).toContain('private correction');
    expect(m.query.mock.calls.every((call) => call[1] === 'skip')).toBe(true);
  });

  it('shows safe visible withdrawal failure and acknowledgement while keeping owner state mounted', async () => {
    m.mutate.mockRejectedValueOnce(new Error('private provider withdrawal body'));
    act(() => root.render(<CorrectionContributionScreen submissionId="opaque-id" />));
    await act(async () => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent?.includes('Withdraw'))
        ?.click();
    });
    const confirmFirst = [...document.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Confirm withdrawal')
    );
    expect(confirmFirst).toBeDefined();
    await act(async () => {
      confirmFirst?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('Withdrawal could not be confirmed');
    expect(container.textContent).not.toContain('private provider withdrawal body');
    m.mutate.mockResolvedValueOnce('opaque-id');
    await act(async () => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent?.includes('Withdraw'))
        ?.click();
    });
    const confirmSecond = [...document.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Confirm withdrawal')
    );
    await act(async () => {
      confirmSecond?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('Withdrawal request received');
    expect(container.querySelector('textarea')).not.toBeNull();
  });

  it('contains owner-read failures in a safe retry boundary', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    m.query.mockImplementation((ref: unknown) => {
      if (ref === correctionRefs.read) throw new Error('private owner query body');
      return undefined;
    });
    act(() => root.render(<CorrectionContributionScreen submissionId="opaque-id" />));
    expect(container.textContent).toContain('Unable to load this private correction');
    expect(container.textContent).toContain('Retry owner read');
    expect(container.textContent).not.toContain('private owner query body');
    consoleError.mockRestore();
  });

  it('renders a read-only submission summary and next-step links for non-editable statuses', () => {
    m.query.mockImplementation((r: unknown) =>
      r === correctionRefs.read
        ? {
            sourceSubmissionId: 'opaque-id',
            currentSubmissionId: 'opaque-id',
            rootSubmissionId: 'opaque-id',
            task: {
              taskId: 'task',
              taskType: 'lexicon_entry',
              languageCode: 'sw',
              sourceText: 'Original prompt text',
            },
            source: {
              revision: 1,
              reviewRound: 0,
              status: 'validated',
              targetText: 'My accepted answer',
            },
            draft: null,
            needsFixExplanation: {
              decisionReasons: [],
              voteComments: [],
              automatedPeerNeedsFixMayHaveNoDecisionReason: false,
            },
          }
        : undefined
    );
    act(() => root.render(<CorrectionContributionScreen submissionId="opaque-id" />));
    expect(container.textContent).toContain('Original prompt text');
    expect(container.textContent).toContain('My accepted answer');
    expect(container.querySelector('a[href="/dashboard/changa"]')).not.toBeNull();
    expect(container.querySelector('a[href="/dashboard/changa-activity"]')).not.toBeNull();
  });
});
