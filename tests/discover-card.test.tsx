// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscoverCard } from '../src/components/discover/DiscoverCard';
import type { DiscoverStory } from '../src/components/discover/discoverContent';
vi.mock('../src/lib/appMode', () => ({ isDemoMode: false }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;
const story: DiscoverStory = {
  _id: 'story-1',
  topicTitle: 'A new chapter for African storytelling',
  summary: 'Independent publishers are building new spaces for readers.',
  whyTrending: '',
  suggestedQuery: 'independent African publishing',
  category: 'culture',
  country: 'KE',
  sourceCount: 1,
  sourceDomains: ['nation.africa'],
  newestPublishedAt: Date.now(),
  trendScore: 80,
  sources: [
    {
      domain: 'nation.africa',
      name: 'Nation Africa',
      url: 'https://nation.africa/kenya/story',
      title: 'Original reporting',
    },
  ],
};

describe('Discover reader journey', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.innerHTML = '';
  });

  it('keeps an unlisted publisher image from crashing the story card', async () => {
    const imageUrl = 'https://unlisted-publisher.example/story.jpg';
    await act(async () =>
      root.render(<DiscoverCard cluster={{ ...story, imageUrl }} onExplore={vi.fn()} />)
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(imageUrl);
    expect(container.textContent).toContain(story.topicTitle);
  });

  it('opens the summary, links original reporting, and launches understanding', async () => {
    const onExplore = vi.fn();
    const onSave = vi.fn().mockResolvedValue(undefined);
    await act(async () =>
      root.render(<DiscoverCard cluster={story} onExplore={onExplore} onSave={onSave} />)
    );
    const title = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === story.topicTitle
    )!;
    await act(async () => title.click());
    expect(document.body.textContent).toContain('Read the original reporting');
    const original = document.querySelector<HTMLAnchorElement>(
      'a[href="https://nation.africa/kenya/story"]'
    );
    expect(original?.target).toBe('_blank');
    expect(original?.rel).toContain('noopener');
    const understand = Array.from(document.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Explore in your language')
    )!;
    await act(async () => understand.click());
    expect(onExplore).toHaveBeenCalledWith(expect.stringContaining(story.topicTitle), 'story-1');
  });

  it('supports saving and removing a story from the reading list', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await act(async () =>
      root.render(<DiscoverCard cluster={story} onExplore={vi.fn()} onSave={onSave} />)
    );
    const save = container.querySelector<HTMLButtonElement>('button[aria-label^="Save story"]')!;
    await act(async () => save.click());
    expect(onSave).toHaveBeenCalledWith('story-1');
    expect(container.textContent).toContain('Saved to your reading list.');
    await act(async () =>
      root.render(<DiscoverCard cluster={story} saved onExplore={vi.fn()} onSave={onSave} />)
    );
    const remove = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Remove from reading list"]'
    )!;
    await act(async () => remove.click());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('Removed from your reading list.');
  });

  it('opens compact headlines and reports failed saves without leaking backend details', async () => {
    await act(async () =>
      root.render(
        <DiscoverCard
          cluster={story}
          variant="compact"
          onExplore={vi.fn()}
          onSave={vi.fn().mockRejectedValue(new Error('private database detail'))}
        />
      )
    );
    const title = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === story.topicTitle
    )!;
    await act(async () => title.click());
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    const save = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent === 'Save story'
    )!;
    await act(async () => save.click());
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('try again');
    expect(document.body.textContent).not.toContain('private database detail');
  });

  it('uses a stable publisher fallback after a photo fails', async () => {
    await act(async () =>
      root.render(
        <DiscoverCard
          cluster={{ ...story, imageUrl: 'https://nation.africa/photo.jpg' }}
          onExplore={vi.fn()}
        />
      )
    );
    await act(async () => container.querySelector('img')!.dispatchEvent(new Event('error')));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.discover-story__image-fallback')?.textContent).toContain(
      'Nation Africa'
    );
  });
});
