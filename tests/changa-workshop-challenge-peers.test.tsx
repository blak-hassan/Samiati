/** @vitest-environment jsdom */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import WorkshopChallengePeers from '../src/components/changa/WorkshopChallengePeers';

function render(language: string) {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<WorkshopChallengePeers language={language} />);
  return host;
}

describe('sample challenge peer activity', () => {
  it('shows a scoped set of aliases, totals and accessible weekday cells', () => {
    const view = render('Kikuyu');
    expect(view.textContent).toContain('3 sample peers · 19 example tasks completed');
    expect(view.textContent).toContain('Kĩrĩma');
    expect(view.textContent).not.toContain('Jua');
    expect(view.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(view.querySelectorAll('thead th[scope="col"]')).toHaveLength(8);
    expect(view.querySelectorAll('tbody td[aria-label]')).toHaveLength(21);
    expect(view.textContent).toContain('No real contributor activity is shared');
  });

  it('uses distinct Kiswahili samples and takes no other data from the user', () => {
    const view = render('sw');
    expect(view.textContent).toContain('Kiswahili · Example week');
    expect(view.textContent).toContain('Jua');
    expect(view.textContent).not.toContain('Kĩrĩma');
    const other = render('Dholuo');
    expect(other.textContent).toContain('No example peers for this language.');
    expect(other.querySelector('table')).toBeNull();
  });
});
