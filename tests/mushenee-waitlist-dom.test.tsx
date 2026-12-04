// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import FeedPage from '../src/app/dashboard/feed/page';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

it('shows only the requested Mushenee message without other content or controls', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    act(() => root.render(<FeedPage />));
    expect(container.textContent).toBe('Wakenya mnaoenda kupiga makelele Kwa mtandao, mnadai yenu');
    expect(container.querySelector('button, a, form, input')).toBeNull();
  } finally {
    act(() => root.unmount());
  }
});
