// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WorkshopActivityBoard, {
  type WorkshopActivityEvent,
} from '../src/components/changa/WorkshopActivityBoard';

let host: HTMLDivElement;
let root: Root;
const now = new Date(2026, 11, 5, 12);

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  vi.setSystemTime(now);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

function show(events: WorkshopActivityEvent[]) {
  act(() => root.render(<WorkshopActivityBoard events={events} />));
}

function totals() {
  return Object.fromEntries(
    Array.from(host.querySelectorAll('dt')).map((label) => [
      label.textContent,
      label.nextElementSibling?.textContent,
    ])
  );
}

describe('Changa workshop activity board', () => {
  it('renders a zero-count calendar and truthful empty state', () => {
    show([]);
    expect(host.querySelectorAll('button')).toHaveLength(28);
    expect(host.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
    expect(totals()).toEqual({
      Submitted: '0',
      Accepted: '0',
      'Awaiting review': '0',
      'Needs a fix': '0',
    });
    expect(host.textContent).toContain('Complete a practice task');
  });

  it('groups only dated entries by local day, with voice practice excluded from review totals', () => {
    show([
      { id: 'one', language: 'Kiswahili', status: 'Accepted', at: +now },
      { id: 'two', language: 'Dholuo', status: 'Practice complete', at: +now },
      { id: 'three', language: 'Kikuyu', status: 'In review', at: +new Date(2026, 11, 4, 23, 30) },
      { id: 'four', language: 'Somali', status: 'Needs a fix' },
      { id: 'five', language: 'Kalenjin', status: 'Draft', at: +new Date(2026, 9, 31, 12) },
    ]);
    expect(totals()).toEqual({
      Submitted: '3',
      Accepted: '1',
      'Awaiting review': '1',
      'Needs a fix': '1',
    });
    expect(host.querySelector('[aria-live]')?.textContent).toContain('Practice complete');
    expect(host.textContent).toContain('1 older entry has no saved date');
    const calendarButtons = Array.from(host.querySelectorAll('button'));
    expect(
      calendarButtons.filter((button) => !button.getAttribute('aria-label')?.endsWith('0 entries'))
    ).toHaveLength(2);
    act(() => calendarButtons[26].click());
    expect(calendarButtons[26].getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('[aria-live]')?.textContent).toContain('Kikuyu');
    expect(host.querySelector('[aria-live]')?.textContent).not.toContain('Somali');
    expect(host.querySelector('[aria-live]')?.textContent).not.toContain('Kiswahili');
  });
});
