// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import WorkshopReminder, { latestWorkshopOccurrence } from '@/components/changa/WorkshopReminder';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('workshop reminders', () => {
  it('finds a weekly occurrence against the saved timezone, not UTC or the device timezone', () => {
    const mondayAtTen = { day: 1, time: '10:00' };
    expect(
      latestWorkshopOccurrence(mondayAtTen, 'Africa/Nairobi', new Date('2027-01-04T06:59:00Z'))
    ).toBe('2026-12-28');
    expect(
      latestWorkshopOccurrence(mondayAtTen, 'Africa/Nairobi', new Date('2027-01-04T07:00:00Z'))
    ).toBe('2027-01-04');
    expect(
      latestWorkshopOccurrence(mondayAtTen, 'America/New_York', new Date('2027-01-04T07:00:00Z'))
    ).toBe('2026-12-28');
    expect(
      latestWorkshopOccurrence(
        { day: 0, time: '02:30' },
        'America/New_York',
        new Date('2027-03-14T07:00:00Z')
      )
    ).toBe('2027-03-14');
  });

  it('opens settings only on demand and previews the pop-up without enabling a schedule', async () => {
    localStorage.clear();
    const onStart = vi.fn();
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(<WorkshopReminder language="Dholuo" preview onStart={onStart} />)
      );
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(document.querySelector('[data-changa-reminder-popup]')).toBeNull();
      const press = async (text: string) => {
        const node = Array.from(document.querySelectorAll('button')).find(
          (el) => el.textContent?.trim() === text
        );
        expect(node, text).toBeDefined();
        await act(async () => node!.click());
      };
      await press('Reminder');
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Dholuo');
      await press('Preview the pop-up');
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(document.querySelector('[data-changa-reminder-popup]')?.textContent).toContain(
        'A little time for Dholuo?'
      );
      expect(localStorage.length).toBe(0);
      await press('Do a quick task');
      expect(onStart).toHaveBeenCalledTimes(1);
      expect(document.querySelector('[data-changa-reminder-popup]')).toBeNull();
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });

  it('waits for editing to finish, nudges once, and keeps settings per account and language', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 2, 9, 59, 45));
    localStorage.clear();
    const host = document.body.appendChild(document.createElement('div'));
    const editing = document.body.appendChild(document.createElement('textarea'));
    const root = createRoot(host);
    try {
      const render = async (lang = 'Kikuyu', scope = 'one', cueOnly = false) => {
        await act(async () =>
          root.render(<WorkshopReminder language={lang} scope={scope} cueOnly={cueOnly} />)
        );
      };
      const press = async (text: string) => {
        const node = Array.from(document.querySelectorAll('button')).find(
          (el) => el.textContent?.trim() === text
        );
        expect(node, text).toBeDefined();
        await act(async () => node!.click());
      };
      const tick = (n: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(n);
        });
      const popup = () => document.querySelector('[data-changa-reminder-popup]');
      await render();
      await press('Reminder');
      await press('Turn on reminder');
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      await tick(25); // Let the dialog restore focus before entering the editor.
      await act(async () => editing.focus());
      expect(document.activeElement).toBe(editing);
      await tick(15_000);
      await tick(400);
      expect(popup()).toBeNull();
      await act(async () => editing.blur());
      await tick(400);
      expect(popup()?.textContent).toContain('A little time for Kikuyu?');
      expect(document.querySelector('[role="dialog"]')).toBeNull();

      // Navigation without dismissing still consumes this week's nudge.
      await render('Dholuo');
      expect(popup()).toBeNull();
      await render();
      await tick(400);
      expect(popup()).toBeNull();
      await render('Kikuyu', 'different');
      expect(localStorage.length).toBe(1);
      vi.setSystemTime(new Date(2027, 0, 9, 11));
      await render('Kikuyu', 'one', true);
      await tick(400);
      expect(popup()).not.toBeNull();
      await press('Not now');
      expect(popup()).toBeNull();
      await render();
      await tick(400);
      expect(popup()).toBeNull();
      await press('Reminder');
      const day = document.querySelector('select')!;
      await act(async () => {
        day.value = '0';
        day.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await press('Save changes');
      expect(popup()).toBeNull();
      await act(async () => {
        vi.setSystemTime(new Date(2027, 0, 10, 10));
        window.dispatchEvent(new Event('focus'));
      });
      await tick(400);
      expect(popup()).not.toBeNull();
      await press('Reminder');
      await press('Turn off');
      expect(popup()).toBeNull();
      expect(localStorage.length).toBe(0);
    } finally {
      act(() => root.unmount());
      host.remove();
      editing.remove();
      vi.useRealTimers();
    }
  });
});
