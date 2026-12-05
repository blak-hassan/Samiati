// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import ts from 'typescript';
import { Screen } from '../src/types';
import type { Conversation, Message } from '../src/types';
import type { GenerationProjection } from '../src/lib/generationClient';
import * as history from '../src/components/chat/history';
import SuggestionSentences from '../src/components/search/SuggestionSentences';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const mocks = vi.hoisted(() => ({
  search: vi.fn(),
  images: vi.fn(),
  preferences: {
    webSearch: true,
    visualAnswers: false,
    homepageSuggestions: true,
    dataSaver: false,
  },
  navigate: vi.fn(),
  action: vi.fn(),
}));

vi.mock('next/dynamic', () => ({
  default: (load: () => Promise<{ default: React.ComponentType }>) => {
    const Component = (props: Record<string, unknown>) => {
      const [Loaded, setLoaded] = React.useState<React.ComponentType | null>(null);
      React.useEffect(() => {
        let live = true;
        void load().then((module) => live && setLoaded(() => module.default));
        return () => {
          live = false;
        };
      }, []);
      return Loaded ? React.createElement(Loaded, props) : null;
    };
    return Component;
  },
}));
vi.mock('convex/react', () => ({ useAction: () => mocks.action }));
vi.mock('../src/components/chat/LanguageSelector', () => ({
  LANGUAGES: [
    { code: 'sw', name: 'Swahili' },
    { code: 'en', name: 'English' },
  ],
}));
vi.mock('../src/components/SamiatiLogo', () => ({ default: () => null }));
vi.mock('../src/components/shared/AppSidebar', () => ({ AppSidebar: () => null }));
vi.mock('../src/components/search/SearchPhaseIndicator', () => ({
  default: () => React.createElement('div', null, 'Searching'),
}));
vi.mock('../src/components/search/SearchResults', () => ({
  default: (props: { answer?: string; error?: string }) =>
    React.createElement('div', { 'data-testid': 'answer' }, props.error ?? props.answer),
}));
vi.mock('../src/components/feedback/FeedbackBar', () => ({ default: () => null }));
vi.mock('../src/components/ui/button', () => ({
  Button: (props: React.ButtonHTMLAttributes<HTMLButtonElement>) =>
    React.createElement('button', props, props.children),
}));
vi.mock('../src/lib/productLanguages', () => ({
  getProductLanguage: () => ({ voice: 'unavailable' }),
}));
vi.mock('../src/hooks/useSettings', () => ({
  useSettings: () => ({
    settings: {
      preferredLanguage: 'sw',
      reduceMotion: true,
      timeFormat: '12h',
      ...mocks.preferences,
    },
    updateSetting: vi.fn(),
  }),
}));
vi.mock('../src/lib/settings', () => ({ formatMessageTime: () => '' }));
vi.mock('../src/lib/utils', () => ({
  cn: (...items: unknown[]) => items.filter(Boolean).join(' '),
}));
vi.mock('../src/components/search/SearchHero', () => ({
  default: (props: {
    value: string;
    onValueChange: (value: string) => void;
    onSubmit: (value: string) => void;
    onLanguageSelect?: (language: { code: string; nllbCode: string; name: string }) => void;
    compact?: boolean;
  }) =>
    React.createElement(
      'div',
      null,
      React.createElement('input', {
        'aria-label': props.compact ? 'Chat question' : 'Welcome question',
        value: props.value,
        onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
          props.onValueChange(event.currentTarget.value),
      }),
      React.createElement('button', { onClick: () => props.onSubmit(props.value) }, 'Ask'),
      React.createElement(
        'button',
        {
          'data-testid': 'choose-english',
          onClick: () =>
            props.onLanguageSelect?.({ code: 'en', nllbCode: 'eng_Latn', name: 'English' }),
        },
        'Choose English'
      ),
      React.createElement(
        'button',
        {
          'data-testid': 'submit-lifecycle-question',
          onClick: () => props.onSubmit('lifecycle question'),
        },
        'Ask lifecycle question'
      )
    ),
}));
vi.mock('../src/services/sunflowerService', () => ({
  fetchWikipediaLinks: mocks.search,
  fetchCommonsImages: mocks.images,
  getWikiLangCode: (code: string) => code,
}));

