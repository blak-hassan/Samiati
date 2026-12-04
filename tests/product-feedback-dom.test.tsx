// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FeedbackBoard from '../src/components/settings/FeedbackBoard';
import {
  parseFeedbackFiltersFromSearchParams,
  serializeFeedbackFiltersToSearchParams,
  type FeedbackBoardData,
} from '../src/lib/productFeedback';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function board(overrides: Partial<FeedbackBoardData> = {}): FeedbackBoardData {
  return {
    demo: false,
    canPost: true,
    canManage: false,
    posts: [],
    post: null,
    comments: [],
    morePosts: false,
    moreComments: false,
    loadPosts: vi.fn(),
    loadComments: vi.fn(),
    create: vi.fn(async () => 'submitted-feedback'),
    reply: vi.fn(async () => {}),
    vote: vi.fn(async () => {}),
    follow: vi.fn(async () => {}),
    setStatus: vi.fn(async () => {}),
    pin: vi.fn(async () => {}),
    merge: vi.fn(async () => {}),
    hide: vi.fn(async () => {}),
    ...overrides,
  };
}

function render(data: FeedbackBoardData) {
  const onOpenPost = vi.fn();
  act(() =>
    root.render(
      <FeedbackBoard
        data={data}
        filters={{ sort: 'trending' }}
        onFiltersChange={vi.fn()}
        postId={null}
        onOpenPost={onOpenPost}
      />
    )
  );
  return onOpenPost;
}

const button = (label: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (element) => element.textContent?.trim() === label
  );
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

function fillDraft(title: string, body: string) {
  const titleInput = dialog()!.querySelector('input')!;
  const detailsInput = dialog()!.querySelector('textarea')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      titleInput,
      title
    );
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      detailsInput,
      body
    );
    detailsInput.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it.each([
  ['Submit a feature', 'feature', 'Submit feature request', false],
  ['Report a bug', 'bug', 'Submit bug report', false],
  ['Submit a feature', 'feature', 'Submit feature request', true],
  ['Report a bug', 'bug', 'Submit bug report', true],
] as const)(
  'opens %s with category %s and submits via %s (demo: %s)',
  async (label, kind, submitLabel, demo) => {
    const data = board({ demo });
    const onOpenPost = render(data);
    expect(button('Submit a feature')).toBeDefined();
    expect(button('Report a bug')).toBeDefined();
    expect(dialog()).toBeNull();
    await act(async () => button(label)!.click());
    expect(dialog()?.querySelector('[data-slot="dialog-title"]')?.textContent).toBe(label);
    expect(dialog()?.querySelector('select')?.value).toBe(kind);
    expect(button(submitLabel)?.disabled).toBe(true);
    expect(data.create).not.toHaveBeenCalled();

    fillDraft('  My feedback title  ', '  Details of my feedback  ');
    expect(button(submitLabel)?.disabled).toBe(false);
    await act(async () => button(submitLabel)!.click());
    expect(data.create).toHaveBeenCalledExactlyOnceWith({
      kind,
      title: 'My feedback title',
      body: 'Details of my feedback',
    });
    // Thank-you state: the dialog confirms success instead of closing silently.
    expect(dialog()?.textContent).toContain('Thanks — your post is live');
    expect(onOpenPost).not.toHaveBeenCalled();
    await act(async () => button('View your post')!.click());
    expect(onOpenPost).toHaveBeenCalledExactlyOnceWith('submitted-feedback');
    expect(dialog()).toBeNull();
  }
);

it('preserves a failed bug report so the member can retry without losing their draft', async () => {
  const create = vi
    .fn<FeedbackBoardData['create']>()
    .mockRejectedValueOnce(new Error('Network failure'))
    .mockResolvedValueOnce('submitted-bug');
  const onOpenPost = render(board({ create }));
  await act(async () => button('Report a bug')!.click());
  fillDraft('Keyboard covers Send', 'On a small screen I cannot reach the Send button.');
  await act(async () => button('Submit bug report')!.click());
  expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain('Please try again');
  expect(dialog()?.querySelector('input')?.value).toBe('Keyboard covers Send');
  expect(dialog()?.querySelector('textarea')?.value).toBe(
    'On a small screen I cannot reach the Send button.'
  );
  expect(dialog()?.querySelector('select')?.value).toBe('bug');
  expect(onOpenPost).not.toHaveBeenCalled();

  await act(async () => button('Submit bug report')!.click());
  expect(create).toHaveBeenCalledTimes(2);
  expect(dialog()?.textContent).toContain('Thanks — your post is live');
  expect(onOpenPost).not.toHaveBeenCalled();
  await act(async () => button('View your post')!.click());
  expect(onOpenPost).toHaveBeenCalledExactlyOnceWith('submitted-bug');
  expect(dialog()).toBeNull();
});

