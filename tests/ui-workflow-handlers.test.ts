import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as changa from '../src/lib/changa';
import * as changaReview from '../src/lib/changaReview';
import * as history from '../src/components/chat/history';
import { Screen } from '../src/types';

// Offline handler checks execute the real component bodies and callbacks.
// Hooks and service transport are simulated; this is not a browser/React DOM test.
type Node = { type: unknown; props: Record<string, unknown> };
type Component = (props: Record<string, unknown>) => Node;
function load(relative: string, imports: Record<string, unknown>) {
  const path = fileURLToPath(new URL(`../${relative}`, import.meta.url));
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} as Record<string, unknown> };
  const require = createRequire(path);
  new Function('require', 'module', 'exports', code)(
    (id: string) => (Object.hasOwn(imports, id) ? imports[id] : require(id)),
    mod,
    mod.exports
  );
  return mod.exports.default as Component;
}
function hooks() {
  const state: unknown[] = [];
  let cursor = 0;
  let changed = false;
  const effects: Array<() => void> = [];
  return {
    effects,
    react: {
      useState(initial: unknown) {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
        return [
          state[slot],
          (value: unknown) => {
            const next = typeof value === 'function' ? value(state[slot]) : value;
            if (!Object.is(next, state[slot])) changed = true;
            state[slot] = next;
          },
        ];
      },
      useRef(initial: unknown) {
        const slot = cursor++;
        return (state[slot] ??= { current: initial });
      },
      useCallback(fn: unknown) {
        cursor++;
        return fn;
      },
      useMemo<T>(factory: () => T) {
        cursor++;
        return factory();
      },
      useEffect(fn: () => void) {
        cursor++;
        effects.push(fn);
      },
    },
    render(component: Component, props: Record<string, unknown> = {}): Node {
      let tree: Node;
      let attempts = 0;
      do {
        cursor = 0;
        changed = false;
        effects.length = 0;
        tree = component(props);
        if (++attempts > 20) throw new Error('Component did not settle');
      } while (changed);
      return tree;
    },
  };
}
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== 'object' || !('props' in value)) return [];
  const node = value as Node;
  return [node, ...nodes(node.props.children)];
}
function text(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).join('');
  if (typeof value === 'string') return value;
  return value && typeof value === 'object' && 'props' in value
    ? text((value as Node).props.children)
    : '';
}
function find(tree: Node, predicate: (node: Node) => boolean): Node {
  const match = nodes(tree).find(predicate);
  if (!match) throw new Error('Expected control was not rendered');
  return match;
}
function button(tree: Node, label: string) {
  return find(
    tree,
    (node) => typeof node.props.onClick === 'function' && text(node).trim() === label
  );
}
function click(node: Node) {
  return (node.props.onClick as () => unknown)();
}
const icons = new Proxy({}, { get: (_target, name) => String(name) });
let handoffStorage = new Map<string, string>();
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function reviewer() {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.test');
  const h = hooks();
  const state = {
    queue: [
      {
        _id: 'A',
        voteCount: 0,
        languageCode: 'sw',
        submissionType: 'phrase_translation',
        revision: 1,
        reviewRound: 0,
      },
      {
        _id: 'B',
        voteCount: 0,
        languageCode: 'sw',
        submissionType: 'phrase_translation',
        revision: 1,
        reviewRound: 0,
      },
    ],
    selected: '',
    comment: '',
    verdict: 'accept',
    formTarget: '',
  };
  const vote = vi.fn<(args: Record<string, unknown>) => Promise<void>>().mockResolvedValue();
  const wrapper = load('src/components/changa/ValidationRunner.tsx', {
    react: {
      ...h.react,
      Component: class {
        props: unknown;
        constructor(props: unknown) {
          this.props = props;
        }
      },
    },
    'lucide-react': icons,
    'next/link': { default: 'a' },
    '@clerk/nextjs': { useUser: () => ({ user: { id: 'clerk-a' } }) },
    '../../lib/changa': changa,
    '../../lib/changaReview': changaReview,
    '../../lib/appMode': { isDemoMode: false },
    '../../lib/productLanguages': { getProductLanguage: () => undefined },
    './ChangaSectionNav': { ChangaSectionNav: () => null },
    './ReviewLanguageMenu': { ReviewLanguageMenu: () => null },
    './PrivateRecordingPlayback': { PrivateRecordingPlayback: () => null },
    '../../hooks/useChangaReview': {
      reviewItemKey: (item: { _id: string; revision: number; reviewRound: number; requiresModerator?: boolean }) =>
        `${item._id}|${item.revision}|${item.reviewRound}|${item.requiresModerator ? 'moderation' : 'peer'}`,
      useChangaReview() {
        if (!state.queue.some((item) => item._id === state.selected))
          state.selected = state.queue[0]?._id ?? '';
        if (!state.selected) state.selected = state.queue[0]?._id ?? '';
        if (state.formTarget !== state.selected) {
          state.formTarget = state.selected;
          state.comment = '';
          state.verdict = 'accept';
        }
        const item = state.queue.find((row) => row._id === state.selected);
        return {
          isLoaded: true,
          authLoading: false,
          isAuthenticated: true,
          actor: 'clerk-a',
          access: { status: 'ready', languages: ['sw'], canWrite: true },
          languages: ['sw'],
          language: 'sw',
          chooseLanguage: vi.fn(),
          role: 'community_reviewer',
          viewerRole: 'peer',
          qualified: true,
          canWrite: true,
          mode: 'review',
          queue: state.queue,
          selected: item,
          bundle: item
            ? {
                ...item,
                sourceText: `Prompt ${item._id}`,
                targetText: 'Answer',
                contextNote: undefined,
                assets: [],
                votes: [],
                canResolve: false,
              }
            : null,
          pending: false,
          uncertain: false,
          error: null,
          notice: null,
          comment: state.comment,
          setComment(value: string) {
            state.comment = value;
          },
          reason: '',
          setReason: vi.fn(),
          vote: state.verdict,
          setVote(value: string) {
            state.verdict = value;
          },
          submitVote: async (verdict: string) => {
            await vote({
              submissionId: state.selected,
              vote: verdict,
              comment: state.comment || undefined,
            });
          },
          escalate: vi.fn(),
          resolve: vi.fn(),
          retry: vi.fn(),
          reload: vi.fn(),
        };
      },
    },
    ...Object.fromEntries(
      ['button', 'card', 'label', 'textarea'].map((name) => [
        `../ui/${name}`,
        { [name[0].toUpperCase() + name.slice(1)]: name },
      ])
    ),
  });
  const entry = wrapper({ goBack: vi.fn() });
  const render = () => {
    let tree = h.render(entry.type as Component, entry.props);
    let depth = 0;
    while (tree && typeof tree.type === 'function' && depth++ < 8) {
      if (tree.type.prototype?.render) {
        const instance = new (
          tree.type as new (props: Record<string, unknown>) => { render: () => Node }
        )(tree.props);
        tree = instance.render();
      } else tree = h.render(tree.type as Component, tree.props);
    }
    return tree;
  };
  return { state, vote, render };
}

