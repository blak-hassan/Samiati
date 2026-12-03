// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { correctionRefs } from '../src/lib/changaCorrectionApi';
import AddContributionPage from '../src/app/dashboard/add-contribution/page';

const s = vi.hoisted(() => ({
  account: 'clerk-a' as string | null,
  clerkLoaded: true,
  authenticated: true,
  authLoading: false,
  demo: false,
  query: vi.fn(),
  mutation: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  withdraw: vi.fn(),
  navigate: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: s.account ? { id: s.account } : null, isLoaded: s.clerkLoaded }),
}));
vi.mock('convex/react', () => ({
  useQuery: s.query,
  useMutation: s.mutation,
  useConvexAuth: () => ({ isAuthenticated: s.authenticated, isLoading: s.authLoading }),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/add-contribution',
  useRouter: () => ({ replace: s.replace }),
}));
vi.mock('../src/hooks/useNavigation', () => ({
  useNavigation: () => ({ navigate: s.navigate, goBack: vi.fn() }),
}));
vi.mock('../src/lib/appMode', () => ({
  get isDemoMode() {
    return s.demo;
  },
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
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const read = {
  sourceSubmissionId: 'ancestor',
  currentSubmissionId: 'canonical-current',
  rootSubmissionId: 'ancestor',
  task: {
    taskId: 'task-x',
    taskType: 'phrase_translation',
    languageCode: 'sw',
    sourceText: 'Jambo',
  },
  source: { revision: 3, reviewRound: 2, status: 'submitted', targetText: 'Habari' },
  draft: null,
  needsFixExplanation: {
    decisionReasons: [],
    voteComments: [],
    automatedPeerNeedsFixMayHaveNoDecisionReason: false,
  },
};
let root: Root;
let host: HTMLDivElement;
function render(params: Record<string, unknown>) {
  act(() => root.render(<AddContributionPage searchParams={Promise.resolve(params) as never} />));
}
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://fixture.invalid');
  s.account = 'clerk-a';
  s.clerkLoaded = true;
  s.authenticated = true;
  s.authLoading = false;
  s.demo = false;
  s.query.mockReset().mockImplementation((ref: unknown, args: unknown) => {
    if (args === 'skip') return undefined;
    if (ref === correctionRefs.read) return read;
    if (ref === correctionRefs.context)
      return {
        status: 'blocked',
        currentSubmissionId: 'canonical-current',
        reason: 'source_unavailable',
      };
    throw new Error('normal task query mounted for correction route');
  });
  s.save.mockReset().mockResolvedValue({ draftVersion: 1, updatedAt: 1 });
  s.submit.mockReset().mockResolvedValue({ submissionId: 'successor' });
  s.withdraw.mockReset().mockResolvedValue('ancestor');
  s.mutation.mockImplementation((ref: unknown) =>
    ref === correctionRefs.save ? s.save : ref === correctionRefs.submit ? s.submit : s.withdraw
  );
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('real add-contribution correction route and lifecycle', () => {
  it('dispatches opaque correction selection before normal task hooks and resolves the ancestor to canonical status', async () => {
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(host.textContent).toContain('Current status: submitted');
    expect(
      s.query.mock.calls.some(
        ([, args]) =>
          args &&
          typeof args === 'object' &&
          'expectedClerkId' in args &&
          args.expectedClerkId === 'clerk-a'
      )
    ).toBe(true);
    expect(
      s.query.mock.calls.every(
        ([ref]) => ref === correctionRefs.read || ref === correctionRefs.context
      )
    ).toBe(true);
    expect(
      s.query.mock.calls.every(([, args]) => args === 'skip' || !('taskId' in (args as object)))
    ).toBe(true);
  });

  it.each([
    ['array correction parameter', { correctionSubmissionId: ['one', 'two'] }],
    ['empty correction parameter', { correctionSubmissionId: '' }],
    ['simultaneous task and correction', { taskId: 'task-x', correctionSubmissionId: 'ancestor' }],
    [
      'simultaneous language and correction',
      { language: 'sw', correctionSubmissionId: 'ancestor' },
    ],
  ])('rejects %s before protected queries', async (_name, params) => {
    await act(async () => render(params));
    expect(host.textContent).toContain('No contribution was saved');
    expect(s.query).not.toHaveBeenCalled();
  });

  it('keeps configured demo and disconnected correction routes offline', async () => {
    s.demo = true;
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(host.textContent).toContain('No contribution was saved');
    expect(s.query).not.toHaveBeenCalled();
    s.demo = false;
    vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(host.textContent).toContain('No contribution was saved');
    expect(s.query).not.toHaveBeenCalled();
  });

  it('shows auth loading and guest boundaries without owner reads', async () => {
    s.clerkLoaded = false;
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(host.textContent).toMatch(/connecting/i);
    expect(s.query).not.toHaveBeenCalled();
    s.clerkLoaded = true;
    s.authLoading = true;
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(host.textContent).toMatch(/connecting/i);
    expect(s.query).not.toHaveBeenCalled();
    s.authLoading = false;
    s.account = null;
    s.authenticated = false;
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(host.textContent).toContain('No contribution was saved');
    expect(s.query).not.toHaveBeenCalled();
  });

  it('keys the private view by actual account and requested correction ID', async () => {
    await act(async () => render({ correctionSubmissionId: 'ancestor' }));
    expect(
      s.query.mock.calls.some(
        ([, args]) =>
          JSON.stringify(args) ===
          JSON.stringify({ submissionId: 'ancestor', expectedClerkId: 'clerk-a' })
      )
    ).toBe(true);
  });
});