it('shows both submission choices to visitors with sign-in guidance and no anonymous write', async () => {
  const data = board({ canPost: false });
  render(data);
  for (const label of ['Submit a feature', 'Report a bug']) {
    expect(button(label)?.disabled).toBe(true);
    await act(async () => button(label)!.click());
  }
  expect(host.querySelector('a[href="/sign-in"]')?.textContent).toBe('Sign in');
  expect(dialog()).toBeNull();
  expect(data.create).not.toHaveBeenCalled();
});

it('shows live duplicate suggestions while typing a new post title', async () => {
  vi.useFakeTimers();
  try {
    const searchPosts = vi.fn(async () => [
      {
        id: 'existing-1',
        title: 'Offline Swahili audio',
        kind: 'feature' as const,
        status: 'planned' as const,
        votes: 14,
        commentCount: 3,
        voted: false,
      },
    ]);
    const data = board({ searchPosts });
    const onOpenPost = render(data);
    await act(async () => button('Submit a feature')!.click());
    fillDraft('Offline Swahili', 'Need offline audio');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(searchPosts).toHaveBeenCalledWith('Offline Swahili', 'feature');
    expect(dialog()?.textContent).toContain('Similar posts already exist');
    expect(dialog()?.textContent).toContain('Offline Swahili audio');

    const candidateButton = Array.from(dialog()!.querySelectorAll('button')).find((el) =>
      el.textContent?.includes('Offline Swahili audio')
    );
    await act(async () => candidateButton!.click());
    expect(onOpenPost).toHaveBeenCalledWith('existing-1');
  } finally {
    vi.useRealTimers();
  }
});

