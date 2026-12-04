// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
type ReviewBundleStub = {
  _id: string;
  languageCode: string;
  submissionType: string;
  sourceText: string;
  targetText: string;
  status: string;
  revision: number;
  reviewRound: number;
  requiresModerator: boolean;
  voteCount: number;
  assets: never[];
  votes: Array<{ vote: string; issueCodes?: string[]; comment?: string }>;
  moderationContext?: {
    qualityFlags: string[];
    processingRuns: Array<{ processor: string; status: string }>;
    escalationReasons?: string[];
  };
  canResolve: boolean;
  viewerRole: 'peer' | 'expert' | 'moderator';
};
const state = vi.hoisted(() => ({
  account: 'clerk-a',
  demo: false,
  auth: true,
  canWrite: true,
  canManage: false,
  language: 'sw',
  queueDone: true,
  queueRequests: [] as Array<{
    languageCode: string;
    paginationOpts: { cursor: string | null; numItems: number };
  }>,
  queueSummary: undefined as
    | Array<{ languageCode: string; pendingCount: number; moderationCount: number }>
    | undefined,
  role: 'community_reviewer' as string | null,
  queue: [
    {
      _id: 'item-a',
      languageCode: 'sw',
      submissionType: 'phrase_translation',
      sourceText: 'Prompt',
      targetText: 'Answer',
      status: 'in_validation',
      revision: 1,
      reviewRound: 0,
      requiresModerator: false,
      voteCount: 0,
    },
  ],
  bundle: {
    _id: 'item-a',
    languageCode: 'sw',
    submissionType: 'phrase_translation',
    sourceText: 'Prompt',
    targetText: 'Answer',
    status: 'in_validation',
    revision: 1,
    reviewRound: 0,
    requiresModerator: false,
    voteCount: 0,
    assets: [],
    votes: [],
    moderationContext: undefined,
    canResolve: false,
    viewerRole: 'peer',
  } as ReviewBundleStub,
  vote: vi.fn(),
  escalate: vi.fn(),
  resolve: vi.fn(),
  goBack: vi.fn(),
  prepareHeld: vi.fn(),
}));
vi.mock('../convex/_generated/api', () => ({
  api: {
    changa: {
      tasks: { getPilotAccess: 'access' },
      reputation: { getMyChangaRole: 'role' },
      validation: {
        listValidationQueuePage: 'queue',
        getReviewQueueSummary: 'summary',
        prepareHeldReviewPage: 'prepare-held',
        getValidationBundle: 'bundle',
        submitValidationVote: 'vote',
        escalateSubmission: 'escalate',
        resolveModeration: 'resolve',
      },
    },
  },
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: { id: state.account }, isLoaded: true }),
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: state.auth, isLoading: false }),
  useQuery: (ref: string, args?: unknown) => {
    if (args === 'skip') return undefined;
    if (ref === 'access')
      return {
        status: 'ready',
        languages: ['sw', 'yo'],
        taskTypes: ['phrase_translation'],
        canWrite: state.canWrite,
        canManage: state.canManage,
      };
    if (ref === 'role') return state.role;
    if (ref === 'summary')
      return state.queueSummary?.map((entry) => ({
        ...entry,
        campaigns: [],
        role: 'peer',
        qualified: true,
      }));
    if (ref === 'queue') {
      const selection = args as (typeof state.queueRequests)[number];
      state.queueRequests.push(selection);
      return {
        page: state.queue,
        isDone: state.queueDone || selection.paginationOpts.cursor !== null,
        continueCursor: 'later-page',
      };
    }
    if (ref === 'bundle') return state.bundle;
    return undefined;
  },
  useMutation: (ref: string) =>
    ({
      vote: state.vote,
      escalate: state.escalate,
      resolve: state.resolve,
      'prepare-held': state.prepareHeld,
    })[ref as 'vote'],
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return state.demo;
  },
}));
vi.mock('../src/lib/changa', () => ({ changaTaskShortLabel: (type: string) => type }));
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
vi.mock('../src/components/ui/label', () => ({
  Label: (props: React.LabelHTMLAttributes<HTMLLabelElement>) => <label {...props} />,
}));
vi.mock('../src/components/ui/textarea', () => ({
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
}));
vi.mock('lucide-react', () => {
  const Icon = (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />;
  return { CheckCircle2: Icon, Flag: Icon, Languages: Icon, Loader2: Icon, ShieldAlert: Icon };
});
import ValidationRunner from '../src/components/changa/ValidationRunner';
let root: Root;
let host: HTMLDivElement;
const render = (mode: 'review' | 'moderation' = 'review', languageCode = 'sw') =>
  act(() =>
    root.render(<ValidationRunner mode={mode} languageCode={languageCode} goBack={state.goBack} />)
  );
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((item) => item.textContent?.includes(text))!;
const area = (id: string) => host.querySelector(`#${id}`) as HTMLTextAreaElement;
const languageMenu = () => host.querySelector<HTMLSelectElement>('#review-language')!;
const selectLanguage = (value: string) =>
  act(() => {
    const node = languageMenu();
    node.value = value;
    node.dispatchEvent(new Event('change', { bubbles: true }));
  });
const setText = (node: HTMLTextAreaElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://convex.invalid');
  state.account = 'clerk-a';
  state.demo = false;
  state.auth = true;
  state.canWrite = true;
  state.canManage = false;
  state.prepareHeld
    .mockReset()
    .mockResolvedValue({ preparedCount: 2, isDone: true, continueCursor: '' });
  state.queueDone = true;
  state.queueRequests = [];
  state.queueSummary = undefined;
  localStorage.clear();
  state.role = 'community_reviewer';
  state.queue = [
    {
      _id: 'item-a',
      languageCode: 'sw',
      submissionType: 'phrase_translation',
      sourceText: 'Prompt',
      targetText: 'Answer',
      status: 'in_validation',
      revision: 1,
      reviewRound: 0,
      requiresModerator: false,
      voteCount: 0,
    },
  ];
  state.bundle = {
    _id: 'item-a',
    languageCode: 'sw',
    submissionType: 'phrase_translation',
    sourceText: 'Prompt',
    targetText: 'Answer',
    status: 'in_validation',
    revision: 1,
    reviewRound: 0,
    requiresModerator: false,
    voteCount: 0,
    assets: [],
    votes: [],
    canResolve: false,
    viewerRole: 'peer',
  };
  state.vote.mockReset().mockResolvedValue({});
  state.escalate.mockReset().mockResolvedValue('item-a');
  state.resolve.mockReset().mockResolvedValue({});
  state.goBack.mockReset();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
});

