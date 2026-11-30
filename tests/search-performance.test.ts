import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchCommonsImages,
  fetchWikipediaLinks,
  searchWithRelatedContent,
} from '../src/services/sunflowerService';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('deferred optional search content', () => {
  it('keeps exported fetch helpers compatible while returning empty results without network', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(fetchWikipediaLinks('Kiswahili', 'sw', 6)).resolves.toEqual([]);
    await expect(fetchCommonsImages('Kiswahili', 9)).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns the supplied answer promptly without enrichment calls, callbacks, or timers', async () => {
    const fetch = vi.fn();
    const timeout = vi.spyOn(globalThis, 'setTimeout');
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    const answer = { answer: 'Answer text', sources: [], followUps: [] };
    const search = vi.fn().mockResolvedValue(answer);
    const onSources = vi.fn();
    const onImages = vi.fn();

    await expect(
      searchWithRelatedContent({
        query: 'Kenyan languages',
        language: 'sw',
        dataSaver: false,
        signal: controller.signal,
        search,
        onSources,
        onImages,
      })
    ).resolves.toBe(answer);

    expect(search).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
    expect(onSources).not.toHaveBeenCalled();
    expect(onImages).not.toHaveBeenCalled();
    expect(timeout).not.toHaveBeenCalled();
  });

  it('preserves supplied answer errors without starting optional work', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    const failure = new Error('Answer service failed');
    const search = vi.fn().mockRejectedValue(failure);

    await expect(
      searchWithRelatedContent({
        query: 'question',
        language: 'en',
        dataSaver: true,
        signal: controller.signal,
        search,
        onSources: vi.fn(),
        onImages: vi.fn(),
      })
    ).rejects.toBe(failure);
    expect(search).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('retains immediate cancellation without invoking the answer operation', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const controller = new AbortController();
    const reason = new DOMException('Conversation changed', 'AbortError');
    controller.abort(reason);
    const search = vi.fn();

    await expect(
      searchWithRelatedContent({
        query: 'question',
        language: 'en',
        dataSaver: false,
        signal: controller.signal,
        search,
        onSources: vi.fn(),
        onImages: vi.fn(),
      })
    ).rejects.toBe(reason);
    expect(search).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
