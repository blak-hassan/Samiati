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

  it('opts in, automatically delivers while open, reappears on return, keeps dismissals, changes schedules, and turns off', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 2, 9, 59, 45));
    localStorage.clear();
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      const render = async (language = 'sw', scope = 'one', cueOnly = false) => {
        await act(async () =>
          root.render(<WorkshopReminder language={language} scope={scope} cueOnly={cueOnly} />)
        );
      };
      const click = async (label: string) => {
        const button = [...host.querySelectorAll('button')].find(
          ({ textContent }) => textContent === label
        );
        expect(button).toBeDefined();
        await act(async () => button!.click());
      };
      const due = () => host.textContent?.includes('It’s time for your weekly Changa workshop.');
      await render();
      expect(host.textContent).toContain('Reminder off.');
      expect(localStorage.length).toBe(0);
      await click('Turn on weekly reminder');
      expect(due()).toBe(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(due()).toBe(true);
      await click('Dismiss for this week');
      expect(due()).toBe(false);

      await render('ki');
      expect(host.textContent).toContain('Reminder off.');
      await render('sw', 'different-account');
      expect(host.textContent).toContain('Reminder off.');
      await render();
      expect(due()).toBe(false);

      await render('ki');
      await render('sw', 'one', true);
      expect(due()).toBe(false);
      expect(host.querySelector('form')).toBeNull();
      await render('ki');
      vi.setSystemTime(new Date(2027, 0, 9, 11));
      await render('sw', 'one', true);
      expect(due()).toBe(true);
      expect(host.querySelector('form')).toBeNull();
      await render();
      const select = host.querySelector('select')!;
      await act(async () => {
        select.value = '0';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await click('Save changes');
      expect(due()).toBe(false);
      await act(async () => {
        vi.setSystemTime(new Date(2027, 0, 10, 10));
        window.dispatchEvent(new Event('focus'));
      });
      expect(due()).toBe(true);
      await click('Turn off');
      expect(due()).toBe(false);
      expect(host.textContent).toContain('Reminder off.');
      expect(localStorage.length).toBe(0);
    } finally {
      act(() => root.unmount());
      host.remove();
      vi.useRealTimers();
    }
  });
});
