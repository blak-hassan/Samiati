// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FunctionReturnType } from 'convex/server';
import type { Id } from '../convex/_generated/dataModel';
import type { correctionRefs } from '../src/lib/changaCorrectionApi';

type HistoryItem = FunctionReturnType<typeof correctionRefs.history>['page'][number];
const m = vi.hoisted(() => ({
  demo: false,
  userId: 'clerk-a' as string | null,
  loaded: true,
  authenticated: true,
  results: [] as HistoryItem[],
  status: 'Exhausted' as 'LoadingFirstPage' | 'CanLoadMore' | 'LoadingMore' | 'Exhausted',
  failure: false,
  user: vi.fn(),
  auth: vi.fn(),
  paginated: vi.fn(),
  updates: vi.fn(),
  markRead: vi.fn(),
  loadMore: vi.fn(),
  push: vi.fn(),
  navigate: vi.fn(),
  goBack: vi.fn(),
  paginationOwners: [] as string[],
}));

vi.mock('@clerk/nextjs', () => ({ useUser: m.user }));
vi.mock('convex/react', () => ({
  useConvexAuth: m.auth,
  usePaginatedQuery: m.paginated,
  useQuery: m.updates,
  useMutation: () => m.markRead,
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

import MyChangaActivity from '../src/components/changa/MyChangaActivity';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root;
let host: HTMLDivElement;
let originalUrl: string | undefined;
const submissionId = (value: string) => value as Id<'changaSubmissions'>;
const taskId = 'task-a' as Id<'changaTasks'>;

function item(overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    _id: submissionId('submission-a'),
    taskId,
    submissionType: 'phrase_translation',
    languageCode: 'sw',
    status: 'needs_fix',
    revision: 2,
    reviewRound: 1,
    updatedAt: 100,
    ...overrides,
  };
}

function render() {
  act(() => root.render(<MyChangaActivity navigate={m.navigate} goBack={m.goBack} />));
}

function button(label: string) {
  return [...host.querySelectorAll('button')].find((node) => node.textContent?.includes(label));
}

function setAccount(userId: string | null) {
  m.userId = userId;
  render();
}

function accountItems(userId: string) {
  return [
    item({
      _id: submissionId(`${userId}-private-row`),
      previewText: `${userId} private preview`,
    }),
  ];
}

describe('private Changa activity DOM', () => {
  it('opens an unread fix directly from the connected pilot activity', () => {
    const source = 'specific/submission';
    m.updates.mockReturnValue([
      {
        id: 'review-notification',
        title: 'A reviewer requested a fix',
        message: 'Open your submission to see the review.',
        correctionSubmissionId: source,
      },
    ]);
    render();
    const link = [...host.querySelectorAll('a')].find(
      (node) => node.textContent === 'Open requested fix'
    );
    expect(link?.getAttribute('href')).toBe(
      '/dashboard/add-contribution?correctionSubmissionId=specific%2Fsubmission'
    );
    expect(m.updates).toHaveBeenCalledWith(expect.anything(), { expectedClerkId: 'clerk-a' });
    act(() => button('Dismiss update')?.click());
    expect(m.markRead).toHaveBeenCalledWith({ notificationId: 'review-notification' });
  });

  beforeEach(() => {
    originalUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
    process.env.NEXT_PUBLIC_CONVEX_URL = 'https://configured.invalid';
    m.demo = false;
    m.userId = 'clerk-a';
    m.loaded = true;
    m.authenticated = true;
    m.results = [];
    m.status = 'Exhausted';
    m.failure = false;
    m.updates.mockReset().mockReturnValue([]);
    m.markRead.mockReset().mockResolvedValue(undefined);
    m.user
      .mockReset()
      .mockImplementation(() => ({ user: m.userId ? { id: m.userId } : null, isLoaded: m.loaded }));
    m.auth
      .mockReset()
      .mockImplementation(() => ({ isAuthenticated: m.authenticated, isLoading: !m.loaded }));
    m.paginationOwners = [];
    m.paginated.mockReset().mockImplementation(function usePaginationFixture(
      _ref: unknown,
      args: { expectedClerkId: string }
    ) {
      const [ownerAtMount] = React.useState(args.expectedClerkId);
      m.paginationOwners.push(ownerAtMount);
      if (m.failure) throw new Error('synthetic-history-outage with private payload');
      return { results: m.results, status: m.status, loadMore: m.loadMore };
    });
    m.loadMore.mockReset();
    m.push.mockReset();
    m.navigate.mockReset();
    m.goBack.mockReset();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_CONVEX_URL;
    else process.env.NEXT_PUBLIC_CONVEX_URL = originalUrl;
  });

  it('keeps configured demo and disconnected boundaries outside protected hooks', () => {
    m.demo = true;
    render();
    expect(host.textContent).toMatch(/connected|appear/i);
    expect(m.user).not.toHaveBeenCalled();
    expect(m.auth).not.toHaveBeenCalled();
    expect(m.paginated).not.toHaveBeenCalled();

    m.demo = false;
    delete process.env.NEXT_PUBLIC_CONVEX_URL;
    render();
    expect(m.user).not.toHaveBeenCalled();
    expect(m.auth).not.toHaveBeenCalled();
    expect(m.paginated).not.toHaveBeenCalled();
  });

  it('handles auth loading and guest boundaries, then queries with the actual Clerk subject', () => {
    m.loaded = false;
    render();
    expect(host.textContent).toMatch(/connecting/i);
    expect(m.paginated).not.toHaveBeenCalled();

    m.loaded = true;
    m.authenticated = false;
    render();
    expect(host.textContent).toMatch(/sign in/i);
    expect(m.paginated).not.toHaveBeenCalled();

    m.authenticated = true;
    render();
    expect(m.paginated).toHaveBeenCalledWith(
      expect.anything(),
      { expectedClerkId: 'clerk-a' },
      { initialNumItems: 100 }
    );
  });

  it('loads 100 then 101+ items through the accessible paging control', () => {
    m.results = Array.from({ length: 100 }, (_, index) =>
      item({ _id: submissionId(`row-${index}`) })
    );
    m.status = 'CanLoadMore';
    render();
    expect(host.textContent).toContain('100 loaded contributions');
    expect(host.querySelectorAll('ul[aria-label="Your contributions"] > li')).toHaveLength(100);

    act(() => button('Load more')?.click());
    expect(m.loadMore).toHaveBeenCalledWith(100);

    m.results = [...m.results, item({ _id: submissionId('row-100') })];
    m.status = 'LoadingMore';
    render();
    expect(host.textContent).toContain('101 loaded contributions');
    expect(host.textContent).toMatch(/loading more activity/i);
    m.status = 'Exhausted';
    render();
    expect(host.textContent).toMatch(/all activity loaded/i);
  });

  it('filters loaded contributions by review status pills', () => {
    m.results = [
      item({ _id: submissionId('fix-row'), status: 'needs_fix', previewText: 'Fix me' }),
      item({ _id: submissionId('review-row'), status: 'in_validation', previewText: 'Pending' }),
      item({ _id: submissionId('ok-row'), status: 'validated', previewText: 'Accepted text' }),
    ];
    render();
    expect(host.querySelectorAll('ul[aria-label="Your contributions"] > li')).toHaveLength(3);
    act(() => button('Needs a fix (1)')?.click());
    expect(host.querySelectorAll('ul[aria-label="Your contributions"] > li')).toHaveLength(1);
    expect(host.textContent).toContain('Fix me');
    expect(host.textContent).not.toContain('Accepted text');
    act(() => button('Accepted (1)')?.click());
    expect(host.textContent).toContain('Accepted text');
    expect(host.textContent).not.toContain('Fix me');
    act(() => button('All (3)')?.click());
    expect(host.querySelectorAll('ul[aria-label="Your contributions"] > li')).toHaveLength(3);
  });

  it('keys private rows and paging by account across A-B-A transitions', () => {
    m.results = accountItems('clerk-a');
    render();
    expect(host.textContent).toContain('clerk-a private preview');
    expect(m.paginated.mock.calls.at(-1)?.[1]).toEqual({ expectedClerkId: 'clerk-a' });
    expect(m.paginationOwners.at(-1)).toBe('clerk-a');

    m.results = accountItems('clerk-b');
    setAccount('clerk-b');
    expect(host.textContent).toContain('clerk-b private preview');
    expect(host.textContent).not.toContain('clerk-a private preview');
    expect(m.paginated.mock.calls.at(-1)?.[1]).toEqual({ expectedClerkId: 'clerk-b' });
    expect(m.paginationOwners.at(-1)).toBe('clerk-b');

    m.results = accountItems('clerk-a');
    setAccount('clerk-a');
    expect(host.textContent).toContain('clerk-a private preview');
    expect(host.textContent).not.toContain('clerk-b private preview');
    expect(m.paginated.mock.calls.at(-1)?.[1]).toEqual({ expectedClerkId: 'clerk-a' });
    expect(m.paginationOwners.at(-1)).toBe('clerk-a');
  });

  it('recovers first-page and later-page errors locally without showing provider text', () => {
    m.failure = true;
    render();
    expect(host.textContent).toMatch(/retry activity/i);
    expect(host.textContent).not.toContain('synthetic-history-outage');
    expect(host.textContent).not.toContain('Outer query failure');

    m.failure = false;
    m.results = [item()];
    act(() => button('Retry activity')?.click());
    expect(host.textContent).toContain('1 loaded contribution');

    m.results = Array.from({ length: 100 }, (_, index) =>
      item({ _id: submissionId(`page-one-${index}`) })
    );
    m.status = 'CanLoadMore';
    render();
    m.loadMore.mockImplementationOnce(() => {
      m.failure = true;
      m.status = 'LoadingMore';
    });
    act(() => button('Load more')?.click());
    expect(m.loadMore).toHaveBeenCalledWith(100);
    render();
    expect(host.textContent).toMatch(/retry activity/i);
    expect(host.textContent).not.toContain('private payload');
    m.failure = false;
    m.status = 'Exhausted';
    act(() => button('Retry activity')?.click());
    expect(host.textContent).toContain('100 loaded contributions');
  });

  it('shows loading and empty states with truthful zero loaded rows', () => {
    m.status = 'LoadingFirstPage';
    render();
    expect(host.textContent).toMatch(/loading your activity/i);
    expect(host.textContent).toContain('0 loaded contributions');

    m.status = 'Exhausted';
    render();
    expect(host.textContent).toMatch(/no contributions yet/i);
    expect(host.textContent).toContain('0 loaded contributions');
  });

  it('uses opaque correction URLs and shows withdrawn status with a safe replacement link', () => {
    const preview = 'private preview text must not appear in the URL';
    m.results = [
      item({
        _id: submissionId('opaque-parent-id'),
        status: 'withdrawn',
        correctionSuccessorId: submissionId('opaque-successor-id'),
        previewText: preview,
      }),
    ];
    render();
    expect(host.textContent).toMatch(/withdrawn/i);
    expect(host.textContent).toMatch(/replaced/i);
    expect(host.textContent).toContain(`Preview: ${preview}`);

    act(() => button('View contribution details')?.click());
    expect(m.push).toHaveBeenLastCalledWith(
      '/dashboard/add-contribution?correctionSubmissionId=opaque-parent-id'
    );
    act(() => button('View replacement')?.click());
    expect(m.push).toHaveBeenLastCalledWith(
      '/dashboard/add-contribution?correctionSubmissionId=opaque-successor-id'
    );
    for (const [path] of m.push.mock.calls) {
      expect(path).not.toContain(preview);
      expect(path).not.toContain('private preview');
    }
  });

  it('uses the correction route for needs-fix rows and offers no fake totals', () => {
    m.results = [item({ _id: submissionId('opaque-needs-fix') })];
    render();
    expect(host.textContent).toMatch(/needs a fix/i);
    act(() => button('Correct this contribution')?.click());
    expect(m.push).toHaveBeenCalledWith(
      '/dashboard/add-contribution?correctionSubmissionId=opaque-needs-fix'
    );
    expect(host.textContent).not.toMatch(/\b(xp|streak|trust score|global acceptance)\b/i);
  });
});
