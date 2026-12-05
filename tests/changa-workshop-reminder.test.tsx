// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import WorkshopReminder, { makeWorkshopCalendar } from '@/components/changa/WorkshopReminder';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('workshop reminders', () => {
  it('exports a recurring local time and alert without personal details', () => {
    const mondayBefore = new Date(2027, 0, 4, 9, 30);
    const mondayAfter = new Date(2027, 0, 4, 12);
    const reminder = { day: 1, time: '10:15' };
    const upcoming = makeWorkshopCalendar(reminder, mondayBefore, 'test-calendar');
    expect(upcoming).toContain('DTSTART:20270104T101500\r\n');
    expect(upcoming).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO\r\n');
    expect(upcoming).toContain('BEGIN:VALARM\r\nTRIGGER:PT0M\r\n');
    expect(upcoming).not.toMatch(/ORGANIZER|ATTENDEE/);
    expect(makeWorkshopCalendar(reminder, mondayAfter, 'test-calendar')).toContain(
      'DTSTART:20270111T101500\r\n'
    );
    expect(() => makeWorkshopCalendar({ day: 1, time: '25:15' }, mondayAfter, 'test')).toThrow();
  });

  it('requires opt-in, keeps language preferences separate, and removes a saved preference', async () => {
    localStorage.clear();
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      const render = async (language: string) => {
        await act(async () => root.render(<WorkshopReminder language={language} />));
      };
      const click = async (label: string) => {
        const button = [...host.querySelectorAll('button')].find(
          ({ textContent }) => textContent === label
        );
        expect(button).toBeDefined();
        await act(async () => button!.click());
      };
      await render('sw');
      expect(host.textContent).toContain('Preference off.');
      expect(localStorage.length).toBe(0);
      await click('Save reminder preference');
      expect(host.textContent).toContain('No notification has been scheduled.');
      expect(host.textContent).toContain('Download calendar file');
      await render('ki');
      expect(host.textContent).toContain('Preference off.');
      await render('sw');
      expect(host.textContent).toContain('Preference on');
      await click('Turn off');
      expect(host.textContent).toContain('Preference off.');
      expect(localStorage.length).toBe(0);
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
});