describe('account bound Changa review screen and hook', () => {
  it('makes the next scan reachable when the first page contains no eligible work', () => {
    state.queueDone = false;
    state.queue = [];
    render();
    expect(button('Look for more work')).toBeDefined();
    act(() => button('Look for more work').click());
    expect(state.queueRequests.at(-1)?.paginationOpts.cursor).toBe('later-page');
    expect(button('Look for more work')).toBeUndefined();
    expect(host.textContent).toContain('No eligible work');
  });
  it('prevents queue navigation while a captured review is pending or uncertain', async () => {
    state.queueDone = false;
    let fail!: (error: Error) => void;
    state.vote.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      })
    );
    render();
    expect(button('Next queue page').disabled).toBe(false);
    act(() => button('Accept').click());
    await act(async () => button('Submit review').click());
    expect(button('Next queue page').disabled).toBe(true);
    expect(languageMenu().disabled).toBe(true);
    act(() => button('Next queue page').click());
    expect(state.queueRequests.at(-1)?.paginationOpts.cursor).toBeNull();
    await act(async () => fail(new Error('Lost acknowledgement')));
    expect(button('Next queue page').disabled).toBe(true);
    expect(languageMenu().disabled).toBe(true);
    expect(host.textContent).toContain('Retry exact same action');
  });
  it('lets an authorized manager prepare older held pages without bypassing assignment', async () => {
    state.role = 'language_moderator';
    state.canManage = true;
    state.queue = [];
    render('moderation');
    await act(async () => button('Prepare older held work').click());
    expect(state.prepareHeld).toHaveBeenCalledWith({
      expectedClerkId: 'clerk-a',
      languageCode: 'sw',
      paginationOpts: { cursor: null, numItems: 20 },
    });
    expect(host.textContent).toContain('Older held contributions are ready for moderator review');
    expect(button('Prepare older held work').disabled).toBe(true);
    expect(state.resolve).not.toHaveBeenCalled();
  });
  it('uses authenticated actor, canonical explicit language, blind text bundle and revision-bound vote payload', async () => {
    state.vote.mockResolvedValueOnce({});
    render();
    expect(host.textContent).toContain('Prompt');
    expect(host.textContent).toContain('Answer');
    expect(host.textContent).not.toMatch(/audio|recording|storage|contributor id/i);
    expect(button('Submit review').disabled).toBe(true);
    act(() => button('Accept').click());
    expect(button('Submit review').disabled).toBe(false);
    await act(async () => button('Submit review').click());
    expect(state.vote).toHaveBeenCalledWith(
      expect.objectContaining({
        submissionId: 'item-a',
        expectedClerkId: 'clerk-a',
        expectedRevision: 1,
        expectedReviewRound: 0,
        requestKey: expect.any(String),
        vote: 'accept',
      })
    );
  });
  it.each([
    'demo with configured URL',
    'disconnected',
    'guest',
    'unqualified',
    'moderator route peer',
  ])('keeps %s outside queue and bundle', async (caseName) => {
    if (caseName.startsWith('demo')) state.demo = true;
    if (caseName === 'disconnected') vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
    if (caseName === 'guest') state.auth = false;
    if (caseName === 'unqualified') state.role = 'contributor';
    if (caseName === 'moderator route peer') {
      render('moderation');
      expect(host.textContent).toContain('language moderators only');
    } else render();
    if (caseName !== 'moderator route peer')
      expect(host.textContent).toMatch(/unavailable|sign in|review role required/i);
  });
  it('escalates with captured revision and bounded required reason', async () => {
    render();
    setText(area('escalation-reason'), 'Needs moderator context');
    await act(async () => button('Escalate to moderator').click());
    expect(state.escalate).toHaveBeenCalledWith(
      expect.objectContaining({
        submissionId: 'item-a',
        expectedClerkId: 'clerk-a',
        expectedRevision: 1,
        expectedReviewRound: 0,
        reason: 'Needs moderator context',
      })
    );
  });
  it.each(['accepted', 'rejected', 'needs_fix', 'resume_peer_review'] as const)(
    'moderator resolves explicitly to %s',
    async (resolution) => {
      state.role = 'language_moderator';
      state.queue = [{ ...state.queue[0], requiresModerator: true }];
      state.bundle = {
        ...state.bundle,
        viewerRole: 'moderator',
        requiresModerator: true,
        canResolve: true,
        moderationContext: {
          qualityFlags: ['potential_duplicate'],
          processingRuns: [{ processor: 'duplicate_detection', status: 'completed' }],
          escalationReasons: ['prior reason'],
        },
        votes: [{ vote: 'accept', issueCodes: ['unclear'], comment: 'review note' }],
      };
      render('moderation');
      setText(area('moderation-reason'), 'Manual moderation decision');
      expect(host.textContent).toContain('completion does not mean a check passed');
      await act(async () =>
        button(
          {
            accepted: 'Accept',
            rejected: 'Reject',
            needs_fix: 'Needs fix',
            resume_peer_review: 'Resume peer review',
          }[resolution]
        ).click()
      );
      expect(state.resolve).toHaveBeenCalledWith(
        expect.objectContaining({
          expectedClerkId: 'clerk-a',
          expectedRevision: 1,
          expectedReviewRound: 0,
          resolution,
          reason: 'Manual moderation decision',
          requestKey: expect.any(String),
        })
      );
    }
  );
  it('keeps uncertain item and exact retry key when a committed item disappears before acknowledgement', async () => {
    let finish!: (value: unknown) => void;
    state.vote.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    render();
    act(() => button('Accept').click());
    await act(async () => button('Submit review').click());
    expect(state.vote).toHaveBeenCalledOnce();
    const first = state.vote.mock.calls[0][0];
    expect(host.textContent).toContain('Sending this exact review snapshot');
    state.queue = [];
    render();
    expect(host.textContent).toContain('Answer');
    await act(async () => finish(undefined));
    expect(host.textContent).toContain('Review recorded');
    expect(first.expectedReviewRound).toBe(0);
  });
  it('retries an uncertain vote with the same request key and immutable payload', async () => {
    state.vote.mockRejectedValueOnce(new Error('transport timeout')).mockResolvedValueOnce({});
    render();
    act(() => button('Accept').click());
    await act(async () => button('Submit review').click());
    const submitted = state.vote.mock.calls[0][0];
    expect(host.textContent).toContain('Retry exact same action');
    await act(async () => button('Retry exact same action').click());
    expect(state.vote).toHaveBeenCalledTimes(2);
    expect(state.vote.mock.calls[1][0]).toEqual(submitted);
    expect(host.textContent).toContain('Review recorded');
  });
  it('suppresses an old vote receipt across account A to B to A', async () => {
    let finish!: (value: unknown) => void;
    state.vote.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    render();
    act(() => button('Accept').click());
    await act(async () => button('Submit review').click());
    state.account = 'clerk-b';
    render();
    expect(host.textContent).toContain('Prompt');
    state.account = 'clerk-a';
    render();
    expect(host.textContent).toContain('Prompt');
    await act(async () => finish(undefined));
    expect(host.textContent).not.toContain('Review recorded');
  });
  it.each(['escalation', 'resolution'] as const)(
    'suppresses a late %s receipt across account A to B to A',
    async (kind) => {
      const mode = kind === 'resolution' ? 'moderation' : 'review';
      if (kind === 'resolution') {
        state.role = 'language_moderator';
        state.queue = [{ ...state.queue[0], requiresModerator: true }];
        state.bundle = {
          ...state.bundle,
          requiresModerator: true,
          canResolve: true,
          viewerRole: 'moderator',
        };
      }
      let finish!: (value: unknown) => void;
      const mutation = kind === 'resolution' ? state.resolve : state.escalate;
      mutation.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        })
      );
      render(mode);
      setText(
        area(kind === 'resolution' ? 'moderation-reason' : 'escalation-reason'),
        'Captured reason'
      );
      const action = kind === 'resolution' ? button('Accept') : button('Escalate to moderator');
      await act(async () => action.click());
      state.account = 'clerk-b';
      render(mode);
      state.account = 'clerk-a';
      render(mode);
      await act(async () => finish(undefined));
      expect(host.textContent).not.toMatch(/decision recorded|sent for moderator review/i);
      expect(mutation).toHaveBeenCalledOnce();
    }
  );
  it('starts a fresh form when the same submission resumes in a new review round', async () => {
    render();
    setText(area('review-comment'), 'Old round private note');
    act(() => button('Accept').click());
    await act(async () => button('Submit review').click());
    state.queue = [{ ...state.queue[0], revision: 1, reviewRound: 1 }];
    state.bundle = { ...state.bundle, revision: 1, reviewRound: 1 };
    render();
    expect(host.textContent).toContain('Answer');
    expect(area('review-comment').value).toBe('');
  });
  it('keeps intake closure read only in the client', async () => {
    state.canWrite = false;
    render();
    expect(host.textContent).toContain('intake is closed');
    expect(button('Submit review').disabled).toBe(true);
    await act(async () => button('Submit review').click());
    expect(state.vote).not.toHaveBeenCalled();
  });
  it('hides moderator evidence after language authority is revoked', () => {
    state.role = 'language_moderator';
    state.queue = [{ ...state.queue[0], requiresModerator: true }];
    state.bundle = {
      ...state.bundle,
      viewerRole: 'moderator',
      requiresModerator: true,
      canResolve: true,
      moderationContext: {
        qualityFlags: ['private_flag'],
        processingRuns: [{ processor: 'moderation', status: 'completed' }],
      },
    };
    render('moderation');
    expect(host.textContent).toContain('Moderator review context');
    state.role = null;
    render('moderation');
    expect(host.textContent).not.toContain('private_flag');
    expect(host.textContent).toContain('language moderators only');
  });
  it('filters ordinary peer items from the moderator-only route', () => {
    state.role = 'language_moderator';
    state.queue = [{ ...state.queue[0], requiresModerator: false }];
    render('moderation');
    expect(host.textContent).toContain('No eligible work in this queue window');
    expect(host.textContent).not.toContain('Submitted answer');
    expect(button('Accept')).toBeUndefined();
  });
});
it('keeps the active form and notes on the same item through a harmless queue reorder', async () => {
  state.queue = [
    state.queue[0],
    { ...state.queue[0], _id: 'item-b', sourceText: 'Second prompt', targetText: 'Second answer' },
  ];
  render();
  setText(area('review-comment'), 'Keep this note on A');
  state.queue = [state.queue[1], state.queue[0]];
  render();
  expect(host.textContent).toContain('Prompt');
  expect(area('review-comment').value).toBe('Keep this note on A');
  act(() => button('Accept').click());
  await act(async () => button('Submit review').click());
  expect(state.vote).toHaveBeenCalledWith(
    expect.objectContaining({ submissionId: 'item-a', comment: 'Keep this note on A' })
  );
});