it('renders unified Roadmap timeline with stage filters, Feedback New/Improved/Fixed filter, and post detail safely', async () => {
  const samplePost = {
    id: 'post-1',
    title: 'Swahili voice input',
    body: 'Support **Swahili** dictation with `mic` button and [docs](https://samiati.ai).',
    kind: 'feature' as const,
    tag: 'languages' as const,
    updateType: 'new' as const,
    status: 'planned' as const,
    author: '@amina',
    team: false,
    createdAt: Date.UTC(2026, 9, 10),
    votes: 12,
    commentCount: 2,
    voted: true,
    following: true,
    canEdit: true,
  };

  const data = board({
    canManage: true,
    posts: [samplePost],
    post: samplePost,
    roadmap: [
      { status: 'gathering-interest', posts: [] },
      { status: 'investigating', posts: [] },
      { status: 'planned', posts: [samplePost] },
      { status: 'in-progress', posts: [] },
      { status: 'completed', posts: [] },
    ],
    changelog: [
      {
        id: 'rel-1',
        title: 'October Update',
        body: 'Shipped **faster** voice input.',
        stage: 'completed',
        version: 'v1.4',
        author: 'Samiati team',
        publishedAt: Date.UTC(2026, 9, 12),
        linkedPosts: [
          {
            id: 'post-1',
            title: 'Swahili voice input',
            kind: 'feature',
            status: 'planned',
            votes: 12,
          },
        ],
      },
    ],
    pinnedComments: [
      {
        id: 'c-pinned',
        postId: 'post-1',
        body: 'We are building this next month.',
        author: '@team',
        team: true,
        createdAt: Date.UTC(2026, 9, 11),
        votes: 5,
        voted: false,
        pinned: true,
        hidden: false,
      },
    ],
    comments: [
      {
        id: 'c-pinned',
        postId: 'post-1',
        body: 'We are building this next month.',
        author: '@team',
        team: true,
        createdAt: Date.UTC(2026, 9, 11),
        votes: 5,
        voted: false,
        pinned: true,
        hidden: false,
      },
      {
        id: 'c-reply',
        postId: 'post-1',
        parentId: 'c-pinned',
        body: 'Awesome news!',
        author: '@amina',
        team: false,
        createdAt: Date.UTC(2026, 9, 12),
        votes: 1,
        voted: false,
        pinned: false,
        hidden: false,
      },
    ],
    events: [
      {
        id: 'ev-1',
        postId: 'post-1',
        kind: 'status_changed',
        actor: '@team',
        team: true,
        fromValue: 'open',
        toValue: 'planned',
        note: 'Prioritized based on community votes.',
        createdAt: Date.UTC(2026, 9, 11),
      },
    ],
  });

  // Render Feedback board with Label (New/Improved/Fixed) filter
  act(() =>
    root.render(
      <FeedbackBoard
        data={data}
        filters={{ sort: 'trending' }}
        onFiltersChange={vi.fn()}
        postId={null}
        onOpenPost={vi.fn()}
        view="board"
      />
    )
  );
  expect(host.querySelector('button[aria-label="Filter by update label"]')).not.toBeNull();
  expect(host.textContent).toContain('New');

  // Render unified Roadmap timeline (combining roadmap posts + team updates)
  const onFiltersChange = vi.fn();
  act(() =>
    root.render(
      <FeedbackBoard
        data={data}
        filters={{ sort: 'trending' }}
        onFiltersChange={onFiltersChange}
        postId={null}
        onOpenPost={vi.fn()}
        view="roadmap"
      />
    )
  );
  expect(host.querySelector('[aria-label="Product roadmap board"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="Filter roadmap by stage"]')).not.toBeNull();
  expect(host.textContent).toContain('Gathering interest');
  expect(host.textContent).toContain('Completed');
  expect(host.textContent).toContain('Swahili voice input');
  expect(host.textContent).toContain('October Update');
  expect(host.textContent).toContain('v1.4');
  expect(host.textContent).toContain('Linked community feedback');
  expect(host.querySelector('[aria-label="Filter changelog by type"]')).toBeNull();

  // Clicking a stage filter pill triggers status filter update
  const plannedStageBtn = Array.from(
    host.querySelector('[aria-label="Filter roadmap by stage"]')!.querySelectorAll('button')
  ).find((el) => el.textContent?.includes('Planned'));
  await act(async () => plannedStageBtn!.click());
  expect(onFiltersChange).toHaveBeenCalledWith({ sort: 'trending', status: 'planned' });

  // Render Post Detail view with voter stack and comment sorting
  const dataWithVoters = {
    ...data,
    voters: {
      voters: [
        { name: '@amina', team: false },
        { name: '@juma', team: true },
      ],
      totalVotes: 12,
    },
    comments: [
      ...data.comments!,
      {
        id: 'c-top',
        postId: 'post-1',
        body: 'Most upvoted comment!',
        author: '@juma',
        team: true,
        createdAt: Date.UTC(2026, 9, 13),
        votes: 25,
        voted: false,
        pinned: false,
        hidden: false,
      },
    ],
  };
  act(() =>
    root.render(
      <FeedbackBoard
        data={dataWithVoters}
        filters={{ sort: 'trending' }}
        onFiltersChange={vi.fn()}
        postId="post-1"
        onOpenPost={vi.fn()}
      />
    )
  );
  expect(host.textContent).toContain('Official response');
  expect(host.textContent).toContain('We are building this next month.');
  expect(host.textContent).toContain('Prioritized based on community votes.');
  expect(host.textContent).toContain('Internal team note');
  expect(host.textContent).toContain('Upvoted by @amina, @juma and 10 others');
  expect(host.querySelector('[aria-label="Sort comments"]')).not.toBeNull();
  expect(host.querySelector('strong')?.textContent).toBe('Swahili');
  expect(host.querySelector('a[href="https://samiati.ai"]')?.textContent).toBe('docs');

  // Switch comment sort to Top and confirm highest-voted comment moves first
  const topBtn = Array.from(
    host.querySelector('[aria-label="Sort comments"]')!.querySelectorAll('button')
  ).find((el) => el.textContent === 'Top');
  await act(async () => topBtn!.click());
  const commentBodies = Array.from(host.querySelectorAll('[id^="comment-"]')).map(
    (el) => el.textContent
  );
  expect(commentBodies[0]).toContain('Most upvoted comment!');
});

