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

  it('shows this week’s goals by language, an honest milestone state, and a next-task action', () => {
    const next = vi.fn();
    const events: WorkshopActivityEvent[] = [
      { id: 'accepted', language: 'Kiswahili', status: 'Accepted', at: +now },
      { id: 'voice', language: 'Kiswahili', status: 'Practice complete', at: +now },
      { id: 'review', language: 'Dholuo', status: 'In review', at: +new Date(2026, 10, 30, 0, 0) },
      {
        id: 'last-week',
        language: 'Sheng',
        status: 'Accepted',
        at: +new Date(2026, 10, 29, 23, 59),
      },
      { id: 'undated', language: 'Kikuyu', status: 'Accepted' },
      { id: 'draft', language: 'Somali', status: 'Draft', at: +now },
    ];
    act(() =>
      root.render(
        <WorkshopActivityBoard events={events} language="Kamba" weeklyGoal={2} onNextTask={next} />
      )
    );
    const goals = host.querySelector('[aria-label="Weekly goals by language"]')!;
    expect(
      goals.querySelector('progress[aria-label="Kiswahili weekly progress"]')?.getAttribute('value')
    ).toBe('2');
    expect(
      goals.querySelector('progress[aria-label="Dholuo weekly progress"]')?.getAttribute('value')
    ).toBe('1');
    expect(
      goals.querySelector('progress[aria-label="Kamba weekly progress"]')?.getAttribute('value')
    ).toBe('0');
    expect(goals.textContent).toContain('Goal reached');
    expect(goals.textContent).not.toMatch(/Sheng|Kikuyu|Somali/);
    expect(host.querySelector('[aria-label="Practice milestones"]')?.textContent).toContain(
      'First voice practiceReached'
    );
    act(() => goals.querySelector('button')?.click());
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('uses live contribution copy and a caller-provided action without practice milestones', () => {
    const next = vi.fn();
    act(() =>
      root.render(
        <WorkshopActivityBoard
          events={[]}
          language="Kiswahili"
          practice={false}
          nextTaskLabel="Resume your draft"
          onNextTask={next}
        />
      )
    );
    const board = host.querySelector('[aria-label="Personal contribution activity board"]')!;
    expect(board.textContent).not.toMatch(/practice|preview/i);
    const action = Array.from(board.querySelectorAll('button')).find(
      (button) => button.textContent === 'Resume your draft'
    );
    act(() => action?.click());
    expect(next).toHaveBeenCalledTimes(1);
  });
});