describe('root review UI regressions', () => {
  it.each(['newer-queue', 'newer-bundle', 'different-id', 'moderation-phase'] as const)(
    'waits for a coherent bundle: %s',
    (kind) => {
      state.bundle = { ...state.bundle, sourceText: 'stale mismatched bundle' };
      if (kind === 'newer-queue') state.queue = [{ ...state.queue[0], revision: 2 }];
      if (kind === 'newer-bundle') state.bundle.revision = 2;
      if (kind === 'different-id') state.bundle._id = 'different-item';
      if (kind === 'moderation-phase') {
        state.role = 'language_moderator';
        state.queue = [{ ...state.queue[0], requiresModerator: true }];
        state.bundle.viewerRole = 'moderator';
      }
      render();
      expect(host.textContent).not.toContain('stale mismatched bundle');
      expect(button('Submit review')?.disabled ?? true).toBe(true);
      expect(state.vote).not.toHaveBeenCalled();
      state.bundle = {
        ...state.bundle,
        _id: state.queue[0]._id,
        revision: state.queue[0].revision,
        reviewRound: state.queue[0].reviewRound,
        requiresModerator: state.queue[0].requiresModerator,
        sourceText: 'current coherent text',
        canResolve: state.queue[0].requiresModerator,
      };
      render();
      expect(host.textContent).toContain('current coherent text');
    }
  );

  it('hides stale moderator context immediately when authority becomes peer', () => {
    state.role = 'language_moderator';
    state.queue = [{ ...state.queue[0], requiresModerator: true }];
    state.bundle = {
      ...state.bundle,
      viewerRole: 'moderator',
      requiresModerator: true,
      canResolve: true,
      moderationContext: { qualityFlags: ['privileged_context_sentinel'], processingRuns: [] },
    };
    render();
    expect(host.textContent).toContain('privileged_context_sentinel');
    state.role = 'community_reviewer';
    render();
    expect(host.textContent).not.toContain('privileged_context_sentinel');
    expect(area('moderation-reason')).toBeNull();
  });

  it.each(['different-item', 'resumed-round'] as const)(
    'starts with a fresh verdict for %s',
    async (kind) => {
      render();
      act(() => button('Unsafe content').click());
      state.queue = [
        {
          ...state.queue[0],
          ...(kind === 'different-item' ? { _id: 'item-b' } : { reviewRound: 1 }),
        },
      ];
      state.bundle = {
        ...state.bundle,
        _id: state.queue[0]._id,
        reviewRound: state.queue[0].reviewRound,
      };
      render();
      expect(button('Submit review').disabled).toBe(true);
      expect(button('Unsafe content').getAttribute('aria-pressed')).toBe('false');
      await act(async () => button('Submit review').click());
      expect(state.vote).not.toHaveBeenCalled();
    }
  );

  it('displays human-readable language labels and protects unsaved notes on queue page switch', () => {
    state.queueDone = false;
    render();
    const options = [...host.querySelectorAll<HTMLOptionElement>('#review-language option')].map(
      (opt) => opt.textContent
    );
    expect(options).toContain('Kiswahili');
    expect(options).toContain('Yorùbá');
    setText(area('review-comment'), 'Draft review note');
    act(() => button('Next queue page').click());
    expect(host.textContent).toContain('discard your unsaved notes');
    expect(state.queueRequests.at(-1)?.paginationOpts.cursor).toBeNull();
    act(() => button('Keep editing').click());
    expect(area('review-comment').value).toBe('Draft review note');
    act(() => button('Next queue page').click());
    act(() => button('Discard notes and continue').click());
    expect(state.queueRequests.at(-1)?.paginationOpts.cursor).toBe('later-page');
  });

  it('keeps live review queues in one menu and preserves stars and guarded language switching', () => {
    state.queueSummary = [
      { languageCode: 'sw', pendingCount: 3, moderationCount: 1 },
      { languageCode: 'yo', pendingCount: 2, moderationCount: 0 },
    ];
    render('review', '');
    expect(languageMenu().labels?.[0]?.textContent).toBe('Language queue');
    expect([...languageMenu().options].map((option) => option.textContent)).toEqual([
      'Choose a permitted language',
      'Kiswahili (3)',
      'Yorùbá (2)',
    ]);
    expect(button('☆ Star this language').disabled).toBe(true);
    expect(button('Kiswahili')).toBeUndefined();

    selectLanguage('sw');
    act(() => button('☆ Star this language').click());
    setText(area('review-comment'), 'Unsent review note');
    selectLanguage('yo');
    expect(languageMenu().value).toBe('sw');
    expect(state.queueRequests.at(-1)?.languageCode).toBe('sw');
    act(() => button('Keep editing').click());
    expect(area('review-comment').value).toBe('Unsent review note');
    selectLanguage('yo');
    act(() => button('Discard notes and continue').click());
    expect(languageMenu().value).toBe('yo');
    expect(state.queueRequests.at(-1)?.languageCode).toBe('yo');

    act(() => root.render(null));
    render('review', 'yo');
    const firstGroup = languageMenu().querySelector('optgroup');
    expect(firstGroup?.label).toBe('★ Starred');
    expect(firstGroup?.textContent).toBe('Kiswahili (3)');
    selectLanguage('sw');
    expect(button('★ Starred').getAttribute('aria-pressed')).toBe('true');
    act(() => button('★ Starred').click());
    expect(languageMenu().querySelector('optgroup')?.label).toBe('Languages');
  });

  it('shows a Review-to-Moderation queue switcher only for language moderators', () => {
    render('review', 'sw');
    expect(host.querySelector('nav[aria-label="Review queues"]')).toBeNull();

    state.role = 'language_moderator';
    state.bundle.viewerRole = 'moderator';
    render('review', 'sw');
    const switcher = host.querySelector('nav[aria-label="Review queues"]');
    expect(switcher).not.toBeNull();
    const links = [...switcher!.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/dashboard/validate?language=sw',
      '/dashboard/moderation-dashboard?language=sw',
    ]);
  });

  it('supports keyboard shortcuts (1-5 and Ctrl+Enter) and safe local Skip for now', async () => {
    const a = state.queue[0];
    const b = { ...a, _id: 'item-b', sourceText: 'Second prompt', targetText: 'Second answer' };
    state.queue = [a, b];
    render();

    // Pressing '2' while focused in textarea must NOT change verdict
    act(() => {
      area('review-comment').dispatchEvent(
        new KeyboardEvent('keydown', { key: '2', bubbles: true })
      );
    });
    expect(button('Submit review').disabled).toBe(true);

    // Pressing '2' outside input selects 'Needs a small fix'
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true }));
    });
    expect(button('Needs a small fix').getAttribute('aria-pressed')).toBe('true');

    // Skip moves to item B without submitting or escalating
    act(() => button('Skip for now').click());
    expect(state.vote).not.toHaveBeenCalled();
    expect(state.escalate).not.toHaveBeenCalled();
    state.bundle = { ...state.bundle, _id: 'item-b', sourceText: 'Second prompt', targetText: 'Second answer' };
    render();
    expect(host.textContent).toContain('Second prompt');

    // Select '1' (Accept) and submit via Ctrl+Enter
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    });
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })
      );
    });
    expect(state.vote).toHaveBeenCalledWith(
      expect.objectContaining({ submissionId: 'item-b', vote: 'accept' })
    );
    expect(button('Show 1 skipped item again')).toBeDefined();
  });

  it.each(['denied', 'empty', 'active'] as const)(
    'keeps language recovery reachable in the %s view',
    (view) => {
      if (view === 'denied') state.role = null;
      if (view === 'empty') state.queue = [];
      render();
      const selector = host.querySelector<HTMLSelectElement>('#review-language');
      expect(selector).not.toBeNull();
      act(() => {
        selector!.value = 'yo';
        selector!.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(host.querySelector<HTMLSelectElement>('#review-language')?.value).toBe('yo');
    }
  );

  it.each(['comment', 'escalation', 'moderation'] as const)(
    'retains oversized %s notes and prevents a truncated write',
    async (kind) => {
      if (kind === 'moderation') {
        state.role = 'language_moderator';
        state.queue = [{ ...state.queue[0], requiresModerator: true }];
        state.bundle = {
          ...state.bundle,
          viewerRole: 'moderator',
          requiresModerator: true,
          canResolve: true,
          moderationContext: { qualityFlags: [], processingRuns: [] },
        };
      }
      render(kind === 'moderation' ? 'moderation' : 'review');
      const id =
        kind === 'comment'
          ? 'review-comment'
          : kind === 'escalation'
            ? 'escalation-reason'
            : 'moderation-reason';
      const node = area(id);
      expect(node.maxLength).toBe(-1);
      setText(node, 'x'.repeat(1001));
      expect(area(id).value).toHaveLength(1001);
      const action = button(
        kind === 'comment'
          ? 'Submit review'
          : kind === 'escalation'
            ? 'Escalate to moderator'
            : 'Accept'
      );
      expect(action.disabled).toBe(true);
      await act(async () => action.click());
      expect(state.vote).not.toHaveBeenCalled();
      expect(state.resolve).not.toHaveBeenCalled();
      expect(state.escalate).not.toHaveBeenCalled();
      expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/1000|1,000/);
    }
  );

  it('retains newly assigned moderation after an ordinary moderator vote acknowledgement', async () => {
    let finish!: (value: unknown) => void;
    state.role = 'language_moderator';
    state.bundle.viewerRole = 'moderator';
    state.vote.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    render();
    act(() => button('Accept').click());
    await act(async () => button('Submit review').click());
    state.queue = [{ ...state.queue[0], requiresModerator: true }];
    state.bundle = {
      ...state.bundle,
      viewerRole: 'moderator',
      requiresModerator: true,
      canResolve: true,
      moderationContext: { qualityFlags: ['needs_adjudication'], processingRuns: [] },
    };
    render();
    await act(async () => {
      finish({ status: 'in_validation', escalated: true });
    });
    expect(host.textContent).toContain('Moderator review context');
    expect(area('moderation-reason')).not.toBeNull();
    expect(button('Submit review')).toBeUndefined();
  });

  it('anchors the fallback item after external removal before another harmless reorder', () => {
    const a = state.queue[0],
      b = { ...a, _id: 'item-b' },
      c = { ...a, _id: 'item-c' };
    state.queue = [a, b, c];
    render();
    state.queue = [b, c];
    state.bundle = { ...state.bundle, _id: b._id };
    render();
    setText(area('review-comment'), 'Retain this note on B');
    state.queue = [c, b];
    render();
    expect(area('review-comment')?.value).toBe('Retain this note on B');
  });
});