type HomeComponent = (props: Record<string, unknown>) => React.ReactElement;

function loadHomeScreen(): HomeComponent {
  const source = resolve(process.cwd(), 'src/components/screens/HomeSearchScreen.tsx');
  const code = ts.transpileModule(readFileSync(source, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  let dynamicIndex = 0;
  const searchResults = (props: { answer?: string; error?: string }) =>
    React.createElement('div', { 'data-testid': 'answer' }, props.error ?? props.answer);
  const imports: Record<string, unknown> = {
    react: React,
    'next/dynamic': {
      __esModule: true,
      default: () => {
        const index = dynamicIndex++;
        return (props: Record<string, unknown>) =>
          index === 0 ? React.createElement(searchResults, props) : null;
      },
    },
    'convex/react': { useAction: () => mocks.action },
    'lucide-react': new Proxy(
      {},
      { get: (_target, name) => () => React.createElement('span', null, String(name)) }
    ),
    '../../../convex/_generated/api': {
      api: {
        sunflower: { search: 'search' },
        asr: { transcribeAudio: 'asr' },
        tts: { synthesizeSpeech: 'tts' },
      },
    },
    '@/types': { Screen },
    '@/components/chat/LanguageSelector': {
      LANGUAGES: [
        { code: 'sw', name: 'Swahili' },
        { code: 'en', name: 'English' },
      ],
    },
    '@/components/SamiatiLogo': { __esModule: true, default: () => null },
    '@/components/search/SearchHero': {
      __esModule: true,
      default: (props: {
        value: string;
        onValueChange: (value: string) => void;
        onSubmit: (value: string) => void;
        onLanguageSelect?: (language: { code: string; nllbCode: string; name: string }) => void;
        compact?: boolean;
        onVoiceInput?: () => void;
        voiceDisabledReason?: string;
      }) =>
        React.createElement(
          'div',
          null,
          React.createElement('input', {
            'aria-label': props.compact ? 'Chat question' : 'Welcome question',
            value: props.value,
            onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
              props.onValueChange(event.currentTarget.value),
          }),
          React.createElement('button', { onClick: () => props.onSubmit(props.value) }, 'Ask'),
          React.createElement(
            'button',
            { onClick: props.onVoiceInput, disabled: Boolean(props.voiceDisabledReason) },
            'Dictate'
          ),
          React.createElement(
            'button',
            {
              'data-testid': 'choose-english',
              onClick: () =>
                props.onLanguageSelect?.({ code: 'en', nllbCode: 'eng_Latn', name: 'English' }),
            },
            'Choose English'
          ),
          React.createElement(
            'button',
            {
              'data-testid': 'submit-lifecycle-question',
              onClick: () => props.onSubmit('lifecycle question'),
            },
            'Ask lifecycle question'
          )
        ),
    },
    '@/components/search/SearchPhaseIndicator': {
      __esModule: true,
      default: () => React.createElement('div', null, 'Searching'),
    },
    '@/components/search/SuggestionSentences': { __esModule: true, default: SuggestionSentences },
    '@/services/sunflowerService': {
      fetchWikipediaLinks: mocks.search,
      fetchCommonsImages: mocks.images,
      getWikiLangCode: (code: string) => code,
    },
    '@/components/ui/button': {
      Button: (props: React.ButtonHTMLAttributes<HTMLButtonElement>) =>
        React.createElement('button', props, props.children),
    },
    '@/components/shared/AppSidebar': { AppSidebar: () => null },
    '@/lib/productLanguages': { getProductLanguage: () => ({ voice: 'unavailable' }) },
    '@/hooks/useSettings': {
      useSettings: () => ({
        settings: {
          preferredLanguage: 'sw',
          reduceMotion: true,
          timeFormat: '12h',
          ...mocks.preferences,
        },
        updateSetting: vi.fn(),
      }),
    },
    '@/lib/settings': { formatMessageTime: () => '' },
    '@/components/chat/history': history,
    '@/lib/utils': { cn: (...items: unknown[]) => items.filter(Boolean).join(' ') },
    '@/components/feedback/FeedbackBar': { __esModule: true, default: () => null },
  };
  const mod = { exports: {} as Record<string, unknown> };
  const require = createRequire(source);
  new Function('require', 'module', 'exports', code)(
    (id: string) => (Object.hasOwn(imports, id) ? imports[id] : require(id)),
    mod,
    mod.exports
  );
  return mod.exports.default as HomeComponent;
}

let root: Root;
let container: HTMLDivElement;
let HomeSearchScreen: HomeComponent;

function message(id: string, text: string): Message {
  return { id, sender: 'user', text, timestamp: new Date(1_700_000_000_000) };
}

function conversation(id: string, text: string): Conversation {
  return {
    id,
    title: id,
    date: 'today',
    messageCount: 1,
    isPinned: false,
    messages: [message(`${id}-message`, text)],
    lastActive: 1,
  };
}

function managed(request: GenerationProjection | null = null, send = vi.fn()) {
  return {
    ready: true,
    canSubmit: true,
    capabilitiesReady: true,
    languages: [
      { code: 'sw', nllbCode: 'swh_Latn', name: 'Swahili' },
      { code: 'en', nllbCode: 'eng_Latn', name: 'English' },
    ],
    request,
    busy: request?.status === 'queued' || request?.status === 'running',
    send,
    recover: vi.fn().mockResolvedValue(request),
  };
}

async function render(props: React.ComponentProps<typeof HomeSearchScreen>) {
  await act(async () => root.render(React.createElement(HomeSearchScreen, props)));
}

async function setInput(label: string, value: string) {
  const input = container.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CONVEX_URL', 'https://example.convex.cloud');
  HTMLElement.prototype.scrollTo = vi.fn();
  vi.clearAllMocks();
  Object.assign(mocks.preferences, {
    webSearch: true,
    visualAnswers: false,
    homepageSuggestions: true,
    dataSaver: false,
  });
  mocks.search.mockResolvedValue([]);
  mocks.images.mockResolvedValue([]);
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('crypto', { randomUUID: () => 'b12a1f07-1f8a-4da0-a001-000000000001' });
  mocks.action.mockResolvedValue({ answer: 'response', sources: [], followUps: [] });
  HomeSearchScreen = loadHomeScreen();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('HomeSearchScreen state ownership', () => {
  it('sends the short story question with its separate document and explicit language only on submit', async () => {
    const send = vi.fn().mockResolvedValue(null);
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'Why does this story matter?',
      initialDocument: 'Publisher excerpt. Original reporting: https://example.org/story',
      initialLanguageCode: 'en',
      managedGeneration: managed(null, send),
    });
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Why does this story matter?'
    );
    expect(send).not.toHaveBeenCalled();
    await act(async () =>
      Array.from(container.querySelectorAll('button'))
        .find((button) => button.textContent === 'Ask')!
        .click()
    );
    expect(send).toHaveBeenCalledExactlyOnceWith({
      query: 'Why does this story matter?',
      document: 'Publisher excerpt. Original reporting: https://example.org/story',
      languageCode: 'en',
    });
  });
  it('uses the selected language for prompt drafts without starting a generation', async () => {
    const send = vi.fn();
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      managedGeneration: managed(null, send),
    });
    const choosePrompt = () =>
      container
        .querySelector<HTMLButtonElement>(
          'section[aria-label="Ideas for your first question"] button'
        )
        ?.click();
    await act(async () => choosePrompt());
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Nieleze jinsi nishati ya jua inavyofanya kazi kwa maneno rahisi.'
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-testid="choose-english"]')?.click()
    );
    await act(async () => choosePrompt());
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Explain how solar energy works in simple terms.'
    );
    expect(send).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('prefills a homepage suggestion and hides suggestions when switched off', async () => {
    const props = { navigate: mocks.navigate, user: { isGuest: true } };
    await render(props);
    await act(async () =>
      container
        .querySelector<HTMLElement>('section[aria-label="Ideas for your first question"] button')
        ?.click()
    );
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Explain how solar energy works in simple terms.'
    );
    expect(mocks.navigate).not.toHaveBeenCalled();

    mocks.preferences.homepageSuggestions = false;
    await render(props);
    expect(
      container.querySelector('section[aria-label="Ideas for your first question"]')
    ).toBeNull();
  });

  it.each([false, true])(
    'does not look up web results with Web search off, data saver %s',
    async (dataSaver) => {
      Object.assign(mocks.preferences, { webSearch: false, visualAnswers: true, dataSaver });
      const send = vi.fn().mockResolvedValue(null);
      await render({
        navigate: mocks.navigate,
        user: { name: 'Ari', isGuest: false },
        managedGeneration: managed(null, send),
      });
      await act(async () =>
        container.querySelector<HTMLElement>('[data-testid="submit-lifecycle-question"]')?.click()
      );
      expect(send).toHaveBeenCalledExactlyOnceWith({
        query: 'lifecycle question',
        languageCode: 'sw',
      });
      expect(mocks.search).not.toHaveBeenCalled();
      expect(mocks.images).toHaveBeenCalledTimes(dataSaver ? 0 : 1);
    }
  );

  it('keeps a completed turn when the next request arrives before history catches up', async () => {
    mocks.search.mockResolvedValue(null);
    const first: GenerationProjection = {
      requestId: 'first',
      conversationId: 'thread-a',
      status: 'succeeded',
      createdAt: 1,
      languageCode: 'sw',
      userMessage: {
        id: 'u_first',
        text: 'First question',
        timestamp: 1,
        sender: 'user',
        targetLanguage: 'sw',
      },
      assistantMessage: {
        id: 'a_first',
        text: 'First durable answer',
        timestamp: 2,
        sender: 'ai',
        targetLanguage: 'sw',
      },
    };
    const next: GenerationProjection = {
      requestId: 'next',
      conversationId: 'thread-a',
      status: 'queued',
      createdAt: 3,
      languageCode: 'sw',
      userMessage: {
        id: 'u_next',
        text: 'lifecycle question',
        timestamp: 3,
        sender: 'user',
        targetLanguage: 'sw',
      },
    };
    const send = vi.fn().mockResolvedValue(next);
    const props = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      editorViewToken: 1,
      managedGeneration: managed(first, send),
    };
    await render(props);
    await act(async () => {
      (
        container.querySelector('[data-testid="submit-lifecycle-question"]') as HTMLButtonElement
      ).click();
      await Promise.resolve();
    });
    await render({
      ...props,
      managedGeneration: managed(next, send),
      activeConversation: {
        ...conversation('thread-a', 'obsolete partial snapshot'),
        messages: [],
        messageCount: 2,
      },
    });
    expect(container.textContent).toContain('First question');
    expect(container.textContent).toContain('First durable answer');
    expect(container.textContent).toContain('lifecycle question');
  });
  it('preserves an edited draft when its initial URL draft is removed during save adoption', async () => {
    const props = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'Initial URL draft',
    };
    await render(props);
    await setInput('Welcome question', 'Typed after answering');
    await render({ ...props, initialDraft: undefined });
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Typed after answering'
    );
  });
  it('adopts a changed same-view handoff draft without overwriting user edits', async () => {
    const props = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'First handoff draft',
    };
    await render(props);
    await render({ ...props, initialDraft: 'Second handoff draft' });
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Second handoff draft'
    );
    await setInput('Welcome question', 'User edited draft');
    await render({ ...props, initialDraft: 'Third handoff draft' });
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'User edited draft'
    );
  });
  it('forwards the selected output language code unchanged and never calls legacy search', async () => {
    const send = vi.fn().mockResolvedValue({
      requestId: 'request-en',
      conversationId: 'thread-en',
      status: 'queued',
      createdAt: 1,
      languageCode: 'en',
      userMessage: {
        id: 'u_request-en',
        text: 'What is this proverb?',
        timestamp: 1,
        sender: 'user',
        targetLanguage: 'en',
      },
    });
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      managedGeneration: managed(null, send),
    });
    await act(async () =>
      container
        .querySelector('[data-testid="choose-english"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    );
    await setInput('Welcome question', 'What is this proverb?');
    await act(async () => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === 'Ask')
        ?.click();
      await Promise.resolve();
    });
    expect(send).toHaveBeenCalledWith({ query: 'What is this proverb?', languageCode: 'en' });
    expect(mocks.search).toHaveBeenCalledWith(
      'What is this proverb?',
      'en',
      undefined,
      expect.any(AbortSignal)
    );
    expect(mocks.images).not.toHaveBeenCalled();
  });
  it('switches thread state without carrying drafts or prior messages across identities', async () => {
    const base = { navigate: mocks.navigate, user: { name: 'Ari', isGuest: false } };
    await render({ ...base, activeConversation: conversation('thread-a', 'A answer') });
    expect(container.textContent).toContain('A answer');
    await setInput('Chat question', 'unsent draft');

    await render({ ...base, activeConversation: conversation('thread-b', 'B answer') });
    expect(container.textContent).toContain('B answer');
    expect(container.textContent).not.toContain('A answer');
    expect(container.querySelector('input[aria-label="Chat question"]')).toHaveProperty(
      'value',
      ''
    );
  });

  it('preserves a guest draft and carries it into the sign-in return URL', async () => {
    await render({
      navigate: mocks.navigate,
      initialDraft: 'Tell me about coastal Swahili',
    });
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Tell me about coastal Swahili'
    );
    const signIn = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Sign in')
    );
    await act(async () => signIn?.click());
    const redirect = mocks.navigate.mock.calls[0][1].redirect_url as string;
    expect(redirect).toMatch(/^\/dashboard\?handoff_id=[0-9a-f-]{36}$/i);
    expect(redirect).not.toContain('Tell me about coastal Swahili');
    expect(sessionStorage.getItem('samiati:guest-chat-handoff')).toContain(
      'Tell me about coastal Swahili'
    );
  });

  it('keeps the guest draft visible and does not navigate when tab storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked');
    });
    await render({ navigate: mocks.navigate, initialDraft: 'Keep this private question' });
    await act(async () =>
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent?.includes('Sign in'))
        ?.click()
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Keep this private question'
    );
    expect(container.textContent).toContain('Copy it before signing in');
  });

  it('treats legacy q and Discover URL values as drafts until an explicit Send', async () => {
    const send = vi.fn().mockResolvedValue(null);
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialQuery: 'Legacy query is only a draft',
      managedGeneration: managed(null, send),
    });
    expect(container.querySelector('input[aria-label="Welcome question"]')).toHaveProperty(
      'value',
      'Legacy query is only a draft'
    );
    expect(send).not.toHaveBeenCalled();
    await act(async () =>
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === 'Ask')
        ?.click()
    );
    expect(send).toHaveBeenCalledWith({
      query: 'Legacy query is only a draft',
      languageCode: 'sw',
    });
  });

  it('shows preview unavailability and submits through no legacy transport when no controller exists', async () => {
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'Preview question',
      onSaveChat: vi.fn(),
    });
    await act(async () => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === 'Ask')
        ?.click();
    });
    expect(container.textContent).toContain('Text chat is not available in this preview');
    expect(mocks.action).not.toHaveBeenCalled();
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('ignores an answer that resolves after its thread unmounts', async () => {
    let resolveStart!: (value: GenerationProjection) => void;
    const send = vi.fn(
      () => new Promise<GenerationProjection>((resolve) => (resolveStart = resolve))
    );
    const saves = vi.fn();
    const base = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      onSaveChat: saves,
      managedGeneration: managed(null, send),
    };
    await render({ ...base, activeConversation: conversation('thread-a', 'A answer') });
    await act(async () => {
      const ask = container.querySelector(
        '[data-testid="submit-lifecycle-question"]'
      ) as HTMLButtonElement;
      ask?.click();
    });
    await render({ ...base, activeConversation: conversation('thread-b', 'B answer') });
    await act(async () =>
      resolveStart({
        requestId: 'late-request',
        conversationId: 'thread-a',
        status: 'queued',
        createdAt: 1,
        languageCode: 'sw',
        userMessage: {
          id: 'u_late',
          text: 'lifecycle question',
          timestamp: 1,
          sender: 'user',
          targetLanguage: 'sw',
        },
      })
    );
    expect(container.textContent).toContain('B answer');
    expect(container.textContent).not.toContain('Late answer');
    expect(mocks.search).not.toHaveBeenCalled();
    expect(saves).not.toHaveBeenCalled();
  });

  it('keeps the server-persisted message pair through a complete snapshot refresh without duplicating it', async () => {
    const save = vi.fn();
    const request: GenerationProjection = {
      requestId: 'request-persisted',
      conversationId: 'thread-a',
      status: 'succeeded',
      createdAt: 1,
      languageCode: 'sw',
      userMessage: {
        id: 'u_request-persisted',
        text: 'New question',
        timestamp: 1,
        sender: 'user',
        targetLanguage: 'sw',
      },
      assistantMessage: {
        id: 'a_request-persisted',
        text: 'New answer',
        timestamp: 2,
        sender: 'ai',
        targetLanguage: 'sw',
      },
    };
    const complete = conversation('thread-a', 'Saved answer');
    complete.messages.push(
      {
        id: request.userMessage.id,
        sender: 'user',
        text: request.userMessage.text,
        timestamp: new Date(1),
        targetLanguage: 'sw',
      },
      {
        id: request.assistantMessage!.id,
        sender: 'ai',
        text: request.assistantMessage!.text,
        timestamp: new Date(2),
        targetLanguage: 'sw',
      }
    );
    const props = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      activeConversation: complete,
      onSaveChat: save,
      managedGeneration: managed(request),
    };
    await render(props);
    const updated = {
      ...props,
      activeConversation: { ...complete, title: 'Renamed' },
    };
    await render(updated);
    expect(container.textContent).toContain('Saved answer');
    expect(container.textContent).toContain('New answer');
    expect(container.textContent.match(/New answer/g)).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
  });

  it('renders unknown as a user question and status only; checking status never starts a new request', async () => {
    const request: GenerationProjection = {
      requestId: 'request-unknown',
      conversationId: 'thread-a',
      status: 'unknown',
      createdAt: 1,
      languageCode: 'sw',
      userMessage: {
        id: 'u_request-unknown',
        text: 'Did it finish?',
        timestamp: 1,
        sender: 'user',
        targetLanguage: 'sw',
      },
      errorCode: 'timeout',
      errorMessage:
        'The response status is unknown. Check this conversation before sending another question.',
    };
    const send = vi.fn();
    const recover = vi.fn();
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      activeConversation: conversation('thread-a', ''),
      managedGeneration: { ...managed(request, send), recover },
    });
    expect(container.textContent).toContain('Did it finish?');
    expect(container.textContent).toContain(
      'Check this conversation before sending another question'
    );
    expect(container.querySelectorAll('article[aria-label="Samiati response"]')).toHaveLength(0);
    await act(async () => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === 'Check status')
        ?.click();
    });
    expect(recover).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });

  it('cancels optional related reading when the active thread changes', async () => {
    let signal: AbortSignal | undefined;
    mocks.search.mockImplementation((_query, _language, _limit, requestSignal: AbortSignal) => {
      signal = requestSignal;
      return new Promise(() => {});
    });
    const send = vi.fn().mockResolvedValue({
      requestId: 'request-related',
      conversationId: 'thread-a',
      status: 'queued',
      createdAt: 1,
      languageCode: 'sw',
      userMessage: {
        id: 'u_request-related',
        text: 'related question',
        timestamp: 1,
        sender: 'user',
        targetLanguage: 'sw',
      },
    });
    const base = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      managedGeneration: managed(null, send),
    };
    await render({ ...base, activeConversation: conversation('thread-a', 'A answer') });
    await act(async () => {
      (
        container.querySelector('[data-testid="submit-lifecycle-question"]') as HTMLButtonElement
      ).click();
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(mocks.search).toHaveBeenCalledOnce());
    expect(signal?.aborted).toBe(false);
    await render({ ...base, activeConversation: conversation('thread-b', 'B answer') });
    expect(signal?.aborted).toBe(true);
  });

  it('renders live streamingText while status is running and clears it on finish', async () => {
    const runningRequest: GenerationProjection = {
      requestId: 'request-stream',
      conversationId: 'thread-a',
      status: 'running',
      createdAt: 1,
      languageCode: 'sw',
      userMessage: {
        id: 'u_request-stream',
        text: 'Stream question',
        timestamp: 1,
        sender: 'user',
        targetLanguage: 'sw',
      },
      streamingText: 'Live token output',
    };
    const base = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      activeConversation: conversation('thread-a', 'Prior'),
    };
    await render({ ...base, managedGeneration: managed(runningRequest) });
    expect(
      container.querySelector('section[aria-label="Samiati responding"]')?.textContent
    ).toContain('Live token output');
    await render({
      ...base,
      managedGeneration: managed({
        ...runningRequest,
        status: 'succeeded',
        streamingText: undefined,
        assistantMessage: {
          id: 'a_request-stream',
          text: 'Completed answer',
          timestamp: 2,
          sender: 'ai',
          targetLanguage: 'sw',
        },
      }),
    });
    expect(container.querySelector('section[aria-label="Samiati responding"]')).toBeNull();
    expect(container.textContent).toContain('Completed answer');
  });
});

