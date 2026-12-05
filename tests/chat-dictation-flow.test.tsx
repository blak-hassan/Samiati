// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomeSearchScreen from '../src/components/screens/HomeSearchScreen';

vi.mock('../src/hooks/useSettings', () => ({
  useSettings: () => ({
    settings: { preferredLanguage: 'en', sendOnEnter: true },
    updateSetting: () => {},
  }),
}));
vi.mock('../src/components/shared/AppSidebar', () => ({ AppSidebar: () => null }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

class BrowserRecognition {
  static latest: BrowserRecognition;
  lang = '';
  continuous = true;
  interimResults = true;
  onresult:
    | ((event: {
        resultIndex: number;
        results: { isFinal: boolean; 0: { transcript: string } }[];
      }) => void)
    | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    BrowserRecognition.latest = this;
  }
}

describe('Chat browser dictation flow', () => {
  let host: HTMLDivElement;
  let root: Root;
  const send = vi.fn();
  const fakeWindow = window as Window & {
    SpeechRecognition?: typeof BrowserRecognition;
  };
  const click = async (selector: string) =>
    act(async () => host.querySelector<HTMLButtonElement>(selector)!.click());
  const input = () => host.querySelector('textarea')!;
  const buttonLabel = (label: string) => 'button[aria-label="' + label + '"]';
  function render(languageCode = 'en') {
    return act(async () =>
      root.render(
        <HomeSearchScreen
          user={{ name: 'Review fixture' }}
          navigate={vi.fn()}
          initialDraft="My notes"
          initialLanguageCode={languageCode}
          managedGeneration={{
            ready: true,
            canSubmit: true,
            capabilitiesReady: true,
            languages: [
              { code: 'en', name: 'English', nllbCode: 'eng_Latn' },
              { code: 'sw', name: 'Kiswahili', nllbCode: 'swh_Latn' },
              { code: 'ki', name: 'Kikuyu', nllbCode: 'kik_Latn' },
            ],
            request: null,
            busy: false,
            unresolved: false,
            send,
            recover: vi.fn(),
            confirmUnresolved: vi.fn(),
          }}
        />
      )
    );
  }
  async function start() {
    await click(buttonLabel('Dictate with your browser'));
    await act(async () =>
      Array.from(host.querySelectorAll('button'))
        .find((b) => b.textContent === 'Start dictation')!
        .click()
    );
    return BrowserRecognition.latest;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('SpeechRecognition', BrowserRecognition);
    send.mockReset();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    HTMLElement.prototype.scrollTo = vi.fn();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('requires consent, adds only final Kiswahili output, and never sends implicitly', async () => {
    await render('sw');
    delete fakeWindow.SpeechRecognition;
    vi.stubGlobal('SpeechRecognition', BrowserRecognition);
    await click(buttonLabel('Dictate with your browser'));
    expect(host.textContent).toContain('speech service');
    await act(async () =>
      Array.from(host.querySelectorAll('button'))
        .find((b) => b.textContent === 'Cancel')!
        .click()
    );
    expect(input().value).toBe('My notes');
    const recognition = await start();
    expect(recognition.lang).toBe('sw-KE');
    expect(recognition.start).toHaveBeenCalledOnce();
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    await act(async () => {
      recognition.onresult!({
        resultIndex: 0,
        results: [
          { isFinal: false, 0: { transcript: 'do not add' } },
          { isFinal: true, 0: { transcript: 'Habari yako' } },
        ],
      });
      expect(input().value).toBe('My notes');
      recognition.onend!();
    });
    expect(input().value).toBe('My notes Habari yako');
    expect(send).not.toHaveBeenCalled();
    await click(buttonLabel('Send message'));
    expect(send).toHaveBeenCalledExactlyOnceWith({
      query: 'My notes Habari yako',
      languageCode: 'sw',
    });
  });

  it('recovers if the browser never finishes after Stop and ignores stale events', async () => {
    await render();
    const recognition = await start();
    const stale = recognition.onend!;
    await click(buttonLabel('Stop dictation'));
    expect(recognition.stop).toHaveBeenCalledOnce();
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(recognition.abort).toHaveBeenCalledOnce();
    expect(host.textContent).toContain('did not finish dictation');
    const retried = await start();
    await act(async () => stale());
    expect(retried.start).toHaveBeenCalledOnce();
    expect(input().value).toBe('My notes');
  });

  it('preserves the draft and allows retry on permission failure', async () => {
    await render();
    const recognition = await start();
    await act(async () => recognition.onerror!({ error: 'not-allowed' }));
    expect(host.textContent).toContain('Check your browser permissions');
    expect(input().value).toBe('My notes');
    expect((await start()).lang).toBe('en-US');
  });

  it('cancels in-progress recognition when switching text language', async () => {
    await render();
    const old = await start();
    const staleResult = old.onresult!;
    const staleEnd = old.onend!;
    await act(async () => {
      const trigger = host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
      trigger.click();
    });
    await act(async () => {
      const sw = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[aria-label="Text languages"] button')
      ).find((b) => b.textContent?.includes('Kiswahili'));
      expect(sw).toBeDefined();
      sw!.click();
    });
    expect(old.abort).toHaveBeenCalledOnce();
    await act(async () => {
      staleResult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'Stale English' } }],
      });
      staleEnd();
    });
    expect(input().value).toBe('My notes');
    expect((await start()).lang).toBe('sw-KE');
  });

  it('does not promise dictation for unsupported enabled text languages', async () => {
    await render('ki');
    expect(
      host.querySelector<HTMLButtonElement>(
        buttonLabel(
          'Browser dictation is only available for English or Kiswahili when that text language is enabled.'
        )
      )!.disabled
    ).toBe(true);
    expect(host.querySelector<HTMLButtonElement>(buttonLabel('Send message'))!.disabled).toBe(
      false
    );
  });
});