describe('review item interaction identity', () => {
  it.each(['reorder', 'arrival'] as const)(
    'keeps entered details on A after a %s',
    async (kind) => {
      const r = reviewer();
      let tree = r.render();
      click(button(tree, 'Wrong language'));
      tree = r.render();
      (find(tree, (node) => node.type === 'textarea').props.onChange as (e: unknown) => void)({
        target: { value: 'Note for A' },
      });
      r.state.queue =
        kind === 'reorder'
          ? [r.state.queue[1], r.state.queue[0]]
          : [
              {
                _id: 'C',
                voteCount: 0,
                languageCode: 'sw',
                submissionType: 'phrase_translation',
                revision: 1,
                reviewRound: 0,
              },
              ...r.state.queue,
            ];
      tree = r.render();
      expect(r.state.selected).toBe('A');
      await click(button(tree, 'Submit review'));
      expect(r.vote).toHaveBeenCalledWith(
        expect.objectContaining({
          submissionId: 'A',
          comment: 'Note for A',
          vote: 'wrong_language',
        })
      );
    }
  );

  it('clears old reasons and notes when A is no longer eligible', async () => {
    const r = reviewer();
    let tree = r.render();
    click(button(tree, 'Wrong language'));
    tree = r.render();
    (find(tree, (node) => node.type === 'textarea').props.onChange as (e: unknown) => void)({
      target: { value: 'For A only' },
    });
    r.state.queue = [r.state.queue[1]];
    tree = r.render();
    expect(r.state.selected).toBe('B');
    expect(find(tree, (node) => node.type === 'textarea').props.value).toBe('');
    await click(button(tree, 'Submit review'));
    expect(r.vote).toHaveBeenCalledWith(
      expect.objectContaining({ submissionId: 'B', comment: undefined })
    );
  });

  it('does not let a late A response erase B inputs', async () => {
    const r = reviewer();
    let resolve!: () => void;
    r.vote.mockImplementationOnce(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        })
    );
    let tree = r.render();
    click(button(tree, 'Accept'));
    tree = r.render();
    const pending = click(button(tree, 'Submit review'));
    r.state.queue = [r.state.queue[1]];
    tree = r.render();
    (find(tree, (node) => node.type === 'textarea').props.onChange as (e: unknown) => void)({
      target: { value: 'New note for B' },
    });
    resolve();
    await pending;
    tree = r.render();
    expect(r.state.selected).toBe('B');
    expect(find(tree, (node) => node.type === 'textarea').props.value).toBe('New note for B');
  });
});

