// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SearchHero from '../src/components/search/SearchHero';

vi.mock('../src/hooks/useSettings', () => ({
  useSettings: () => ({ settings: { sendOnEnter: true } }),
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const english = { code: 'en', nllbCode: 'eng_Latn', name: 'English' };

describe('Chat composer', () => {
  it('keeps the typed draft editable and blocks all submission paths without availability', async () => {
    const onSubmit = vi.fn();
    await act(async () =>
      root.render(
        <SearchHero
          value="Keep my draft"
          isSearching={false}
          onSubmit={onSubmit}
          onLanguageSelect={vi.fn()}
          availableLanguages={[english]}
          languageCapabilitiesAvailable
          submitDisabledReason="Choose an available language before sending."
        />
      )
    );
    const textarea = host.querySelector('textarea')!;
    expect(textarea.value).toBe('Keep my draft');
    expect(textarea.disabled).toBe(false);
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    expect(
      host.querySelector('button[aria-label="Choose a text language"]')?.textContent
    ).toContain('Choose language');
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      host
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('distinguishes unavailable dictation from available text submission', async () => {
    const onSubmit = vi.fn();
    const onVoiceInput = vi.fn();
    await act(async () =>
      root.render(
        <SearchHero
          value="Ready to send"
          isSearching={false}
          selectedLanguage={english}
          availableLanguages={[english]}
          languageCapabilitiesAvailable
          onSubmit={onSubmit}
          onVoiceInput={onVoiceInput}
          voiceDisabledReason="Browser dictation is not available here."
        />
      )
    );
    const mic = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Browser dictation is not available here."]'
    )!;
    expect(mic.disabled).toBe(true);
    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBe(false);
    await act(async () => submit.click());
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Ready to send');
    expect(onVoiceInput).not.toHaveBeenCalled();
  });
});