describe('Browser dictation and unavailable Chat', () => {
  function press(label: string) {
    const button = [...container.querySelectorAll('button')].find(
      (node) => node.textContent === label || node.getAttribute('aria-label') === label
    );
    if (!button) throw new Error('Button not found: ' + label);
    return act(async () => button.click());
  }

  it('does not send an unavailable language as a different language without explicit selection', async () => {
    const send = vi.fn().mockResolvedValue(null);
    const controller = managed(null, send);
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'Please keep this question',
      managedGeneration: { ...controller, languages: [controller.languages[1]] },
    });
    expect(container.textContent).toContain('Choose an available language before sending');
    await press('Ask');
    expect(send).not.toHaveBeenCalled();
    await press('Choose English');
    await press('Ask');
    expect(send).toHaveBeenCalledExactlyOnceWith({
      languageCode: 'en',
      query: 'Please keep this question',
    });
  });

  it('restores an unconfirmed question instead of losing the draft', async () => {
    const send = vi.fn().mockRejectedValue(new Error('temporary transport error'));
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'Please keep this question',
      managedGeneration: managed(null, send),
    });
    await press('Ask');
    expect(
      (container.querySelector('input[aria-label="Welcome question"]') as HTMLInputElement).value
    ).toBe('Please keep this question');
    expect(container.textContent).toContain('Your draft was kept');
  });

  it('copies an earlier message without overwriting the current draft or sending', async () => {
    const send = vi.fn();
    await render({
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      activeConversation: conversation('thread-a', 'Earlier message'),
      initialDraft: 'Protect the current draft',
      managedGeneration: managed(null, send),
    });
    await press('Copy message to composer');
    expect(
      (container.querySelector('input[aria-label="Chat question"]') as HTMLInputElement).value
    ).toBe('Protect the current draft');
    expect(container.textContent).toContain('Clear or send it');
    await setInput('Chat question', '');
    await press('Copy message to composer');
    expect(
      (container.querySelector('input[aria-label="Chat question"]') as HTMLInputElement).value
    ).toBe('Earlier message');
    expect(container.textContent).toContain('The original message was not changed');
    expect(send).not.toHaveBeenCalled();
  });

  it('requires explicit browser-audio permission, adds only final text to the draft, and stops on leaving the chat', async () => {
    type EventLike = {
      resultIndex: number;
      results: { isFinal: boolean; 0: { transcript: string } }[];
    };
    const instances: FakeRecognition[] = [];
    class FakeRecognition {
      lang = '';
      interimResults = true;
      onresult?: ((event: EventLike) => void) | null;
      onend?: (() => void) | null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        instances.push(this);
      }
    }
    vi.stubGlobal('SpeechRecognition', FakeRecognition);
    const send = vi.fn();
    const props = {
      navigate: mocks.navigate,
      user: { name: 'Ari', isGuest: false },
      initialDraft: 'Habari',
      managedGeneration: managed(null, send),
    };
    await render(props);
    await press('Dictate');
    expect(container.textContent).toContain('may send microphone audio');
    expect(instances).toHaveLength(0);
    await press('Cancel');
    expect(instances).toHaveLength(0);
    await press('Dictate');
    await press('Start dictation');
    expect(instances).toHaveLength(1);
    expect(instances[0].lang).toBe('sw-KE');
    expect(instances[0].interimResults).toBe(false);
    await act(async () => {
      instances[0].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: false, 0: { transcript: 'partial' } }],
      });
      instances[0].onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'za leo' } }],
      });
      instances[0].onend?.();
    });
    expect(
      (container.querySelector('input[aria-label="Welcome question"]') as HTMLInputElement).value
    ).toBe('Habari za leo');
    expect(send).not.toHaveBeenCalled();
    await press('Dictate');
    await press('Start dictation');
    await render({ ...props, editorViewToken: 2 });
    expect(instances[1].abort).toHaveBeenCalledOnce();
    expect(instances[1].onresult).toBeNull();
  });
});
