// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ChangaProgressHeatmap from '../src/components/changa/ChangaProgressHeatmap';

const now = new Date(2026, 11, 10, 12);
const past = (days: number) => +new Date(2026, 11, 10 - days, 8);
const friends = [
  { id: 'amina', displayName: 'Amina', days: [{ at: past(0), count: 3 }, { at: past(2) }] },
  { id: 'kamau', displayName: 'Kamau', days: [{ at: past(1), count: 4 }] },
];
let host: HTMLDivElement;
let root: Root;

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

function show(overrides: Partial<ComponentProps<typeof ChangaProgressHeatmap>> = {}) {
  act(() =>
    root.render(
      <ChangaProgressHeatmap
        personal={[{ at: past(0) }, { at: past(3), count: 2 }]}
        friends={friends}
        {...overrides}
      />
    )
  );
}
const buttons = () => [...host.querySelectorAll('button')];
const tab = (label: string) => buttons().find((button) => button.textContent === label)!;
const days = () => buttons().filter((button) => button.hasAttribute('aria-label'));
const day = (indexFromToday: number) => days().at(-1 - indexFromToday)!;
const details = () => host.querySelector('[aria-live]')?.textContent;
const click = (button: HTMLButtonElement) => act(() => button.click());
function choose(label: string, value: string) {
  const select = [...host.querySelectorAll('label')]
    .find((node) => node.textContent?.startsWith(label))
    ?.querySelector('select');
  if (!select) throw new Error('Missing filter: ' + label);
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Changa progress heatmap', () => {
  it('starts with personal accepted-only data and uses brightness tiers', () => {
    show();
    expect(tab('Me').getAttribute('aria-pressed')).toBe('true');
    expect(days()).toHaveLength(28);
    expect(day(0).classList.contains('bg-amber-500/20')).toBe(true);
    expect(day(3).classList.contains('bg-amber-500/40')).toBe(true);
    expect(host.textContent).toContain('3 accepted in 28 days');
    expect(host.textContent).toContain('appear on the day they were submitted');
    expect(host.textContent).not.toMatch(/Amina|Kamau/);
    expect(details()).toMatch(/You1 accepted/);
  });

  it('uses teal, amber and mixed markers, and only lists friends who contributed on a tapped date', () => {
    show();
    click(tab('Together'));
    expect(day(0).classList.contains('bg-amber-500/65')).toBe(true);
    expect(day(0).classList.contains('border-teal-600')).toBe(true);
    expect(day(0).textContent).toContain('✦');
    expect(day(1).classList.contains('bg-teal-600/50')).toBe(true);
    expect(day(2).classList.contains('bg-teal-600/15')).toBe(true);
    expect(host.textContent).toContain('1 shared day');
    expect(details()).toContain('Who contributed');
    expect(details()).toContain('Amina3 accepted');
    expect(details()).not.toContain('Kamau');
    click(day(1));
    expect(details()).toContain('Kamau4 accepted');
    expect(details()).not.toContain('Amina');
    expect(day(1).getAttribute('aria-pressed')).toBe('true');
  });

  it('filters a friend and never falls back to other friends when sharing ends', () => {
    show();
    click(tab('Friends'));
    choose('Show friends', 'amina');
    expect(day(0).getAttribute('aria-label')).toContain('friends: 3 accepted');
    expect(day(0).getAttribute('aria-label')).not.toContain('you:');
    expect(day(1).getAttribute('aria-label')).toContain('friends: 0 accepted');
    show({ friends: [friends[1]] });
    expect(details()).not.toContain('Kamau');
    expect(details()).toContain('This friend is not sharing progress here');
  });

  it('opens the example challenge with one tap and keeps real local progress in the default Me view', () => {
    show({
      preview: true,
      friends: [],
      challenge: { title: 'Everyday Kikuyu', friends, personal: [{ at: past(0), count: 2 }] },
    });
    expect(host.textContent).toContain('3 accepted in 28 days');
    expect(host.textContent).toContain('appear on the day they were submitted');
    click(tab('Together'));
    expect(host.textContent).toContain('10 accepted in 28 days');
    expect(host.textContent).toContain('including yours, are fictional');
    click(tab('Me'));
    expect(host.textContent).toContain('3 accepted in 28 days');
    expect(host.textContent).toContain('appear on the day they were submitted');
    expect(host.textContent).not.toContain('including yours, are fictional');
    choose('Activity scope', 'challenge');
    expect(host.textContent).toContain('2 accepted in 28 days');
  });

  it('exposes no friend tabs or identity in personal-only mode', () => {
    show({ personalOnly: true });
    expect(tab('Friends')).toBeUndefined();
    expect(tab('Together')).toBeUndefined();
    expect(host.textContent).not.toMatch(/Amina|Kamau|Show friends/);
    expect(days()).toHaveLength(28);
  });

  it('can open directly to a preview shared challenge without changing the default for other entries', () => {
    show({
      defaultView: 'Together',
      preview: true,
      friends: [],
      challenge: { title: 'Everyday Kikuyu', friends, personal: [{ at: past(0), count: 2 }] },
    });
    expect(tab('Together').getAttribute('aria-pressed')).toBe('true');
    expect(host.textContent).toContain('10 accepted in 28 days');
    expect(host.textContent).toContain('including yours, are fictional');
  });
});
