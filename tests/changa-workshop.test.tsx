/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
let host: HTMLDivElement;
let root: Root;
const render = (element: React.ReactNode) => {
  act(() => root.render(element));
  return {
    unmount() {
      act(() => root.unmount());
      root = createRoot(host);
    },
  };
};
const selectors: Record<string, string> = {
  button: 'button',
  checkbox: 'input[type=checkbox]',
  radio: 'input[type=radio]',
  option: '[role=option]',
  textbox: 'textarea, input:not([type=checkbox]):not([type=radio])',
  progressbar: 'progress',
  list: 'ul',
  listitem: 'li',
};
function within(parent: ParentNode) {
  const find = (role: string, opts?: { name?: RegExp | string; exact?: boolean }) =>
    Array.from(parent.querySelectorAll<HTMLElement>(selectors[role])).filter((e) => {
      const label =
        e.getAttribute('aria-label') ||
        (e as HTMLInputElement).labels?.[0]?.textContent ||
        e.textContent ||
        '';
      const text = label.trim().replace(/\\s+/g, ' ');
      return (
        !opts?.name ||
        (typeof opts.name === 'string'
          ? opts.exact === false
            ? text.includes(opts.name)
            : text === opts.name
          : opts.name.test(text))
      );
    });
  return {
    getByRole(role: string, opts?: { name?: RegExp | string; exact?: boolean }) {
      const el = find(role, opts)[0];
      if (!el) throw new Error('missing ' + role + ' ' + String(opts?.name));
      return el;
    },
    getAllByRole: find,
    queryByRole(role: string, opts?: { name?: RegExp | string; exact?: boolean }) {
      return find(role, opts)[0] ?? null;
    },
  };
}
const screen = {
  getByRole: (...args: Parameters<ReturnType<typeof within>['getByRole']>) =>
    within(host).getByRole(...args),
  queryByRole: (...args: Parameters<ReturnType<typeof within>['queryByRole']>) =>
    within(host).queryByRole(...args),
  queryByText: (needle: string | RegExp) =>
    Array.from(host.querySelectorAll('*'))
      .reverse()
      .find((e) =>
        typeof needle === 'string'
          ? e.textContent?.trim() === needle
          : needle.test(e.textContent ?? '')
      ) ?? null,
  getByText(needle: string | RegExp) {
    const e = this.queryByText(needle);
    if (!e) throw new Error('missing ' + String(needle));
    return e;
  },
};
const fireEvent = {
  click: (el: HTMLElement) => act(() => el.click()),
  change: (el: HTMLElement, init: { target: { value: string } }) =>
    act(() => {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, init.target.value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }),
};
import ChangaWorkshop from '../src/components/changa/ChangaWorkshop';

beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
function answer(text = 'A natural sample answer') {
  fireEvent.change(screen.getByRole('textbox', { name: /Your natural translation/ }), {
    target: { value: text },
  });
}
function submit() {
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
}