function chat(props: Record<string, unknown>) {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', '');
  handoffStorage = new Map();
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (key: string) => handoffStorage.get(key) ?? null,
      setItem: (key: string, value: string) => handoffStorage.set(key, value),
      removeItem: (key: string) => handoffStorage.delete(key),
    },
  });
  const h = hooks();
  const navigate = vi.fn();
  const imports: Record<string, unknown> = {
    react: h.react,
    'lucide-react': icons,
    'next/link': { __esModule: true, default: 'Link' },
    '@/components/SamiatiLogo': { __esModule: true, default: 'SamiatiLogo' },
    'convex/react': {
      useAction: () => {
        throw new Error('Offline test forbids services');
      },
    },
    '../../../convex/_generated/api': { api: {} },
    '@/types': { Screen },
    '@/components/chat/LanguageSelector': {
      LANGUAGES: [{ code: 'sw', name: 'Kiswahili' }],
      LanguageSelector: 'LanguageSelector',
    },
    '@/services/sunflowerService': {},
    '@/components/ui/button': { Button: 'Button' },
    '@/components/shared/AppSidebar': { AppSidebar: 'AppSidebar' },
    '@/lib/productLanguages': { getProductLanguage: () => ({ voice: 'unavailable' }) },
    '@/hooks/useSettings': {
      useSettings: () => ({ settings: { preferredLanguage: 'sw' }, updateSetting: vi.fn() }),
    },
    '@/lib/settings': { formatMessageTime: () => '' },
    '@/components/chat/history': history,
    '@/lib/utils': { cn: () => '' },
  };
  for (const [path, name] of [
    ['search/SearchHero', 'SearchHero'],
    ['search/SuggestionSentences', 'Suggestions'],
    ['search/SearchPhaseIndicator', 'Phase'],
    ['search/SearchResults', 'Results'],
    ['feedback/FeedbackBar', 'Feedback'],
  ])
    imports[`@/components/${path}`] = { __esModule: true, default: name };
  const wrapper = load('src/components/screens/HomeSearchScreen.tsx', imports);
  const entry = wrapper({ ...props, navigate });
  return { navigate, hooks: h, render: () => h.render(entry.type as Component, entry.props) };
}

describe('guest sign-in intent', () => {
  it.each(['header', 'sidebar', 'send'] as const)(
    'preserves the edited question through %s',
    async (action) => {
      const c = chat({ initialQuery: 'Original Discover question' });
      let tree = c.render();
      let hero = find(tree, (node) => node.type === 'SearchHero');
      (hero.props.onValueChange as (value: string) => void)('Edited & private question?');
      tree = c.render();
      if (action === 'header') click(button(tree, 'Sign in'));
      else if (action === 'sidebar')
        (
          find(tree, (node) => node.type === 'AppSidebar').props.onNavigate as (
            screen: Screen
          ) => void
        )(Screen.SIGN_IN);
      else {
        hero = find(tree, (node) => node.type === 'SearchHero');
        await (hero.props.onSubmit as (value: string) => Promise<void>)(
          'Edited & private question?'
        );
      }
      const [screen, params] = c.navigate.mock.lastCall!;
      expect(screen).toBe(Screen.SIGN_IN);
      const destination = new URL(params.redirect_url, 'https://example.test');
      expect(destination.pathname).toBe('/dashboard');
      expect(destination.searchParams.get('handoff_id')).toMatch(/^[0-9a-f-]{36}$/i);
      expect(destination.search).not.toContain('Edited');
      expect(handoffStorage.get('samiati:guest-chat-handoff')).toContain(
        'Edited & private question?'
      );
    }
  );

  it('keeps an authenticated URL draft without executing a send effect', () => {
    const c = chat({ user: { isGuest: false }, initialDraft: 'Restored question' });
    const tree = c.render();
    expect(find(tree, (node) => node.type === 'SearchHero').props.value).toBe('Restored question');
    expect(c.hooks.effects.some((effect) => effect.toString().includes('initialQueryRef'))).toBe(
      false
    );
    expect(find(c.render(), (node) => node.type === 'SearchHero').props.value).toBe(
      'Restored question'
    );
    expect(c.navigate).not.toHaveBeenCalled();
  });
});