it('supports search-to-submit handoff, keyboard shortcuts, team-only labels, and URL filter serialization', async () => {
  // URL filter roundtrip & invalid param sanitization
  const parsed = parseFeedbackFiltersFromSearchParams(
    new URLSearchParams(
      'sort=top&kind=bug&status=planned&label=fixed&topic=mobile&q=audio&following=1'
    )
  );
  expect(parsed).toEqual({
    sort: 'top',
    kind: 'bug',
    status: 'planned',
    updateType: 'fixed',
    tag: 'mobile',
    search: 'audio',
    following: true,
  });
  expect(serializeFeedbackFiltersToSearchParams(parsed)).toBe(
    'sort=top&kind=bug&status=planned&label=fixed&topic=mobile&q=audio&following=1'
  );
  expect(
    parseFeedbackFiltersFromSearchParams(new URLSearchParams('sort=bogus&kind=evil&label=nope'))
  ).toEqual({ sort: 'trending' });

  // Non-admin member cannot see the team-only Label select inside submit modal
  const memberData = board({ canManage: false });
  render(memberData);
  await act(async () => button('Submit a feature')!.click());
  expect(dialog()?.textContent).not.toContain('Label (team)');
  await act(async () => button('Cancel')!.click());

  // Empty search shows one-click Submit CTA prefilled with the search query
  act(() =>
    root.render(
      <FeedbackBoard
        data={memberData}
        filters={{ sort: 'trending', search: 'Offline Luo dictionary' }}
        onFiltersChange={vi.fn()}
        postId={null}
        onOpenPost={vi.fn()}
      />
    )
  );
  const submitSearchBtn = Array.from(host.querySelectorAll('button')).find((el) =>
    el.textContent?.includes('Offline Luo dictionary')
  );
  expect(submitSearchBtn).toBeDefined();
  await act(async () => submitSearchBtn!.click());
  expect(dialog()?.querySelector('input')?.value).toBe('Offline Luo dictionary');
  await act(async () => button('Cancel')!.click());

  // Keyboard shortcuts: `/` focuses search input and `c` opens submit dialog
  const searchInput = host.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
  });
  expect(document.activeElement).toBe(searchInput);
  searchInput.blur();
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));
  });
  expect(dialog()?.querySelector('[data-slot="dialog-title"]')?.textContent).toBe(
    'Submit a feature'
  );
});

it('includes the chosen tone in the draft and offers a GitHub escalation from the thank-you state', async () => {
  const data = board();
  render(data);
  await act(async () => button('Submit a feature')!.click());

  const toneSelect = Array.from(dialog()!.querySelectorAll('label'))
    .find((label) => label.textContent?.trim().startsWith('Tone (optional)'))
    ?.querySelector('select');
  expect(toneSelect).toBeDefined();
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    setter.call(toneSelect, 'urgent');
    toneSelect!.dispatchEvent(new Event('change', { bubbles: true }));
  });

  fillDraft('Offline dictionary', 'Ship an offline dictionary for low-connectivity areas.');
  await act(async () => button('Submit feature request')!.click());
  expect(data.create).toHaveBeenCalledExactlyOnceWith({
    kind: 'feature',
    title: 'Offline dictionary',
    body: 'Ship an offline dictionary for low-connectivity areas.',
    tone: 'urgent',
  });

  const escalation = dialog()!.querySelector<HTMLAnchorElement>(
    'a[href*="github.com/blak-hassan/Samiati/issues/new"]'
  );
  expect(escalation).not.toBeNull();
  expect(decodeURIComponent(escalation!.href)).toContain('[Feature] Offline dictionary');
  expect(escalation!.target).toBe('_blank');
});

it('shows a post tone and escalates an open post detail to a prefilled GitHub issue', async () => {
  const post = {
    id: 'post-9',
    title: 'Keyboard covers Send',
    body: 'On small screens the keyboard hides the Send button.',
    kind: 'bug' as const,
    tone: 'urgent' as const,
    status: 'open' as const,
    author: '@amina',
    team: false,
    createdAt: Date.UTC(2026, 9, 10),
    votes: 3,
    commentCount: 0,
    voted: false,
    following: false,
  };
  const data = board({ posts: [post], post });
  act(() =>
    root.render(
      <FeedbackBoard
        data={data}
        filters={{ sort: 'trending' }}
        onFiltersChange={vi.fn()}
        postId="post-9"
        onOpenPost={vi.fn()}
      />
    )
  );
  expect(host.textContent).toContain('Urgent — blocking my work');
  const link = host.querySelector<HTMLAnchorElement>('a[href*="issues/new"]');
  expect(link).not.toBeNull();
  expect(decodeURIComponent(link!.href)).toContain('[Bug] Keyboard covers Send');
  expect(decodeURIComponent(link!.href)).toContain('On small screens the keyboard hides');
  expect(link!.target).toBe('_blank');
});