describe('Changa workshop', () => {
  it('requires explicit first consent and counts accepted work only', () => {
    render(<ChangaWorkshop />);
    const button = screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement;
    answer();
    expect(button.disabled).toBe(true);
    submit();
    expect(screen.getByText('Received for review')).toBeTruthy();
    expect((screen.getByRole('progressbar') as HTMLProgressElement).value).toBe(12);
    fireEvent.click(screen.getByRole('button', { name: 'See review status' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simulate accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Contribute' }));
    expect((screen.getByRole('progressbar') as HTMLProgressElement).value).toBe(13);
    fireEvent.click(screen.getByRole('button', { name: 'Do another' }));
    expect(screen.queryByRole('checkbox', { name: /I agree/ })).toBeNull();
  });

  it('recovers a draft without treating that draft as permission', () => {
    const view = render(<ChangaWorkshop />);
    answer('Draft to recover');
    view.unmount();
    render(<ChangaWorkshop />);
    expect(
      (screen.getByRole('textbox', { name: /Your natural translation/ }) as HTMLTextAreaElement)
        .value
    ).toBe('Draft to recover');
    expect((screen.getByRole('checkbox', { name: /I agree/ }) as HTMLInputElement).checked).toBe(
      false
    );
  });

  it('supports a requested fix without granting public or training permission', () => {
    render(<ChangaWorkshop />);
    answer('First answer');
    submit();
    fireEvent.click(screen.getByRole('button', { name: 'See review status' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simulate request a fix' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Remember private-review/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit and resubmit' }));
    expect(
      (screen.getByRole('textbox', { name: /Your natural translation/ }) as HTMLTextAreaElement)
        .value
    ).toBe('First answer');
    expect(
      (screen.getByRole('button', { name: 'Resubmit for review' }) as HTMLButtonElement).disabled
    ).toBe(true);
    answer('Revised answer');
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Resubmit for review' }));
    fireEvent.click(screen.getByRole('button', { name: 'See review status' }));
    expect(screen.getByText('Revised answer')).toBeTruthy();
    expect(screen.queryByText('First answer')).toBeNull();
  });

  it('opens a sample review first for reviewers without changing submission history', () => {
    render(<ChangaWorkshop />);
    addLanguageViaWizard('Yoruba', 'Reviewer');
    const dialog = within(document.body);
    expect(document.querySelector('[role=dialog]')?.textContent).toMatch(
      /doesn.t grant a live role/
    );
    expect(dialog.queryByRole('button', { name: 'Start first contribution' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Start sample review' }));
    expect(document.querySelector('[role=dialog]')?.textContent).toMatch(/Fictional sample/);
    fireEvent.click(dialog.getByRole('button', { name: 'Ask for a fix' }));
    expect(document.querySelector('[role=dialog]')?.textContent).toContain(
      'Practice review complete'
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Back to My activity' }));
    expect(screen.getByText(/No practice submissions yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try a sample review' })).toBeTruthy();
  });

  it('opens a separate local-only mic check without making a cloud submission', () => {
    render(<ChangaWorkshop />);
    fireEvent.click(screen.getByRole('button', { name: 'Try voice' }));
    expect(screen.getByText(/never sent for review/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Record', exact: true })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit for review' })).toBeNull();
  });
});

it('puts workspace navigation at the top and remembers the language behind Change', () => {
  const view = render(<ChangaWorkshop />);
  expect(
    screen
      .getByText('How was your journey?')
      .compareDocumentPosition(screen.getByRole('button', { name: 'My activity' })) &
      Node.DOCUMENT_POSITION_PRECEDING
  ).toBeTruthy();
  const change = screen.getByRole('button', { name: /Change/ });
  expect(change.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(change);
  const select = host.querySelector<HTMLSelectElement>('#workshop-language-picker select')!;
  act(() => {
    select.value = 'Kiswahili';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(screen.getByText('Translate into Kiswahili')).toBeTruthy();
  expect(change.getAttribute('aria-expanded')).toBe('false');
  view.unmount();
  render(<ChangaWorkshop />);
  expect(screen.getByText('Translate into Kiswahili')).toBeTruthy();
  expect(screen.getByText('Show one example')).toBeTruthy();
});

function addLanguageViaWizard(name: string, role: string) {
  fireEvent.click(screen.getByRole('button', { name: 'My activity' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add language' }));
  const dialog = within(document.body);
  fireEvent.click(dialog.getByRole('button', { name: 'Choose an African language' }));
  const search = dialog.getByRole('textbox', { name: 'Search African languages' });
  fireEvent.change(search, { target: { value: name } });
  const match = dialog.getByRole('option');
  fireEvent.click(match);
  fireEvent.click(dialog.getByRole('button', { name: 'Continue' }));
  fireEvent.click(dialog.getByRole('radio', { name: new RegExp('^' + role, 'i') }));
  fireEvent.click(dialog.getByRole('button', { name: 'Save language and role' }));
}

it('uses one Add Language wizard and preserves seeded tasks on reload', () => {
  const view = render(<ChangaWorkshop />);
  expect(screen.queryByRole('button', { name: 'Languages', exact: true })).toBeNull();
  addLanguageViaWizard('Dholuo', 'Contributor');
  expect(screen.getByText('Contribution languages')).toBeTruthy();
  const dialog = within(document.body);
  expect(dialog.queryByRole('button', { name: 'Start sample review' })).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: 'Start first contribution' }));
  expect(screen.getByText('Translate into Dholuo')).toBeTruthy();
  view.unmount();
  render(<ChangaWorkshop />);
  expect(screen.getByText('Translate into Dholuo')).toBeTruthy();
});

it('offers both paths and saves catalog-only language drafts without enabling live intake', () => {
  const view = render(<ChangaWorkshop />);
  addLanguageViaWizard('Yoruba', 'Both');
  const dialog = within(document.body);
  expect(dialog.getByRole('button', { name: 'Start sample review' })).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: 'Start first contribution' }));
  expect(screen.getByText('Translate into Yoruba')).toBeTruthy();
  expect(screen.getByText('Starter prompt · practice only')).toBeTruthy();
  expect(screen.getByText(/doesn.t open submissions for Yoruba/)).toBeTruthy();
  answer('A draft');
  view.unmount();
  render(<ChangaWorkshop />);
  expect(screen.getByText('Translate into Yoruba')).toBeTruthy();
  expect(
    (screen.getByRole('textbox', { name: /Your natural translation/ }) as HTMLTextAreaElement).value
  ).toBe('A draft');
});

it('opens a local challenge directly in its example Together view', () => {
  render(<ChangaWorkshop />);
  fireEvent.click(screen.getByRole('button', { name: 'Open example challenge' }));
  const modal = () => within(document.body.querySelector('[role="dialog"]')!);
  expect(document.body.querySelector('[role="dialog"]')).toBeTruthy();
  fireEvent.click(modal().getByRole('button', { name: 'Join practice challenge' }));
  fireEvent.click(modal().getByRole('button', { name: 'See challenge activity' }));
  expect(screen.getByText(/everyone.*counts in this example challenge/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Kiswahili', exact: true }));
  expect(screen.queryByText(/everyone.*counts in this example challenge/i)).toBeNull();
});

it('keeps an unlisted variety note local through the same wizard', () => {
  render(<ChangaWorkshop />);
  fireEvent.click(screen.getByRole('button', { name: 'My activity' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add language' }));
  const dialog = within(document.body);
  fireEvent.click(dialog.getByRole('button', { name: /find the language or variety/ }));
  fireEvent.change(dialog.getByRole('textbox', { name: 'Language name' }), {
    target: { value: 'Example name' },
  });
  fireEvent.change(dialog.getByRole('textbox', { name: /Variety or dialect/ }), {
    target: { value: 'Local variety' },
  });
  fireEvent.click(dialog.getByRole('button', { name: 'Save on this device' }));
  expect(screen.getByText(/Nothing was sent/)).toBeTruthy();
  expect(screen.getByText('Example name')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Contribute in Example name' })).toBeNull();
});

it('puts Progress and Next up before language setup and opens the shared sample in one tap', () => {
  render(<ChangaWorkshop />);
  fireEvent.click(screen.getByRole('button', { name: 'My activity' }));
  const progress = host.querySelector<HTMLElement>('section[aria-label="Changa progress"]')!;
  const firstTask = screen.getByText('Next up');
  const addLanguage = screen.getByRole('button', { name: 'Add language' });
  expect(progress).toBeTruthy();
  expect(
    progress.compareDocumentPosition(firstTask) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(
    firstTask.compareDocumentPosition(addLanguage) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(within(progress).getByRole('button', { name: 'Me' }).getAttribute('aria-pressed')).toBe(
    'true'
  );
  fireEvent.click(within(progress).getByRole('button', { name: 'Together' }));
  expect(progress.querySelector<HTMLSelectElement>('select')?.value).toBe('challenge');
  const day = within(progress)
    .getAllByRole('button')
    .find((button) => {
      const label = button.getAttribute('aria-label');
      return label?.includes('you: 3') && label.includes('friends: 3');
    });
  expect(day).toBeTruthy();
  fireEvent.click(day!);
  const people = progress.querySelector<HTMLElement>('[aria-live="polite"]')!;
  expect(people.textContent).toContain('Amina');
  expect(people.textContent).toContain('Brian');
});
